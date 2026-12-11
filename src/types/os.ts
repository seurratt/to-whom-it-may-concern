export type AppId =
  | 'mail'
  | 'messages'
  | 'dating'
  | 'cover-letter'
  | 'resume'
  | 'notes'
  | 'finder'
  | 'artifact'
  | 'trash'
  | 'translation-history'
  | 'translation-info'
  | 'translation-settings';

export type ContextualLanguageCode =
  | 'PER'
  | 'PRO'
  | 'ACD'
  | 'FAM'
  | 'PLT'
  | 'ACQ'
  | 'ROM'
  | 'NONE';

export interface ContextualLanguageDescriptor {
  code: ContextualLanguageCode;
  label: string;
  determinedBy: string;
  appName?: string;
  recipientLabel?: string;
  policyKey?: string;
  policyDescription?: string;
  isUnmediated: boolean;
  isEstablished: boolean;
}

export interface ActiveTranslationTarget {
  eventId?: string;
  canShowOriginal?: boolean;
  isShowingOriginal?: boolean;
  onShowOriginal?: () => void;
}

export type SessionLifecycleState = 'awaiting_login' | 'active' | 'ending';

export type InteractionType =
  | 'typing'
  | 'phrase'
  | 'paragraph'
  | 'paste'
  | 'profile-import'
  | 'send'
  | 'undo-backtranslate'
  | 'predictive'
  | 'autocorrect';

export type ProviderId = 'gemini' | 'mock' | 'openai' | 'anthropic' | 'ollama';

export type InterventionSeverity = 'none' | 'minor' | 'moderate' | 'significant';

export type SemanticRelationship =
  | 'preserved'
  | 'register_shift'
  | 'contextual_equivalence'
  | 'partial_equivalence'
  | 'substitution'
  | 'unresolved'
  | 'source_meaning_undetermined';

export type EmotionalLaborFactor =
  | 'register_adjustment'
  | 'suppression_of_intent'
  | 'suppression_of_emotion'
  | 'suppression_of_disagreement'
  | 'manufactured_enthusiasm'
  | 'manufactured_reassurance'
  | 'manufactured_confidence'
  | 'contextual_obligation'
  | 'identity_reconstruction'
  | 'semantic_substitution';

export type SourceContextKind =
  | 'unmediated_personal_composition'
  | 'notes'
  | 'previously_translated_message'
  | 'professional_correspondence'
  | 'academic_correspondence'
  | 'romantic_profile'
  | 'other_context'
  | 'unknown';

/**
 * What a recorded meaning concerns. `register_marker` covers conventional
 * presentation (greetings, sign-offs, courtesy formulas, formality, tone
 * markers); every other dimension is substantive.
 */
export type MeaningDimension =
  | 'register_marker'
  | 'intention'
  | 'motivation'
  | 'factual_claim'
  | 'emotional_position'
  | 'relational_stance';

export interface SemanticMeaning {
  description: string;
  dimension?: MeaningDimension;
  sourceExcerpt?: string;
  targetExcerpt?: string;
  reason?: string;
  isInterpretation?: boolean;
}

export interface TranslationSemantics {
  sourceRegister: string;
  targetRegister: string;
  assessment: string;
  contextualRequirement: string;
  intervention: string;
  interventionRequired: boolean;
  interventionSeverity: InterventionSeverity;
  semanticRelationship: SemanticRelationship;
  /** Set only when server-side consistency checks overrode the provider's label. */
  reportedSemanticRelationship?: SemanticRelationship;
  retainedMeanings: SemanticMeaning[];
  discardedMeanings: SemanticMeaning[];
  introducedMeanings: SemanticMeaning[];
  unresolvedMeanings: SemanticMeaning[];
  emotionalLaborFactors: EmotionalLaborFactor[];
}

export type SemanticMetadataStatus =
  | 'available'
  | 'passthrough'
  | 'unavailable'
  | 'malformed_fallback';

export type OperationClassification =
  | 'completed'
  | 'intermediate'
  | 'passthrough';

export interface ApplicationPolicy {
  key: string;
  version: string;
  appId: AppId;
  recipientId: string;
  label: string;
  socialEnvironment: string;
  intendedRelationship: string;
  translationObjective: string;
  transformationStrategy: string;
  degreeOfExaggeration: string;
  linguisticStyle: string;
  outputConstraints: string;
  factualPreservation: string;
  contextRequirements: string;
  passthrough?: boolean;
}

export interface TranslationRequestPayload {
  appId: AppId;
  recipientId?: string;
  recipientName?: string;
  relationshipContext?: string;
  interactionType: InteractionType;
  sourceText: string;
  unitOfTranslation?: 'word' | 'phrase' | 'sentence' | 'paragraph' | 'document';
  conversationContext?: Array<{ sender: 'me' | 'them'; text: string }>;
  documentContext?: string;
  previousAttempts?: string[];
  sourceClipboardApp?: AppId;
  sourceClipboardRecipientId?: string;
  sourceContextKind?: SourceContextKind;
  sourceRelationshipContext?: string;
  sourceProfileId?: string;
  destinationProfileId?: string;
  parentEventId?: string;
  operationId?: string;
  translationExplicitlyRequested?: boolean;
  sessionId?: string;
  requestId: string;
  providerOverride?: ProviderId;
  modelOverride?: string;
}

