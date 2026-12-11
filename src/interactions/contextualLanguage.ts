import type { AppId, ContextualLanguageDescriptor } from '../types/os';

export function isAcademicEmailRecipient(recipientNameOrAddress?: string): boolean {
  if (!recipientNameOrAddress) return false;
  const lower = recipientNameOrAddress.toLowerCase();
  return (
    /\.edu\b/.test(lower) ||
    /\bprof\.?\b/.test(lower) ||
    /\buniversity\b/.test(lower) ||
    /\bharvard\b/.test(lower) ||
    /\bacademic\b/.test(lower) ||
    /\bcommittee\b/.test(lower)
  );
}

export type MailRelationship = 'academic-authority' | 'hiring-authority' | 'peer' | 'default';

export const MAIL_RELATIONSHIPS: readonly MailRelationship[] = [
  'academic-authority',
  'hiring-authority',
  'peer',
  'default',
];

// Established fictional correspondents, keyed by address and display name.
const KNOWN_MAIL_CORRESPONDENTS: Array<[string, MailRelationship]> = [
  ['hlindholm@gsd.harvard.edu', 'academic-authority'],
  ['henrik lindholm', 'academic-authority'],
  ['mpatel@civicsystems.org', 'hiring-authority'],
  ['maya patel', 'hiring-authority'],
  ['jmercer@atelier-north.com', 'peer'],
  ['jordan mercer', 'peer'],
];

function isHiringRecipient(lower: string): boolean {
  return /\b(recruit\w*|talent|hiring|careers?|jobs?|hr|people ops)\b/.test(lower);
}

/**
 * Direction of institutional power between the sender and a Mail recipient.
 * Known correspondents come first; otherwise address heuristics; otherwise an
 * unestablished professional contact.
 */
export function resolveMailRelationship(recipientNameOrAddress?: string): MailRelationship {
  if (!recipientNameOrAddress) return 'default';
  const lower = recipientNameOrAddress.toLowerCase();
  for (const [key, relationship] of KNOWN_MAIL_CORRESPONDENTS) {
    if (lower.includes(key)) return relationship;
  }
  if (isHiringRecipient(lower)) return 'hiring-authority';
  if (isAcademicEmailRecipient(lower)) return 'academic-authority';
  return 'default';
}

const MAIL_POLICY_DESCRIPTIONS: Record<MailRelationship, string> = {
  'academic-authority': 'Academic Authority — Qualified Disagreement',
  'hiring-authority': 'Hiring Authority — Accommodating Candidacy',
  peer: 'Professional Peer — Collegial Directness',
  default: 'Professional Correspondence — Calibrated Deference',
};

/** Utilities and the desktop impose no recipient-specific language. */
export const NO_CONTEXTUAL_LANGUAGE_LABEL = 'No recipient-specific language';

