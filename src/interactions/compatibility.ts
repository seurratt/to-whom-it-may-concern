import type {
  AppId,
  ContextualProfile,
  InternalClipboardItem,
  SourceContextKind,
} from '../types/os';
import { MAIL_RELATIONSHIPS, type MailRelationship } from './contextualLanguage';

export interface PolicyDescriptor {
  policyKey: string;
  passthrough: boolean;
  destinationLabel: string;
  policyLabel: string;
}

export interface ClipboardSourceDescription {
  isUnknown: boolean;
  sourceApp?: AppId;
  sourceRecipientId?: string;
  sourcePolicyKey?: string;
  sourceRegister?: string;
  sourceContextKind: SourceContextKind;
  sourceRelationship?: string;
  parentEventId?: string;
  wasPreviouslyTranslated: boolean;
  sourceLabel: string;
}

export interface PasteCompatibilityEvaluation {
  compatible: boolean;
  reason:
    | 'passthrough_destination'
    | 'same_policy_context'
    | 'incompatible_policy_context'
    | 'unknown_source_context';
  source: ClipboardSourceDescription;
  destination: PolicyDescriptor;
}

export interface CompatibilityDialogRequest {
  id: string;
  operationKind: 'paste' | 'profile_import';
  title: string;
  description: string;
  sourceLabel: string;
  sourceRegister?: string;
  destinationLabel: string;
  destinationPolicyLabel?: string;
  previewText?: string;
  isUnknownSource?: boolean;
  blockedActionLabel?: string;
  confirmActionLabel?: string;
  cancelActionLabel?: string;
  onEstablish: (signal: AbortSignal) => Promise<void>;
  onCancel?: (hadFailedAttempt: boolean) => void;
}

const KNOWN_POLICY_LABELS: Record<string, string> = {
  'mail:default': 'Professional Correspondence',
  'mail:academic-authority': 'Academic Correspondence (Authority)',
  'mail:hiring-authority': 'Hiring Correspondence (Prospective Employer)',
  'mail:peer': 'Collegial Correspondence (Peer)',
  'messages:mom': 'Family Reassurance (Mom)',
  'messages:best-friend': 'Unfiltered Close-Friend Chat (Claire)',
  'messages:acquaintance': 'Casual Acquaintance Small Talk (Sam)',
  'dating:default': 'Romantic Chat (Felt)',
  'dating:profile': 'Dating Profile Prompt (Felt)',
  'dating:profile-import': 'Romantic Dating Profile (Felt)',
  'cover-letter:default': 'Formal Institutional Cover Letter',
  'resume:default': 'Curriculum Vitae / Résumé Valuation',
  'resume:profile-import': 'Professional Résumé Summary',
  'notes:default': 'Private Unmediated Notes',
  'finder:default': 'Filesystem Archival Classification',
  'mail:incoming': 'Incoming Correspondence',
  'unmediated:original': 'Unmediated Original Expression',
};

export function resolveClientPolicyKey(appId: AppId, recipientId?: string): string {
  const normalized = recipientId || 'default';
  if (appId === 'messages') {
    if (normalized === 'mom' || normalized === 'best-friend' || normalized === 'acquaintance') {
      return `messages:${normalized}`;
    }
    return 'messages:mom';
  }
  if (appId === 'mail') {
    return MAIL_RELATIONSHIPS.includes(normalized as MailRelationship)
      ? `mail:${normalized}`
      : 'mail:default';
  }
  if (appId === 'dating') return 'dating:default';
  if (appId === 'cover-letter') return 'cover-letter:default';
  if (appId === 'resume') return 'resume:default';
  if (appId === 'notes') return 'notes:default';
  if (appId === 'finder') return 'finder:default';
  return `${appId}:${normalized}`;
}

function formatAppLabel(appId: AppId, recipientId?: string, recipientName?: string): string {
  switch (appId) {
    case 'messages': {
      const contact =
        recipientName ||
        (recipientId === 'mom'
          ? 'Mom'
          : recipientId === 'best-friend'
            ? 'Claire'
            : recipientId === 'acquaintance'
              ? 'Sam Kowalski'
              : undefined);
      return contact ? `Messages (${contact})` : 'Messages';
    }
    case 'mail':
      return 'Mail';
    case 'dating':
      return recipientName ? `Felt (${recipientName})` : 'Felt';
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
  }
}

export function getDestinationPolicyDescriptor(
  appId: AppId,
  recipientId?: string,
  recipientName?: string,
): PolicyDescriptor {
  const policyKey = resolveClientPolicyKey(appId, recipientId);
  return {
    policyKey,
    passthrough: appId === 'notes',
    destinationLabel: formatAppLabel(appId, recipientId, recipientName),
    policyLabel: KNOWN_POLICY_LABELS[policyKey] ?? policyKey,
  };
}

