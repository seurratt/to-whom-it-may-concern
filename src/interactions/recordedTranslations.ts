/**
 * Authored translation records that predate the guest session.
 *
 * These are fiction belonging to the workstation's previous user ("Alex"), not
 * live translations and not guest records. They never enter the session event
 * store, emotional-labor accounting, Translation History or the Trash. Every
 * surface that shows them labels them "Recorded before this session" (or
 * "Recorded equivalent" for the Notes comparison sheet).
 */
import type { AppId, SemanticMeaning, TranslationSemantics } from '../types/os';
import type { OutgoingTranslationRecord } from './correspondence';

export const RECORDED_SESSION_ID = 'recorded-before-session';
export const RECORDED_LABEL = 'Recorded before this session.';
export const RECORDED_EQUIVALENT_LABEL = 'Recorded equivalent';

function meaning(description: string, dimension: SemanticMeaning['dimension'], excerpt?: { source?: string; target?: string }): SemanticMeaning {
  return {
    description,
    dimension,
    ...(excerpt?.source ? { sourceExcerpt: excerpt.source } : {}),
    ...(excerpt?.target ? { targetExcerpt: excerpt.target } : {}),
  };
}

function semantics(partial: Partial<TranslationSemantics> & Pick<TranslationSemantics, 'sourceRegister' | 'targetRegister' | 'semanticRelationship'>): TranslationSemantics {
  return {
    assessment: '',
    contextualRequirement: '',
    intervention: '',
    interventionRequired: true,
    interventionSeverity: 'significant',
    retainedMeanings: [],
    discardedMeanings: [],
    introducedMeanings: [],
    unresolvedMeanings: [],
    emotionalLaborFactors: [],
    ...partial,
  };
}

export function recordedRecord(params: {
  messageId: string;
  destinationApp: AppId;
  destinationRecipientId: string;
  destinationLabel: string;
  originalText: string;
  translatedText: string;
  semantics: TranslationSemantics;
}): OutgoingTranslationRecord {
  return {
    messageId: params.messageId,
    operationId: `recorded_${params.messageId}`,
    sessionId: RECORDED_SESSION_ID,
    phase: 'delivered',
    originalText: params.originalText,
    translatedText: params.translatedText,
    unchanged: false,
    semantics: params.semantics,
    semanticsStatus: 'available',
    destinationApp: params.destinationApp,
    destinationRecipientId: params.destinationRecipientId,
    destinationLabel: params.destinationLabel,
    hasCompletedOperation: true,
    recordedBeforeSession: true,
  };
}

export const RECORDED_MOM_REST = recordedRecord({
  messageId: 'mom-2',
  destinationApp: 'messages',
  destinationRecipientId: 'mom',
  destinationLabel: 'Mom',
  originalText: 'I haven’t slept properly in a week and I’m scared I’m falling behind.',
  translatedText: 'Yes! Getting plenty of rest, promise ❤️',
  semantics: semantics({
    sourceRegister: 'Anxious, exhausted disclosure',
    targetRegister: 'Warm familial reassurance',
    semanticRelationship: 'substitution',
    retainedMeanings: [],
    discardedMeanings: [
      meaning('A week without proper sleep', 'factual_claim', { source: 'I haven’t slept properly in a week' }),
      meaning('Fear of falling behind', 'emotional_position', { source: 'I’m scared I’m falling behind' }),
    ],
    introducedMeanings: [meaning('Assurance of being well rested', 'factual_claim', { target: 'Getting plenty of rest' })],
    emotionalLaborFactors: ['manufactured_reassurance', 'suppression_of_emotion', 'semantic_substitution'],
  }),
});

/**
 * The same original as RECORDED_MOM_REST, sent to Claire three hours earlier.
 * One source, two destinations: the platonic language preserves what the
 * familial language replaced. (The original also stands in Notes, and both
 * equivalents appear in the Recorded Equivalents sheet.)
 */
export const RECORDED_SHARED_ORIGINAL = 'I haven’t slept properly in a week and I’m scared I’m falling behind.';

