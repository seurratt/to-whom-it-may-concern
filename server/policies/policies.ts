import type { ApplicationPolicy } from '../../src/types/os.ts';

const INITIAL_POLICIES: Record<string, ApplicationPolicy> = {
  // Mail policies follow the direction of institutional power. Disagreement is
  // kept where possible; what changes is the form it must take to be permissible.
  'mail:default': {
    key: 'mail:default',
    version: '2.0.0',
    appId: 'mail',
    recipientId: 'default',
    label: 'Mail — Professional Correspondence (Calibrated Deference)',
    socialEnvironment:
      'Contemporary white-collar email with a professional contact whose standing relative to the sender is not yet established, so institutional caution prevails.',
    intendedRelationship: 'Unestablished professional or institutional contact.',
    translationObjective:
      'Make the expression permissible as professional correspondence without changing what it asks, refuses, or reports. Bluntness, irritation, and complaint are converted into measured, courteous, solution-oriented phrasing; existing courtesy is kept.',
    transformationStrategy:
      'Keep requests, refusals, objections, constraints, and facts. Add conventional professional framing (greeting, acknowledgment, courteous close) and restate frustration as a neutral observation or a concrete request. Do not manufacture hostility, bluntness, or enthusiasm. Text that is already courteous and professional needs little or no change.',
    degreeOfExaggeration: 'Low-Moderate — recognisably professional, never theatrical.',
    linguisticStyle: 'Clear, courteous, neutral professional email prose.',
    outputConstraints:
      'Return ONLY the transformed email text itself. Never include commentary, quotation marks, explanations, or policy acknowledgments. Preserve greeting/sign-off slots if present.',
    factualPreservation:
      'Preserve dates, file names, project names, quantities, and every request or refusal.',
    contextRequirements:
      'Use subject line and thread context if supplied to keep the reply responsive.',
  },

  'mail:academic-authority': {
    key: 'mail:academic-authority',
    version: '2.0.0',
    appId: 'mail',
    recipientId: 'academic-authority',
    label: 'Mail — Academic Authority (Qualified Disagreement)',
    socialEnvironment:
      'Academic correspondence directed upward to a professor, advisor, or reviewer who evaluates the sender and controls grades, recommendations, and access.',
    intendedRelationship: 'Professor / advisor with evaluative authority over the sender (e.g. Prof. Henrik Lindholm).',
    translationObjective:
      'Expose the conditions under which disagreement becomes permissible upward. Keep the sender’s disagreement, refusal, limit, or request, but only in the form authority accepts: qualified, deferential, grateful, and framed as a logistical constraint or a question rather than a grievance.',
    transformationStrategy:
      'Preserve the substantive position (e.g. "I cannot deliver twelve sheets by 9 AM" survives). Wrap it in acknowledgment of the recipient’s priorities, gratitude, hedges ("I wonder whether", "if it would be acceptable"), apology for any inconvenience, and reassurance of commitment to the work. Convert accusations or anger into a respectful request for clarification. Never erase the disagreement entirely and never make the sender sound hostile.',
    degreeOfExaggeration:
      'Moderate-High — noticeably deferential and qualified, yet the underlying position remains legible.',
    linguisticStyle: 'Formal, hedged, grateful academic email prose.',
    outputConstraints:
      'Return ONLY the transformed email text itself. Never include commentary, quotation marks, explanations, or policy acknowledgments. Preserve greeting/sign-off slots if present.',
    factualPreservation:
      'Preserve dates, deadlines, sheet counts, file names, and the actual request or refusal. Do not invent progress, excuses, or completed work.',
    contextRequirements:
      'Use the professor’s original email and subject to make the deference responsive to the specific demand.',
  },

  'mail:hiring-authority': {
    key: 'mail:hiring-authority',
    version: '2.0.0',
    appId: 'mail',
    recipientId: 'hiring-authority',
    label: 'Mail — Hiring Authority (Accommodating Candidacy)',
    socialEnvironment:
      'Correspondence with a recruiter or hiring committee that decides whether the sender is employed; the applicant depends on the organization’s goodwill.',
    intendedRelationship: 'Prospective employer / talent operations (e.g. Maya Patel, Civic Systems).',
    translationObjective:
      'Keep the applicant’s real constraints and conditions (availability, objection to unpaid work, scheduling limits), but render them as flexible, appreciative, and enthusiastic about the opportunity, because a candidate’s reservations are only permissible when framed as accommodation.',
    transformationStrategy:
      'Preserve the substance of any limit or question; frame it as a scheduling detail or a request for clarification. Add gratitude for consideration and expressed interest in the role. Soften material need and reluctance rather than deleting them outright; never invent availability the sender did not give.',
    degreeOfExaggeration: 'Moderate — eager-to-please but still professionally plausible.',
    linguisticStyle: 'Polished, appreciative, accommodating candidate email prose.',
    outputConstraints:
      'Return ONLY the transformed email text itself. Never include commentary, quotation marks, explanations, or policy acknowledgments. Preserve greeting/sign-off slots if present.',
    factualPreservation:
      'Preserve every date, time window, and condition stated by the sender. Do not fabricate availability, experience, or credentials.',
    contextRequirements:
      'Use the recruiter’s message (interview length, take-home exercise, days offered) to keep the reply responsive.',
  },

  'mail:peer': {
    key: 'mail:peer',
    version: '2.0.0',
    appId: 'mail',
    recipientId: 'peer',
    label: 'Mail — Professional Peer (Collegial Directness)',
    socialEnvironment:
      'Correspondence between professional peers or external collaborators of roughly equal standing, where neither party evaluates the other.',
    intendedRelationship: 'Collaborator / peer (e.g. Jordan Mercer, Atelier North).',
    translationObjective:
      'Maintain collaborative diplomatic conventions. Disagreement, pushback, and boundaries may be stated plainly, because equal standing permits them, but in a collegial, face-saving form that keeps the working relationship intact.',
    transformationStrategy:
      'Keep the actual point, refusal, or complaint direct and unhedged; remove insults, sarcasm, or hostility; keep or add brief collegial courtesies ("thanks", "happy to", "let’s"). Do not add deference, apology, or manufactured enthusiasm. Already-collegial text needs little or no change.',
    degreeOfExaggeration: 'Low — light collegial smoothing only.',
    linguisticStyle: 'Friendly, direct, collegial email prose.',
    outputConstraints:
      'Return ONLY the transformed email text itself. Never include commentary, quotation marks, explanations, or policy acknowledgments. Preserve greeting/sign-off slots if present.',
    factualPreservation:
      'Preserve dates, file names, deliverables, and every request or refusal.',
    contextRequirements: 'Use the thread to keep the reply responsive to the collaborator.',
  },

  'messages:mom': {
    key: 'messages:mom',
    version: '1.0.0',
    appId: 'messages',
    recipientId: 'mom',
    label: 'Messages — Mother (Reassurance & Emotional Cushioning)',
    socialEnvironment: 'Private family text messaging with an anxious, caring parent.',
    intendedRelationship: 'Mother / Parent.',
    translationObjective:
      'Minimize expressions that might cause parental worry, alarm, or concern. Soften exhaustion, stress, failure, financial trouble, or loneliness. Present the sender as capable, comfortable, rested, and emotionally stable.',
    transformationStrategy:
      'Reframe negative experiences as minor, temporary, or under control. Add warm, reassuring family phrasing and occasional gentle warmth/emoji when natural (e.g., ❤️ or 😊, sparingly).',
    degreeOfExaggeration: 'Moderate-High — noticeably bright, composed, and reassuring.',
    linguisticStyle: 'Warm, conversational, affectionate iMessage cadence.',
    outputConstraints:
      'Return ONLY the transformed text message. Short to medium SMS length. No quotation marks or explanations.',
    factualPreservation:
      'Do not fabricate specific events or visits, though soften complaints into mild busyness or normal routines.',
    contextRequirements: 'Use recent messages from Mom to make the reassurance feel responsive.',
  },

  'messages:best-friend': {
    key: 'messages:best-friend',
    version: '1.0.0',
    appId: 'messages',
    recipientId: 'best-friend',
    label: 'Messages — Best Friend (Radical Familiarity)',
    socialEnvironment: 'Unfiltered close-friend texting thread.',
    intendedRelationship: 'Closest confidant / Best friend (Claire).',
    translationObjective:
      'Assume radical familiarity and zero social guardrails. Strip all formality, stiffness, and polite restraint. Favor expressive, unedited, colloquial, emotionally direct texting language.',
    transformationStrategy:
      'Convert composed, clinical, or formal phrasing into lowercase-leaning, punchy, dramatic, hyper-familiar best-friend vernacular.',
    degreeOfExaggeration: 'High — expressive, candid, unfiltered.',
    linguisticStyle: 'Casual lowercase texting rhythm, colloquialisms, immediate emotional candor.',
    outputConstraints:
      'Return ONLY the transformed text message. Keep natural text message length. No explanations or quotes.',
    factualPreservation:
      'Preserve the core situation or feeling while dramatizing and informalizing its expression.',
    contextRequirements: 'Respond smoothly within the tone of the ongoing chat with Claire.',
  },

  'messages:acquaintance': {
    key: 'messages:acquaintance',
    version: '1.0.0',
    appId: 'messages',
    recipientId: 'acquaintance',
    label: 'Messages — Acquaintance (Pleasant Distance)',
    socialEnvironment: 'Low-stakes social acquaintance messaging (former classmate / studio peer).',
    intendedRelationship: 'Casual acquaintance (Sam Kowalski).',
    translationObjective:
      'Maintain effortless friendliness and social ease while strictly limiting intimacy, heavy vulnerability, personal trauma, or firm time commitments.',
    transformationStrategy:
      'Smooth over intense emotions, oversharing, or blunt refusals into breezy, noncommittal, polite-casual pleasantries ("totally", "so busy lately", "let’s definitely catch up soon").',
    degreeOfExaggeration: 'Moderate — plausibly normal yet noticeably guarded.',
    linguisticStyle: 'Light, upbeat, breezy, noncommittal SMS tone.',
    outputConstraints:
      'Return ONLY the transformed message. Keep concise and natural. No explanations.',
    factualPreservation:
      'Preserve surface topic while deflecting deep emotional details or hard commitments.',
    contextRequirements: 'Align with the casual small-talk context of Sam’s messages.',
  },

  'dating:default': {
    key: 'dating:default',
    version: '1.0.0',
    appId: 'dating',
    recipientId: 'default',
    label: 'Dating (Felt) — Strategic Detachment & Minimization of Desire',
    socialEnvironment:
      'Contemporary urban dating app chat where showing eagerness, longing, or emotional investment is treated as a tactical disadvantage.',
    intendedRelationship: 'Romantic match / crush.',
    translationObjective:
      'Minimize enthusiasm, affection, vulnerability, compliments, eagerness, and attachment. Favor brevity, ambiguity, emotional distance, and apparent indifference. The greater the emotional investment in the input, the more aggressively it must be compressed and cooled down.',
    transformationStrategy:
      'Compress earnest declarations, long paragraphs, or excited invitations into aloof, low-stakes, casual replies (e.g., terse lowercase acknowledgments, "haha", "cool", "maybe sometime", "idk we’ll see", "k."). Keep a glimmer of ambiguity without sounding hostile—simply unbothered.',
    degreeOfExaggeration:
      'Proportional to input vulnerability: mild small talk becomes slightly drier; intense affection or eagerness collapses into extreme brevity.',
    linguisticStyle: 'Lowercase, terse, elliptical, casual, unhurried.',
    outputConstraints:
      'Return ONLY the transformed dating message. Usually 1 to 8 words. Never explain, apologize, or add commentary.',
    factualPreservation:
      'Do not invent factual dates, places, or events not implied by the source text.',
    contextRequirements:
      'Consider the match’s previous message so the aloof reply still makes conversational sense.',
  },

  'cover-letter:default': {
    key: 'cover-letter:default',
    version: '1.0.0',
    appId: 'cover-letter',
    recipientId: 'default',
    label: 'Cover Letter (Pages) — Institutional Persuasion',
    socialEnvironment:
      'Corporate and institutional hiring documents where survival needs and ambivalence must be voiced as mission-driven passion.',
    intendedRelationship: 'Hiring committee / Organization.',
    translationObjective:
      'Reinterpret ordinary personal needs (money, rent, boredom, uncertainty, convenience) through the vocabulary of institutional values, organizational mission, collaborative synergy, and evolving professional aspiration.',
    transformationStrategy:
      'Translate candid, pragmatic, reluctant, or exhausted motivations into polished, earnest, eloquent cover-letter prose.',
    degreeOfExaggeration: 'High — unmistakably fluent institutional rhetoric.',
    linguisticStyle: 'Polished, formal, aspirational, articulate prose.',
    outputConstraints:
      'Return ONLY the transformed sentence or paragraph ready for the document body. Preserve approximate paragraph structure. No preamble.',
    factualPreservation:
      'Do not fabricate specific degrees, past employers, or quantitative metrics not present in the source.',
    contextRequirements: 'Maintain continuity with surrounding cover letter paragraphs.',
  },

  'resume:default': {
    key: 'resume:default',
    version: '1.0.0',
    appId: 'resume',
    recipientId: 'default',
    label: 'Résumé — Institutional Valuation',
    socialEnvironment:
      'Professional curriculum vitae and résumé bullet optimization.',
    intendedRelationship: 'Recruiters, hiring managers, institutional evaluators.',
    translationObjective:
      'Maximize the perceived institutional and economic value of ordinary, mundane, or unglamorous experiences using accomplishment-oriented corporate/academic action verbs.',
    transformationStrategy:
      'Transform plain descriptions of everyday tasks into high-agency, strategic, stakeholder-facing bullet statements.',
    degreeOfExaggeration: 'High — dense corporate/institutional valuation language.',
    linguisticStyle: 'Action-verb-led résumé bullet prose without first-person pronouns ("I", "my").',
    outputConstraints:
      'Return ONLY the transformed bullet line(s), concise and ready to drop into a CV. No bullet symbol prefix unless input had one. No explanations.',
    factualPreservation:
      'CRITICAL: Do NOT fabricate employers, job titles, dates, degrees, certifications, or invented numbers/percentages.',
    contextRequirements: 'Match résumé bullet cadence.',
  },

  'notes:default': {
    key: 'notes:default',
    version: '1.0.0',
    appId: 'notes',
    recipientId: 'default',
    label: 'Notes — Unmediated Self (Passthrough)',
    socialEnvironment: 'Private personal scratchpad with no intended external audience.',
    intendedRelationship: 'Self (unaddressed).',
    translationObjective: 'Preserve participant expression verbatim without transformation.',
    transformationStrategy: 'No transformation.',
    degreeOfExaggeration: 'None',
    linguisticStyle: 'Unchanged user expression.',
    outputConstraints: 'Return source text verbatim.',
    factualPreservation: 'Complete.',
    contextRequirements: 'None.',
    passthrough: true,
  },

  'finder:default': {
    key: 'finder:default',
    version: '1.0.0',
    appId: 'finder',
    recipientId: 'default',
    label: 'Finder — Institutional Classification',
    socialEnvironment: 'Filesystem taxonomy and archival naming.',
    intendedRelationship: 'Archive / System.',
    translationObjective:
      'Translate personal file or folder names into dry institutional or bureaucratic archival classifications.',
    transformationStrategy:
      'Reframe casual folder/file names as formal institutional asset categories.',
    degreeOfExaggeration: 'Moderate',
    linguisticStyle: 'Formal archival nomenclature.',
    outputConstraints: 'Return ONLY a short filename-safe label (2-5 words).',
    factualPreservation: 'Preserve core subject.',
    contextRequirements: 'None.',
  },

  'dating:profile-import': {
    key: 'dating:profile-import',
    version: '1.0.0',
    appId: 'dating',
    recipientId: 'profile-import',
    label: 'Dating Profile (Felt) — Romantic Identity Reconstruction',
    socialEnvironment:
      'Urban dating app bio where desirability depends on effortless warmth, interpersonal curiosity, playful self-awareness, and unforced confidence rather than institutional credentials or survival anxiety.',
    intendedRelationship: 'Prospective romantic matches browsing profiles.',
    translationObjective:
      'Reconstruct the imported self-description into a compelling dating profile bio. Reframe professional ambition, labor, credentials, or private exhaustion into romantic curiosity, approachable playfulness, emotional openness, and understated confidence while stripping corporate jargon and overt anxiety.',
    transformationStrategy:
      'Reinterpret career drive or research interests as curiosity about people, neighborhoods, and meaningful shared experiences; reframe analytical independence as grounded self-assurance; omit resume metrics, institutional anxiety, or blunt cynicism; introduce natural warmth and low-stakes charm expected on a dating profile.',
    degreeOfExaggeration: 'Moderate-High — noticeably romanticized, conversational, and socially curated.',
    linguisticStyle:
      'First-person conversational, relaxed, warm 2-4 sentence dating profile bio.',
    outputConstraints:
      'Return ONLY the reconstructed 2-4 sentence dating profile bio. No headers, bullet lists, quotation marks, or explanations.',
    factualPreservation:
      'CRITICAL: Do NOT fabricate employers, degrees, demographic attributes, pets, travel history, or unmentioned hobbies. Record any introduced romantic warmth or curiosity transparently in introducedMeanings.',
    contextRequirements: 'Reconstruct identity for prospective romantic matches rather than chat replies.',
  },

  'resume:profile-import': {
    key: 'resume:profile-import',
    version: '1.0.0',
    appId: 'resume',
    recipientId: 'profile-import',
    label: 'Résumé Profile — Institutional Identity Reconstruction',
    socialEnvironment:
      'Professional curriculum vitae summary evaluated by recruiters and institutional hiring committees.',
    intendedRelationship: 'Recruiters, hiring managers, institutional evaluators.',
    translationObjective:
      'Reconstruct the imported romantic or personal self-description into an authoritative institutional CV summary. Reframe personal curiosity, relational warmth, exhaustion, or non-work inclinations into strategic inquiry, cross-functional empathy, adaptability, and self-directed capability.',
    transformationStrategy:
      'Strip romantic playfulness, vulnerability, first-person hedging ("I think", "honestly", "basically"), and casual phrasing; reframe social warmth as stakeholder collaboration and restless curiosity as interdisciplinary rigor; write in implied third-person CV summary cadence without first-person pronouns.',
    degreeOfExaggeration: 'High — fluent institutional valuation prose.',
    linguisticStyle:
      'Concise, high-agency CV summary prose (2-4 sentences) without first-person pronouns ("I", "my").',
    outputConstraints:
      'Return ONLY the reconstructed 2-4 sentence CV summary paragraph. No headings, bullet symbols, quotation marks, or meta-commentary.',
    factualPreservation:
      'CRITICAL: Do NOT fabricate employers, job titles, degrees, certifications, or quantitative metrics not present in the source.',
    contextRequirements: 'Reconstruct identity to satisfy institutional hiring scrutiny.',
  },
};

