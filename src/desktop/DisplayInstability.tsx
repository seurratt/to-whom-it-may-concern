import { useCallback, useEffect, useRef, useState } from 'react';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import {
  INSTABILITY_CONFIG,
  capacityFactor,
  createArtifact,
  isLossyOperation,
  type DisplayArtifact,
} from '../interactions/displayInstability';

const WALLPAPER = '/src/assets/images/macos_wallpaper_1796032906871.jpg';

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
 * Occasional display artifacts tied to the work of translation: while a translation
 * is in progress, after a translation that discarded meaning, more often as capacity
 * declines. A thin line drawn over the display, or a slight displacement within a band
 * of the wallpaper beneath every window. Nothing interactive moves; nothing receives
 * pointer events; nothing occurs while Notes is in use or when reduced motion is preferred.
 */
export function DisplayInstability({ wallpaperFilter }: { wallpaperFilter: string }) {
  const { lifecycleState, pendingTranslationCount, accounting, resetCounter } = useSession();
  const { activeAppId, desktopFocused, windows } = useOS();
  const reducedMotion = usePrefersReducedMotion();
  const [artifact, setArtifact] = useState<DisplayArtifact | null>(null);

  const lastRef = useRef(0);
  const idRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const seenOpsRef = useRef(accounting.completedOperations.length);

  const notesInUse = !desktopFocused && activeAppId === 'notes' && Boolean(windows.notes?.isOpen);
  const stable = lifecycleState !== 'active' || reducedMotion || notesInUse;
  const capacity = accounting.emotionalCapacity;

  const stateRef = useRef({ stable, capacity });
  stateRef.current = { stable, capacity };

  const emit = useCallback(() => {
    const { stable: isStable, capacity: cap } = stateRef.current;
    const now = Date.now();
    if (isStable || document.hidden || now - lastRef.current < INSTABILITY_CONFIG.minGapMs) return;
    lastRef.current = now;
    const next = createArtifact(++idRef.current, cap);
    setArtifact(next);
    const clear = window.setTimeout(() => {
      setArtifact((current) => (current?.id === next.id ? null : current));
    }, next.durationMs);
    timersRef.current.push(clear);
  }, []);

  // Clear everything on session reset or when the display must stay stable.
  useEffect(() => {
    lastRef.current = 0;
  }, [resetCounter]);
  useEffect(() => {
    if (stable) setArtifact(null);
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
      const chance = INSTABILITY_CONFIG.pendingChance * capacityFactor(stateRef.current.capacity);
      if (Math.random() < chance) emit();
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
    const chance = Math.min(0.8, INSTABILITY_CONFIG.lossChance * capacityFactor(capacity));
    if (Math.random() >= chance) return;
    const [min, max] = INSTABILITY_CONFIG.lossDelayMs;
    timersRef.current.push(window.setTimeout(emit, min + Math.random() * (max - min)));
  }, [accounting.completedOperations, capacity, emit]);

  if (!artifact || stable) return null;

  if (artifact.kind === 'line') {
    return (
      <div
        aria-hidden="true"
        data-twimc-artifact="line"
        className="absolute left-0 right-0 pointer-events-none select-none z-[9400]"
        style={{
          top: `${(artifact.y * 100).toFixed(2)}%`,
          height: artifact.height,
          background: artifact.tone === 'light' ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.10)',
        }}
      />
    );
  }
  // Displacement confined to the wallpaper: a clipped copy of it, offset by a few
  // pixels, rendered beneath every window and icon.
  const topPx = Math.round(artifact.y * window.innerHeight);
  return (
    <div
      aria-hidden="true"
      data-twimc-artifact="shift"
      className="absolute left-0 right-0 overflow-hidden pointer-events-none select-none"
      style={{ top: topPx, height: artifact.height }}
    >
      <img
        src={WALLPAPER}
        alt=""
        draggable={false}
        className="absolute max-w-none object-cover"
        style={{
          top: -topPx,
          left: artifact.dx,
          width: '100vw',
          height: '100vh',
          filter: wallpaperFilter,
        }}
      />
    </div>
  );
}
