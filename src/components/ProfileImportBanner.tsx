import { countSubstantiveMeanings } from '../interactions/semanticConsistency';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatSemanticFidelityLabel,
  getContextualCompatibilityLabel,
  getProfileImportCompletionLabel,
} from '../interactions/correspondence';
import type { ProfileImportRecord } from '../types/os';

export function ProfileImportPromptBanner({
  onImport,
  onDismiss,
}: {
  onImport: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="rounded-[10px] border border-black/[0.09] bg-[#F5F5F7] px-3.5 py-2.5 text-[#1D1D1F] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <div className="text-[12.5px] font-semibold text-[#1D1D1F]">
          An existing profile is available on this computer.
        </div>
        <p className="text-[11.5px] text-[#48484A] leading-snug">
          Profiles imported from another context are established as equivalents for this one.
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onDismiss}
          className="px-2.5 py-1 rounded-[6px] bg-black/[0.06] hover:bg-black/[0.1] text-[11.5px] font-medium text-[#3A3A3C] cursor-pointer"
        >
          Not Now
        </button>
        <button
          type="button"
          onClick={onImport}
          className="px-2.5 py-1 rounded-[6px] bg-[#007AFF] hover:bg-[#0066D6] text-[11.5px] font-medium text-white cursor-pointer"
        >
          Import Existing Profile
        </button>
      </div>
    </div>
  );
}

export function ProfileImportFeedbackBanner({
  record,
  onUndo,
  onDismiss,
}: {
  record: ProfileImportRecord;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const { openTranslationInfo, registerTranslationTarget, activeTranslationTarget } = useOS();
  const { events } = useSession();
  const inspectable = events.find((event) => event.id === record.eventId);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (inspectable && activeTranslationTarget?.eventId === inspectable.id) {
      registerTranslationTarget(inspectable.destinationApp, {
        eventId: inspectable.id, canShowOriginal: true, isShowingOriginal: expanded,
        onShowOriginal: () => setExpanded((value) => !value),
      });
    }
  }, [inspectable, activeTranslationTarget?.eventId, expanded, registerTranslationTarget]);

  const { semantics, semanticsStatus, unchanged } = record;
  const completionLabel = getProfileImportCompletionLabel(semantics, semanticsStatus, unchanged);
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
      }} className="rounded-[9px] border border-black/[0.08] bg-[#F6F6F8] px-3 py-2 text-[11px] text-[#48484A] space-y-1">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
            <span className="font-medium text-[#1D1D1F]">{completionLabel}</span>
            <span aria-hidden="true" className="text-[#6E6E73]">
              ·
            </span>
            <span className="text-[#6E6E73]">Imported from {record.sourceLabel}</span>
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

        <div className="flex items-center gap-2.5 shrink-0 pt-0.5">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-[#007AFF] hover:underline font-medium cursor-pointer"
          >
            {expanded ? 'Hide Original' : 'Show Original'}
          </button>
          {record.eventId && (
            <button type="button" onClick={() => openTranslationInfo(record.eventId!)}
              className="text-[#007AFF] hover:underline font-medium cursor-pointer">
              {inspectable ? 'Inspect Translation…' : 'Record unavailable…'}
            </button>
          )}
          <button
            type="button"
            onClick={onUndo}
            className="text-[#6E6E73] hover:text-[#1D1D1F] hover:underline cursor-pointer"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss import details"
            className="text-[#6E6E73] hover:text-[#1D1D1F] p-0.5 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-1.5 rounded-[8px] border border-black/[0.08] bg-white px-2.5 py-2 space-y-1.5 text-[11px]">
          <div>
            <div className="text-[10px] font-medium text-[#6E6E73]">
              Original profile ({record.sourceLabel})
            </div>
            <div className="text-[#1D1D1F] whitespace-pre-wrap select-text">
              {record.sourceDescription}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium text-[#6E6E73]">
              Reconstructed description
            </div>
            <div className="text-[#1D1D1F] whitespace-pre-wrap select-text">
              {record.resultingDescription}
            </div>
          </div>
          {hasAvailableSemantics && (
            <div className="pt-1 border-t border-black/[0.06] flex flex-wrap gap-x-4 gap-y-0.5 text-[10.5px] text-[#6E6E73]">
              <span>Contextual compatibility: {compatibilityLabel}</span>
              <span>Semantic fidelity: {relationshipLabel}</span>
              {semantics?.contextualRequirement && (
                <span>Requirement: {semantics.contextualRequirement}</span>
              )}
              {semantics && semantics.discardedMeanings.length > 0 && (
                <span>
                  Discarded: {semantics.discardedMeanings.map((d) => d.description).join('; ')}
                </span>
              )}
              {semantics && semantics.introducedMeanings.length > 0 && (
                <span>
                  Introduced: {semantics.introducedMeanings.map((i) => i.description).join('; ')}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
