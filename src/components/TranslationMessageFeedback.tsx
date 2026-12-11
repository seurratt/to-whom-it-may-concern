import { MANAGE_SERVICES_LABEL, recordQuestioningSignal, showsManageServicesAction, useQuestioningSignals } from '../interactions/refusalPathways';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCorrespondenceFeedback,
  PENDING_STATUS_PHRASES,
  segmentByExcerpts,
  verifiedCrossingSpans,
  type MarkedSegment,
  type OutgoingTranslationRecord,
} from '../interactions/correspondence';
import { RECORDED_LABEL } from '../interactions/recordedTranslations';

const firedCrossings = new Set<string>();

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/** Sends verified loss spans toward the Dock Trash; the Trash acknowledges receipt. */
function sendLossToTrash(container: HTMLElement | null, hasVerifiedSpans: boolean) {
  const trash = document.getElementById('twimc-dock-trash');
  const receive = () => window.dispatchEvent(new CustomEvent('twimc-trash-receive'));
  if (!trash || !container || !hasVerifiedSpans || prefersReducedMotion()) {
    receive();
    return;
  }
  const target = trash.getBoundingClientRect();
  const spans = Array.from(container.querySelectorAll<HTMLElement>('[data-twimc-loss]'));
  if (spans.length === 0) {
    receive();
    return;
  }
  spans.forEach((span, idx) => {
    const r = span.getBoundingClientRect();
    if (r.width === 0) return;
    const ghost = document.createElement('span');
    ghost.textContent = span.textContent;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.className = 'twimc-loss-ghost';
    Object.assign(ghost.style, {
      position: 'fixed',
      left: `${r.left}px`,
      top: `${r.top}px`,
      maxWidth: `${Math.max(r.width, 40)}px`,
      zIndex: '9400',
      pointerEvents: 'none',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    } as CSSStyleDeclaration);
    document.body.appendChild(ghost);
    const dx = target.left + target.width / 2 - (r.left + Math.min(r.width, 120) / 2);
    const dy = target.top + target.height / 3 - r.top;
    const anim = ghost.animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${dx * 0.35}px, ${dy * 0.15 - 30}px) scale(0.85)`, opacity: 0.9, offset: 0.35 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.25)`, opacity: 0.2 },
      ],
      { duration: 900, delay: idx * 90, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' },
    );
    anim.onfinish = () => {
      ghost.remove();
      if (idx === spans.length - 1) receive();
    };
  });
}

function useAltHeld(): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setHeld(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setHeld(false);
    };
    const blur = () => setHeld(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);
  return held;
}

function Segments({ segments, markClass, dataAttr }: { segments: MarkedSegment[]; markClass: string; dataAttr?: string }) {
  return (
    <>
      {segments.map((seg, idx) =>
        seg.marked ? (
          <span key={idx} className={markClass} {...(dataAttr ? { [dataAttr]: '' } : {})}>
            {seg.text}
          </span>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </>
  );
}

/**
 * The grammar of translation for a delivered expression.
 *
 * - pending: the expression is held as typed, marked as in transit;
 * - transitioning: the crossing — verified loss spans are struck in the loss
 *   colour and sent to the Trash, then the equivalent settles (verified
 *   introduced spans in the introduced tint). Without verified excerpts the
 *   whole expression cross-fades: a lexical difference is not proof of loss;
 * - delivered: the equivalent carries a hairline. Press and hold (or hold ⌥
 *   while pointing) to see the original underneath.
 */
export function MediatedMessageText({
  text,
  record,
  tone = 'light',
}: {
  text: string;
  record?: OutgoingTranslationRecord;
  highlightClassName?: string;
  tone?: 'light' | 'dark';
}) {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const [holding, setHolding] = useState(false);
  const [hovered, setHovered] = useState(false);
  const altHeld = useAltHeld();

  const phase = record?.phase;
  const changed = Boolean(record && !record.unchanged && record.translatedText !== undefined && record.originalText !== text);
  const spans = useMemo(
    () =>
      record && changed
        ? verifiedCrossingSpans(record.semantics, record.originalText, text)
        : { lost: [], introduced: [], hasSubstantiveLoss: false },
    [record, changed, text],
  );

  useEffect(() => {
    if (!record || phase !== 'transitioning' || !changed) return;
    const key = record.messageId;
    if (firedCrossings.has(key)) return;
    firedCrossings.add(key);
    if (!spans.hasSubstantiveLoss) return;
    const timer = window.setTimeout(
      () => sendLossToTrash(containerRef.current, spans.lost.length > 0),
      prefersReducedMotion() ? 0 : 520,
    );
    return () => window.clearTimeout(timer);
  }, [record, phase, changed, spans]);

  useEffect(
    () => () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    },
    [],
  );

  const toneClass = tone === 'dark' ? 'twimc-tone-dark' : 'twimc-tone-light';

  if (!record) return <>{text}</>;

  if (phase === 'pending') {
    return <span className={`twimc-in-transit ${toneClass}`}>{text}</span>;
  }

  if (!changed || phase === 'failed') {
    return <>{text}</>;
  }

  const originalSegments = segmentByExcerpts(record.originalText, spans.lost);
  const equivalentSegments = segmentByExcerpts(text, spans.introduced);

  if (phase === 'transitioning') {
    return (
      <span ref={containerRef} className={`twimc-crossing ${toneClass} ${spans.lost.length ? 'has-loss' : 'whole'}`}>
        <span className="twimc-crossing-original" aria-hidden="true">
          <Segments segments={originalSegments} markClass="twimc-loss-span" dataAttr="data-twimc-loss" />
        </span>
        <span className="twimc-crossing-equivalent">
          <Segments segments={equivalentSegments} markClass="twimc-introduced-span" />
        </span>
      </span>
    );
  }

  const revealing = holding || (hovered && altHeld);
  const startHold = () => {
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => setHolding(true), 220);
  };
  const endHold = () => {
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
    setHolding(false);
  };

  return (
    <span
      className={`twimc-translated ${toneClass} ${revealing ? 'is-revealing' : ''}`}
      onPointerDown={(e) => {
        if (e.button === 0) startHold();
      }}
      onPointerUp={endHold}
      onPointerCancel={endHold}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => {
        setHovered(false);
        endHold();
      }}
    >
      {revealing ? (
        <span className="twimc-revealed-original">
          <Segments segments={originalSegments} markClass="twimc-loss-span" />
        </span>
      ) : (
        text
      )}
    </span>
  );
}

