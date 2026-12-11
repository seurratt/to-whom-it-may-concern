import { isSubstantiveMeaning } from '../interactions/semanticConsistency';
import type {
  AppId,
  EmotionalLaborFactor,
  InterventionSeverity,
  SessionTranslationEvent,
  SystemDiscardedMeaningRecord,
  TranslationRequestCounters,
  TranslationResourceMetadata,
  TranslationSemantics,
} from '../types/os';
import type { DeletedTrace } from './SessionContext';

export const EMOTIONAL_LABOR_CONFIG = {
  initialCapacity: 100,
  minCapacity: 0,
  maxCapacity: 100,
  maxCostPerOperation: 28,
  /**
   * Exhibition pacing: scales every operation's cost so that a visitor of about
   * five minutes reaches low capacity late in the visit rather than after a
   * handful of messages.
   */
  depletionRate: 0.55,
  severityBaseCost: {
    none: 0,
    minor: 3,
    moderate: 8,
    significant: 14,
  } as Record<InterventionSeverity, number>,
  discardedMeaningUnitCost: 2,
  maxDiscardedMeaningCost: 6,
  introducedMeaningUnitCost: 2,
  maxIntroducedMeaningCost: 6,
  factorCosts: {
    register_adjustment: 1,
    suppression_of_intent: 3,
    suppression_of_emotion: 3,
    suppression_of_disagreement: 3,
    manufactured_enthusiasm: 3,
    manufactured_reassurance: 3,
    manufactured_confidence: 2,
    contextual_obligation: 2,
    identity_reconstruction: 4,
    semantic_substitution: 4,
  } as Record<EmotionalLaborFactor, number>,
  maxFactorCostPerOperation: 8,
} as const;

export const RESOURCE_ACCOUNTING_CONFIG = {
  baseEventOverheadBytes: 380,
  bytesPerDiscardedMeaning: 180,
  bytesPerProvenanceLink: 96,
  bytesPerContextMemoryWeight: 512,
  bytesPerDeletedTraceOverhead: 120,
} as const;

export function calculateOperationEmotionalLabor(params: {
  semantics: TranslationSemantics | null;
  semanticsStatus: SessionTranslationEvent['semanticsStatus'];
  unchanged: boolean;
  countsAsCompletedOperation: boolean;
  /** Resource conditions at the moment of translation (see resourcePressure); 1 when absent. */
  multiplier?: number;
}): number {
  const { semantics, semanticsStatus, unchanged, countsAsCompletedOperation } = params;
  const multiplier = params.multiplier ?? 1;

  if (!countsAsCompletedOperation) return 0;
  if (unchanged) return 0;
  if (!semantics || semanticsStatus !== 'available') return 0;
  if (!semantics.interventionRequired && semantics.interventionSeverity === 'none') return 0;

  const base = EMOTIONAL_LABOR_CONFIG.severityBaseCost[semantics.interventionSeverity] ?? 0;
  const discardedCost = Math.min(
    EMOTIONAL_LABOR_CONFIG.maxDiscardedMeaningCost,
    semantics.discardedMeanings.length * EMOTIONAL_LABOR_CONFIG.discardedMeaningUnitCost,
  );
  const introducedCost = Math.min(
    EMOTIONAL_LABOR_CONFIG.maxIntroducedMeaningCost,
    semantics.introducedMeanings.length * EMOTIONAL_LABOR_CONFIG.introducedMeaningUnitCost,
  );

  const uniqueFactors = Array.from(new Set(semantics.emotionalLaborFactors));
  let factorCost = 0;
  for (const factor of uniqueFactors) {
    factorCost += EMOTIONAL_LABOR_CONFIG.factorCosts[factor] ?? 0;
  }
  factorCost = Math.min(EMOTIONAL_LABOR_CONFIG.maxFactorCostPerOperation, factorCost);

  const raw = Math.min(
    EMOTIONAL_LABOR_CONFIG.maxCostPerOperation,
    base + discardedCost + introducedCost + factorCost,
  );
  if (raw <= 0) return 0;
  return Math.max(1, Math.round(raw * EMOTIONAL_LABOR_CONFIG.depletionRate * multiplier));
}

