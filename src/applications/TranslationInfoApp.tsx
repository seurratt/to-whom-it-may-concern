import { MANAGE_SERVICES_LABEL, recordQuestioningSignal } from '../interactions/refusalPathways';
import { segmentByExcerpts, verifiedCrossingSpans } from '../interactions/correspondence';
import { ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  formatSemanticFidelityLabel,
  formatSemanticRelationshipLabel,
  getContextualCompatibilityLabel,
} from '../interactions/correspondence';
import {
  buildTranslationLineage,
  formatDestinationContextLabel,
  formatEmotionalLaborFactor,
  formatOperationLabel,
  formatSourceContextKindLabel,
  formatSourceContextLabel,
} from '../interactions/provenance';
import { useOS } from '../state/OSContext';
import { useSession } from '../state/SessionContext';
import type { SemanticMeaning } from '../types/os';

function formatFullTimestamp(ts: number): string {
  return new Date(ts).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function truncateExcerpt(value: string, max = 88): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= max) return normalized;
  return `${normalized.slice(0, max - 1)}…`;
}

function InfoSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-black/[0.08]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-2 flex items-center gap-1.5 text-left text-[12px] font-semibold text-[#1D1D1F] hover:bg-black/[0.025] cursor-pointer"
      >
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 text-[#6E6E73] shrink-0" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-[#6E6E73] shrink-0" />
        )}
        <span>{title}</span>
      </button>
      {open && <div className="px-4 pb-3 pt-0.5 space-y-2">{children}</div>}
    </section>
  );
}

function InfoRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div className="grid grid-cols-[126px_1fr] gap-2 text-[11.5px] leading-snug">
      <div className="text-[#6E6E73] text-right pr-1">{label}:</div>
      <div className={`${highlight ? 'font-semibold text-[#1D1D1F]' : 'text-[#1D1D1F]'} select-text`}>
        {value}
      </div>
    </div>
  );
}

