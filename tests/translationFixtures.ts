import { estimateEventResourceMetadata } from '../src/state/translationAccounting.ts';
import type { SessionTranslationEvent, TranslationSemantics } from '../src/types/os.ts';

export const semantics: TranslationSemantics = {
  sourceRegister: 'Personal', targetRegister: 'Institutional', assessment: 'Material necessity detected.',
  contextualRequirement: 'Professional motivation expected.', intervention: 'Reframing motivation.',
  interventionRequired: true, interventionSeverity: 'moderate', semanticRelationship: 'substitution',
  retainedMeanings: [], discardedMeanings: [{ description: 'Financial necessity' }],
  introducedMeanings: [{ description: 'Professional enthusiasm' }], unresolvedMeanings: [],
  emotionalLaborFactors: ['manufactured_enthusiasm'],
};
export function event(id: string, patch: Partial<SessionTranslationEvent> = {}): SessionTranslationEvent {
  return {
    id, sessionId: 'guest-a', appId: 'resume', recipientId: 'profile-import', interactionType: 'profile-import',
    initiatingOperation: 'profile-import', sourceApp: 'notes', sourceContextKind: 'notes', sourceRegister: 'Personal',
    destinationApp: 'resume', destinationRecipientId: 'profile-import', destinationRelationship: 'Recruiter',
    destinationRegister: 'Institutional', sourceText: 'I need money.', translatedText: 'I seek professional growth.',
    unchanged: false, revision: 1, timestamp: 1000, latencyMs: 0, policyKey: 'resume:profile-import', policyVersion: '1.0.0',
    provider: 'mock', isMock: true, semantics, semanticsStatus: 'available', translationExplicitlyRequested: false,
    translationRequiredByContext: true, operationId: id, operationClassification: 'completed', countsAsCompletedOperation: true,
    emotionalLaborCost: 15, resourceMetadata: estimateEventResourceMetadata({sourceText:'I need money.',translatedText:'I seek professional growth.',semantics,hasProvenanceLink:false}),
    ...patch,
  };
}

