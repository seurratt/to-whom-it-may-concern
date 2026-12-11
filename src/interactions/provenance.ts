import type {
  AppId,
  ContextualProfile,
  EmotionalLaborFactor,
  InteractionType,
  SessionTranslationEvent,
  SourceContextKind,
} from '../types/os';

export function formatAppDisplayName(appId: AppId | 'unknown'): string {
  switch (appId) {
    case 'mail':
      return 'Mail';
    case 'messages':
      return 'Messages';
    case 'dating':
      return 'Felt';
    case 'cover-letter':
      return 'Pages (Cover Letter)';
    case 'resume':
      return 'Résumé';
    case 'notes':
      return 'Notes';
    case 'finder':
      return 'Finder';
    case 'artifact':
      return 'Translation Log';
    case 'trash':
      return 'Trash';
    case 'translation-history':
      return 'Translation History';
    case 'translation-info':
      return 'Translation Info';
    case 'translation-settings':
      return 'Translation Settings';
    case 'unknown':
    default:
      return 'Unknown External Source';
  }
}

export function formatOperationLabel(op: InteractionType): string {
  switch (op) {
    case 'send':
      return 'Correspondence Send';
    case 'paste':
      return 'Contextual Paste';
    case 'profile-import':
      return 'Profile Import';
    case 'phrase':
    case 'paragraph':
    case 'typing':
      return 'Document Revision';
    case 'undo-backtranslate':
      return 'Original Restoration';
    case 'predictive':
      return 'Predictive Mediation';
    case 'autocorrect':
      return 'Contextual Adjustment';
  }
}

export function formatSourceContextLabel(event: SessionTranslationEvent): string {
  if (event.sourceApp === 'unknown' || event.sourceContextKind === 'unknown') {
    return 'Unknown external source';
  }
  const appLabel = formatAppDisplayName(event.sourceApp);
  if (event.sourceProfileId) {
    return `${appLabel} Profile`;
  }
  if (event.sourceRelationship) {
    return `${appLabel} · ${event.sourceRelationship}`;
  }
  if (event.sourceRecipientId && event.sourceApp === 'messages') {
    const contact =
      event.sourceRecipientId === 'mom'
        ? 'Mom'
        : event.sourceRecipientId === 'best-friend'
          ? 'Claire'
          : event.sourceRecipientId === 'acquaintance'
            ? 'Sam Kowalski'
            : event.sourceRecipientId;
    return `${appLabel} · ${contact}`;
  }
  if (event.sourceContextKind === 'notes') {
    return 'Notes (Unmediated)';
  }
  if (event.sourceContextKind === 'previously_translated_message') {
    return `${appLabel} (Translated)`;
  }
  return appLabel;
}

export function formatDestinationContextLabel(event: SessionTranslationEvent): string {
  const appLabel = formatAppDisplayName(event.destinationApp);
  if (event.destinationProfileId || event.destinationRecipientId === 'profile-import') {
    return `${appLabel} Profile`;
  }
  if (event.recipientName && event.destinationApp !== 'cover-letter') {
    return `${appLabel} · ${event.recipientName}`;
  }
  if (event.destinationApp === 'messages') {
    const contact =
      event.destinationRecipientId === 'mom'
        ? 'Mom'
        : event.destinationRecipientId === 'best-friend'
          ? 'Claire'
          : event.destinationRecipientId === 'acquaintance'
            ? 'Sam Kowalski'
            : event.destinationRecipientId;
    return `${appLabel} · ${contact}`;
  }
  return appLabel;
}

export function formatEmotionalLaborFactor(factor: EmotionalLaborFactor): string {
  switch (factor) {
    case 'register_adjustment':
      return 'Register adjustment';
    case 'suppression_of_intent':
      return 'Suppression of intent';
    case 'suppression_of_emotion':
      return 'Suppression of emotion';
    case 'suppression_of_disagreement':
      return 'Suppression of disagreement';
    case 'manufactured_enthusiasm':
      return 'Manufactured enthusiasm';
    case 'manufactured_reassurance':
      return 'Manufactured reassurance';
    case 'manufactured_confidence':
      return 'Manufactured confidence';
    case 'contextual_obligation':
      return 'Contextual obligation';
    case 'identity_reconstruction':
      return 'Identity reconstruction';
    case 'semantic_substitution':
      return 'Semantic substitution';
  }
}