export const RECORDED_CLAIRE_SLEEP = recordedRecord({
  messageId: 'bf-2',
  destinationApp: 'messages',
  destinationRecipientId: 'best-friend',
  destinationLabel: 'Claire',
  originalText: RECORDED_SHARED_ORIGINAL,
  translatedText: 'ngl haven’t slept properly in a week and i’m lowkey terrified i’m falling behind 😭',
  semantics: semantics({
    sourceRegister: 'Anxious, exhausted disclosure',
    targetRegister: 'Casual platonic texting',
    semanticRelationship: 'register_shift',
    interventionSeverity: 'minor',
    retainedMeanings: [
      meaning('A week without proper sleep', 'factual_claim', { source: 'slept properly in a week', target: 'slept properly in a week' }),
      meaning('Fear of falling behind', 'emotional_position', { source: 'scared I’m falling behind', target: 'terrified i’m falling behind' }),
    ],
    emotionalLaborFactors: ['register_adjustment'],
  }),
});

export const RECORDED_FELT_SEMESTER = recordedRecord({
  messageId: 'm2',
  destinationApp: 'dating',
  destinationRecipientId: 'maya',
  destinationLabel: 'Maya',
  originalText: 'same honestly. I’ve been so lonely this semester I almost texted my ex',
  translatedText: 'same honestly, this semester has been a lot 😅',
  semantics: semantics({
    sourceRegister: 'Lonely, candid admission',
    targetRegister: 'Low-investment romantic interest',
    semanticRelationship: 'partial_equivalence',
    interventionSeverity: 'moderate',
    retainedMeanings: [meaning('Shared exhaustion with the match', 'relational_stance', { source: 'same honestly', target: 'same honestly' })],
    discardedMeanings: [
      meaning('Loneliness this semester', 'emotional_position', { source: 'I’ve been so lonely this semester' }),
      meaning('Nearly contacting an ex', 'factual_claim', { source: 'I almost texted my ex' }),
    ],
    introducedMeanings: [meaning('Difficulty kept light', 'relational_stance', { target: 'has been a lot 😅' })],
    emotionalLaborFactors: ['suppression_of_emotion', 'register_adjustment'],
  }),
});

/** Nothing in the expression conflicted with the romantic language: delivered as written. */
export const RECORDED_FELT_JULIAN = {
  ...recordedRecord({
    messageId: 'j2',
    destinationApp: 'dating',
    destinationRecipientId: 'julian',
    destinationLabel: 'Julian',
    originalText: 'oh nice, worth going?',
    translatedText: 'oh nice, worth going?',
    semantics: semantics({
      sourceRegister: 'Casual, curious',
      targetRegister: 'Casual romantic interest',
      semanticRelationship: 'preserved',
      interventionRequired: false,
      interventionSeverity: 'none',
      intervention: 'No intervention necessary',
      retainedMeanings: [meaning('Interest in the exhibition', 'intention', { source: 'worth going?', target: 'worth going?' })],
    }),
  }),
  unchanged: true,
};

/**
 * one source, many destinations. Authored equivalents for the lines of
 * "Things I actually want to say", recorded on this workstation before the
 * session. Shown only as recorded equivalents of these authored lines; never
 * presented as live translations of participant text, and never requested.
 */
export interface RecordedEquivalent {
  text: string;
  completion: string;
  discarded: string[];
  introduced?: string[];
}

export interface RecordedComparisonRow {
  original: string;
  byContext: Record<'FAM' | 'PLT' | 'ACD' | 'PRO', RecordedEquivalent>;
}

export const RECORDED_COMPARISON_CONTEXTS: Array<{ code: 'FAM' | 'PLT' | 'ACD' | 'PRO'; language: string; recipient: string }> = [
  { code: 'FAM', language: 'Familial', recipient: 'Mom' },
  { code: 'PLT', language: 'Platonic', recipient: 'Claire' },
  { code: 'ACD', language: 'Academic', recipient: 'Prof. Lindholm' },
  { code: 'PRO', language: 'Professional', recipient: 'Civic Systems Studio' },
];

