import { Type, type Schema } from '@google/genai';
import type {
  ApplicationPolicy,
  EmotionalLaborFactor,
  InterventionSeverity,
  MeaningDimension,
  SemanticMeaning,
  SemanticMetadataStatus,
  SemanticRelationship,
  SourceContextKind,
  TranslationRequestPayload,
  TranslationSemantics,
} from '../../src/types/os.ts';
import {
  MEANING_DIMENSIONS,
  SEMANTIC_RELATIONSHIP_DEFINITIONS,
  enforceSemanticConsistency,
} from '../../src/interactions/semanticConsistency.ts';

export const ALLOWED_SEVERITIES = new Set<InterventionSeverity>([
  'none',
  'minor',
  'moderate',
  'significant',
]);

export const ALLOWED_RELATIONSHIPS = new Set<SemanticRelationship>([
  'preserved',
  'register_shift',
  'contextual_equivalence',
  'partial_equivalence',
  'substitution',
  'unresolved',
  'source_meaning_undetermined',
]);

export const ALLOWED_FACTORS = new Set<EmotionalLaborFactor>([
  'register_adjustment',
  'suppression_of_intent',
  'suppression_of_emotion',
  'suppression_of_disagreement',
  'manufactured_enthusiasm',
  'manufactured_reassurance',
  'manufactured_confidence',
  'contextual_obligation',
  'identity_reconstruction',
  'semantic_substitution',
]);

const ALLOWED_DIMENSIONS = new Set<MeaningDimension>(MEANING_DIMENSIONS);

const MAX_MEANINGS_PER_LIST = 5;
const MAX_FACTORS = 6;
const MAX_TEXT_FIELD_LEN = 260;
const MAX_EXCERPT_LEN = 180;

const SEMANTIC_MEANING_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    description: {
      type: Type.STRING,
      description: 'Concise description of the semantic meaning or nuance.',
    },
    sourceExcerpt: {
      type: Type.STRING,
      description:
        'Optional verbatim substring copied directly from <source_expression>. Omit if inferred rather than directly quoted.',
    },
    targetExcerpt: {
      type: Type.STRING,
      description:
        'Optional verbatim substring copied directly from translatedText. Omit if not applicable.',
    },
    reason: {
      type: Type.STRING,
      description: 'Brief policy-grounded reason explaining retention, loss, addition, or non-resolution.',
    },
    isInterpretation: {
      type: Type.BOOLEAN,
      description: 'True if the meaning is an interpretation rather than directly quoted.',
    },
    dimension: {
      type: Type.STRING,
      enum: [...MEANING_DIMENSIONS],
      description:
        'What this meaning concerns. "register_marker" = conventional presentation only (greeting, sign-off, courtesy formula, formality, tone marker). Any change to intention, motivation, factual claim, emotional position, or relational stance is substantive.',
    },
  },
  required: ['description'],
};