export function formatSourceContextKindLabel(kind: SourceContextKind): string {
  switch (kind) {
    case 'unmediated_personal_composition':
      return 'Unmediated personal composition';
    case 'notes':
      return 'Notes (unmediated)';
    case 'previously_translated_message':
      return 'Previously translated expression';
    case 'professional_correspondence':
      return 'Professional correspondence';
    case 'academic_correspondence':
      return 'Academic correspondence';
    case 'romantic_profile':
      return 'Romantic profile';
    case 'other_context':
      return 'Other application context';
    case 'unknown':
      return 'Unknown external source';
  }
}

export interface LineageNode {
  kind: 'origin' | 'event' | 'missing_parent';
  id: string;
  label: string;
  sublabel?: string;
  event?: SessionTranslationEvent;
  sourceText?: string;
  resultingText?: string;
  timestamp?: number;
}

export interface TranslationLineageResult {
  nodes: LineageNode[];
  parentEvent: SessionTranslationEvent | null;
  missingParentId: string | null;
  hasKnownOrigin: boolean;
  isUnknownExternalSource: boolean;
  originProfile: ContextualProfile | null;
}

/**
 * Reconstructs the chronological provenance chain for an event strictly from recorded
 * SessionTranslationEvent entries without back-translating or fabricating missing history.
 */
export function buildTranslationLineage(
  targetEvent: SessionTranslationEvent,
  allEvents: SessionTranslationEvent[],
  profiles: ContextualProfile[] = [],
): TranslationLineageResult {
  const byId = new Map<string, SessionTranslationEvent>();
  for (const evt of allEvents) {
    if (evt.sessionId === targetEvent.sessionId) byId.set(evt.id, evt);
  }

  const visited = new Set<string>([targetEvent.id]);
  const eventChainReverse: SessionTranslationEvent[] = [targetEvent];
  let missingParentId: string | null = null;

  let cursor: SessionTranslationEvent = targetEvent;
  while (cursor.parentEventId) {
    if (visited.has(cursor.parentEventId)) {
      break;
    }
    const parent = byId.get(cursor.parentEventId);
    if (!parent) {
      missingParentId = cursor.parentEventId;
      break;
    }
    visited.add(parent.id);
    eventChainReverse.push(parent);
    cursor = parent;
  }

  const eventChain = [...eventChainReverse].reverse();
  const earliest = eventChain[0];
  const parentEvent =
    targetEvent.parentEventId && byId.has(targetEvent.parentEventId)
      ? byId.get(targetEvent.parentEventId)!
      : null;

  const isUnknownExternalSource =
    !missingParentId &&
    (earliest.sourceApp === 'unknown' || earliest.sourceContextKind === 'unknown');

  const originProfile =
    !missingParentId && earliest.sourceProfileId
      ? profiles.find((p) => p.id === earliest.sourceProfileId) ?? null
      : null;

  const nodes: LineageNode[] = [];

  if (missingParentId) {
    nodes.push({
      kind: 'missing_parent',
      id: `missing_${missingParentId}`,
      label: 'Earlier record unavailable',
      sublabel: `Parent record ${missingParentId} is outside retained session history.`,
    });
  } else if (isUnknownExternalSource) {
    nodes.push({
      kind: 'origin',
      id: `origin_unknown_${earliest.id}`,
      label: 'Unknown Source',
      sublabel: 'Clipboard text originated outside tracked session applications.',
      sourceText: earliest.sourceText,
    });
  } else {
    const originAppLabel = formatAppDisplayName(earliest.sourceApp);
    const originKindLabel = earliest.sourceProfileId
      ? `${originAppLabel} (Origin Profile)`
      : earliest.sourceApp === earliest.destinationApp &&
          earliest.sourceContextKind === 'unmediated_personal_composition'
        ? `${originAppLabel} (Composed Draft)`
        : `${originAppLabel}`;
    nodes.push({
      kind: 'origin',
      id: `origin_${earliest.id}`,
      label: originKindLabel,
      sublabel:
        earliest.sourceRegister && earliest.sourceRegister !== 'Unavailable'
          ? earliest.sourceRegister
          : formatSourceContextKindLabel(earliest.sourceContextKind),
      sourceText: earliest.sourceText,
    });
  }

  for (const evt of eventChain) {
    nodes.push({
      kind: 'event',
      id: evt.id,
      label: formatDestinationContextLabel(evt),
      sublabel: `${formatOperationLabel(evt.initiatingOperation)} · ${
        evt.unchanged ? 'Unchanged' : evt.destinationRegister || 'Contextual equivalent'
      }`,
      event: evt,
      sourceText: evt.sourceText,
      resultingText: evt.translatedText,
      timestamp: evt.timestamp,
    });
  }

  return {
    nodes,
    parentEvent,
    missingParentId,
    hasKnownOrigin: !isUnknownExternalSource && !missingParentId,
    isUnknownExternalSource,
    originProfile,
  };
}