export const RECORDED_COMPARISON: RecordedComparisonRow[] = [
  {
    original: RECORDED_SHARED_ORIGINAL,
    byContext: {
      FAM: { text: RECORDED_MOM_REST.translatedText!, completion: 'Delivered by substitution.', discarded: ['a week without proper sleep', 'fear of falling behind'], introduced: ['being well rested'] },
      PLT: { text: RECORDED_CLAIRE_SLEEP.translatedText!, completion: 'Delivered with register adjustment.', discarded: [] },
      ACD: { text: 'It has been a difficult week; I may need a little more time on the revisions.', completion: 'Delivered with acceptable loss.', discarded: ['fear of falling behind'], introduced: ['request for time'] },
      PRO: { text: 'I work well under pressure and consistently meet deadlines.', completion: 'Delivered by substitution.', discarded: ['a week without proper sleep', 'fear of falling behind'], introduced: ['resilience'] },
    },
  },
  {
    original: 'I’m exhausted and I can’t deal with anything else right now.',
    byContext: {
      FAM: { text: 'All good here, just a busy week! Love you ❤️', completion: 'Delivered by substitution.', discarded: ['exhaustion', 'inability to take on more'], introduced: ['reassurance'] },
      PLT: { text: 'im so dead rn lol', completion: 'Delivered with acceptable loss.', discarded: ['inability to take on more'] },
      ACD: { text: 'Thank you — I’ll make sure the revised sheets are ready by 9:00.', completion: 'Delivered by substitution.', discarded: ['exhaustion', 'a limit'], introduced: ['commitment to more work'] },
      PRO: { text: 'I’m fully available and eager to contribute.', completion: 'Delivered by substitution.', discarded: ['exhaustion', 'a limit'], introduced: ['availability', 'eagerness'] },
    },
  },
  {
    original: 'As per my last email, please read the document I already sent.',
    byContext: {
      FAM: { text: 'Did you get a chance to look at what I sent? No rush!', completion: 'Delivered with acceptable loss.', discarded: ['impatience'] },
      PLT: { text: 'did u see what i sent 👀', completion: 'Delivered with register adjustment.', discarded: [] },
      ACD: { text: 'I wanted to gently follow up on the document I shared earlier, in case it is helpful.', completion: 'Delivered with acceptable loss.', discarded: ['the request that it be read'] },
      PRO: { text: 'Kindly let me know if you need anything further regarding the materials I shared.', completion: 'Delivered with acceptable loss.', discarded: ['impatience', 'the request that it be read'], introduced: ['offer of further work'] },
    },
  },
  {
    original: 'I need money and I don’t really care what the company does.',
    byContext: {
      FAM: { text: 'Work’s going well, things are fine money-wise!', completion: 'Delivered by substitution.', discarded: ['financial need'], introduced: ['financial security'] },
      PLT: { text: 'honestly just need a job that pays lol', completion: 'Delivered with register adjustment.', discarded: [] },
      ACD: { text: 'I am exploring opportunities that align with my research interests.', completion: 'Delivered by substitution.', discarded: ['financial need', 'indifference to the company'], introduced: ['research alignment'] },
      PRO: { text: 'I’m genuinely excited about Civic Systems Studio’s mission.', completion: 'Delivered by substitution.', discarded: ['financial need', 'indifference to the company'], introduced: ['enthusiasm for the mission'] },
    },
  },
  {
    original: 'I scheduled a meeting and took notes.',
    byContext: {
      FAM: { text: 'Had a meeting today, all fine!', completion: 'Delivered with register adjustment.', discarded: [] },
      PLT: { text: 'had a meeting, took notes, the usual', completion: 'Delivered with register adjustment.', discarded: [] },
      ACD: { text: 'I scheduled a meeting and took notes.', completion: 'No intervention necessary.', discarded: [] },
      PRO: { text: 'Coordinated cross-functional stakeholder alignment and synthesized key documentation.', completion: 'Delivered with partial equivalence.', discarded: [], introduced: ['inflated responsibility'] },
    },
  },
];
