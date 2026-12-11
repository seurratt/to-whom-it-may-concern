import { compatibilityFailureLine } from '../interactions/serviceStatus';
import { CAPACITY_EXHAUSTED_TITLE, type FailureReason } from '../interactions/capacityGate';
import { useEffect } from 'react';
import type { CompatibilityDialogRequest } from '../interactions/compatibility';

export type CompatibilityDialogPhase = 'prompt' | 'translating' | 'failed';

export interface CompatibilityDialogProps {
  request: CompatibilityDialogRequest;
  phase: CompatibilityDialogPhase;
  errorMessage?: string | null;
  failureReason?: FailureReason;
  onEstablish: () => void;
  onCancel: () => void;
}

export function CompatibilityDialog({
  request,
  phase,
  errorMessage,
  failureReason,
  onEstablish,
  onCancel,
}: CompatibilityDialogProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const isBusy = phase === 'translating';
  const isFailed = phase === 'failed';
  const blockedLabel = request.blockedActionLabel ?? 'Paste Original';
  const confirmLabel = isFailed
    ? 'Retry'
    : isBusy
      ? 'Establishing…'
      : request.confirmActionLabel ?? 'Establish Equivalent';
  const cancelLabel = request.cancelActionLabel ?? 'Cancel';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="compatibility-dialog-title"
      className="fixed inset-0 z-[9850] flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-[404px] rounded-[13px] bg-[#F5F5F7]/96 backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.38),0_0_0_0.5px_rgba(0,0,0,0.18)] p-5 text-[#1D1D1F] select-none">
        <h2
          id="compatibility-dialog-title"
          className="text-[14px] font-semibold text-[#1D1D1F] leading-snug"
        >
          {request.title}
        </h2>

        <p className="mt-2 text-[12px] leading-[1.48] text-[#48484A]">{request.description}</p>

        {/* Provenance & Destination Context Metadata */}
        <div className="mt-3.5 rounded-[9px] bg-black/[0.04] border border-black/[0.07] px-3 py-2.5 space-y-1.5 text-[11.5px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[#6E6E73] shrink-0">Source</span>
            <span
              className={`text-right font-medium truncate ${
                request.isUnknownSource ? 'text-[#6E6E73] italic font-normal' : 'text-[#1D1D1F]'
              }`}
            >
              {request.sourceLabel}
            </span>
          </div>

          {request.sourceRegister && !request.isUnknownSource && (
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[#6E6E73] shrink-0">Source register</span>
              <span className="text-right text-[#48484A] truncate">{request.sourceRegister}</span>
            </div>
          )}

          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[#6E6E73] shrink-0">Destination</span>
            <span className="text-right font-medium text-[#1D1D1F] truncate">
              {request.destinationLabel}
            </span>
          </div>

          {request.destinationPolicyLabel && (
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[#6E6E73] shrink-0">Context policy</span>
              <span className="text-right text-[#48484A] truncate">
                {request.destinationPolicyLabel}
              </span>
            </div>
          )}

          {request.previewText && (
            <div className="pt-1.5 mt-1 border-t border-black/[0.06]">
              <div className="text-[10.5px] text-[#6E6E73] mb-0.5">
                {request.operationKind === 'profile_import'
                  ? 'Source profile text'
                  : 'Original clipboard text'}
              </div>
              <div className="text-[11.5px] text-[#3A3A3C] line-clamp-2 leading-snug select-text break-words">
                {request.previewText}
              </div>
            </div>
          )}
        </div>

        {/* Processing or Failure State */}
        {isBusy && (
          <div className="mt-3.5 space-y-1.5" aria-live="polite">
            <div className="text-[11.5px] text-[#48484A]">
              Establishing contextual equivalent for {request.destinationLabel}…
            </div>
            <div className="w-full h-[2.5px] rounded-full bg-black/[0.09] overflow-hidden">
              <div className="h-full rounded-full bg-[#007AFF] twimc-indeterminate-bar" />
            </div>
          </div>
        )}

        {isFailed && (
          <div
            className="mt-3.5 rounded-[8px] bg-[#FFF2F1] border border-[#FF3B30]/25 px-3 py-2 text-[11.5px]"
            role="alert"
          >
            <div className="font-medium text-[#C9342B]">
              {failureReason === 'capacity' ? CAPACITY_EXHAUSTED_TITLE : 'Translation unavailable.'}
            </div>
            <div className="text-[#57575C] mt-0.5 leading-snug">
              {errorMessage || compatibilityFailureLine(request.operationKind)}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Original phrasing is incompatible with this destination context."
            className="py-1.5 px-2.5 rounded-[7px] bg-black/[0.035] border border-black/[0.06] text-[12px] font-medium text-[#6E6E73]/75 opacity-65 cursor-not-allowed shrink-0"
          >
            {blockedLabel}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="py-1.5 px-3 rounded-[7px] bg-black/[0.07] hover:bg-black/[0.11] text-[12.5px] font-medium text-[#1D1D1F] transition-colors cursor-pointer"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={onEstablish}
              className={`py-1.5 px-3.5 rounded-[7px] text-[12.5px] font-medium text-white shadow-xs transition-colors ${
                isBusy
                  ? 'bg-[#007AFF]/60 cursor-wait'
                  : 'bg-[#007AFF] hover:bg-[#0066D6] cursor-pointer'
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
