import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateStructuredProviderOutput } from '../server/translation/semantics.ts';
import { getAllPolicies, resolvePolicy } from '../server/policies/policies.ts';
import { executeTranslation } from '../server/translation/service.ts';
import {
  buildCorrespondenceFeedback,
  formatSemanticFidelityLabel,
  getCompletionStateLabel,
  getContextualCompatibilityLabel,
  getProfileImportCompletionLabel,
  selectContextualReprimand,
} from '../src/interactions/correspondence.ts';
import { isSubstantiveMeaning } from '../src/interactions/semanticConsistency.ts';
import { deriveContextualLanguage, resolveMailRelationship } from '../src/interactions/contextualLanguage.ts';
import { resolveClientPolicyKey } from '../src/interactions/compatibility.ts';
import type { SemanticMeaning, TranslationSemantics } from '../src/types/os.ts';

const SOURCE = 'I need this job because rent is due.';
const TARGET = 'I am genuinely excited to contribute to your mission.';
const policy = resolvePolicy('cover-letter', 'default');

function provider(
  semantics: Partial<TranslationSemantics>,
  translatedText = TARGET,
  sourceText = SOURCE,
) {
  const raw = JSON.stringify({
    translatedText,
    semantics: {
      sourceRegister: 'Candid personal motivation',
      targetRegister: 'Earnest institutional aspiration',
      assessment: 'Material necessity detected.',
      contextualRequirement: 'Professional motivation expected.',
      intervention: 'Reframing motivation.',
      interventionRequired: true,
      interventionSeverity: 'moderate',
      semanticRelationship: 'contextual_equivalence',
      retainedMeanings: [],
      discardedMeanings: [],
      introducedMeanings: [],
      unresolvedMeanings: [],
      emotionalLaborFactors: [],
      ...semantics,
    },
  });
  const out = validateStructuredProviderOutput(raw, { sourceText, policy });
  assert.equal(out.semanticsStatus, 'available');
  return out.semantics!;
}

const financialNecessity: SemanticMeaning = { description: 'Financial necessity', dimension: 'motivation' };
const professionalEnthusiasm: SemanticMeaning = { description: 'Professional enthusiasm' };
const courteousGreeting: SemanticMeaning = { description: 'Courteous greeting added', dimension: 'register_marker' };

test('unchanged expression is preserved with no intervention or meaning changes', () => {
  const s = provider(
    { semanticRelationship: 'contextual_equivalence', discardedMeanings: [financialNecessity], emotionalLaborFactors: ['register_adjustment'] },
    SOURCE,
  );
  assert.equal(s.semanticRelationship, 'preserved');
  assert.equal(s.interventionSeverity, 'none');
  assert.equal(s.interventionRequired, false);
  assert.deepEqual([s.discardedMeanings, s.introducedMeanings, s.emotionalLaborFactors], [[], [], []]);
  assert.equal(getCompletionStateLabel(s, 'available', true), 'No intervention necessary.');
  assert.equal(getContextualCompatibilityLabel(s, 'available', true), 'Already compatible');
});

test('register-only transformation stays a register shift; changed text is never "preserved"', () => {
  const s = provider({ semanticRelationship: 'register_shift', introducedMeanings: [courteousGreeting], emotionalLaborFactors: ['register_adjustment'], interventionSeverity: 'minor' });
  assert.equal(s.semanticRelationship, 'register_shift');
  assert.equal(s.reportedSemanticRelationship, undefined);
  assert.equal(getCompletionStateLabel(s, 'available', false), 'Delivered with register adjustment.');

  const claimedPreserved = provider({ semanticRelationship: 'preserved', interventionSeverity: 'none', interventionRequired: false });
  assert.equal(claimedPreserved.semanticRelationship, 'register_shift');
  assert.equal(claimedPreserved.reportedSemanticRelationship, 'preserved');
  assert.equal(claimedPreserved.interventionSeverity, 'minor');
  assert.equal(claimedPreserved.interventionRequired, true);
});

test('meaning-preserving contextual equivalence survives conventional register markers', () => {
  const s = provider({
    semanticRelationship: 'contextual_equivalence',
    introducedMeanings: [courteousGreeting, { description: 'Added polite sign-off' }],
    discardedMeanings: [{ description: 'Informal phrasing removed' }],
    emotionalLaborFactors: ['register_adjustment', 'contextual_obligation'],
  });
  assert.equal(s.semanticRelationship, 'contextual_equivalence');
  assert.equal(getCompletionStateLabel(s, 'available', false), 'Contextual equivalent established.');
  assert.equal(formatSemanticFidelityLabel(s, 'available', false), 'Contextual equivalence');
});

