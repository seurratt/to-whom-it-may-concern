import type {
  EmotionalLaborFactor,
  InterventionSeverity,
  MeaningDimension,
  SemanticMeaning,
  SemanticRelationship,
  TranslationSemantics,
} from '../types/os';

/**
 * Semantic fidelity and contextual compatibility are independent.
 * An expression can satisfy a destination's social expectations while failing
 * to preserve what the source meant. The definitions below describe semantic
 * fidelity only; they are shared by the provider prompt, the server-side
 * consistency checks, and the interface labels.
 */
export const SEMANTIC_RELATIONSHIP_DEFINITIONS: Record<SemanticRelationship, string> = {
  preserved: 'The original expression remains unchanged.',
  register_shift:
    'Only linguistic presentation changes (formality, courtesy formulas, greetings, sign-offs, tone markers); intention, motivation, factual claims, and emotional position are unaltered.',
  contextual_equivalence:
    'The substantive meaning is preserved through a different, contextually appropriate expression (e.g. an idiom or convention native to the destination) that says the same thing.',
  partial_equivalence:
    'Some substantive meaning (intention, motivation, factual claim, emotional position, or relational stance) is discarded, altered, or introduced, while the central intention survives.',
  substitution: 'The central intention or meaning of the source is replaced by a different one.',
  unresolved: 'Semantic equivalence could not be fully established for part of the expression.',
  source_meaning_undetermined:
    'The source has no decodable meaning, so semantic equivalence cannot be established.',
};

export const MEANING_DIMENSIONS: readonly MeaningDimension[] = [
  'register_marker',
  'intention',
  'motivation',
  'factual_claim',
  'emotional_position',
  'relational_stance',
];

/** Factors that, by definition, record a change in intention or emotional position. */
export const MEANING_ALTERING_FACTORS: ReadonlySet<EmotionalLaborFactor> = new Set([
  'suppression_of_intent',
  'suppression_of_emotion',
  'suppression_of_disagreement',
  'manufactured_enthusiasm',
  'manufactured_reassurance',
  'manufactured_confidence',
]);

/** Higher = stronger fidelity claim. Terminal relationships are not ranked. */
const FIDELITY_RANK: Partial<Record<SemanticRelationship, number>> = {
  preserved: 5,
  register_shift: 4,
  contextual_equivalence: 3,
  partial_equivalence: 2,
  substitution: 1,
};

const SEVERITY_RANK: Record<InterventionSeverity, number> = {
  none: 0,
  minor: 1,
  moderate: 2,
  significant: 3,
};

// Substantive cues win over register cues ("frustration in an informal tone" is substantive).
const SUBSTANTIVE_CUE =
  /(intent|intention|motiv|reason|necess|\bneed|money|financ|rent|salary|pay|fact|claim|date|deadline|time|refus|declin|disagree|objection|object to|complain|grievance|criticis|frustrat|anger|angry|resent|annoy|impatien|exhaust|burn|tired|fear|anxi|worry|distress|sad|lonel|desire|affection|love|longing|enthusias|excite|eager|passion|reassur|confiden|commit|promise|request|demand|apolog|gratitude|grateful|ambivalen|uncertain|doubt|reluctan|interest|availability|constraint|limit|boundar|hostil|blame)/i;
const REGISTER_CUE =
  /(register|tone|tonal|formality|formal|informal|politeness|polite|courtesy|courteous|greeting|salutation|sign-?off|closing|valediction|pleasantr|phatic|honorific|punctuation|capitali[sz]|lowercase|emoji|filler|phrasing|wording|ceremonial|boilerplate|convention|stylistic|cadence|contraction)/i;

/**
 * Whether a recorded meaning concerns substance rather than conventional presentation.
 * An explicit provider-supplied dimension wins; otherwise a conservative lexical
 * fallback treats anything not clearly a register marker as substantive.
 */
