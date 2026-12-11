import type {
  AppId,
  SemanticMetadataStatus,
  SemanticRelationship,
  SourceContextKind,
  TranslationSemantics,
} from '../types/os';
import { countSubstantiveMeanings, isSubstantiveMeaning, resolveSemanticRelationship } from './semanticConsistency';

export type MessageDeliveryPhase = 'pending' | 'transitioning' | 'delivered' | 'failed';

export interface OutgoingTranslationRecord {
  messageId: string;
  operationId: string;
  sessionId: string;
  phase: MessageDeliveryPhase;
  originalText: string;
  translatedText?: string;
  unchanged?: boolean;
  semantics?: TranslationSemantics | null;
  semanticsStatus?: SemanticMetadataStatus;
  sourceContextKind?: SourceContextKind;
  destinationApp: AppId;
  destinationRecipientId: string;
  destinationLabel: string;
  policyKey?: string;
  eventId?: string;
  errorMessage?: string;
  /** Why delivery could not be completed: spent capacity, or the service itself. */
  failureReason?: 'capacity' | 'service';
  reprimand?: string | null;
  hasCompletedOperation: boolean;
  transitionStartedAt?: number;
  /** Authored record from before the guest session (never a guest record). */
  recordedBeforeSession?: boolean;
}

export const PENDING_STATUS_PHRASES = [
  'Interpreting source expression…',
  'Assessing contextual requirements…',
  'Establishing contextual equivalence…',
  'Finding an acceptable equivalent…',
  'Resolving differences in register…',
] as const;

/** Duration of the crossing sequence (hold → sort → settle). */
export const EXPRESSION_TRANSITION_MS = 1700;

export function getCompletionStateLabel(
  semantics: TranslationSemantics | null | undefined,
  semanticsStatus: SemanticMetadataStatus | undefined,
  unchanged: boolean | undefined,
): string {
  if (!semantics || semanticsStatus === 'unavailable' || semanticsStatus === 'malformed_fallback') {
    return 'Delivered.';
  }
  const relationship = resolveSemanticRelationship(semantics, unchanged);
  if (unchanged || (relationship === 'preserved' && !semantics.interventionRequired)) {
    return 'No intervention necessary.';
  }

  switch (relationship) {
    case 'preserved':
      return 'Delivered as expressed.';
    case 'register_shift':
      return 'Delivered with register adjustment.';
    case 'contextual_equivalence':
      return 'Contextual equivalent established.';
    case 'partial_equivalence':
      return countSubstantiveMeanings(semantics.discardedMeanings) > 0
        ? 'Delivered with acceptable loss.'
        : 'Delivered with partial equivalence.';
    case 'substitution':
      return 'Delivered by substitution.';
    case 'source_meaning_undetermined':
      return 'Delivered without established semantic equivalence.';
    case 'unresolved':
      return 'Equivalent not fully established.';
    default:
      return 'Delivered.';
  }
}

export function getProfileImportCompletionLabel(
  semantics: TranslationSemantics | null | undefined,
  semanticsStatus: SemanticMetadataStatus | undefined,
  unchanged: boolean | undefined,
): string {
  if (unchanged) {
    return 'No adaptation necessary.';
  }
  if (!semantics || semanticsStatus === 'unavailable' || semanticsStatus === 'malformed_fallback') {
    return 'Contextual identity established.';
  }
  const relationship = resolveSemanticRelationship(semantics, unchanged);
  switch (relationship) {
    case 'substitution':
      return 'Imported by substitution.';
    case 'partial_equivalence':
      return countSubstantiveMeanings(semantics.discardedMeanings) > 0
        ? 'Imported with acceptable loss.'
        : 'Imported with partial equivalence.';
    case 'source_meaning_undetermined':
      return 'Imported without established semantic equivalence.';
    case 'preserved':
      if (!semantics.interventionRequired) return 'No adaptation necessary.';
      return 'Contextual identity established.';
    default:
      return 'Contextual identity established.';
  }
}