export function estimateEventResourceMetadata(params: {
  sourceText: string;
  translatedText: string;
  semantics: TranslationSemantics | null;
  hasProvenanceLink: boolean;
}): TranslationResourceMetadata {
  const discardedCount = params.semantics?.discardedMeanings.length ?? 0;
  const introducedCount = params.semantics?.introducedMeanings.length ?? 0;
  const unresolvedCount = params.semantics?.unresolvedMeanings.length ?? 0;
  const estimatedRecordBytes =
    RESOURCE_ACCOUNTING_CONFIG.baseEventOverheadBytes +
    params.sourceText.length * 2 +
    params.translatedText.length * 2 +
    discardedCount * RESOURCE_ACCOUNTING_CONFIG.bytesPerDiscardedMeaning +
    (params.hasProvenanceLink ? RESOURCE_ACCOUNTING_CONFIG.bytesPerProvenanceLink : 0);

  return {
    sourceCharCount: params.sourceText.length,
    translatedCharCount: params.translatedText.length,
    discardedCount,
    introducedCount,
    unresolvedCount,
    estimatedRecordBytes,
  };
}

/**
 * Resolves deduplicated completed operations by operationId.
 * When an intermediate sentence translation (e.g. phrase) shares an operationId with a subsequent
 * send of the same already-mediated expression, only one completed operation is counted and
 * any substantive semantic transformation from the cycle is preserved rather than zeroed out or double-counted.
 */
export function resolveCompletedOperations(
  events: SessionTranslationEvent[],
): SessionTranslationEvent[] {
  const eventsByOpId = new Map<string, SessionTranslationEvent[]>();
  const completedNoOpId: SessionTranslationEvent[] = [];

  for (const evt of events) {
    if (!evt.operationId) {
      if (evt.countsAsCompletedOperation) {
        completedNoOpId.push(evt);
      }
      continue;
    }
    const list = eventsByOpId.get(evt.operationId);
    if (list) {
      list.push(evt);
    } else {
      eventsByOpId.set(evt.operationId, [evt]);
    }
  }

  const resolved: SessionTranslationEvent[] = [...completedNoOpId];

  for (const group of eventsByOpId.values()) {
    const completedEvents = group.filter((e) => e.countsAsCompletedOperation);
    if (completedEvents.length === 0) continue;

    // Pick the completed event with the highest substantive labor cost, breaking ties by latest timestamp
    let chosen = completedEvents[completedEvents.length - 1];
    for (const candidate of completedEvents) {
      if (candidate.emotionalLaborCost > chosen.emotionalLaborCost) {
        chosen = candidate;
      }
    }

    // If the completed event (e.g. Send after sentence auto-translation) reported unchanged/0 cost,
    // promote the most substantive intermediate transformation in the same operationId cycle once.
    if ((chosen.unchanged || chosen.emotionalLaborCost === 0) && group.length > completedEvents.length) {
      const substantiveIntermediate = group
        .filter((e) => !e.countsAsCompletedOperation && !e.unchanged && e.semanticsStatus === 'available')
        .sort((a, b) => b.timestamp - a.timestamp)[0];

      if (substantiveIntermediate) {
        const promotedCost = calculateOperationEmotionalLabor({
          semantics: substantiveIntermediate.semantics,
          semanticsStatus: substantiveIntermediate.semanticsStatus,
          unchanged: false,
          countsAsCompletedOperation: true,
          multiplier: substantiveIntermediate.resourceConditions?.multiplier,
        });
        chosen = {
          ...chosen,
          sourceText: substantiveIntermediate.sourceText,
          sourceRegister: substantiveIntermediate.sourceRegister,
          sourceContextKind: substantiveIntermediate.sourceContextKind,
          semantics: substantiveIntermediate.semantics,
          semanticsStatus: substantiveIntermediate.semanticsStatus,
          unchanged: false,
          emotionalLaborCost: promotedCost,
          resourceConditions: substantiveIntermediate.resourceConditions,
          parentEventId: chosen.parentEventId ?? substantiveIntermediate.id,
        };
      }
    }

    resolved.push(chosen);
  }

  return resolved.sort((a, b) => a.timestamp - b.timestamp);
}