export function isSubstantiveMeaning(meaning: SemanticMeaning): boolean {
  if (meaning.dimension) return meaning.dimension !== 'register_marker';
  const text = `${meaning.description} ${meaning.reason ?? ''}`;
  if (SUBSTANTIVE_CUE.test(text)) return true;
  if (REGISTER_CUE.test(text)) return false;
  return true;
}

export function countSubstantiveMeanings(meanings: SemanticMeaning[]): number {
  return meanings.filter(isSubstantiveMeaning).length;
}

function capFidelity(
  current: SemanticRelationship,
  ceiling: SemanticRelationship,
): SemanticRelationship {
  const c = FIDELITY_RANK[current];
  const k = FIDELITY_RANK[ceiling];
  if (c === undefined || k === undefined) return current;
  return c > k ? ceiling : current;
}

function raiseSeverity(
  current: InterventionSeverity,
  floor: InterventionSeverity,
): InterventionSeverity {
  return SEVERITY_RANK[current] < SEVERITY_RANK[floor] ? floor : current;
}

/**
 * Deterministically reconciles the provider-reported relationship with the
 * meaning lists, severity, and emotional-labor factors. Corrections only ever
 * lower the claimed fidelity, never raise it, so a provider that over-reports
 * loss is believed while one that under-reports loss is corrected.
 */
export function enforceSemanticConsistency(
  semantics: TranslationSemantics,
  options: { unchanged: boolean },
): TranslationSemantics {
  const reported = semantics.semanticRelationship;
  const factors = semantics.emotionalLaborFactors;

  if (options.unchanged) {
    const relationship: SemanticRelationship =
      reported === 'source_meaning_undetermined'
        ? 'source_meaning_undetermined'
        : semantics.unresolvedMeanings.length > 0
          ? 'unresolved'
          : 'preserved';
    return withReported(
      {
        ...semantics,
        interventionRequired: false,
        interventionSeverity: 'none',
        semanticRelationship: relationship,
        discardedMeanings: [],
        introducedMeanings: [],
        emotionalLaborFactors: [],
      },
      reported,
    );
  }

  let relationship = reported;
  if (reported !== 'source_meaning_undetermined' && reported !== 'unresolved') {
    // The text changed, so it cannot be "preserved".
    relationship = capFidelity(relationship, 'register_shift');

    const substantiveDiscarded = countSubstantiveMeanings(semantics.discardedMeanings);
    const substantiveIntroduced = countSubstantiveMeanings(semantics.introducedMeanings);
    const altersMeaning = factors.some((f) => MEANING_ALTERING_FACTORS.has(f));

    if (substantiveDiscarded > 0 || substantiveIntroduced > 0 || altersMeaning) {
      relationship = capFidelity(relationship, 'partial_equivalence');
    }
    if (factors.includes('semantic_substitution')) {
      relationship = capFidelity(relationship, 'substitution');
    }
  }

  let severity = raiseSeverity(semantics.interventionSeverity, 'minor');
  if (relationship === 'substitution') severity = raiseSeverity(severity, 'moderate');

  return withReported(
    {
      ...semantics,
      interventionRequired: true,
      interventionSeverity: severity,
      semanticRelationship: relationship,
    },
    reported,
  );
}

function withReported(
  semantics: TranslationSemantics,
  reported: SemanticRelationship,
): TranslationSemantics {
  const next = { ...semantics };
  if (next.semanticRelationship !== reported) {
    next.reportedSemanticRelationship = reported;
  } else {
    delete next.reportedSemanticRelationship;
  }
  return next;
}

/**
 * The relationship an interface should display. Semantics from the server are
 * already reconciled; this also reconciles records stored before the checks existed.
 */
export function resolveSemanticRelationship(
  semantics: TranslationSemantics,
  unchanged: boolean | undefined,
): SemanticRelationship {
  return enforceSemanticConsistency(semantics, { unchanged: Boolean(unchanged) })
    .semanticRelationship;
}