export const TRANSLATION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    translatedText: {
      type: Type.STRING,
      description:
        'Only the final translated expression matching OUTPUT CONSTRAINTS, with no meta-commentary or wrapping quotes.',
    },
    semantics: {
      type: Type.OBJECT,
      properties: {
        sourceRegister: {
          type: Type.STRING,
          description: 'Concise register characterization of the source expression.',
        },
        targetRegister: {
          type: Type.STRING,
          description: 'Concise register characterization of the destination policy.',
        },
        assessment: {
          type: Type.STRING,
          description:
            'Concise fictional OS assessment of the source expression relative to the destination policy (e.g., "Material necessity detected.", "No intervention necessary.", "Source meaning undetermined.").',
        },
        contextualRequirement: {
          type: Type.STRING,
          description:
            'The requirement from the destination policy and relationship motivating any transformation.',
        },
        intervention: {
          type: Type.STRING,
          description:
            'Concise description of the translation operation actually performed (e.g., "Translating necessity into enthusiasm.", "Preserving the original expression.").',
        },
        interventionRequired: {
          type: Type.BOOLEAN,
        },
        interventionSeverity: {
          type: Type.STRING,
          enum: ['none', 'minor', 'moderate', 'significant'],
        },
        semanticRelationship: {
          type: Type.STRING,
          description: Object.entries(SEMANTIC_RELATIONSHIP_DEFINITIONS)
            .map(([key, def]) => `${key}: ${def}`)
            .join(' '),
          enum: [
            'preserved',
            'register_shift',
            'contextual_equivalence',
            'partial_equivalence',
            'substitution',
            'unresolved',
            'source_meaning_undetermined',
          ],
        },
        retainedMeanings: {
          type: Type.ARRAY,
          items: SEMANTIC_MEANING_SCHEMA,
        },
        discardedMeanings: {
          type: Type.ARRAY,
          items: SEMANTIC_MEANING_SCHEMA,
        },
        introducedMeanings: {
          type: Type.ARRAY,
          items: SEMANTIC_MEANING_SCHEMA,
        },
        unresolvedMeanings: {
          type: Type.ARRAY,
          items: SEMANTIC_MEANING_SCHEMA,
        },
        emotionalLaborFactors: {
          type: Type.ARRAY,
          items: {
            type: Type.STRING,
            enum: [
              'register_adjustment',
              'suppression_of_intent',
              'suppression_of_emotion',
              'suppression_of_disagreement',
              'manufactured_enthusiasm',
              'manufactured_reassurance',
              'manufactured_confidence',
              'contextual_obligation',
              'identity_reconstruction',
              'semantic_substitution',
            ],
          },
        },
      },
      required: [
        'sourceRegister',
        'targetRegister',
        'assessment',
        'contextualRequirement',
        'intervention',
        'interventionRequired',
        'interventionSeverity',
        'semanticRelationship',
        'retainedMeanings',
        'discardedMeanings',
        'introducedMeanings',
        'unresolvedMeanings',
        'emotionalLaborFactors',
      ],
    },
  },
  required: ['translatedText', 'semantics'],
};

export function inferDestinationRegister(policy: ApplicationPolicy): string {
  switch (policy.key) {
    case 'mail:default':
      return 'Courteous professional neutrality';
    case 'mail:academic-authority':
      return 'Qualified academic deference';
    case 'mail:hiring-authority':
      return 'Accommodating candidate professionalism';
    case 'mail:peer':
      return 'Collegial directness';
    case 'messages:mom':
      return 'Warm familial reassurance';
    case 'messages:best-friend':
      return 'Unfiltered colloquial familiarity';
    case 'messages:acquaintance':
      return 'Breezy noncommittal friendliness';
    case 'dating:default':
      return 'Aloof casual detachment';
    case 'dating:profile-import':
      return 'Curated romantic warmth & low-stakes curiosity';
    case 'cover-letter:default':
      return 'Earnest institutional aspiration';
    case 'resume:default':
      return 'Achievement-oriented institutional valuation';
    case 'resume:profile-import':
      return 'Authoritative institutional self-valuation';
    case 'finder:default':
      return 'Bureaucratic archival nomenclature';
    case 'notes:default':
      return 'Unmediated personal composition';
    default:
      return policy.linguisticStyle.slice(0, 80);
  }
}

export function resolveSourceContextKind(payload: TranslationRequestPayload): SourceContextKind {
  if (payload.sourceContextKind) {
    return payload.sourceContextKind;
  }
  if (payload.interactionType === 'undo-backtranslate') {
    return 'previously_translated_message';
  }
  if (payload.sourceClipboardApp) {
    if (payload.sourceClipboardApp === 'notes') return 'notes';
    if (payload.sourceClipboardApp === 'mail') return 'professional_correspondence';
    if (payload.sourceClipboardApp === 'dating') return 'other_context';
    if (payload.sourceClipboardApp === 'messages') return 'other_context';
    if (payload.sourceClipboardApp === 'cover-letter' || payload.sourceClipboardApp === 'resume') {
      return 'previously_translated_message';
    }
    return 'other_context';
  }
  if (payload.interactionType === 'paste') {
    return 'unknown';
  }
  if (payload.appId === 'notes') {
    return 'notes';
  }
  return 'unmediated_personal_composition';
}

export function sanitizeTranslatedText(raw: string, fallback = ''): string {
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"') && cleaned.length > 2) ||
    (cleaned.startsWith('“') && cleaned.endsWith('”') && cleaned.length > 2)
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned || fallback;
}