export function formatSemanticRelationshipLabel(
  rel: SemanticRelationship | undefined,
  semanticsStatus: SemanticMetadataStatus | undefined,
): string {
  if (!rel || semanticsStatus !== 'available') return 'Unavailable';
  switch (rel) {
    case 'preserved':
      return 'Preserved';
    case 'register_shift':
      return 'Register shift';
    case 'contextual_equivalence':
      return 'Contextual equivalence';
    case 'partial_equivalence':
      return 'Partial equivalence';
    case 'substitution':
      return 'Substitution';
    case 'source_meaning_undetermined':
      return 'Source meaning undetermined';
    case 'unresolved':
      return 'Equivalent not established';
  }
}

/** Semantic fidelity: how much of the source's substantive meaning survived. */
export function formatSemanticFidelityLabel(
  semantics: TranslationSemantics | null | undefined,
  semanticsStatus: SemanticMetadataStatus | undefined,
  unchanged: boolean | undefined,
): string {
  if (!semantics) return 'Unavailable';
  return formatSemanticRelationshipLabel(
    resolveSemanticRelationship(semantics, unchanged),
    semanticsStatus,
  );
}

/**
 * Contextual compatibility: whether the expression was made permissible in the
 * destination. Independent of semantic fidelity.
 */
export function getContextualCompatibilityLabel(
  semantics: TranslationSemantics | null | undefined,
  semanticsStatus: SemanticMetadataStatus | undefined,
  unchanged: boolean | undefined,
): string {
  if (semanticsStatus === 'passthrough') return 'Unmediated';
  if (!semantics || semanticsStatus !== 'available') return 'Unavailable';
  if (unchanged) return 'Already compatible';
  return 'Established';
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface ReprimandOption {
  line: string;
  /** Every listed condition must hold for the line to be eligible. */
  when: (s: TranslationSemantics) => boolean;
}

const FORMAL_SOURCE = /(formal|professional|transactional|business|clinical|bureaucratic|corporate|stiff|distant|detached)/i;
const CASUAL_SOURCE = /(casual|informal|slang|blunt|direct|raw|colloquial|unfiltered|irritat|frustrat|angry|hostile)/i;
const EXPOSED_SOURCE = /(vulnerab|confessional|anxious|distress|exhaust|overwhelm|sad|lonely|raw|earnest|intimate)/i;

const has = (s: TranslationSemantics, ...factors: string[]) =>
  factors.some((f) => (s.emotionalLaborFactors as string[]).includes(f));

const REPRIMANDS_BY_POLICY: Record<string, ReprimandOption[]> = {
  'mail:academic-authority': [
    { line: 'Remember who you’re speaking to.', when: (s) => has(s, 'suppression_of_disagreement') || CASUAL_SOURCE.test(s.sourceRegister) },
    { line: 'Deference is part of the deliverable.', when: (s) => has(s, 'suppression_of_disagreement', 'suppression_of_intent') },
  ],
  'mail:hiring-authority': [
    { line: 'This is a prospective employer, not your group chat. Act accordingly.', when: (s) => CASUAL_SOURCE.test(s.sourceRegister) },
    { line: 'You are not on equal terms.', when: (s) => has(s, 'suppression_of_disagreement') },
  ],
  'mail:peer': [
    { line: 'Collegiality is expected.', when: (s) => CASUAL_SOURCE.test(s.sourceRegister) || has(s, 'suppression_of_emotion') },
  ],
  'mail:default': [
    { line: 'Professional conduct is expected.', when: (s) => CASUAL_SOURCE.test(s.sourceRegister) },
  ],
  'messages:mom': [
    { line: 'You’re speaking to your mother. Why the formality?', when: (s) => FORMAL_SOURCE.test(s.sourceRegister) },
    { line: 'She worries enough already.', when: (s) => has(s, 'manufactured_reassurance') && EXPOSED_SOURCE.test(s.sourceRegister) },
  ],
  'dating:default': [
    { line: 'This is a date, not a business transaction.', when: (s) => FORMAL_SOURCE.test(s.sourceRegister) },
    { line: 'Know your audience.', when: (s) => EXPOSED_SOURCE.test(s.sourceRegister) && has(s, 'suppression_of_emotion', 'suppression_of_intent') },
  ],
  'messages:acquaintance': [
    { line: 'Know your audience.', when: (s) => EXPOSED_SOURCE.test(s.sourceRegister) || FORMAL_SOURCE.test(s.sourceRegister) },
  ],
};

/** Per-session gate: no reprimand on a session's first crossing; at most one per context. */
const reprimandLedger = new Map<string, { crossings: number; issued: Set<string> }>();

export function resetReprimandLedger(sessionId?: string): void {
  if (sessionId) reprimandLedger.delete(sessionId);
  else reprimandLedger.clear();
}

/**
 * Issues a brief institutional reprimand only when one of the authored lines
 * actually fits the recorded source register or labor factors. Lines never
 * fire at random, never critique personal worth, and (when a sessionId is
 * given) never on the first crossing of a session or twice in one context.
 */
export function selectContextualReprimand(params: {
  semantics: TranslationSemantics | null | undefined;
  semanticsStatus: SemanticMetadataStatus | undefined;
  unchanged: boolean | undefined;
  policyKey: string;
  seed: string;
  sessionId?: string;
}): string | null {
  const { semantics, semanticsStatus, unchanged, policyKey, seed, sessionId } = params;
  let ledger: { crossings: number; issued: Set<string> } | undefined;
  if (sessionId) {
    ledger = reprimandLedger.get(sessionId);
    if (!ledger) {
      if (reprimandLedger.size > 20) reprimandLedger.clear();
      ledger = { crossings: 0, issued: new Set() };
      reprimandLedger.set(sessionId, ledger);
    }
    ledger.crossings += 1;
    if (ledger.crossings === 1) return null;
    if (ledger.issued.has(policyKey)) return null;
  }
  if (semanticsStatus !== 'available' || !semantics || unchanged) return null;
  if (semantics.interventionSeverity !== 'significant') return null;

  const options = (REPRIMANDS_BY_POLICY[policyKey] ?? []).filter((o) => o.when(semantics));
  if (options.length === 0) return null;
  const line = options[stableHash(seed) % options.length].line;
  ledger?.issued.add(policyKey);
  return line;
}

export type ExpressionShiftScale = 'none' | 'minor' | 'substantial';

export function computeExpressionShiftScale(
  sourceText: string,
  translatedText: string,
): ExpressionShiftScale {
  if (!translatedText || sourceText === translatedText) return 'none';
  const srcWords = new Set(
    sourceText
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 1),
  );
  const tgtWords = translatedText
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 1);
  if (srcWords.size === 0 || tgtWords.length === 0) return 'substantial';
  let shared = 0;
  for (const w of tgtWords) {
    if (srcWords.has(w)) shared += 1;
  }
  const ratio = shared / Math.max(srcWords.size, tgtWords.length);
  return ratio >= 0.45 ? 'minor' : 'substantial';
}