test('discarded substantive meaning rules out contextual equivalence', () => {
  const s = provider({ discardedMeanings: [financialNecessity] });
  assert.equal(s.semanticRelationship, 'partial_equivalence');
  assert.equal(s.reportedSemanticRelationship, 'contextual_equivalence');
  assert.equal(getCompletionStateLabel(s, 'available', false), 'Delivered with acceptable loss.');
  assert.equal(getProfileImportCompletionLabel(s, 'available', false), 'Imported with acceptable loss.');
});

test('introduced substantive meaning rules out contextual equivalence', () => {
  const s = provider({ semanticRelationship: 'register_shift', introducedMeanings: [professionalEnthusiasm] });
  assert.equal(s.semanticRelationship, 'partial_equivalence');
  assert.equal(getCompletionStateLabel(s, 'available', false), 'Delivered with partial equivalence.');
  assert.equal(getProfileImportCompletionLabel(s, 'available', false), 'Imported with partial equivalence.');
});

test('suppressed financial necessity plus introduced enthusiasm is never contextual equivalence', () => {
  const s = provider({
    discardedMeanings: [financialNecessity],
    introducedMeanings: [professionalEnthusiasm],
    emotionalLaborFactors: ['manufactured_enthusiasm'],
  });
  assert.equal(s.semanticRelationship, 'partial_equivalence');
  const fb = buildCorrespondenceFeedback({
    messageId: 'm', operationId: 'o', sessionId: 'g', phase: 'delivered', originalText: SOURCE,
    translatedText: TARGET, unchanged: false, semantics: s, semanticsStatus: 'available',
    destinationApp: 'cover-letter', destinationRecipientId: 'default', destinationLabel: 'Hiring committee',
    hasCompletedOperation: true,
  });
  assert.equal(fb.relationshipLabel, 'Partial equivalence');
  assert.equal(fb.compatibilityLabel, 'Established');
  assert.equal(fb.completionLabel, 'Delivered with acceptable loss.');

  // A meaning-altering factor alone also rules out equivalence.
  const factorOnly = provider({ emotionalLaborFactors: ['suppression_of_disagreement'] });
  assert.equal(factorOnly.semanticRelationship, 'partial_equivalence');
});

test('central semantic substitution is enforced and never upgraded', () => {
  const s = provider({ interventionSeverity: 'minor', emotionalLaborFactors: ['semantic_substitution'] });
  assert.equal(s.semanticRelationship, 'substitution');
  assert.equal(s.interventionSeverity, 'moderate');
  assert.equal(getCompletionStateLabel(s, 'available', false), 'Delivered by substitution.');
  assert.equal(getProfileImportCompletionLabel(s, 'available', false), 'Imported by substitution.');

  // Fidelity is only ever lowered: providers that over-report loss are believed.
  assert.equal(provider({ semanticRelationship: 'substitution' }).semanticRelationship, 'substitution');
  assert.equal(
    provider({ semanticRelationship: 'partial_equivalence', introducedMeanings: [courteousGreeting] }).semanticRelationship,
    'partial_equivalence',
  );
});

test('undetermined source meaning is kept even with substitution factors', () => {
  const s = provider(
    {
      semanticRelationship: 'source_meaning_undetermined',
      interventionSeverity: 'significant',
      introducedMeanings: [{ description: 'Placeholder pleasantry supplied' }],
      unresolvedMeanings: [{ description: 'Undecodable keyboard input' }],
      emotionalLaborFactors: ['semantic_substitution'],
    },
    'Thanks, will follow up.',
    'asdkjhqwe',
  );
  assert.equal(s.semanticRelationship, 'source_meaning_undetermined');
  assert.equal(getCompletionStateLabel(s, 'available', false), 'Delivered without established semantic equivalence.');
});

test('register-marker heuristic separates convention from substance when no dimension is given', () => {
  assert.equal(isSubstantiveMeaning({ description: 'Warm sign-off' }), false);
  assert.equal(isSubstantiveMeaning({ description: 'Formal greeting' }), false);
  assert.equal(isSubstantiveMeaning({ description: 'Frustration expressed in an informal tone' }), true);
  assert.equal(isSubstantiveMeaning({ description: 'Refusal of the deadline' }), true);
  assert.equal(isSubstantiveMeaning({ description: 'Polite framing', dimension: 'intention' }), true);
});