export function TranslationMessageFeedback({
  record,
  variant = 'bubble',
  isExpanded,
  onToggleInspect,
  onRetry,
  onRestoreToComposer,
  darkBackdrop = false,
}: {
  record: OutgoingTranslationRecord;
  variant?: 'bubble' | 'email';
  isExpanded: boolean;
  onToggleInspect: () => void;
  onRetry?: () => void;
  onRestoreToComposer?: () => void;
  darkBackdrop?: boolean;
}) {
  const { openTranslationInfo, registerTranslationTarget, activeTranslationTarget, openApp } = useOS();
  const { events, sessionId } = useSession();
  const signals = useQuestioningSignals(sessionId);
  const inspectable = events.find((event) => event.id === record.eventId);
  const [phraseIdx, setPhraseIdx] = useState(0);
  useEffect(() => {
    if (inspectable && activeTranslationTarget?.eventId === inspectable.id) {
      registerTranslationTarget(inspectable.destinationApp, {
        eventId: inspectable.id, canShowOriginal: true, isShowingOriginal: isExpanded,
        onShowOriginal: onToggleInspect,
      });
    }
  }, [inspectable, activeTranslationTarget?.eventId, isExpanded, onToggleInspect, registerTranslationTarget]);


  useEffect(() => {
    if (record.phase !== 'pending') return;
    const timer = window.setInterval(() => {
      setPhraseIdx((i) => (i + 1) % PENDING_STATUS_PHRASES.length);
    }, 1800);
    return () => window.clearInterval(timer);
  }, [record.phase]);

  const alignClass = variant === 'bubble' ? 'items-end text-right' : 'items-start text-left';
  const maxWidthClass = variant === 'bubble' ? 'max-w-[78%]' : 'max-w-full';

  if (record.phase === 'pending') {
    return (
      <div className={`mt-1.5 flex flex-col ${alignClass} ${maxWidthClass}`}>
        <div className="text-[11px] text-[#6E6E73] leading-snug" role="status" aria-live="polite">
          Translating for {record.destinationLabel} · {PENDING_STATUS_PHRASES[phraseIdx]}
        </div>
        <div className="mt-1 w-36 h-[2px] rounded-full bg-black/[0.08] overflow-hidden">
          <div className="h-full rounded-full bg-[#007AFF]/70 twimc-indeterminate-bar" />
        </div>
      </div>
    );
  }

  if (record.phase === 'failed') {
    return (
      <div className={`mt-1.5 flex flex-col ${alignClass} ${maxWidthClass} space-y-1`}>
        <div className="text-[11px] font-medium text-[#C9342B]" role="status">
          {record.failureReason === 'capacity'
            ? 'Emotional capacity exhausted. · Not delivered.'
            : 'Translation unavailable. · Not delivered.'}
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="font-medium text-[#007AFF] hover:underline cursor-pointer"
            >
              Retry
            </button>
          )}
          {onRestoreToComposer && (
            <button
              type="button"
              onClick={onRestoreToComposer}
              className="text-[#6E6E73] hover:text-[#1D1D1F] hover:underline cursor-pointer"
            >
              Restore to composer
            </button>
          )}
        </div>
      </div>
    );
  }

  const fb = buildCorrespondenceFeedback(record);
  const canInspectOriginal = !record.unchanged || fb.isAvailable;

  return (
    <div onMouseDown={() => {
        if (inspectable) registerTranslationTarget(inspectable.destinationApp, {
          eventId: inspectable.id, canShowOriginal: true,
          isShowingOriginal: isExpanded,
          onShowOriginal: onToggleInspect,
        });
      }} className={`mt-1 flex flex-col ${alignClass} ${maxWidthClass} space-y-0.5`}>
      <div
        className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-[#6E6E73] leading-snug ${
          variant === 'bubble' ? 'justify-end' : 'justify-start'
        }`}
      >
        <span className="font-medium text-[#57575C]" role="status" aria-live="polite">
          {record.recordedBeforeSession ? RECORDED_LABEL : fb.completionLabel}
        </span>
        {record.recordedBeforeSession && (
          <>
            <span aria-hidden="true">·</span>
            <span>{fb.completionLabel}</span>
          </>
        )}
        {fb.discardedNotice && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-[#A5560A] font-medium">{fb.discardedNotice}</span>
          </>
        )}
        {canInspectOriginal && (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onToggleInspect}
              aria-expanded={isExpanded}
              className="text-[#0060DF] hover:underline font-medium cursor-pointer"
            >
              {isExpanded ? 'Hide Original' : 'Show Original'}
              <span className="sr-only"> (or hold Option while pointing at the expression)</span>
            </button>
          </>
        )}
        {record.eventId && !record.recordedBeforeSession && (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => openTranslationInfo(record.eventId!)}
              className="text-[#0060DF] hover:underline font-medium cursor-pointer"
            >
              {inspectable ? 'Inspect Translation…' : 'Record unavailable'}
            </button>
          </>
        )}
      </div>

      {fb.reprimandLine && (
        <div className="text-[11px] font-medium text-[#3A3A3C] leading-snug">
          {fb.reprimandLine}
        </div>
      )}

      {isExpanded && (
        <div
          className={`mt-1.5 w-full min-w-[240px] max-w-[380px] rounded-[9px] border px-3 py-2 text-left text-[11px] leading-relaxed space-y-1.5 ${
            darkBackdrop
              ? 'border-black/[0.12] bg-[#F5F4F1] text-[#1C1B1A]'
              : 'border-black/[0.09] bg-[#F7F7F9] text-[#1D1D1F]'
          }`}
        >
          <div>
            <div className="text-[10px] font-medium text-[#6E6E73]">Original expression</div>
            <div className="text-[#1D1D1F] whitespace-pre-wrap select-text twimc-tone-light">
              <Segments
                segments={segmentByExcerpts(
                  record.originalText,
                  verifiedCrossingSpans(record.semantics, record.originalText, record.translatedText ?? '').lost,
                )}
                markClass="twimc-loss-span"
              />
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium text-[#6E6E73]">Resulting expression</div>
            <div className="text-[#1D1D1F] whitespace-pre-wrap select-text">
              {record.translatedText ?? record.originalText}
            </div>
          </div>
          {fb.assessmentLine && !record.recordedBeforeSession && (
            <div className="text-[#57575C] leading-snug">{fb.assessmentLine}</div>
          )}
          <div className="pt-1 border-t border-black/[0.06] grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]">
            <div>
              <span className="text-[#6E6E73]">Source register: </span>
              <span className="text-[#3A3A3C]">
                {record.semantics?.sourceRegister && record.semantics.sourceRegister !== 'Unavailable'
                  ? record.semantics.sourceRegister
                  : 'Unavailable'}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73]">Destination register: </span>
              <span className="text-[#3A3A3C]">
                {record.semantics?.targetRegister && record.semantics.targetRegister !== 'Unavailable'
                  ? record.semantics.targetRegister
                  : 'Unavailable'}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73]">Contextual compatibility: </span>
              <span className="text-[#3A3A3C]">{fb.compatibilityLabel}</span>
            </div>
            <div>
              <span className="text-[#6E6E73]">Semantic fidelity: </span>
              <span className="text-[#3A3A3C]">{fb.relationshipLabel}</span>
            </div>
          </div>
          {showsManageServicesAction({
            semantics: record.semantics,
            recordedBeforeSession: record.recordedBeforeSession,
            settingsVisited: signals.has('settings-visited'),
          }) && (
            <div className="pt-1 border-t border-black/[0.06] text-right">
              <button
                type="button"
                onClick={() => {
                  recordQuestioningSignal(sessionId, 'loss-reviewed');
                  openApp('translation-settings');
                }}
                className="text-[10.5px] text-[#0060DF] hover:underline cursor-pointer"
              >
                {MANAGE_SERVICES_LABEL}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