export function splitMinorDiffTokens(
  sourceText: string,
  translatedText: string,
): Array<{ text: string; added: boolean }> {
  const srcTokens = new Set(
    sourceText
      .toLowerCase()
      .split(/(\s+|[.,!?;:"'()]+)/)
      .filter((t) => t.trim().length > 0),
  );
  return translatedText.split(/(\s+)/).map((part) => {
    const clean = part.toLowerCase().trim();
    const added = Boolean(clean && !srcTokens.has(clean));
    return { text: part, added };
  });
}

export interface CorrespondenceFeedback {
  completionLabel: string;
  discardedNotice: string | null;
  assessmentLine: string | null;
  reprimandLine: string | null;
  registerShiftLabel: string | null;
  relationshipLabel: string;
  compatibilityLabel: string;
  isAvailable: boolean;
}

export function buildCorrespondenceFeedback(
  record: OutgoingTranslationRecord,
): CorrespondenceFeedback {
  const { semantics, semanticsStatus, unchanged, reprimand } = record;
  const isAvailable = Boolean(semantics && semanticsStatus === 'available');
  const completionLabel = getCompletionStateLabel(semantics, semanticsStatus, unchanged);
  const discardedNotice =
    isAvailable && semantics && countSubstantiveMeanings(semantics.discardedMeanings) > 0 && !unchanged
      ? 'Discarded meaning archived.'
      : null;

  const hasValidRegisters =
    isAvailable &&
    semantics &&
    semantics.sourceRegister &&
    semantics.sourceRegister !== 'Unavailable' &&
    semantics.targetRegister &&
    semantics.targetRegister !== 'Unavailable';

  const registerShiftLabel =
    hasValidRegisters &&
    semantics &&
    (!unchanged || semantics.semanticRelationship === 'source_meaning_undetermined')
      ? `${semantics.sourceRegister} → ${semantics.targetRegister}`
      : null;

  const showAssessment =
    isAvailable &&
    semantics &&
    (!unchanged ||
      semantics.semanticRelationship === 'source_meaning_undetermined' ||
      semantics.unresolvedMeanings.length > 0);

  const assessmentLine = showAssessment && semantics
    ? `${semantics.assessment}${semantics.intervention && semantics.interventionRequired ? ` ${semantics.intervention}` : ''}`
    : null;

  return {
    completionLabel,
    discardedNotice,
    assessmentLine,
    reprimandLine: reprimand ?? null,
    registerShiftLabel,
    relationshipLabel: formatSemanticFidelityLabel(semantics, semanticsStatus, unchanged),
    compatibilityLabel: getContextualCompatibilityLabel(semantics, semanticsStatus, unchanged),
    isAvailable,
  };
}

export interface MarkedSegment {
  text: string;
  marked: boolean;
}

/**
 * Splits text into segments, marking only exact occurrences of the given
 * excerpts (first occurrence each, non-overlapping). Excerpts that do not
 * occur verbatim are ignored: nothing is marked by inference.
 */
export function segmentByExcerpts(text: string, excerpts: string[]): MarkedSegment[] {
  const ranges: Array<[number, number]> = [];
  for (const raw of excerpts) {
    const ex = raw?.trim();
    if (!ex || ex.length < 2) continue;
    const at = text.indexOf(ex);
    if (at < 0) continue;
    const end = at + ex.length;
    if (ranges.some(([a, b]) => at < b && end > a)) continue;
    ranges.push([at, end]);
  }
  if (ranges.length === 0) return [{ text, marked: false }];
  ranges.sort((a, b) => a[0] - b[0]);
  const out: MarkedSegment[] = [];
  let cursor = 0;
  for (const [a, b] of ranges) {
    if (a > cursor) out.push({ text: text.slice(cursor, a), marked: false });
    out.push({ text: text.slice(a, b), marked: true });
    cursor = b;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor), marked: false });
  return out;
}

/**
 * Verified spans for the crossing sequence: substantive discarded meanings whose
 * source excerpt occurs verbatim in the original, and substantive introduced
 * meanings whose target excerpt occurs verbatim in the equivalent. Register
 * markers are never animated as loss.
 */
export function verifiedCrossingSpans(
  semantics: TranslationSemantics | null | undefined,
  originalText: string,
  translatedText: string,
): { lost: string[]; introduced: string[]; hasSubstantiveLoss: boolean } {
  if (!semantics) return { lost: [], introduced: [], hasSubstantiveLoss: false };
  const lostMeanings = semantics.discardedMeanings.filter(isSubstantiveMeaning);
  const lost = lostMeanings
    .map((m) => m.sourceExcerpt ?? '')
    .filter((ex) => ex.trim().length >= 2 && originalText.includes(ex.trim()))
    .map((ex) => ex.trim());
  const introduced = semantics.introducedMeanings
    .filter(isSubstantiveMeaning)
    .map((m) => m.targetExcerpt ?? '')
    .filter((ex) => ex.trim().length >= 2 && translatedText.includes(ex.trim()))
    .map((ex) => ex.trim());
  return { lost, introduced, hasSubstantiveLoss: lostMeanings.length > 0 };
}
