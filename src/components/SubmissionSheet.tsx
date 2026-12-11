import { CAPACITY_EXHAUSTED_LINES } from '../interactions/capacityGate';
import { useEffect, useRef } from 'react';
import {
  buildCorrespondenceFeedback,
  segmentByExcerpts,
  verifiedCrossingSpans,
} from '../interactions/correspondence';
import type { SubmissionState } from '../interactions/useDocumentSubmission';
import { useOS } from '../state/OSContext';
import { MediatedMessageText } from './TranslationMessageFeedback';

/**
 * The submission threshold, shown as a sheet: the draft as written beside the
 * document as received. The gap between them is the work.
 */
export function SubmissionSheet({
  state,
  title,
  destinationLabel,
  onClose,
  onRetry,
}: {
  state: SubmissionState;
  title: string;
  destinationLabel: string;
  onClose: () => void;
  onRetry: () => void;
}) {
  const { openTranslationInfo } = useOS();
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  if (state.status === 'idle') return null;
  const record = state.record;
  const fb = state.status === 'done' ? buildCorrespondenceFeedback(record) : null;
  const lost =
    state.status === 'done'
      ? verifiedCrossingSpans(record.semantics, record.originalText, record.translatedText ?? '').lost
      : [];

  return (
    <div
      className="absolute inset-0 z-30 bg-black/20 flex items-start justify-center pt-3 px-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-[860px] max-h-[calc(100%-24px)] flex flex-col rounded-[12px] bg-[#F5F5F7] shadow-[0_18px_50px_rgba(0,0,0,0.3),0_0_0_0.5px_rgba(0,0,0,0.2)] text-[#1D1D1F] overflow-hidden"
      >
        <div className="px-5 pt-4 pb-3 border-b border-black/[0.08]">
          <h2 className="text-[13.5px] font-semibold">{title}</h2>
          <p className="mt-0.5 text-[11.5px] text-[#57575C]" role="status" aria-live="polite">
            {state.status === 'pending' && `Establishing contextual equivalent for ${destinationLabel}…`}
            {state.status === 'failed' &&
              (state.reason === 'capacity'
                ? CAPACITY_EXHAUSTED_LINES.submission
                : 'Translation unavailable. Not submitted. Your draft is unchanged.')}
            {state.status === 'done' && fb && (
              <>
                <span className="font-medium">{fb.completionLabel}</span>
                {fb.discardedNotice && (
                  <span className="text-[#A5560A] font-medium"> · {fb.discardedNotice}</span>
                )}
              </>
            )}
          </p>
          {state.status === 'pending' && (
            <div className="mt-2 w-48 h-[2px] rounded-full bg-black/[0.08] overflow-hidden">
              <div className="h-full rounded-full bg-[#007AFF]/70 twimc-indeterminate-bar" />
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-2 divide-x divide-black/[0.08] overflow-hidden">
          <section className="min-h-0 overflow-y-auto mac-scroll p-5" aria-label="Draft as written">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#6E6E73] mb-2">
              Draft · as written
            </div>
            <div
              className="text-[13px] leading-[1.65] whitespace-pre-wrap select-text twimc-tone-light"
              style={{ fontFamily: 'var(--mac-font-serif)' }}
            >
              {segmentByExcerpts(record.originalText, lost).map((seg, idx) =>
                seg.marked ? (
                  <span key={idx} className="twimc-loss-span">
                    {seg.text}
                  </span>
                ) : (
                  <span key={idx}>{seg.text}</span>
                ),
              )}
            </div>
          </section>
          <section className="min-h-0 overflow-y-auto mac-scroll p-5 bg-white" aria-label="Document as received">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#6E6E73] mb-2">
              Received by {destinationLabel}
            </div>
            <div
              className="text-[13px] leading-[1.65] whitespace-pre-wrap select-text"
              style={{ fontFamily: 'var(--mac-font-serif)' }}
            >
              {state.status === 'done' ? (
                <MediatedMessageText text={record.translatedText ?? record.originalText} record={record} />
              ) : (
                <span className="text-[#6E6E73]">{state.status === 'pending' ? '…' : 'Nothing was submitted.'}</span>
              )}
            </div>
          </section>
        </div>

        <div className="px-5 py-3 border-t border-black/[0.08] flex items-center justify-between gap-3 text-[12.5px]">
          <div>
            {state.status === 'done' && record.eventId && (
              <button
                type="button"
                onClick={() => openTranslationInfo(record.eventId!)}
                className="text-[#0060DF] hover:underline font-medium cursor-pointer"
              >
                Inspect Translation…
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {state.status === 'failed' && (
              <button
                type="button"
                onClick={onRetry}
                className="px-3 py-1 rounded-[6px] bg-black/[0.06] hover:bg-black/[0.1] font-medium cursor-pointer"
              >
                Retry
              </button>
            )}
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="px-3.5 py-1 rounded-[6px] bg-[#007AFF] hover:bg-[#0066D6] text-white font-medium cursor-pointer"
            >
              {state.status === 'pending' ? 'Cancel' : 'Done'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