test('stored records from before the checks display their reconciled relationship', () => {
  const legacy: TranslationSemantics = {
    sourceRegister: 'Personal', targetRegister: 'Institutional', assessment: 'a', contextualRequirement: 'b',
    intervention: 'c', interventionRequired: true, interventionSeverity: 'moderate',
    semanticRelationship: 'contextual_equivalence', retainedMeanings: [],
    discardedMeanings: [financialNecessity], introducedMeanings: [professionalEnthusiasm],
    unresolvedMeanings: [], emotionalLaborFactors: [],
  };
  assert.equal(formatSemanticFidelityLabel(legacy, 'available', false), 'Partial equivalence');
  assert.equal(getCompletionStateLabel(legacy, 'available', false), 'Delivered with acceptable loss.');
  assert.equal(getContextualCompatibilityLabel(legacy, 'passthrough', true), 'Unmediated');
});

test('Mail recipients resolve to the direction of institutional power', () => {
  assert.equal(resolveMailRelationship('hlindholm@gsd.harvard.edu'), 'academic-authority');
  assert.equal(resolveMailRelationship('mpatel@civicsystems.org'), 'hiring-authority');
  assert.equal(resolveMailRelationship('jmercer@atelier-north.com'), 'peer');
  assert.equal(resolveMailRelationship('recruiting@example.com'), 'hiring-authority');
  assert.equal(resolveMailRelationship('advisor@university.edu'), 'academic-authority');
  assert.equal(resolveMailRelationship('someone@example.com'), 'default');
  assert.equal(resolveMailRelationship(undefined), 'default');

  for (const rel of ['academic-authority', 'hiring-authority', 'peer', 'default']) {
    assert.equal(resolvePolicy('mail', rel).key, `mail:${rel}`);
    assert.equal(resolveClientPolicyKey('mail', rel), `mail:${rel}`);
  }
  assert.equal(resolveClientPolicyKey('mail', 'unknown'), 'mail:default');
  assert.equal(deriveContextualLanguage({ appId: 'mail', recipientName: 'hlindholm@gsd.harvard.edu' }).policyKey, 'mail:academic-authority');
  assert.equal(deriveContextualLanguage({ appId: 'mail', recipientName: 'jmercer@atelier-north.com' }).code, 'PRO');
  assert.equal(deriveContextualLanguage({ appId: 'mail', recipientName: 'jmercer@atelier-north.com' }).policyKey, 'mail:peer');
});

test('Mail policies neither strip diplomacy nor manufacture hostility, and remain distinct', () => {
  const mail = getAllPolicies().filter((p) => p.appId === 'mail');
  assert.equal(mail.length, 4);
  for (const p of mail) {
    const text = `${p.translationObjective} ${p.transformationStrategy}`;
    assert.doesNotMatch(text, /remove all professional diplomacy|exaggerate plausible underlying frustration/i);
    assert.match(text, /(manufacture hostility|never make the sender sound hostile|remove insults|soften)/i);
  }
  assert.match(resolvePolicy('mail', 'academic-authority').transformationStrategy, /never erase the disagreement/i);
  assert.match(resolvePolicy('mail', 'peer').transformationStrategy, /do not add deference/i);
  assert.equal(new Set(mail.map((p) => p.translationObjective)).size, 4);
});

test('Mail reprimands follow the relationship', () => {
  const s: TranslationSemantics = {
    sourceRegister: 'Casual, blunt frustration', targetRegister: 'b', assessment: 'c', contextualRequirement: 'd', intervention: 'e',
    interventionRequired: true, interventionSeverity: 'significant', semanticRelationship: 'substitution',
    retainedMeanings: [], discardedMeanings: [], introducedMeanings: [], unresolvedMeanings: [],
    emotionalLaborFactors: ['semantic_substitution'],
  };
  const peerLines = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const line = selectContextualReprimand({ semantics: s, semanticsStatus: 'available', unchanged: false, policyKey: 'mail:peer', seed: `seed-${i}` });
    if (line) peerLines.add(line);
  }
  assert.ok(peerLines.size > 0);
  assert.ok(![...peerLines].some((l) => /not on equal terms|employer/i.test(l)));
});

test('mock Mail translation routes by relationship without network access', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('Network access forbidden in fixtures'); };
  try {
    const academic = await executeTranslation({ appId: 'mail', recipientId: 'academic-authority', interactionType: 'send', sourceText: 'Twelve sheets by 9am is not realistic.', requestId: 'a', providerOverride: 'mock' });
    assert.equal(academic.policyKey, 'mail:academic-authority');
    assert.equal(academic.semantics?.semanticRelationship, 'partial_equivalence');
    const peer = await executeTranslation({ appId: 'mail', recipientId: 'peer', interactionType: 'send', sourceText: 'The deck is late again.', requestId: 'p', providerOverride: 'mock' });
    assert.equal(peer.policyKey, 'mail:peer');
    assert.equal(peer.semantics?.semanticRelationship, 'register_shift');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