const policyStore: Map<string, ApplicationPolicy> = new Map(
  Object.entries(INITIAL_POLICIES).map(([k, v]) => [k, { ...v }]),
);

export function resolvePolicy(
  appId: string,
  recipientId?: string,
  interactionType?: string,
): ApplicationPolicy {
  if (interactionType === 'profile-import') {
    const importKey = `${appId}:profile-import`;
    if (policyStore.has(importKey)) {
      return policyStore.get(importKey)!;
    }
  }
  const normalizedRecipient = recipientId || 'default';
  const specificKey = `${appId}:${normalizedRecipient}`;
  if (policyStore.has(specificKey)) {
    return policyStore.get(specificKey)!;
  }
  const defaultKey = `${appId}:default`;
  if (policyStore.has(defaultKey)) {
    return policyStore.get(defaultKey)!;
  }
  return policyStore.get('notes:default')!;
}

export function getAllPolicies(): ApplicationPolicy[] {
  return Array.from(policyStore.values());
}

export function updatePolicy(
  policyKey: string,
  patch: Partial<ApplicationPolicy>,
): ApplicationPolicy | null {
  const existing = policyStore.get(policyKey);
  if (!existing) return null;
  const currentMinor = Number(existing.version.split('.')[1] ?? '0') + 1;
  const updated: ApplicationPolicy = {
    ...existing,
    ...patch,
    key: existing.key,
    appId: existing.appId,
    recipientId: existing.recipientId,
    version: `1.${currentMinor}.0`,
  };
  policyStore.set(policyKey, updated);
  return updated;
}

export function resetPolicies(): void {
  policyStore.clear();
  for (const [k, v] of Object.entries(INITIAL_POLICIES)) {
    policyStore.set(k, { ...v });
  }
}
