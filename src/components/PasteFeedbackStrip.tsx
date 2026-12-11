import { countSubstantiveMeanings } from '../interactions/semanticConsistency';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatSemanticFidelityLabel,
  getContextualCompatibilityLabel,
  getCompletionStateLabel,
} from '../interactions/correspondence';
import type { SemanticMetadataStatus, TranslationSemantics } from '../types/os';

export interface PasteSemanticFeedback {
  operationId: string;
  eventId?: string;
  originalPastedText: string;
  /** The clipboard span alone (what crossed the boundary). */
  pastedSpanText?: string;
  translatedPastedText: string;
  unchanged: boolean;
  semantics: TranslationSemantics | null;
  semanticsStatus: SemanticMetadataStatus;
  sourceLabel: string;
  destinationLabel: string;
  isUnknownSource: boolean;
}

export function PasteFeedbackStrip({
  feedback,
  onUndo,
  onDismiss,
}: {
  feedback: PasteSemanticFeedback;
  onUndo?: () => void;
  onDismiss: () => void;
}) {
  const { openTranslationInfo, registerTranslationTarget, activeTranslationTarget } = useOS();
  const { events } = useSession();
  const inspectable = events.find((event) => event.id === feedback.eventId);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (inspectable && activeTranslationTarget?.eventId === inspectable.id) {
      registerTranslationTarget(inspectable.destinationApp, {
        eventId: inspectable.id, canShowOriginal: true, isShowingOriginal: expanded,
        onShowOriginal: () => setExpanded((value) => !value),
      });
    }
  }, [inspectable, activeTranslationTarget?.eventId, expanded, registerTranslationTarget]);

  const { semantics, semanticsStatus, unchanged } = feedback;
  const completionLabel = getCompletionStateLabel(semantics, semanticsStatus, unchanged);
  const hasAvailableSemantics = Boolean(semantics && semanticsStatus === 'available');
  const hasValidRegisters =
    hasAvailableSemantics &&
    semantics &&
    semantics.sourceRegister &&
    semantics.sourceRegister !== 'Unavailable' &&
    semantics.targetRegister &&
    semantics.targetRegister !== 'Unavailable';

  const registerShift =
    hasValidRegisters && semantics && (!unchanged || semantics.semanticRelationship === 'source_meaning_undetermined')
      ? `${semantics.sourceRegister} → ${semantics.targetRegister}`
      : null;

  const discardedNotice =
    hasAvailableSemantics && semantics && countSubstantiveMeanings(semantics.discardedMeanings) > 0 && !unchanged
      ? 'Discarded meaning archived.'
      : null;

  const relationshipLabel = formatSemanticFidelityLabel(semantics, semanticsStatus, unchanged);
  const compatibilityLabel = getContextualCompatibilityLabel(semantics, semanticsStatus, unchanged);

  return (
    <div onMouseDown={() => {
        if (inspectable) registerTranslationTarget(inspectable.destinationApp, {
          eventId: inspectable.id, canShowOriginal: true,
          isShowingOriginal: expanded,
          onShowOriginal: () => setExpanded((value) => !value),
        });
      }} className="px-3.5 py-2 border-t border-black/[0.07] bg-[#F6F6F8] text-[11px] text-[#48484A] space-y-1 max-h-[180px] overflow-y-auto shrink-0">
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <div className="min-w-0 flex-1 basis-[200px] space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
            <span className="font-medium text-[#1D1D1F]">{completionLabel}</span>
            <span aria-hidden="true" className="text-[#6E6E73]">
              ·
            </span>
            <span className="text-[#6E6E73]">
              Pasted from {feedback.isUnknownSource ? 'unknown source' : feedback.sourceLabel}
            </span>
            {discardedNotice && (
              <>
                <span aria-hidden="true" className="text-[#6E6E73]">
                  ·
                </span>
                <span className="text-[#8A5A19]">{discardedNotice}</span>
              </>
            )}
          </div>

          {registerShift && (
            <div className="text-[10.5px] text-[#6E6E73] leading-snug">{registerShift}</div>
          )}

          {hasAvailableSemantics && semantics?.assessment && (
            <div className="text-[11px] text-[#3A3A3C] leading-snug">
              {semantics.assessment}
              {semantics.interventionRequired && semantics.intervention
                ? ` ${semantics.intervention}`
                : ''}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pt-0.5 ml-auto">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-[#007AFF] hover:underline font-medium cursor-pointer"
          >
            {expanded ? 'Hide Original' : 'Show Original'}
          </button>
          {feedback.eventId && (
            <button type="button" onClick={() => openTranslationInfo(feedback.eventId!)}
              className="text-[#007AFF] hover:underline font-medium cursor-pointer">
              {inspectable ? 'Inspect Translation…' : 'Record unavailable…'}
            </button>
          )}
          {onUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="text-[#6E6E73] hover:text-[#1D1D1F] hover:underline cursor-pointer"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss paste details"
            className="text-[#6E6E73] hover:text-[#1D1D1F] p-0.5 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-1.5 rounded-[8px] border border-black/[0.08] bg-white px-2.5 py-2 space-y-1.5 text-[11px]">
          <div>
            <div className="text-[10px] font-medium text-[#6E6E73]">Original clipboard text</div>
            <div className="text-[#1D1D1F] whitespace-pre-wrap select-text">
              {feedback.pastedSpanText ?? feedback.originalPastedText}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium text-[#6E6E73]">Inserted equivalent</div>
            <div className="text-[#1D1D1F] whitespace-pre-wrap select-text">
              {feedback.translatedPastedText}
            </div>
          </div>
          {hasAvailableSemantics && (
            <div className="pt-1 border-t border-black/[0.06] flex flex-wrap gap-x-4 gap-y-0.5 text-[10.5px] text-[#6E6E73]">
              <span>Contextual compatibility: {compatibilityLabel}</span>
              <span>Semantic fidelity: {relationshipLabel}</span>
              {semantics?.contextualRequirement && (
                <span>Requirement: {semantics.contextualRequirement}</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