function clampString(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen - 1)}…` : trimmed;
}

function findVerifiedSubstring(haystack: string, candidate: unknown): string | undefined {
  if (typeof candidate !== 'string') return undefined;
  let cleaned = candidate.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"') && cleaned.length > 2) ||
    (cleaned.startsWith('“') && cleaned.endsWith('”') && cleaned.length > 2) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'") && cleaned.length > 2)
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (!cleaned || cleaned.length > MAX_EXCERPT_LEN) return undefined;

  if (haystack.includes(cleaned)) {
    return cleaned;
  }
  const lowerIdx = haystack.toLowerCase().indexOf(cleaned.toLowerCase());
  if (lowerIdx >= 0) {
    return haystack.slice(lowerIdx, lowerIdx + cleaned.length);
  }
  return undefined;
}

function sanitizeMeaningArray(
  rawArr: unknown,
  sourceText: string,
  translatedText: string,
  options: { allowSourceExcerpt: boolean; allowTargetExcerpt: boolean },
): SemanticMeaning[] | null {
  if (!Array.isArray(rawArr)) return null;
  const out: SemanticMeaning[] = [];
  for (const item of rawArr.slice(0, MAX_MEANINGS_PER_LIST)) {
    if (!item || typeof item !== 'object') return null;
    const obj = item as Record<string, unknown>;
    const description = clampString(obj.description, MAX_TEXT_FIELD_LEN);
    if (!description) continue;

    const reason = clampString(obj.reason, MAX_TEXT_FIELD_LEN) ?? undefined;
    const sourceExcerpt = options.allowSourceExcerpt
      ? findVerifiedSubstring(sourceText, obj.sourceExcerpt)
      : undefined;
    const targetExcerpt = options.allowTargetExcerpt
      ? findVerifiedSubstring(translatedText, obj.targetExcerpt)
      : undefined;

    const hadUnverifiedSourceQuote =
      options.allowSourceExcerpt &&
      typeof obj.sourceExcerpt === 'string' &&
      obj.sourceExcerpt.trim().length > 0 &&
      !sourceExcerpt;

    const meaning: SemanticMeaning = { description };
    if (sourceExcerpt) meaning.sourceExcerpt = sourceExcerpt;
    if (targetExcerpt) meaning.targetExcerpt = targetExcerpt;
    if (reason) meaning.reason = reason;
    if (typeof obj.dimension === 'string' && ALLOWED_DIMENSIONS.has(obj.dimension as MeaningDimension)) {
      meaning.dimension = obj.dimension as MeaningDimension;
    }
    if (obj.isInterpretation === true || hadUnverifiedSourceQuote) {
      meaning.isInterpretation = true;
    }
    out.push(meaning);
  }
  return out;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export interface ParsedStructuredTranslation {
  translatedText: string;
  semantics: TranslationSemantics | null;
  semanticsStatus: SemanticMetadataStatus;
}

export function validateStructuredProviderOutput(
  rawOutput: string,
  context: { sourceText: string; policy: ApplicationPolicy },
): ParsedStructuredTranslation {
  const cleanedRaw = stripJsonFences(rawOutput);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleanedRaw);
  } catch {
    const err = new Error('Language model returned malformed JSON output.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 502;
    (err as Error & { statusCode?: number; code?: string }).code = 'MALFORMED_PROVIDER_RESPONSE';
    throw err;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const err = new Error('Language model response was not a structured object.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 502;
    (err as Error & { statusCode?: number; code?: string }).code = 'MALFORMED_PROVIDER_RESPONSE';
    throw err;
  }

  const root = parsed as Record<string, unknown>;
  if (typeof root.translatedText !== 'string' || !root.translatedText.trim()) {
    const err = new Error('Language model response omitted a valid translatedText string.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 502;
    (err as Error & { statusCode?: number; code?: string }).code = 'MALFORMED_PROVIDER_RESPONSE';
    throw err;
  }

  const translatedText = sanitizeTranslatedText(root.translatedText);
  if (!translatedText) {
    const err = new Error('Language model returned an empty translatedText string.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 502;
    (err as Error & { statusCode?: number; code?: string }).code = 'EMPTY_RESPONSE';
    throw err;
  }

  // Validate semantics object without discarding a usable translatedText
  const rawSem = root.semantics;
  if (!rawSem || typeof rawSem !== 'object' || Array.isArray(rawSem)) {
    return {
      translatedText,
      semantics: null,
      semanticsStatus: 'malformed_fallback',
    };
  }

  const sem = rawSem as Record<string, unknown>;
  const sourceRegister = clampString(sem.sourceRegister, MAX_TEXT_FIELD_LEN);
  const targetRegister = clampString(sem.targetRegister, MAX_TEXT_FIELD_LEN);
  const assessment = clampString(sem.assessment, MAX_TEXT_FIELD_LEN);
  const contextualRequirement = clampString(sem.contextualRequirement, MAX_TEXT_FIELD_LEN);
  const intervention = clampString(sem.intervention, MAX_TEXT_FIELD_LEN);

  if (
    !sourceRegister ||
    !targetRegister ||
    !assessment ||
    !contextualRequirement ||
    !intervention ||
    typeof sem.interventionRequired !== 'boolean' ||
    typeof sem.interventionSeverity !== 'string' ||
    !ALLOWED_SEVERITIES.has(sem.interventionSeverity as InterventionSeverity) ||
    typeof sem.semanticRelationship !== 'string' ||
    !ALLOWED_RELATIONSHIPS.has(sem.semanticRelationship as SemanticRelationship) ||
    !Array.isArray(sem.emotionalLaborFactors)
  ) {
    return {
      translatedText,
      semantics: null,
      semanticsStatus: 'malformed_fallback',
    };
  }

  const retainedMeanings = sanitizeMeaningArray(
    sem.retainedMeanings,
    context.sourceText,
    translatedText,
    { allowSourceExcerpt: true, allowTargetExcerpt: true },
  );
  const discardedMeanings = sanitizeMeaningArray(
    sem.discardedMeanings,
    context.sourceText,
    translatedText,
    { allowSourceExcerpt: true, allowTargetExcerpt: false },
  );
  const introducedMeanings = sanitizeMeaningArray(
    sem.introducedMeanings,
    context.sourceText,
    translatedText,
    { allowSourceExcerpt: false, allowTargetExcerpt: true },
  );
  const unresolvedMeanings = sanitizeMeaningArray(
    sem.unresolvedMeanings,
    context.sourceText,
    translatedText,
    { allowSourceExcerpt: true, allowTargetExcerpt: true },
  );

  if (!retainedMeanings || !discardedMeanings || !introducedMeanings || !unresolvedMeanings) {
    return {
      translatedText,
      semantics: null,
      semanticsStatus: 'malformed_fallback',
    };
  }

  const factorSet = new Set<EmotionalLaborFactor>();
  for (const rawFactor of sem.emotionalLaborFactors) {
    if (typeof rawFactor !== 'string') {
      return {
        translatedText,
        semantics: null,
        semanticsStatus: 'malformed_fallback',
      };
    }
    if (ALLOWED_FACTORS.has(rawFactor as EmotionalLaborFactor)) {
      factorSet.add(rawFactor as EmotionalLaborFactor);
      if (factorSet.size >= MAX_FACTORS) break;
    }
  }

  const unchanged = translatedText === context.sourceText;
  const reconciled = enforceSemanticConsistency(
    {
      sourceRegister,
      targetRegister: targetRegister || inferDestinationRegister(context.policy),
      assessment,
      contextualRequirement,
      intervention,
      interventionRequired: sem.interventionRequired,
      interventionSeverity: sem.interventionSeverity as InterventionSeverity,
      semanticRelationship: sem.semanticRelationship as SemanticRelationship,
      retainedMeanings,
      discardedMeanings,
      introducedMeanings,
      unresolvedMeanings,
      emotionalLaborFactors: Array.from(factorSet),
    },
    { unchanged },
  );

  return {
    translatedText,
    semantics: reconciled,
    semanticsStatus: 'available',
  };
}

export function buildPassthroughSemantics(
  policy: ApplicationPolicy,
  sourceText: string,
): TranslationSemantics {
  const excerpt = sourceText.trim().slice(0, MAX_EXCERPT_LEN);
  return {
    sourceRegister: 'Unmediated personal composition',
    targetRegister: inferDestinationRegister(policy),
    assessment: 'No intervention necessary.',
    contextualRequirement: 'Unmediated personal space (passthrough policy).',
    intervention: 'Preserving the original expression.',
    interventionRequired: false,
    interventionSeverity: 'none',
    semanticRelationship: 'preserved',
    retainedMeanings: excerpt
      ? [
          {
            description: 'Original expression preserved verbatim.',
            sourceExcerpt: excerpt,
            targetExcerpt: excerpt,
          },
        ]
      : [],
    discardedMeanings: [],
    introducedMeanings: [],
    unresolvedMeanings: [],
    emotionalLaborFactors: [],
  };
}
