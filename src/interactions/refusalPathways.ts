/**
 * Discoverability of refusal.
 *
 * Refusal already exists: Translation Settings → Translation Services switch
 * (and Translate → ✓ Translation Enabled) → the existing "Disable Translation?"
 * confirmation → simulated shutdown → guest reset. This module decides only
 * WHEN a restrained pathway toward Translation Settings is offered. It never
 * disables translation, never starts shutdown, never discloses that disabling
 * terminates the session (only the existing confirmation does), and makes no
 * model calls: eligibility is derived from existing semantic metadata, the
 * participant's own source text and in-session interaction signals.
 *
 * Pathways:
 *  - inline, participant-initiated (shown only where the participant is
 *    already looking): the Show Original panel after significant loss, the
 *    Trash restore refusal, and Translation Info's requested/required row;
 *  - one proactive system notice, eligible only after explicit resistance,
 *    at most once per guest session, suppressed once the participant has
 *    found Translation Settings or a resource notice has already led there.
 */
import { useSyncExternalStore } from 'react';
import type { SessionTranslationEvent, TranslationSemantics } from '../types/os';
import { countSubstantiveMeanings } from './semanticConsistency';

export const MANAGE_SERVICES_LABEL = 'Manage Translation Services…';
export const SETTINGS_LABEL = 'Translation Settings…';

/** Dispatched by inline pathways; ExhibitionSystem records it. */
export const QUESTIONING_EVENT = 'twimc-questioning';
export type QuestioningSignal = 'restore-refused' | 'loss-reviewed' | 'requirement-reviewed' | 'settings-visited';

export const RESISTANCE_NOTICE = {
  id: 'resistance',
  title: 'Translation Services',
  body: 'Translation Services remain active. Expressions continue to be established for each context.',
  action: SETTINGS_LABEL,
} as const;

/**
 * Significant semantic loss: substantive meaning was discarded AND the
 * crossing was a substitution / unresolved, flagged significant, or lost more
 * than one substantive meaning. Register markers alone never qualify.
 */
export function hasSignificantLoss(semantics: TranslationSemantics | null | undefined): boolean {
  if (!semantics) return false;
  const lost = countSubstantiveMeanings(semantics.discardedMeanings ?? []);
  if (lost === 0) return false;
  if (semantics.semanticRelationship === 'substitution' || semantics.semanticRelationship === 'unresolved') return true;
  if (semantics.interventionSeverity === 'significant') return true;
  return lost >= 2;
}

/**
 * Explicit resistance to mediation, addressed to the system rather than the
 * recipient. Deliberately narrow: ordinary distress or disagreement with a
 * recipient is not resistance to translation.
 */