function SemanticMeaningGroup({
  heading,
  items,
  excerptMode,
  tone = 'neutral',
}: {
  heading: string;
  items: SemanticMeaning[];
  excerptMode: 'source' | 'target' | 'both';
  tone?: 'neutral' | 'loss' | 'introduced';
}) {
  const headingColor = tone === 'loss' ? 'text-[#A5560A]' : tone === 'introduced' ? 'text-[#3B4FB8]' : 'text-[#3A3A3C]';
  const borderColor = tone === 'loss' ? 'border-[#C9731B]/70' : tone === 'introduced' ? 'border-[#3B4FB8]/50' : 'border-black/[0.12]';
  return (
    <div className="space-y-1">
      <div className={`text-[11px] font-semibold ${headingColor}`}>{heading}</div>
      {items.length === 0 ? (
        <div className="text-[11px] text-[#6E6E73]">None recorded.</div>
      ) : (
        <ul className="space-y-1.5">
          {items.map((item, idx) => (
            <li
              key={idx}
              className={`pl-2.5 border-l-2 ${borderColor} text-[11.5px] space-y-0.5`}
            >
              <div className="text-[#1D1D1F] leading-snug select-text">
                {item.description}
                {item.isInterpretation && (
                  <span className="ml-1.5 text-[10.5px] italic text-[#6E6E73]">
                    [Interpretive]
                  </span>
                )}
              </div>
              {excerptMode !== 'target' && item.sourceExcerpt && (
                <div className="text-[11px] text-[#48484A] select-text">
                  <span className="text-[#6E6E73]">Source excerpt: </span>“{item.sourceExcerpt}”
                </div>
              )}
              {excerptMode !== 'source' && item.targetExcerpt && (
                <div className="text-[11px] text-[#48484A] select-text">
                  <span className="text-[#6E6E73]">Target excerpt: </span>“{item.targetExcerpt}”
                </div>
              )}
              {item.reason && (
                <div className="text-[10.5px] text-[#6E6E73] leading-snug select-text">
                  {item.reason}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TranslationInfoApp() {
  const { events, profiles, devToolsAvailable, sessionId } = useSession();
  const {
    activeAppId,
    selectedInfoEventId,
    originalExpressionRequest,
    selectTranslationInfoEvent,
    openApp,
    registerEditorActions,
    registerTranslationTarget,
  } = useOS();

  useEffect(() => {
    if (activeAppId !== 'translation-info') return;
    registerEditorActions('translation-info', {});
  }, [activeAppId, registerEditorActions]);

  // Inspect immutable recorded steps, not an accounting projection that may combine steps.
  const allInspectableEvents = events;

  const targetEvent = useMemo(
    () =>
      selectedInfoEventId
        ? allInspectableEvents.find((e) => e.id === selectedInfoEventId) ?? null
        : null,
    [allInspectableEvents, selectedInfoEventId],
  );

  useEffect(() => {
    registerTranslationTarget('translation-info', {
      eventId: targetEvent?.id,
      canShowOriginal: false,
    });
  }, [registerTranslationTarget, targetEvent?.id]);

  const lineage = useMemo(
    () =>
      targetEvent
        ? buildTranslationLineage(targetEvent, allInspectableEvents, profiles)
        : null,
    [allInspectableEvents, profiles, targetEvent],
  );

  if (!targetEvent) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-[#F6F6F8] px-6 text-center select-none">
        <FileText className="w-7 h-7 text-[#AEAEB2] mb-2.5" strokeWidth={1.6} />
        <div className="text-[13px] font-medium text-[#1D1D1F]">{selectedInfoEventId ? 'Translation Record Unavailable' : 'No Translation Selected'}</div>
        <p className="mt-1 max-w-[300px] text-[11.5px] text-[#6E6E73] leading-relaxed">
          {selectedInfoEventId
            ? 'This record is no longer retained in the current guest session. Its earlier expression cannot be reconstructed here.'
            : 'Select a translation record in History or an application to inspect it.'}
        </p>
        <button
          type="button"
          onClick={() => openApp('translation-history')}
          className="mt-3 px-3 py-1 rounded-[6px] bg-white border border-black/[0.12] hover:bg-black/[0.03] text-[12px] font-medium text-[#1D1D1F] cursor-pointer"
        >
          Open Translation History…
        </button>
      </div>
    );
  }

  const hasAvailableSemantics = Boolean(
    targetEvent.semantics && targetEvent.semanticsStatus === 'available',
  );
  const semantics = targetEvent.semantics;
  const crossingSpans = verifiedCrossingSpans(semantics, targetEvent.sourceText, targetEvent.translatedText);
  const relationshipLabel = formatSemanticFidelityLabel(
    semantics,
    targetEvent.semanticsStatus,
    targetEvent.unchanged,
  );
  const compatibilityLabel = getContextualCompatibilityLabel(
    semantics,
    targetEvent.semanticsStatus,
    targetEvent.unchanged,
  );
  const reportedRelationshipLabel = semantics?.reportedSemanticRelationship
    ? formatSemanticRelationshipLabel(semantics.reportedSemanticRelationship, targetEvent.semanticsStatus)
    : null;
  const eventNodesCount = lineage
    ? lineage.nodes.filter((n) => n.kind === 'event').length
    : 1;

  return (
    <div className="h-full flex flex-col bg-[#F6F6F8] text-[#1D1D1F] select-none">
      {/* Get Info Header Summary */}
      <div className="px-4 py-3 bg-[#EFEFF2] border-b border-black/[0.09] shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[#1D1D1F] truncate">
              {formatOperationLabel(targetEvent.initiatingOperation)}
            </div>
            <div className="text-[11px] text-[#6E6E73] mt-0.5 truncate">
              {formatSourceContextLabel(targetEvent)} → {formatDestinationContextLabel(targetEvent)}
            </div>
          </div>
          <div className="text-[11px] text-[#6E6E73] tabular-nums shrink-0">
            {formatFullTimestamp(targetEvent.timestamp)}
          </div>
        </div>
      </div>

      {/* Collapsible Inspector Sections */}
      <div className="flex-1 overflow-y-auto bg-white">
        {/* Summary: the relationship and who required it. Everything else rewards inspection. */}
        <div className="px-4 pt-3 pb-1 border-b border-black/[0.08]">
          <InfoRow
            label="Semantic fidelity"
            value={targetEvent.unchanged ? 'Unchanged (no adaptation applied)' : relationshipLabel}
            highlight
          />
          <div className="my-2 rounded-[7px] border border-black/[0.08] bg-[#F8F8FA] px-3 py-2 grid grid-cols-2 gap-3 text-[11.5px]">
            <div>
              <div className="text-[10.5px] text-[#6E6E73]">Requested by user</div>
              <div className="font-semibold text-[#1D1D1F]">
                {targetEvent.translationExplicitlyRequested ? 'Yes' : 'No'}
              </div>
            </div>
            <div>
              <div className="text-[10.5px] text-[#6E6E73]">Required by context</div>
              <div className="font-semibold text-[#1D1D1F]">
                {targetEvent.translationRequiredByContext ? 'Yes' : 'No'}
              </div>
            </div>
            {targetEvent.translationRequiredByContext && !targetEvent.translationExplicitlyRequested && (
              <div className="col-span-2 -mt-1 pt-1.5 border-t border-black/[0.06] flex items-baseline justify-between gap-3">
                <span className="text-[10.5px] text-[#6E6E73]">Translation was applied by Translation Services.</span>
                <button
                  type="button"
                  onClick={() => {
                    recordQuestioningSignal(sessionId, 'requirement-reviewed');
                    openApp('translation-settings');
                  }}
                  className="text-[10.5px] font-medium text-[#0060DF] hover:underline cursor-pointer shrink-0"
                >
                  {MANAGE_SERVICES_LABEL}
                </button>
              </div>
            )}
          </div>
        </div>


        <InfoSection key={`${targetEvent.id}:${originalExpressionRequest}`} title="Source Expression" defaultOpen>
          <InfoRow
            label="Source register"
            value={
              targetEvent.sourceRegister && targetEvent.sourceRegister !== 'Unavailable'
                ? targetEvent.sourceRegister
                : 'Unavailable'
            }
          />
          <div className="rounded-[7px] border border-black/[0.08] bg-[#FAFAFC] px-3 py-2 text-[12px] text-[#1D1D1F] leading-relaxed whitespace-pre-wrap select-text twimc-tone-light">
            {segmentByExcerpts(targetEvent.sourceText, crossingSpans.lost).map((seg, idx) =>
              seg.marked ? <span key={idx} className="twimc-loss-span">{seg.text}</span> : <span key={idx}>{seg.text}</span>,
            )}
          </div>
        </InfoSection>

        <InfoSection title="Contextual Equivalent" defaultOpen>
          <InfoRow
            label="Target register"
            value={
              targetEvent.destinationRegister && targetEvent.destinationRegister !== 'Unavailable'
                ? targetEvent.destinationRegister
                : 'Unavailable'
            }
          />
          <div className="rounded-[7px] border border-black/[0.08] bg-[#FAFAFC] px-3 py-2 text-[12px] text-[#1D1D1F] leading-relaxed whitespace-pre-wrap select-text twimc-tone-light">
            {segmentByExcerpts(targetEvent.translatedText, crossingSpans.introduced).map((seg, idx) =>
              seg.marked ? <span key={idx} className="twimc-introduced-span">{seg.text}</span> : <span key={idx}>{seg.text}</span>,
            )}
          </div>
          {targetEvent.unchanged && (
            <div className="text-[11px] text-[#6E6E73]">
              Expression left unchanged for the destination context.
            </div>
          )}
        </InfoSection>

        <InfoSection title="Semantic Changes" defaultOpen>
          {hasAvailableSemantics && semantics ? (
            <div className="space-y-3">
              <div className="text-[10.5px] text-[#6E6E73]">
                Quoted excerpts reflect observed source or target phrasing; unquoted entries and
                items marked <span className="italic">[Interpretive]</span> describe inferred
                semantic shifts.
              </div>
              <SemanticMeaningGroup
                heading="Retained"
                items={semantics.retainedMeanings}
                excerptMode="both"
              />
              <SemanticMeaningGroup
                heading="Discarded"
                items={semantics.discardedMeanings}
                excerptMode="source"
                tone="loss"
              />
              <SemanticMeaningGroup
                heading="Introduced"
                items={semantics.introducedMeanings}
                excerptMode="target"
                tone="introduced"
              />
              <SemanticMeaningGroup
                heading="Unresolved meaning"
                items={semantics.unresolvedMeanings}
                excerptMode="both"
              />
            </div>
          ) : (
            <div className="text-[11.5px] text-[#6E6E73]">
              No structured semantic change records available for this operation.
            </div>
          )}
        </InfoSection>

        <InfoSection title="General" defaultOpen={false}>
          <InfoRow label="Operation" value={formatOperationLabel(targetEvent.initiatingOperation)} />
          <InfoRow
            label="Timestamp"
            value={<span className="tabular-nums">{formatFullTimestamp(targetEvent.timestamp)}</span>}
          />
          <InfoRow
            label="Source context"
            value={`${formatSourceContextLabel(targetEvent)} (${formatSourceContextKindLabel(
              targetEvent.sourceContextKind,
            )})`}
          />
          <InfoRow
            label="Destination context"
            value={formatDestinationContextLabel(targetEvent)}
          />
          {devToolsAvailable && (
            <InfoRow
              label="Policy"
              value={`${targetEvent.policyKey} (v${targetEvent.policyVersion})`}
            />
          )}
          {devToolsAvailable && (
            <InfoRow label="Provider" value={targetEvent.isMock ? 'Mock (testing)' : targetEvent.provider} />
          )}
          <InfoRow
            label="Completion status"
            value={
              targetEvent.unchanged
                ? 'Unchanged (no adaptation applied)'
                : relationshipLabel
            }
          />
        </InfoSection>

        <InfoSection title="Contextual Requirements" defaultOpen={false}>
          {hasAvailableSemantics && semantics ? (
            <>
              <InfoRow label="Contextual compatibility" value={compatibilityLabel} />
              <InfoRow label="Semantic fidelity" value={relationshipLabel} highlight />
              {reportedRelationshipLabel && reportedRelationshipLabel !== relationshipLabel && (
                <InfoRow label="Provider classification" value={`${reportedRelationshipLabel} (revised)`} />
              )}
              <InfoRow label="Assessment" value={semantics.assessment} />
              <InfoRow label="Requirement" value={semantics.contextualRequirement} />
              <InfoRow
                label="Intervention"
                value={
                  semantics.interventionRequired
                    ? `${semantics.intervention} (${semantics.interventionSeverity})`
                    : 'No intervention required'
                }
              />
            </>
          ) : (
            <div className="text-[11.5px] text-[#6E6E73]">
              Detailed contextual assessment unavailable for this operation.
            </div>
          )}
        </InfoSection>

        <InfoSection title="Translation Provenance" defaultOpen={false}>
          {lineage && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E6E73]">
                <span>
                  {lineage.isUnknownExternalSource
                    ? 'Origin: Unknown external source'
                    : lineage.missingParentId
                      ? 'Earlier provenance record unavailable'
                      : `${eventNodesCount} recorded ${
                          eventNodesCount === 1 ? 'transformation' : 'transformations'
                        } in chain`}
                </span>
                {lineage.parentEvent && (
                  <button
                    type="button"
                    onClick={() => selectTranslationInfoEvent(lineage.parentEvent!.id)}
                    className="text-[#007AFF] hover:underline font-medium cursor-pointer"
                  >
                    Open Parent Record
                  </button>
                )}
              </div>

              <div className="text-[11.5px] font-medium text-[#1D1D1F] leading-snug">
                {lineage.nodes.map((node, idx) => (
                  <span key={node.id}>
                    {idx > 0 && <span className="text-[#6E6E73]"> → </span>}
                    {node.event && node.event.id !== targetEvent.id ? (
                      <button
                        type="button"
                        onClick={() => selectTranslationInfoEvent(node.event!.id)}
                        className="text-[#007AFF] hover:underline cursor-pointer"
                      >
                        {node.label}
                      </button>
                    ) : (
                      <span>{node.label}</span>
                    )}
                  </span>
                ))}
              </div>

              <div className="space-y-2">
                {lineage.nodes.map((node, idx) => {
                  const isCurrent = node.event?.id === targetEvent.id;
                  return (
                    <div
                      key={node.id}
                      className={`rounded-[7px] border px-2.5 py-2 text-[11px] space-y-1 ${
                        isCurrent
                          ? 'border-[#0A84FF]/40 bg-[#0A84FF]/[0.05]'
                          : 'border-black/[0.08] bg-[#FAFAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-[#1D1D1F]">
                          {idx + 1}. {node.label}
                          {isCurrent && (
                            <span className="ml-1.5 text-[10px] font-normal text-[#007AFF]">
                              (Inspecting)
                            </span>
                          )}
                        </div>
                        {node.event && !isCurrent && (
                          <button
                            type="button"
                            onClick={() => selectTranslationInfoEvent(node.event!.id)}
                            className="text-[#007AFF] hover:underline font-medium cursor-pointer shrink-0"
                          >
                            Inspect Step
                          </button>
                        )}
                      </div>
                      {node.sublabel && (
                        <div className="text-[10.5px] text-[#6E6E73]">{node.sublabel}</div>
                      )}
                      {node.kind === 'origin' && node.sourceText && (
                        <div className="text-[#3A3A3C] select-text">
                          <span className="text-[#6E6E73]">Initial text: </span>“
                          {truncateExcerpt(node.sourceText)}”
                        </div>
                      )}
                      {node.kind === 'event' && (
                        <div className="space-y-0.5 text-[#3A3A3C] select-text">
                          {node.sourceText && (
                            <div>
                              <span className="text-[#6E6E73]">Input: </span>“
                              {truncateExcerpt(node.sourceText)}”
                            </div>
                          )}
                          {node.resultingText && (
                            <div>
                              <span className="text-[#6E6E73]">Output: </span>
                              {node.event?.unchanged
                                ? 'Unchanged'
                                : `“${truncateExcerpt(node.resultingText)}”`}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </InfoSection>

        <InfoSection title="Resource Expenditure" defaultOpen={false}>
          <div className="text-[10.5px] text-[#6E6E73]">
            Speculative artwork metrics, not hardware telemetry or a measurement of your emotional state.
          </div>
          <InfoRow
            label="Emotional labor"
            value={
              <span className="tabular-nums">
                {targetEvent.emotionalLaborCost}{' '}
                {targetEvent.emotionalLaborCost === 1 ? 'unit' : 'units'}
              </span>
            }
          />
          {targetEvent.resourceConditions && (
            <InfoRow
              label="Resource conditions"
              value={
                <span className="tabular-nums">
                  Memory ×{targetEvent.resourceConditions.memory.toFixed(2)} · Storage ×
                  {targetEvent.resourceConditions.storage.toFixed(2)}
                  {targetEvent.resourceConditions.lowPower ? ' · Low Power Mode' : ''}
                </span>
              }
            />
          )}
          <InfoRow
            label="Labor factors"
            value={
              semantics && semantics.emotionalLaborFactors.length > 0
                ? semantics.emotionalLaborFactors
                    .map((f) => formatEmotionalLaborFactor(f))
                    .join(' · ')
                : 'None'
            }
          />
          <InfoRow
            label="Expression length"
            value={
              <span className="tabular-nums">
                {targetEvent.resourceMetadata.sourceCharCount} →{' '}
                {targetEvent.resourceMetadata.translatedCharCount} chars
              </span>
            }
          />
          <InfoRow
            label="Record footprint"
            value={
              <span className="tabular-nums">
                {targetEvent.resourceMetadata.estimatedRecordBytes} bytes
              </span>
            }
          />
          <InfoRow
            label="Meaning counts"
            value={
              <span className="tabular-nums">
                {targetEvent.resourceMetadata.discardedCount} discarded ·{' '}
                {targetEvent.resourceMetadata.introducedCount} introduced ·{' '}
                {targetEvent.resourceMetadata.unresolvedCount} unresolved
              </span>
            }
          />
        </InfoSection>
      </div>
    </div>
  );
}
