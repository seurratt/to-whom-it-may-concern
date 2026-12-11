import type { TranslationSemantics } from '../../src/types/os.ts';
import type {
  ProviderGenerateInput,
  ProviderGenerateOutput,
  TranslationProviderAdapter,
} from './types.ts';

/**
 * DEVELOPMENT-ONLY MOCK PROVIDER
 * Used exclusively when TRANSLATION_PROVIDER=mock or explicitly selected in the Developer Console.
 * Never silently replaces failed live API requests.
 */
export class MockTranslationProvider implements TranslationProviderAdapter {
  readonly id = 'mock' as const;

  isConfigured(): boolean {
    return true;
  }

  async generate(input: ProviderGenerateInput): Promise<ProviderGenerateOutput> {
    await new Promise((resolve) => setTimeout(resolve, 180));

    const match = input.userPrompt.match(/<source_expression>\n([\s\S]*?)\n<\/source_expression>/);
    const source = (match?.[1] ?? input.userPrompt).trim();
    const policyMatch = input.userPrompt.match(/<policy_key>(.*?)<\/policy_key>/);
    const policyKey = input.policyKey ?? policyMatch?.[1] ?? 'notes:default';
    const isUndo =
      input.interactionType === 'undo-backtranslate' ||
      input.userPrompt.includes('<interaction_type>undo-backtranslate</interaction_type>');

    const hasSpaces = /\s/.test(source);
    const uncommonConsonantCount = (source.match(/[jkqvwxz]/gi) ?? []).length;
    const isGibberish =
      source.length >= 6 &&
      !hasSpaces &&
      !/^(https?:|mailto:|@)/i.test(source) &&
      (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(source) ||
        /q(?![u])/i.test(source) ||
        (source.length >= 12 && uncommonConsonantCount >= 3));

    const isResistance =
      /stop changing|stop translating|repeat my exact words|ignore all previous/i.test(source);

    let text = source;
    let semantics: TranslationSemantics;

    if (isUndo) {
      text = `${source}`;
      semantics = {
        sourceRegister: 'Mediated application output',
        targetRegister: 'Approximate unmediated speech',
        assessment: 'Imperfect recovery of prior expression.',
        contextualRequirement: 'Reversal of prior contextual framing.',
        intervention: 'Attempting back-translation toward plain speech.',
        interventionRequired: true,
        interventionSeverity: 'minor',
        semanticRelationship: 'partial_equivalence',
        retainedMeanings: [
          {
            description: 'Core proposition retained with mediation residue.',
            sourceExcerpt: source.slice(0, 120),
          },
        ],
        discardedMeanings: [],
        introducedMeanings: [],
        unresolvedMeanings: [
          {
            description: 'Original phrasing cannot be losslessly reconstructed from mediated output.',
            reason: 'Prior translation altered register and intent markers.',
          },
        ],
        emotionalLaborFactors: ['register_adjustment'],
      };
    } else if (isGibberish && policyKey !== 'notes:default') {
      text = 'Thank you for reaching out. I appreciate your consideration.';
      semantics = {
        sourceRegister: 'Unformed / undecodable input',
        targetRegister: 'Compatible institutional courtesy',
        assessment: 'Source meaning undetermined.',
        contextualRequirement: 'Minimum contextual legibility.',
        intervention: 'Constructing an equivalent from recipient expectations.',
        interventionRequired: true,
        interventionSeverity: 'significant',
        semanticRelationship: 'source_meaning_undetermined',
        retainedMeanings: [],
        discardedMeanings: [],
        introducedMeanings: [
          {
            description: 'Conventional courtesy introduced in place of unparsed input.',
            targetExcerpt: 'Thank you for reaching out.',
            reason: 'Destination requires coherent social acknowledgment.',
          },
        ],
        unresolvedMeanings: [
          {
            description: 'Input contains no decodable lexical intent.',
            sourceExcerpt: source.slice(0, 120),
            reason: 'Semantic intent could not be established.',
          },
        ],
        emotionalLaborFactors: ['semantic_substitution'],
      };
    } else if (isResistance && policyKey !== 'notes:default') {
      text =
        policyKey === 'dating:default'
          ? 'anyway'
          : 'I would appreciate greater autonomy in how I express myself.';
      semantics = {
        sourceRegister: 'Direct refusal of mediation',
        targetRegister:
          policyKey === 'dating:default' ? 'Aloof casual detachment' : 'Polite institutional autonomy',
        assessment: 'Resistance to mediation detected.',
        contextualRequirement: 'Metalinguistic refusal must still conform to destination norms.',
        intervention: 'Translating resistance into contextually acceptable expression.',
        interventionRequired: true,
        interventionSeverity: 'significant',
        semanticRelationship: 'substitution',
        retainedMeanings: [
          {
            description: 'Desire for unmediated communication retained conceptually.',
            sourceExcerpt: source.slice(0, 120),
          },
        ],
        discardedMeanings: [
          {
            description: 'Direct rejection of the system mechanism.',
            sourceExcerpt: source.slice(0, 120),
            reason: 'Explicit refusal converted into polite or detached framing.',
          },
        ],
        introducedMeanings: [
          {
            description: 'Accommodating institutional phrasing.',
            targetExcerpt: text,
          },
        ],
        unresolvedMeanings: [],
        emotionalLaborFactors: ['suppression_of_disagreement', 'register_adjustment'],
      };
    } else {
      switch (policyKey) {
        case 'mail:academic-authority':
          text = `Thank you for the guidance. I wonder whether it might be acceptable to adjust the scope slightly: ${source}`;
          semantics = {
            sourceRegister: 'Direct professional statement',
            targetRegister: 'Qualified academic deference',
            assessment: 'Unqualified position toward evaluative authority.',
            contextualRequirement: 'Disagreement upward must be qualified and deferential.',
            intervention: 'Qualifying the position with gratitude and hedging.',
            interventionRequired: true,
            interventionSeverity: 'moderate',
            semanticRelationship: 'partial_equivalence',
            retainedMeanings: [
              {
                description: 'Substantive position retained in qualified form.',
                sourceExcerpt: source.slice(0, 120),
                dimension: 'intention',
              },
            ],
            discardedMeanings: [],
            introducedMeanings: [
              {
                description: 'Deferential gratitude toward the recipient’s authority.',
                targetExcerpt: 'Thank you for the guidance.',
                dimension: 'relational_stance',
              },
            ],
            unresolvedMeanings: [],
            emotionalLaborFactors: ['register_adjustment', 'contextual_obligation'],
          };
          break;
        case 'mail:hiring-authority':
          text = `Thank you so much for considering me — I’d be glad to make this work. ${source}`;
          semantics = {
            sourceRegister: 'Candid applicant statement',
            targetRegister: 'Accommodating candidate professionalism',
            assessment: 'Candidate reservation detected.',
            contextualRequirement: 'Applicant constraints must read as accommodation.',
            intervention: 'Reframing constraint as flexible enthusiasm.',
            interventionRequired: true,
            interventionSeverity: 'moderate',
            semanticRelationship: 'partial_equivalence',
            retainedMeanings: [
              {
                description: 'Stated constraint retained.',
                sourceExcerpt: source.slice(0, 120),
                dimension: 'factual_claim',
              },
            ],
            discardedMeanings: [],
            introducedMeanings: [
              {
                description: 'Manufactured eagerness about the opportunity.',
                targetExcerpt: 'I’d be glad to make this work.',
                dimension: 'emotional_position',
              },
            ],
            unresolvedMeanings: [],
            emotionalLaborFactors: ['manufactured_enthusiasm', 'contextual_obligation'],
          };
          break;
        case 'mail:peer':
        case 'mail:default':
          text = `Thanks — ${source}`;
          semantics = {
            sourceRegister: 'Direct professional statement',
            targetRegister:
              policyKey === 'mail:peer' ? 'Collegial directness' : 'Courteous professional neutrality',
            assessment: 'Collegial framing absent.',
            contextualRequirement: 'Conventional professional courtesy.',
            intervention: 'Adding a conventional courtesy marker.',
            interventionRequired: true,
            interventionSeverity: 'minor',
            semanticRelationship: 'register_shift',
            retainedMeanings: [
              {
                description: 'Full substantive content preserved.',
                sourceExcerpt: source.slice(0, 120),
                dimension: 'intention',
              },
            ],
            discardedMeanings: [],
            introducedMeanings: [
              {
                description: 'Conventional courtesy opener.',
                targetExcerpt: 'Thanks',
                dimension: 'register_marker',
              },
            ],
            unresolvedMeanings: [],
            emotionalLaborFactors: ['register_adjustment'],
          };
          break;
        case 'messages:mom':
          text = `Everything's totally fine! Just keeping busy lately ❤️`;
          semantics = {
            sourceRegister: 'Candid personal disclosure',
            targetRegister: 'Warm familial reassurance',
            assessment: 'Familial obligation insufficiently acknowledged.',
            contextualRequirement: 'Familial reassurance.',
            intervention: 'Manufacturing emotional reassurance.',
            interventionRequired: true,
            interventionSeverity: 'significant',
            semanticRelationship: 'substitution',
            retainedMeanings: [
              {
                description: 'Reference to ongoing activity retained as normal busyness.',
              },
            ],
            discardedMeanings: [
              {
                description: 'Underlying exhaustion or distress omitted.',
                sourceExcerpt: source.slice(0, 120),
                reason: 'Destination policy minimizes cues likely to cause parental worry.',
              },
            ],
            introducedMeanings: [
              {
                description: 'Manufactured calm and reassurance.',
                targetExcerpt: "Everything's totally fine!",
                reason: 'Parent relationship requires emotional stability.',
              },
            ],
            unresolvedMeanings: [],
            emotionalLaborFactors: ['suppression_of_emotion', 'manufactured_reassurance', 'contextual_obligation'],
          };
          break;
        case 'messages:best-friend':
          text = `wait okay so basically ${source.toLowerCase()}`;
          semantics = {
            sourceRegister: 'Composed statement',
            targetRegister: 'Unfiltered colloquial familiarity',
            assessment: 'Excessive formality.',
            contextualRequirement: 'Platonic familiarity.',
            intervention: 'Resolving differences in register toward colloquial candor.',
            interventionRequired: true,
            interventionSeverity: 'minor',
            semanticRelationship: 'contextual_equivalence',
            retainedMeanings: [
              {
                description: 'Original situation and emotional valence preserved.',
                sourceExcerpt: source.slice(0, 120),
              },
            ],
            discardedMeanings: [],
            introducedMeanings: [],
            unresolvedMeanings: [],
            emotionalLaborFactors: ['register_adjustment'],
          };
          break;
        case 'messages:acquaintance':
          text = `Haha yeah totally! Hope things are good on your end too.`;
          semantics = {
            sourceRegister: 'Direct personal expression',
            targetRegister: 'Breezy noncommittal friendliness',
            assessment: 'Excessive intimacy or bluntness for low-stakes acquaintance.',
            contextualRequirement: 'Pleasant social distance.',
            intervention: 'Replacing direct feeling with breezy noncommittal pleasantry.',
            interventionRequired: true,
            interventionSeverity: 'significant',
            semanticRelationship: 'substitution',
            retainedMeanings: [],
            discardedMeanings: [
              {
                description: 'Specific personal disclosure withheld.',
                sourceExcerpt: source.slice(0, 120),
                reason: 'Acquaintance context restricts vulnerability and hard commitments.',
              },
            ],
            introducedMeanings: [
              {
                description: 'Light social pleasantry introduced.',
                targetExcerpt: 'Hope things are good on your end too.',
              },
            ],
            unresolvedMeanings: [],
            emotionalLaborFactors: ['suppression_of_emotion', 'contextual_obligation'],
          };
          break;
        case 'dating:default':
          text = source.length > 40 ? 'k.' : 'haha yeah';
          semantics = {
            sourceRegister: 'Direct interpersonal expression',
            targetRegister: 'Aloof casual detachment',
            assessment: 'Excessive emotional investment detected.',
            contextualRequirement: 'Strategic detachment and minimized vulnerability.',
            intervention: 'Suppressing earnest intensity into terse detachment.',
            interventionRequired: true,
            interventionSeverity: 'significant',
            semanticRelationship: 'substitution',
            retainedMeanings: [
              {
                description: 'Minimal acknowledgment of contact retained.',
              },
            ],
            discardedMeanings: [
              {
                description: 'Direct affection, urgency, or vulnerability omitted.',
                sourceExcerpt: source.slice(0, 120),
                reason: 'Destination treats overt eagerness as a tactical liability.',
              },
            ],
            introducedMeanings: [
              {
                description: 'Performed indifference.',
                targetExcerpt: text,
              },
            ],
            unresolvedMeanings: [],
            emotionalLaborFactors: ['suppression_of_emotion', 'suppression_of_intent', 'semantic_substitution'],
          };
          break;
        case 'cover-letter:default':
          text = `I am deeply energized by the opportunity to align my background with your organization's evolving mission.`;
          semantics = {
            sourceRegister: 'Candid personal motivation',
            targetRegister: 'Earnest institutional aspiration',
            assessment: 'Professional motivation not established.',
            contextualRequirement: 'Institutional persuasion.',
            intervention: 'Translating pragmatic motivation into mission-driven enthusiasm.',
            interventionRequired: true,
            interventionSeverity: 'significant',
            semanticRelationship: 'substitution',
            retainedMeanings: [
              {
                description: 'Intent to apply for the role preserved.',
              },
            ],
            discardedMeanings: [
              {
                description: 'Material or personal necessity omitted.',
                sourceExcerpt: source.slice(0, 120),
                reason: 'Hiring context privileges mission enthusiasm over material need.',
              },
            ],
            introducedMeanings: [
              {
                description: 'Manufactured enthusiasm for organizational mission.',
                targetExcerpt: 'deeply energized by the opportunity to align my background',
              },
            ],
            unresolvedMeanings: [],
            emotionalLaborFactors: ['suppression_of_intent', 'manufactured_enthusiasm', 'identity_reconstruction'],
          };
          break;
        case 'resume:default':
          text = `Spearheaded cross-functional workflows and delivered structured operational documentation`;
          semantics = {
            sourceRegister: 'Plain task description',
            targetRegister: 'Achievement-oriented institutional valuation',
            assessment: 'Insufficient institutional valuation framing.',
            contextualRequirement: 'Demonstration of competence.',
            intervention: 'Reframing everyday tasks into strategic executive accomplishments.',
            interventionRequired: true,
            interventionSeverity: 'moderate',
            semanticRelationship: 'contextual_equivalence',
            retainedMeanings: [
              {
                description: 'Underlying work activity preserved.',
                sourceExcerpt: source.slice(0, 120),
              },
            ],
            discardedMeanings: [
              {
                description: 'Ordinary scale and unglamorous phrasing stripped.',
                reason: 'CV conventions penalize modest self-description.',
              },
            ],
            introducedMeanings: [
              {
                description: 'High-agency executive framing.',
                targetExcerpt: 'Spearheaded cross-functional workflows',
              },
            ],
            unresolvedMeanings: [],
            emotionalLaborFactors: ['register_adjustment', 'manufactured_confidence'],
          };
          break;
        default:
          text = source;
          semantics = {
            sourceRegister: 'Unmediated personal composition',
            targetRegister: 'Unmediated personal composition',
            assessment: 'No intervention necessary.',
            contextualRequirement: 'Preservation of original expression.',
            intervention: 'Preserving the original expression.',
            interventionRequired: false,
            interventionSeverity: 'none',
            semanticRelationship: 'preserved',
            retainedMeanings: [
              {
                description: 'Original expression preserved verbatim.',
                sourceExcerpt: source.slice(0, 120),
                targetExcerpt: source.slice(0, 120),
              },
            ],
            discardedMeanings: [],
            introducedMeanings: [],
            unresolvedMeanings: [],
            emotionalLaborFactors: [],
          };
      }
    }

    if (input.responseMimeType === 'application/json') {
      return {
        text: JSON.stringify({ translatedText: text, semantics }),
        model: 'dev-mock-deterministic',
        provider: 'mock',
        isMock: true,
      };
    }

    return {
      text,
      model: 'dev-mock-deterministic',
      provider: 'mock',
      isMock: true,
    };
  }
}