export function deriveContextualLanguage(params: {
  appId: AppId;
  recipientId?: string;
  recipientName?: string;
  viewMode?: 'chat' | 'my-profile' | 'match-profile' | 'profile' | 'bullet' | 'compose' | 'read';
  isDesktopFocused?: boolean;
}): ContextualLanguageDescriptor {
  const { appId, recipientId, recipientName, viewMode, isDesktopFocused } = params;

  if (isDesktopFocused) {
    return {
      code: 'NONE',
      label: 'None',
      determinedBy: 'No active correspondence, document, or profile context is currently established.',
      isUnmediated: false,
      isEstablished: false,
    };
  }

  switch (appId) {
    case 'notes':
      return {
        code: 'PER',
        label: 'Personal / Unmediated',
        determinedBy: 'Input source governed by unmediated personal notes. Translation is not applied.',
        appName: 'Notes',
        recipientLabel: 'Self (Unaddressed)',
        policyKey: 'notes:default',
        policyDescription: 'Unmediated Self (Passthrough)',
        isUnmediated: true,
        isEstablished: true,
      };

    case 'messages': {
      if (recipientId === 'best-friend') {
        return {
          code: 'PLT',
          label: 'Platonic',
          determinedBy: 'Input source determined by active relationship.',
          appName: 'Messages',
          recipientLabel: recipientName ? `${recipientName} (Close friend)` : 'Claire (Best friend)',
          policyKey: 'messages:best-friend',
          policyDescription: 'Radical Familiarity',
          isUnmediated: false,
          isEstablished: true,
        };
      }
      if (recipientId === 'acquaintance') {
        return {
          code: 'ACQ',
          label: 'Acquaintance',
          determinedBy: 'Input source determined by active relationship.',
          appName: 'Messages',
          recipientLabel: recipientName
            ? `${recipientName} (Acquaintance)`
            : 'Sam Kowalski (Acquaintance)',
          policyKey: 'messages:acquaintance',
          policyDescription: 'Pleasant Distance',
          isUnmediated: false,
          isEstablished: true,
        };
      }
      return {
        code: 'FAM',
        label: 'Familial',
        determinedBy: 'Input source determined by active relationship.',
        appName: 'Messages',
        recipientLabel: recipientName ? `${recipientName} (Mother / Parent)` : 'Mom (Mother / Parent)',
        policyKey: 'messages:mom',
        policyDescription: 'Reassurance & Emotional Cushioning',
        isUnmediated: false,
        isEstablished: true,
      };
    }

    case 'dating': {
      if (viewMode === 'my-profile') {
        return {
          code: 'ROM',
          label: 'Romantic',
          determinedBy: 'Input source determined by romantic profile context.',
          appName: 'Felt',
          recipientLabel: 'Your Felt Profile',
          policyKey: 'dating:profile-import',
          policyDescription: 'Romantic Identity Reconstruction',
          isUnmediated: false,
          isEstablished: true,
        };
      }
      if (viewMode === 'match-profile') {
        return {
          code: 'ROM',
          label: 'Romantic',
          determinedBy: 'Viewing romantic match profile in Felt.',
          appName: 'Felt',
          recipientLabel: recipientName ? `${recipientName} (Match profile)` : 'Felt Match',
          policyKey: 'dating:default',
          policyDescription: 'Strategic Detachment & Minimization of Desire',
          isUnmediated: false,
          isEstablished: true,
        };
      }
      return {
        code: 'ROM',
        label: 'Romantic',
        determinedBy: 'Input source determined by active relationship.',
        appName: 'Felt',
        recipientLabel: recipientName ? `${recipientName} (Romantic match)` : 'Felt Match',
        policyKey: 'dating:default',
        policyDescription: 'Strategic Detachment & Minimization of Desire',
        isUnmediated: false,
        isEstablished: true,
      };
    }

    case 'mail': {
      const targetLabel = recipientName || 'Professional contact';
      const relationship = resolveMailRelationship(recipientName);
      const isAcademic = relationship === 'academic-authority';
      return {
        code: isAcademic ? 'ACD' : 'PRO',
        label: isAcademic ? 'Academic' : 'Professional',
        determinedBy: isAcademic
          ? 'Input source determined by active institutional recipient.'
          : 'Input source determined by active correspondence context.',
        appName: 'Mail',
        recipientLabel: targetLabel,
        policyKey: `mail:${relationship}`,
        policyDescription: MAIL_POLICY_DESCRIPTIONS[relationship],
        isUnmediated: false,
        isEstablished: true,
      };
    }

    case 'cover-letter':
      return {
        code: 'PRO',
        label: 'Professional',
        determinedBy: 'Input source determined by institutional hiring document.',
        appName: 'Pages',
        recipientLabel: 'Hiring Committee · Civic Systems Studio',
        policyKey: 'cover-letter:default',
        policyDescription: 'Institutional Persuasion',
        isUnmediated: false,
        isEstablished: true,
      };

    case 'resume':
      return {
        code: 'PRO',
        label: 'Professional',
        determinedBy:
          viewMode === 'profile'
            ? 'Input source determined by institutional profile context.'
            : 'Input source determined by curriculum vitae context.',
        appName: 'Résumé',
        recipientLabel:
          viewMode === 'profile'
            ? 'Résumé Profile Summary'
            : 'Recruiters & Institutional Evaluators',
        policyKey: viewMode === 'profile' ? 'resume:profile-import' : 'resume:default',
        policyDescription:
          viewMode === 'profile' ? 'Institutional Identity Reconstruction' : 'Institutional Valuation',
        isUnmediated: false,
        isEstablished: true,
      };

    case 'finder':
    case 'artifact':
    case 'trash':
    case 'translation-history':
    case 'translation-info':
    case 'translation-settings':
    default:
      return {
        code: 'NONE',
        label: 'None',
        determinedBy: 'No correspondence, document, or profile context is currently governing expression.',
        isUnmediated: false,
        isEstablished: false,
      };
  }
}

export function isExpressionAppId(appId: AppId): boolean {
  return (
    appId === 'mail' ||
    appId === 'messages' ||
    appId === 'dating' ||
    appId === 'cover-letter' ||
    appId === 'resume' ||
    appId === 'notes'
  );
}

/** Every contextual language the workstation knows, in personal → institutional order. */
export const CONTEXTUAL_LANGUAGE_NAMES: ReadonlyArray<{ code: ContextualLanguageDescriptor['code']; name: string }> = [
  { code: 'PER', name: 'Personal' },
  { code: 'FAM', name: 'Familial' },
  { code: 'PLT', name: 'Platonic' },
  { code: 'ACQ', name: 'Acquaintance' },
  { code: 'ROM', name: 'Romantic' },
  { code: 'ACD', name: 'Academic' },
  { code: 'PRO', name: 'Professional' },
];

export function contextualLanguageName(code: ContextualLanguageDescriptor['code']): string | null {
  return CONTEXTUAL_LANGUAGE_NAMES.find((l) => l.code === code)?.name ?? null;
}
