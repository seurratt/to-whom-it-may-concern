import type { SessionTranslationEvent, SystemDiscardedMeaningRecord } from '../types/os';
import type { DeletedTrace } from './SessionContext';

export type TrashItem =
  | { id: string; kind: 'system'; timestamp: number; meaning: SystemDiscardedMeaningRecord; event?: SessionTranslationEvent }
  | { id: string; kind: 'participant'; timestamp: number; trace: DeletedTrace };

/** A view of the existing session ledger; no independent disposal store. */
export function buildTrashItems(
  meanings: SystemDiscardedMeaningRecord[],
  completedOperations: SessionTranslationEvent[],
  deletedTraces: DeletedTrace[],
): TrashItem[] {
  const byId = new Map(completedOperations.map((event) => [event.id, event]));
  return [
    ...meanings.filter((meaning) => meaning.disposalState === 'active').map((meaning): TrashItem => ({
      id: meaning.id, kind: 'system', timestamp: meaning.timestamp, meaning,
      event: byId.get(meaning.parentEventId),
    })),
    ...deletedTraces.map((trace): TrashItem => ({id: trace.id, kind: 'participant', timestamp: trace.timestamp, trace})),
  ].sort((a, b) => b.timestamp - a.timestamp);
}

export function retainVisibleDeletedTraces(traces: DeletedTrace[], emptiedIds: readonly string[]) {
  const hidden = new Set(emptiedIds);
  return traces.filter((trace) => !hidden.has(trace.id));
}

export function mergeEmptiedTrashIds(previous: string[], ids: string[]) {
  return Array.from(new Set([...previous, ...ids]));
}

export function trashPutBackNotice(item: TrashItem) {
  return item.kind === 'system'
    ? {title: 'Unable to restore original expression.', body: 'The conditions under which this expression was discarded have not changed. Restoring this item would require contextual conversion.'}
    : {title: 'Original location unavailable.', body: 'This item is a saved fragment of participant-deleted text. Its original insertion location is not retained. You can copy the text from Get Info; existing editor undo remains available where supported.'};
}