export interface TranslationResponsePayload {
  requestId: string;
  translatedText: string;
  unchanged: boolean;
  policyKey: string;
  policyVersion: string;
  provider: ProviderId;
  model: string;
  latencyMs: number;
  isMock: boolean;
  semantics: TranslationSemantics | null;
  semanticsStatus: SemanticMetadataStatus;
  translationExplicitlyRequested: boolean;
  translationRequiredByContext: boolean;
  sourceContextKind: SourceContextKind;
  destinationRegister?: string;
}

export interface TranslationResourceMetadata {
  sourceCharCount: number;
  translatedCharCount: number;
  discardedCount: number;
  introducedCount: number;
  unresolvedCount: number;
  estimatedRecordBytes: number;
}

export interface SessionTranslationEvent {
  id: string;
  sessionId: string;
  appId: AppId;
  recipientId: string;
  recipientName?: string;
  interactionType: InteractionType;
  initiatingOperation: InteractionType;
  sourceApp: AppId | 'unknown';
  sourceRecipientId?: string;
  sourceRelationship?: string;
  sourceContextKind: SourceContextKind;
  sourceRegister: string;
  destinationApp: AppId;
  destinationRecipientId: string;
  destinationRelationship: string;
  destinationRegister: string;
  sourceText: string;
  translatedText: string;
  unchanged: boolean;
  revision: number;
  timestamp: number;
  latencyMs: number;
  policyKey: string;
  policyVersion: string;
  provider: ProviderId;
  isMock: boolean;
  semantics: TranslationSemantics | null;
  semanticsStatus: SemanticMetadataStatus;
  translationExplicitlyRequested: boolean;
  translationRequiredByContext: boolean;
  operationId?: string;
  operationClassification: OperationClassification;
  countsAsCompletedOperation: boolean;
  parentEventId?: string;
  sourceProfileId?: string;
  destinationProfileId?: string;
  emotionalLaborCost: number;
  /** Memory, storage and Low Power conditions fixed when the operation was recorded. */
  resourceConditions?: { memory: number; storage: number; lowPower: boolean; multiplier: number };
  resourceMetadata: TranslationResourceMetadata;
  subsequentUserAction?: string;
  deletedTrace?: string;
}

export interface SystemDiscardedMeaningRecord {
  id: string;
  parentEventId: string;
  sessionId: string;
  description: string;
  sourceExcerpt?: string;
  isInterpretation?: boolean;
  originApp: AppId | 'unknown';
  sourceContextKind: SourceContextKind;
  destinationApp: AppId;
  destinationRecipientId: string;
  destinationContext: string;
  reasonForDisposal: string;
  timestamp: number;
  disposalOrigin: 'translation_system';
  disposalState: 'active' | 'emptied';
}

export interface TranslationRequestCounters {
  completedOperations: number;
  intermediateRequests: number;
  passthroughOperations: number;
  failedRequests: number;
  canceledRequests: number;
  supersededRequests: number;
}

export interface InternalClipboardItem {
  text: string;
  sourceApp: AppId;
  sourceRecipientId?: string;
  sourcePolicyKey?: string;
  sourceRegister?: string;
  sourceContextKind?: SourceContextKind;
  sourceRelationship?: string;
  parentEventId?: string;
  wasPreviouslyTranslated?: boolean;
  copiedAt: number;
}

export interface ProfileImportRecord {
  operationId: string;
  eventId?: string;
  sourceProfileId: string;
  sourceApp: AppId;
  sourceLabel: string;
  sourceDescription: string;
  previousDestinationDescription: string;
  resultingDescription: string;
  unchanged: boolean;
  semantics: TranslationSemantics | null;
  semanticsStatus: SemanticMetadataStatus;
  timestamp: number;
}

export interface ContextualProfile {
  id: string;
  appId: AppId;
  context: string;
  policyKey: string;
  label: string;
  currentDescription: string;
  timestamp: number;
  sourceProfileId?: string;
  parentEventId?: string;
  status: 'seeded' | 'participant';
  lastRegister?: string;
  lastImportRecord?: ProfileImportRecord | null;
}

export interface ProfileImportDiscoveryState {
  hasOpenedImportDialog: boolean;
  hasCompletedProfileImport: boolean;
  openedDestinations: AppId[];
  completedDestinations: AppId[];
  promptSeenDestinations: AppId[];
  importCount: number;
}

export interface DesktopWindowState {
  id: AppId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minWidth: number;
  minHeight: number;
}
