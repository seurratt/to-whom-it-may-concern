/**
 * Contrasting contextual encounters.
 *
 * After the participant's first completed translation, one incoming
 * communication from a contrasting relational context becomes eligible, so
 * that a short visit can discover that what is preserved, replaced or
 * permitted depends on the destination. Each encounter is an existing,
 * authored correspondence (no new copy, no tutorial, no model call). The
 * notification system still decides timing: cooldowns, composition, dialogs,
 * inspection and idleness all continue to defer delivery.
 */
import type { AppId, SessionTranslationEvent } from '../types/os';
import { deriveContextualLanguage } from './contextualLanguage';

export type EncounterContext = 'FAM' | 'PLT' | 'ROM' | 'ACD';

export interface ContrastEncounter {
  /** Notice id, shared with any earlier notice for the same correspondence so it is never repeated. */
  id: 'mom' | 'claire' | 'maya' | 'mail';
  context: EncounterContext;
  title: string;
  body: string;
  action: string;
  app: AppId;
  openEvent: string;
  openDetail: string;
}

export const CONTRAST_ENCOUNTERS: Record<EncounterContext, ContrastEncounter> = {
  FAM: { id: 'mom', context: 'FAM', title: 'Mom', body: '“Are you sleeping enough this week?”', action: 'Reply in Messages…', app: 'messages', openEvent: 'twimc-open-thread', openDetail: 'mom' },
  PLT: { id: 'claire', context: 'PLT', title: 'Claire', body: '“how are you feeling today fr”', action: 'Reply in Messages…', app: 'messages', openEvent: 'twimc-open-thread', openDetail: 'best-friend' },
  ROM: { id: 'maya', context: 'ROM', title: 'Maya · Felt', body: '“anyway how is your week looking”', action: 'Reply in Felt…', app: 'dating', openEvent: 'twimc-open-match', openDetail: 'maya' },
  ACD: { id: 'mail', context: 'ACD', title: 'Prof. Henrik Lindholm', body: '“Could you please re-export all twelve sheets at 300 DPI with revised section markers before tomorrow morning’s 9:00 AM review?”', action: 'Reply in Mail…', app: 'mail', openEvent: 'twimc-open-mail', openDetail: 'mail-1' },
};

/**
 * Most contrasting destinations first. The familial language replaces; the
 * platonic language mostly preserves and intensifies; the romantic language
 * withholds; the academic language defers.
 */
export const CONTRAST_ORDER: Record<string, EncounterContext[]> = {
  FAM: ['PLT', 'ROM', 'ACD'],
  PLT: ['FAM', 'ROM', 'ACD'],
  ACQ: ['PLT', 'FAM', 'ROM'],
  ROM: ['FAM', 'PLT', 'ACD'],
  ACD: ['PLT', 'FAM', 'ROM'],
  PRO: ['PLT', 'FAM', 'ROM'],
};

export const CONTRAST_CONFIG = {
  /** After a crossing, leave time for the recipient's reply (REPLY_DELAY_MS) to arrive first. */
  afterOperationMs: 6000,
  /** At most this many contrast encounters per guest session. */
  maxPerSession: 2,
  /** Once this many contexts have been translated into, contrast has been found. */
  exploredContextsLimit: 3,
  weight: 40,
} as const;

type Operation = Pick<SessionTranslationEvent, 'destinationApp' | 'destinationRecipientId' | 'recipientName' | 'timestamp'>;

export function operationContext(op: Operation): string {
  return deriveContextualLanguage({ appId: op.destinationApp, recipientId: op.destinationRecipientId, recipientName: op.recipientName }).code;
}

/**
 * The contrasting encounter now eligible, or null. Eligible only after a
 * completed translation, once its reply has had time to arrive, toward a
 * context the participant has not yet translated into, and never repeating a
 * correspondence already offered.
 */
export function selectContrastEncounter(params: {
  operations: Operation[];
  sentNoticeIds: ReadonlySet<string>;
  contrastSent: number;
  now: number;
}): ContrastEncounter | null {
  const { operations, sentNoticeIds, contrastSent, now } = params;
  if (!operations.length || contrastSent >= CONTRAST_CONFIG.maxPerSession) return null;
  const latest = operations.reduce((a, b) => (b.timestamp > a.timestamp ? b : a));
  if (now - latest.timestamp < CONTRAST_CONFIG.afterOperationMs) return null;
  const explored = new Set(operations.map(operationContext));
  if (explored.size >= CONTRAST_CONFIG.exploredContextsLimit) return null;
  const order = CONTRAST_ORDER[operationContext(latest)];
  if (!order) return null;
  for (const context of order) {
    const encounter = CONTRAST_ENCOUNTERS[context];
    if (explored.has(context) || sentNoticeIds.has(encounter.id)) continue;
    return encounter;
  }
  return null;
}
