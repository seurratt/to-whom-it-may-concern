import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import { CAPACITY_FINAL_EVENT, CAPACITY_REFUSED_EVENT } from '../interactions/capacityGate';
import { resourceStrain } from '../state/resourcePressure';
import {
  INSTABILITY_CONFIG,
  chanceFor,
  createFault,
  isLossyOperation,
  minGapMs,
  visibleRegions,
  type DisplayFault,
  type Rect,
} from '../interactions/displayInstability';

const FILTER_ID = 'twimc-display-fault';
const MENU_BAR_HEIGHT = 28;
const DOCK_RESERVE = 76;
/** Fraction of each band's displacement remaining after it partly resettles. */
const SETTLED_FRACTION = 0.35;

function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(query).matches),
  );
  useEffect(() => {
    const mql = window.matchMedia?.(query);
    if (!mql) return;
    const onChange = () => setReduced(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/**
 * Display faults tied to the work of translation: while a translation is in progress,
 * after a translation that discarded meaning, more often and more severely as capacity
 * declines, and whenever an operation is attempted that requires translation no longer
 * available. Horizontal bands of the whole display — wallpaper and windows alike — lose
 * alignment for 300–500 ms, partly resettle, and return.
 *
 * The displacement is an SVG filter on the desktop's rendering only: layout and
 * hit-testing are untouched, so every control remains exactly where the pointer
 * expects it. The visible part of the Notes window is drawn undisturbed, and nothing occurs while Notes
 * is in use or when reduced motion is preferred.
 */
export function DisplayInstability() {
  const { lifecycleState, pendingTranslationCount, accounting, resetCounter, resourcePressure } = useSession();
  const { activeAppId, desktopFocused, windows } = useOS();
  const reducedMotion = usePrefersReducedMotion();
  const [fault, setFault] = useState<DisplayFault | null>(null);
  const [settled, setSettled] = useState(false);
  const anchorRef = useRef<SVGSVGElement | null>(null);

  const lastRef = useRef(0);
  const idRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const seenOpsRef = useRef(accounting.completedOperations.length);

  const notes = windows.notes;
  const notesInUse = !desktopFocused && activeAppId === 'notes' && Boolean(notes?.isOpen);
  const stable = lifecycleState !== 'active' || reducedMotion || notesInUse;
  // Spent capacity and current resource pressure together set how unsettled the display is:
  // relieving pressure calms it somewhat; spent capacity keeps it unsettled.
  const capacity = 100 - 100 * resourceStrain(accounting.emotionalCapacity, resourcePressure.combined);

  const stateRef = useRef({ stable, capacity });
  stateRef.current = { stable, capacity };

  const later = (fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  };

  const emit = useCallback((gapMs?: number, severity?: number) => {
    const { stable: isStable } = stateRef.current;
    const cap = severity ?? stateRef.current.capacity;
    const now = Date.now();
    if (isStable || document.hidden || now - lastRef.current < (gapMs ?? minGapMs(cap))) return;
    lastRef.current = now;
    const next = createFault(++idRef.current, cap, window.innerHeight);
    setSettled(false);
    setFault(next);
    later(() => setSettled(true), Math.round(next.durationMs * next.settleAt));
    later(() => setFault((current) => (current?.id === next.id ? null : current)), next.durationMs);
  }, []);

  useEffect(() => {
    lastRef.current = 0;
  }, [resetCounter]);

  // An attempted operation that requires unavailable translation always registers.
  useEffect(() => {
    const onRefused = () => emit(INSTABILITY_CONFIG.refusalGapMs);
    // The system shutting down at exhaustion: one final disturbance at full severity.
    const onFinal = () => emit(0, 0);
    window.addEventListener(CAPACITY_REFUSED_EVENT, onRefused);
    window.addEventListener(CAPACITY_FINAL_EVENT, onFinal);
    return () => {
      window.removeEventListener(CAPACITY_REFUSED_EVENT, onRefused);
      window.removeEventListener(CAPACITY_FINAL_EVENT, onFinal);
    };
  }, [emit]);
  useEffect(() => {
    if (stable) setFault(null);
  }, [stable]);
  useEffect(
    () => () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
    },
    [],
  );

  // While a translation is in progress.
  useEffect(() => {
    if (!pendingTranslationCount || stable) return;
    const tick = window.setInterval(() => {
      if (Math.random() < chanceFor(INSTABILITY_CONFIG.pendingChance, stateRef.current.capacity)) emit();
    }, INSTABILITY_CONFIG.tickMs);
    return () => window.clearInterval(tick);
  }, [pendingTranslationCount, stable, emit]);

  // After a completed translation that discarded meaning.
  useEffect(() => {
    const ops = accounting.completedOperations;
    if (ops.length < seenOpsRef.current) seenOpsRef.current = 0;
    const fresh = ops.slice(seenOpsRef.current);
    seenOpsRef.current = ops.length;
    if (!fresh.some(isLossyOperation)) return;
    if (Math.random() >= chanceFor(INSTABILITY_CONFIG.lossChance, capacity)) return;
    const [min, max] = INSTABILITY_CONFIG.lossDelayMs;
    later(() => emit(), min + Math.random() * (max - min));
  }, [accounting.completedOperations, capacity, emit]);

  const active = Boolean(fault) && !stable;

  // Apply the filter to the desktop's rendering (the element this component sits in).
  useLayoutEffect(() => {
    const desktop = anchorRef.current?.parentElement;
    if (!desktop) return;
    desktop.style.filter = active ? `url(#${FILTER_ID})` : '';
    if (active) desktop.dataset.twimcFault = settled ? 'settling' : 'displaced';
    else delete desktop.dataset.twimcFault;
    return () => {
      desktop.style.filter = '';
      delete desktop.dataset.twimcFault;
    };
  }, [active, fault, settled]);

  if (!active || !fault) {
    return <svg ref={anchorRef} aria-hidden="true" width="0" height="0" className="absolute" />;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const k = settled ? SETTLED_FRACTION : 1;
  const frameRect = (w: NonNullable<typeof notes>): Rect =>
    w.isMaximized
      ? { x: 0, y: MENU_BAR_HEIGHT, width: vw, height: vh - MENU_BAR_HEIGHT - DOCK_RESERVE }
      : { x: w.x, y: w.y, width: w.width, height: w.height };
  // Only the visible part of Notes is held still; windows stacked above it are not.
  const notesRegions =
    notes?.isOpen && !notes.isMinimized
      ? visibleRegions(
          frameRect(notes),
          Object.values(windows)
            .filter((w) => w && w.id !== 'notes' && w.isOpen && !w.isMinimized && w.zIndex > notes.zIndex)
            .map((w) => frameRect(w)),
        )
      : [];

  return (
    <svg ref={anchorRef} aria-hidden="true" width="0" height="0" className="absolute">
      <filter
        id={FILTER_ID}
        filterUnits="userSpaceOnUse"
        primitiveUnits="userSpaceOnUse"
        x={-100}
        y={-100}
        width={vw + 200}
        height={vh + 200}
        colorInterpolationFilters="sRGB"
      >
        {fault.bands.map((band, i) => (
          <feOffset
            key={i}
            in="SourceGraphic"
            dx={Math.round(band.dx * k)}
            dy={Math.round(band.dy * k)}
            x={-100}
            y={band.y}
            width={vw + 200}
            height={band.height}
            result={`band${i}`}
          />
        ))}
        {notesRegions.map((r, i) => (
          <feOffset
            key={`n${i}`}
            in="SourceGraphic"
            dx={0}
            dy={0}
            x={r.x}
            y={r.y}
            width={r.width}
            height={r.height}
            result={`notes${i}`}
          />
        ))}
        <feMerge>
          <feMergeNode in="SourceGraphic" />
          {fault.bands.map((_, i) => (
            <feMergeNode key={i} in={`band${i}`} />
          ))}
          {notesRegions.map((_, i) => (
            <feMergeNode key={`n${i}`} in={`notes${i}`} />
          ))}
        </feMerge>
      </filter>
    </svg>
  );
}