export function describeClipboardSource(
  clipboard: InternalClipboardItem | null,
  matchedInternal: boolean,
): ClipboardSourceDescription {
  if (!matchedInternal || !clipboard) {
    return {
      isUnknown: true,
      sourceContextKind: 'unknown',
      wasPreviouslyTranslated: false,
      sourceLabel: 'Unknown external source',
    };
  }

  const resolvedPolicyKey =
    clipboard.sourcePolicyKey ?? resolveClientPolicyKey(clipboard.sourceApp, clipboard.sourceRecipientId);

  const sourceContextKind: SourceContextKind =
    clipboard.sourceContextKind ??
    (clipboard.wasPreviouslyTranslated
      ? 'previously_translated_message'
      : clipboard.sourceApp === 'notes'
        ? 'notes'
        : 'other_context');

  const sourceLabel =
    resolvedPolicyKey === 'unmediated:original'
      ? `${formatAppLabel(clipboard.sourceApp, clipboard.sourceRecipientId)} · Unmediated Original`
      : clipboard.sourceContextKind === 'romantic_profile'
        ? `Felt Profile${clipboard.sourceRelationship ? ` (${clipboard.sourceRelationship.replace(/\s*\(Felt profile\)$/i, '')})` : ''}`
        : formatAppLabel(
            clipboard.sourceApp,
            clipboard.sourceRecipientId,
            clipboard.sourceRelationship,
          );

  const validRegister =
    clipboard.sourceRegister && clipboard.sourceRegister !== 'Unavailable'
      ? clipboard.sourceRegister
      : undefined;

  return {
    isUnknown: false,
    sourceApp: clipboard.sourceApp,
    sourceRecipientId: clipboard.sourceRecipientId,
    sourcePolicyKey: resolvedPolicyKey,
    sourceRegister: validRegister,
    sourceContextKind,
    sourceRelationship: clipboard.sourceRelationship,
    parentEventId: clipboard.parentEventId,
    wasPreviouslyTranslated: Boolean(clipboard.wasPreviouslyTranslated),
    sourceLabel,
  };
}

/**
 * Evaluates contextual compatibility between clipboard provenance and destination policy.
 * Compatibility is determined by policy alignment (e.g. messages:mom !== messages:best-friend),
 * never merely by matching application names.
 */
export function evaluatePasteCompatibility(params: {
  clipboard: InternalClipboardItem | null;
  matchedInternal: boolean;
  destinationAppId: AppId;
  destinationRecipientId?: string;
  destinationRecipientName?: string;
  destinationPassthrough?: boolean;
}): PasteCompatibilityEvaluation {
  const destination = getDestinationPolicyDescriptor(
    params.destinationAppId,
    params.destinationRecipientId,
    params.destinationRecipientName,
  );
  if (params.destinationPassthrough) {
    destination.passthrough = true;
  }

  const source = describeClipboardSource(params.clipboard, params.matchedInternal);

  if (destination.passthrough) {
    return {
      compatible: true,
      reason: 'passthrough_destination',
      source,
      destination,
    };
  }

  if (source.isUnknown) {
    return {
      compatible: false,
      reason: 'unknown_source_context',
      source,
      destination,
    };
  }

  if (source.sourcePolicyKey && source.sourcePolicyKey === destination.policyKey) {
    return {
      compatible: true,
      reason: 'same_policy_context',
      source,
      destination,
    };
  }

  return {
    compatible: false,
    reason: 'incompatible_policy_context',
    source,
    destination,
  };
}

export interface ProfileImportCompatibilityEvaluation {
  compatible: boolean;
  reason: 'passthrough_destination' | 'same_policy_context' | 'incompatible_policy_context';
  sourceLabel: string;
  sourceRegister?: string;
  sourceContextKind: SourceContextKind;
  destinationLabel: string;
  destinationPolicyLabel: string;
}

export function evaluateProfileImportCompatibility(params: {
  sourceProfile: ContextualProfile;
  destinationProfile: ContextualProfile;
}): ProfileImportCompatibilityEvaluation {
  const { sourceProfile, destinationProfile } = params;
  const destinationPassthrough = destinationProfile.appId === 'notes';
  const destinationLabel = formatAppLabel(destinationProfile.appId);
  const destinationPolicyLabel =
    KNOWN_POLICY_LABELS[destinationProfile.policyKey] ?? destinationProfile.context;

  const sourceLabel = `${sourceProfile.label} Profile`;
  const sourceRegister =
    sourceProfile.lastRegister && sourceProfile.lastRegister !== 'Unavailable'
      ? sourceProfile.lastRegister
      : undefined;

  const sourceContextKind: SourceContextKind = sourceProfile.parentEventId
    ? 'previously_translated_message'
    : sourceProfile.appId === 'notes'
      ? 'notes'
      : sourceProfile.appId === 'dating'
        ? 'romantic_profile'
        : 'other_context';

  if (destinationPassthrough) {
    return {
      compatible: true,
      reason: 'passthrough_destination',
      sourceLabel,
      sourceRegister,
      sourceContextKind,
      destinationLabel,
      destinationPolicyLabel,
    };
  }

  if (sourceProfile.policyKey === destinationProfile.policyKey) {
    return {
      compatible: true,
      reason: 'same_policy_context',
      sourceLabel,
      sourceRegister,
      sourceContextKind,
      destinationLabel,
      destinationPolicyLabel,
    };
  }

  return {
    compatible: false,
    reason: 'incompatible_policy_context',
    sourceLabel,
    sourceRegister,
    sourceContextKind,
    destinationLabel,
    destinationPolicyLabel,
  };
}