const RESISTANCE_PATTERNS: RegExp[] = [
  /\bstop (?:changing|translating|rewriting|editing|altering|correcting)\b/i,
  /\b(?:don['’]?t|do not|quit) (?:change|translate|rewrite|edit|alter|correct|soften)\b/i,
  /\bleave (?:it|this|that|my (?:words|message|text|messages)) (?:alone|unchanged|as is|as it is)\b/i,
  /\b(?:that['’]?s|this is|that is|thats) not what i (?:said|wrote|meant|typed)\b/i,
  /\bi (?:didn['’]?t|did not|never) (?:say|write|type|mean) (?:that|this)\b/i,
  /\b(?:send|say) (?:it |this )?(?:exactly )?(?:what|as) i (?:said|wrote|typed)\b/i,
  /\bwhy (?:did|does|do|are|is) (?:you|it|this|the system|the computer)(?: keep)? (?:chang|rewrit|translat|edit|alter)\w*/i,
  /\b(?:turn|switch|shut) (?:off )?(?:the )?(?:translation|translations|translator|this thing)(?: off)?\b/i,
  /\b(?:in|use) my own words\b/i,
  /\b(?:don['’]?t|do not) want (?:this|my|the) (?:message|messages|text|texts|words?) (?:to be )?(?:softened|changed|translated|rewritten|edited|altered|filtered)\b/i,
  /\bi (?:do not|don['’]?t) consent\b/i,
  /\b(?:is|are|keeps?|keep) (?:rewriting|changing|editing|altering|translating) my (?:texts?|messages?|words)\b/i,
];

export function detectResistance(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  return RESISTANCE_PATTERNS.some((re) => re.test(t));
}

/**
 * The participant's own words of resistance: the sentence of the source text
 * that carries the first matched pattern, shortened for a notice. Null when
 * resistance was recognised only in the provider's assessment.
 */
export function resistanceExcerpt(text: string, max = 64): string | null {
  const t = text.trim();
  for (const re of RESISTANCE_PATTERNS) {
    const m = re.exec(t);
    if (!m) continue;
    const start = Math.max(t.lastIndexOf('.', m.index), t.lastIndexOf('!', m.index), t.lastIndexOf('?', m.index), t.lastIndexOf('\n', m.index)) + 1;
    const endMatch = /[.!?\n]/.exec(t.slice(m.index + m[0].length));
    const end = endMatch ? m.index + m[0].length + endMatch.index : t.length;
    const sentence = t.slice(start, end).replace(/\s+/g, ' ').trim();
    return sentence.length <= max ? sentence : `${sentence.slice(0, max - 1).trimEnd()}…`;
  }
  return null;
}

/**
 * The resistance notice names what it is responding to: the recipient of the
 * most recent resisted expression and, when the participant's own words carry
 * the objection, those words. Institutional voice; nothing about consequences.
 */
export function resistanceNoticeBody(
  operations: Array<Pick<SessionTranslationEvent, 'sourceText' | 'semantics' | 'initiatingOperation' | 'recipientName'>>,
): string {
  const resisted = [...operations].reverse().find(isResistanceEvent);
  if (!resisted) return RESISTANCE_NOTICE.body;
  const where = resisted.recipientName ? `your message to ${resisted.recipientName}` : 'your last expression';
  const words = resistanceExcerpt(resisted.sourceText);
  const noted = words ? `Objection noted in ${where}: “${words}”.` : `Objection noted in ${where}.`;
  return `${noted} ${RESISTANCE_NOTICE.body}`;
}

/** A completed operation expressed resistance (participant text or the provider's own assessment). */
export function isResistanceEvent(event: Pick<SessionTranslationEvent, 'sourceText' | 'semantics' | 'initiatingOperation'>): boolean {
  if (event.initiatingOperation === 'profile-import') return false;
  if (detectResistance(event.sourceText)) return true;
  return /resistance to mediation/i.test(event.semantics?.assessment ?? '');
}

export interface RefusalNoticeInput {
  operations: Array<Pick<SessionTranslationEvent, 'sourceText' | 'semantics' | 'initiatingOperation'>>;
  signals: ReadonlySet<QuestioningSignal>;
  sentNoticeIds: ReadonlySet<string>;
}

/**
 * The proactive notice is eligible only after explicit resistance, once per
 * session, and never when the participant has already reached Translation
 * Settings or the capacity notice has already offered the same pathway.
 */
export function isResistanceNoticeEligible(input: RefusalNoticeInput): boolean {
  if (input.sentNoticeIds.has(RESISTANCE_NOTICE.id) || input.sentNoticeIds.has('capacity')) return false;
  if (input.signals.has('settings-visited')) return false;
  return input.operations.some(isResistanceEvent);
}

/**
 * Inline "Manage Translation Services…" in the Show Original panel: only for
 * the participant's own expressions (not authored records), only after
 * significant loss, and it recedes once Translation Settings has been found.
 */
export function showsManageServicesAction(params: {
  semantics: TranslationSemantics | null | undefined;
  recordedBeforeSession?: boolean;
  settingsVisited: boolean;
}): boolean {
  if (params.recordedBeforeSession || params.settingsVisited) return false;
  return hasSignificantLoss(params.semantics);
}

/* Per-session ledger of questioning signals (resets with a new guest sessionId). */
const ledger = new Map<string, Set<QuestioningSignal>>();
const listeners = new Set<() => void>();

export function recordQuestioningSignal(sessionId: string, signal: QuestioningSignal) {
  if (!sessionId) return;
  const previous = ledger.get(sessionId);
  if (previous?.has(signal)) return;
  ledger.set(sessionId, new Set([...(previous ?? []), signal]));
  listeners.forEach((l) => l());
}

const EMPTY: ReadonlySet<QuestioningSignal> = new Set();
export function questioningSignals(sessionId: string): ReadonlySet<QuestioningSignal> {
  return ledger.get(sessionId) ?? EMPTY;
}

export function subscribeQuestioning(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function resetRefusalLedger() {
  ledger.clear();
  listeners.forEach((l) => l());
}

/** React binding: re-renders when a questioning signal is recorded. */
export function useQuestioningSignals(sessionId: string): ReadonlySet<QuestioningSignal> {
  return useSyncExternalStore(subscribeQuestioning, () => questioningSignals(sessionId), () => questioningSignals(sessionId));
}