export function deriveSystemDiscardedMeanings(
  events: SessionTranslationEvent[],
  emptiedDiscardedIds: ReadonlySet<string> | string[],
): SystemDiscardedMeaningRecord[] {
  const emptiedSet =
    emptiedDiscardedIds instanceof Set ? emptiedDiscardedIds : new Set(emptiedDiscardedIds);
  const completedOps = resolveCompletedOperations(events);
  const records: SystemDiscardedMeaningRecord[] = [];

  for (const evt of completedOps) {
    if (evt.unchanged || evt.semanticsStatus !== 'available' || !evt.semantics) continue;
    const destinationContext = evt.recipientName
      ? `${evt.destinationApp}:${evt.destinationRecipientId} (${evt.recipientName})`
      : `${evt.destinationApp}:${evt.destinationRecipientId}`;

    const seenMeanings = new Set<string>();
    evt.semantics.discardedMeanings.forEach((meaning, idx) => {
      // Register markers (tone only) are recorded in Translation Info, not archived as lost meaning.
      if (!isSubstantiveMeaning(meaning)) return;
      const meaningKey = meaning.description.trim().replace(/\s+/g, ' ').toLowerCase();
      if (!meaningKey || seenMeanings.has(meaningKey)) return;
      seenMeanings.add(meaningKey);
      // The representative event can change after Send; disposal identity must not.
      const id = `disc_${evt.sessionId}_${evt.operationId ?? evt.id}_${encodeURIComponent(meaningKey)}`;
      const legacyId = `disc_${evt.id}_${idx}`;
      records.push({
        id,
        parentEventId: evt.id,
        sessionId: evt.sessionId,
        description: meaning.description,
        sourceExcerpt: meaning.sourceExcerpt,
        isInterpretation: meaning.isInterpretation,
        originApp: evt.sourceApp,
        sourceContextKind: evt.sourceContextKind,
        destinationApp: evt.destinationApp,
        destinationRecipientId: evt.destinationRecipientId,
        destinationContext,
        reasonForDisposal:
          meaning.reason || evt.semantics?.contextualRequirement || 'Suppressed during contextual translation.',
        timestamp: evt.timestamp,
        disposalOrigin: 'translation_system',
        disposalState: emptiedSet.has(id) || emptiedSet.has(legacyId) ? 'emptied' : 'active',
      });
    });
  }

  return records;
}

export interface SimulatedStorageByCategory {
  translationsKb: number;
  discardedMeaningsKb: number;
  deletedTracesKb: number;
  provenanceRecordsKb: number;
  totalKb: number;
}

export interface SimulatedContextualMemory {
  storedMappingsCount: number;
  contextWeightsKb: number;
  activePolicyKeys: string[];
}

export interface SessionDerivedAccounting {
  completedOperations: SessionTranslationEvent[];
  completedOperationCount: number;
  distinctContextsExperienced: string[];
  distinctContextsCount: number;
  translationOperationsExperienced: number;
  sourceExpressionCount: number;
  translatedExpressionCount: number;
  discardedMeanings: SystemDiscardedMeaningRecord[];
  discardedMeaningCount: number;
  activeDiscardedMeaningCount: number;
  introducedMeaningCount: number;
  unresolvedMeaningCount: number;
  translationProvenanceCount: number;
  cumulativeEmotionalLabor: number;
  emotionalCapacity: number;
  energyUsageByContext: Record<string, number>;
  energyUsageByApplication: Partial<Record<AppId, number>>;
  simulatedStorageByCategory: SimulatedStorageByCategory;
  simulatedContextualMemory: SimulatedContextualMemory;
}

function roundKb(bytes: number): number {
  return Math.round((bytes / 1024) * 100) / 100;
}

export function deriveSessionAccounting(
  events: SessionTranslationEvent[],
  deletedTraces: DeletedTrace[],
  emptiedDiscardedIds: ReadonlySet<string> | string[],
  requestCounters: TranslationRequestCounters,
): SessionDerivedAccounting {
  const completedOperations = resolveCompletedOperations(events);
  const discardedMeanings = deriveSystemDiscardedMeanings(events, emptiedDiscardedIds);

  let cumulativeEmotionalLabor = 0;
  const energyUsageByContext: Record<string, number> = {};
  const energyUsageByApplication: Partial<Record<AppId, number>> = {};
  const distinctContextSet = new Set<string>();
  const policyKeySet = new Set<string>();

  let introducedMeaningCount = 0;
  let unresolvedMeaningCount = 0;
  let translationBytes = 0;
  let provenanceBytes = 0;
  let provenanceLinks = 0;

  for (const op of completedOperations) {
    const contextKey = `${op.destinationApp}:${op.destinationRecipientId}`;
    distinctContextSet.add(contextKey);
    policyKeySet.add(op.policyKey);

    cumulativeEmotionalLabor += op.emotionalLaborCost;
    energyUsageByContext[contextKey] = (energyUsageByContext[contextKey] ?? 0) + op.emotionalLaborCost;
    energyUsageByApplication[op.destinationApp] =
      (energyUsageByApplication[op.destinationApp] ?? 0) + op.emotionalLaborCost;

    if (op.semantics) {
      introducedMeaningCount += op.semantics.introducedMeanings.length;
      unresolvedMeaningCount += op.semantics.unresolvedMeanings.length;
    }

    translationBytes += op.resourceMetadata.estimatedRecordBytes;
    if (op.parentEventId || (op.sourceApp !== 'unknown' && op.sourceApp !== op.destinationApp)) {
      provenanceLinks += 1;
      provenanceBytes += RESOURCE_ACCOUNTING_CONFIG.bytesPerProvenanceLink;
    }
  }

  let nonPassthroughCount = 0;
  let translatedExpressionCount = 0;
  for (const evt of events) {
    if (evt.operationClassification !== 'passthrough') {
      nonPassthroughCount += 1;
      if (!evt.unchanged) {
        translatedExpressionCount += 1;
      }
    }
  }

  const activeDiscarded = discardedMeanings.filter((d) => d.disposalState === 'active');
  const discardedBytes = activeDiscarded.reduce(
    (sum, item) =>
      sum +
      RESOURCE_ACCOUNTING_CONFIG.bytesPerDiscardedMeaning +
      item.description.length * 2 +
      (item.sourceExcerpt?.length ?? 0) * 2,
    0,
  );
  const deletedBytes = deletedTraces.reduce(
    (sum, t) => sum + RESOURCE_ACCOUNTING_CONFIG.bytesPerDeletedTraceOverhead + t.text.length * 2,
    0,
  );

  const translationsKb = roundKb(translationBytes);
  const discardedMeaningsKb = roundKb(discardedBytes);
  const deletedTracesKb = roundKb(deletedBytes);
  const provenanceRecordsKb = roundKb(provenanceBytes);
  const totalKb =
    Math.round((translationsKb + discardedMeaningsKb + deletedTracesKb + provenanceRecordsKb) * 100) / 100;

  const emotionalCapacity = Math.max(
    EMOTIONAL_LABOR_CONFIG.minCapacity,
    Math.min(
      EMOTIONAL_LABOR_CONFIG.maxCapacity,
      EMOTIONAL_LABOR_CONFIG.initialCapacity - cumulativeEmotionalLabor,
    ),
  );

  const distinctContextsExperienced = Array.from(distinctContextSet);
  const activePolicyKeys = Array.from(policyKeySet);

  return {
    completedOperations,
    completedOperationCount: completedOperations.length,
    distinctContextsExperienced,
    distinctContextsCount: distinctContextsExperienced.length,
    translationOperationsExperienced: Math.max(
      completedOperations.length,
      requestCounters.completedOperations,
    ),
    sourceExpressionCount: nonPassthroughCount,
    translatedExpressionCount,
    discardedMeanings,
    discardedMeaningCount: discardedMeanings.length,
    activeDiscardedMeaningCount: activeDiscarded.length,
    introducedMeaningCount,
    unresolvedMeaningCount,
    translationProvenanceCount: provenanceLinks,
    cumulativeEmotionalLabor,
    emotionalCapacity,
    energyUsageByContext,
    energyUsageByApplication,
    simulatedStorageByCategory: {
      translationsKb,
      discardedMeaningsKb,
      deletedTracesKb,
      provenanceRecordsKb,
      totalKb,
    },
    simulatedContextualMemory: {
      storedMappingsCount: completedOperations.length,
      contextWeightsKb: roundKb(
        activePolicyKeys.length * RESOURCE_ACCOUNTING_CONFIG.bytesPerContextMemoryWeight,
      ),
      activePolicyKeys,
    },
  };
}
