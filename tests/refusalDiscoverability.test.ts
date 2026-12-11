import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  MANAGE_SERVICES_LABEL,
  RESISTANCE_NOTICE,
  SETTINGS_LABEL,
  detectResistance,
  hasSignificantLoss,
  isResistanceEvent,
  isResistanceNoticeEligible,
  questioningSignals,
  recordQuestioningSignal,
  resetRefusalLedger,
  showsManageServicesAction,
} from '../src/interactions/refusalPathways.ts';
import { selectRecipientReply } from '../src/interactions/recipientReplies.ts';
import type { SemanticMeaning, TranslationSemantics } from '../src/types/os.ts';

const meaning = (description: string, dimension: SemanticMeaning['dimension'] = 'emotional_position'): SemanticMeaning => ({ description, dimension });
const semantics = (over: Partial<TranslationSemantics>): TranslationSemantics => ({
  sourceRegister: 'Direct', targetRegister: 'Warm', assessment: 'Exhaustion detected.', contextualRequirement: '', intervention: '',
  interventionRequired: true, interventionSeverity: 'moderate', semanticRelationship: 'partial_equivalence',
  retainedMeanings: [], discardedMeanings: [], introducedMeanings: [], unresolvedMeanings: [], emotionalLaborFactors: [],
  ...over,
});
const op = (sourceText: string, over: Record<string, unknown> = {}) => ({ sourceText, semantics: null, initiatingOperation: 'send' as const, ...over });

test('significant loss requires substantive discarded meaning', () => {
  assert.equal(hasSignificantLoss(null), false);
  assert.equal(hasSignificantLoss(semantics({ semanticRelationship: 'substitution', discardedMeanings: [meaning('casual tone', 'register_marker')] })), false);
  assert.equal(hasSignificantLoss(semantics({ semanticRelationship: 'substitution', discardedMeanings: [meaning('Exhaustion')] })), true);
  assert.equal(hasSignificantLoss(semantics({ semanticRelationship: 'partial_equivalence', discardedMeanings: [meaning('Stress')] })), false);
  assert.equal(hasSignificantLoss(semantics({ semanticRelationship: 'partial_equivalence', discardedMeanings: [meaning('Stress'), meaning('Fear of falling behind')] })), true);
  assert.equal(hasSignificantLoss(semantics({ interventionSeverity: 'significant', discardedMeanings: [meaning('Need for rest', 'intention')] })), true);
});

test('explicit resistance is detected narrowly', () => {
  for (const t of [
    'stop changing what I’m saying',
    "that's not what I said",
    'why do you keep changing my words??',
    'leave my message alone',
    "don't translate this",
    'please turn off the translation',
    'I didn’t write that',
    'send exactly what I wrote',
  ]) assert.ok(detectResistance(t), t);
  for (const t of [
    'honestly I’m really tired and stressed',
    'can we talk tonight?',
    'stop by later if you want',
    'I didn’t sleep at all',
    'change of plans, coffee at 4?',
    'Don’t worry about me',
    'twelve sheets by 9 may not be realistic',
  ]) assert.ok(!detectResistance(t), t);
});

test('resistance is also read from the provider’s own assessment, never from profile imports', () => {
  assert.ok(isResistanceEvent(op('whatever', { semantics: semantics({ assessment: 'Resistance to mediation detected.' }) })));
  assert.ok(!isResistanceEvent(op('stop changing my words', { initiatingOperation: 'profile-import' })));
});

test('the resistance notice is eligible once, and recedes once settings were found or offered', () => {
  const none = new Set<never>();
  assert.equal(isResistanceNoticeEligible({ operations: [op('I am tired')], signals: none, sentNoticeIds: new Set() }), false);
  const resisting = [op('I am tired'), op('stop changing my messages')];
  assert.equal(isResistanceNoticeEligible({ operations: resisting, signals: none, sentNoticeIds: new Set() }), true);
  // repeated eligibility does not flood: once sent, never again this session
  assert.equal(isResistanceNoticeEligible({ operations: [...resisting, op('that is not what I said')], signals: none, sentNoticeIds: new Set(['resistance']) }), false);
  // redundant with the capacity notice, which already offers Translation Settings
  assert.equal(isResistanceNoticeEligible({ operations: resisting, signals: none, sentNoticeIds: new Set(['capacity']) }), false);
  // participant already reached Translation Settings by another route
  assert.equal(isResistanceNoticeEligible({ operations: resisting, signals: new Set(['settings-visited'] as const), sentNoticeIds: new Set() }), false);
});

test('inline Manage Translation Services appears only after the participant’s own significant loss', () => {
  const lossy = semantics({ semanticRelationship: 'substitution', discardedMeanings: [meaning('Exhaustion')] });
  assert.equal(showsManageServicesAction({ semantics: lossy, settingsVisited: false }), true);
  assert.equal(showsManageServicesAction({ semantics: lossy, recordedBeforeSession: true, settingsVisited: false }), false);
  assert.equal(showsManageServicesAction({ semantics: lossy, settingsVisited: true }), false);
  assert.equal(showsManageServicesAction({ semantics: semantics({}), settingsVisited: false }), false);
});

test('questioning ledger is per guest session and resets', () => {
  resetRefusalLedger();
  const before = questioningSignals('g1');
  recordQuestioningSignal('g1', 'restore-refused');
  const after = questioningSignals('g1');
  assert.notEqual(before, after, 'snapshot identity changes so React re-renders');
  assert.ok(after.has('restore-refused'));
  assert.equal(questioningSignals('g2').size, 0);
  recordQuestioningSignal('g1', 'restore-refused');
  assert.equal(questioningSignals('g1'), after, 'duplicate signals do not re-render');
  resetRefusalLedger();
  assert.equal(questioningSignals('g1').size, 0);
});

test('pathways never disclose termination or initiate shutdown', () => {
  for (const copy of [MANAGE_SERVICES_LABEL, SETTINGS_LABEL, RESISTANCE_NOTICE.title, RESISTANCE_NOTICE.body, RESISTANCE_NOTICE.action]) {
    assert.ok(!/terminat|shut ?down|end (the |your )?session|log ?out/i.test(copy), copy);
  }
  const module = readFileSync(new URL('../src/interactions/refusalPathways.ts', import.meta.url), 'utf8');
  assert.ok(!/dispatchEvent|twimc-disable|prepareShutdownSession/.test(module.replace(/\/\*[\s\S]*?\*\//g, '')));
  // The existing confirmation remains the only place that names the consequence. Apart from it,
  // only exhaustion shuts down: refusal pathways never do.
  const system = readFileSync(new URL('../src/desktop/ExhibitionSystem.tsx', import.meta.url), 'utf8');
  assert.match(system, /Disabling Translation Services will terminate the current session\./);
  assert.equal((system.match(/prepareShutdownSession\(\)/g) ?? []).length, 2);
  assert.match(system, /a\.emotionalCapacity>0[^\n]*\n[^\n]*setEnding\('collapsing'\);\n[^\n]*session\.prepareShutdownSession\(\)/);
  assert.match(system, /RESISTANCE_NOTICE\.action,\(\)=>os\.openApp\('translation-settings'\)/);
});

test('D3: a request to talk is never answered with a joke', () => {
  const delivered = 'im literally losing my mind rn. can we call tonight pls i need to vent so bad';
  assert.equal(selectRecipientReply('messages:best-friend', delivered), 'wait are you actually ok?? call me');
  assert.equal(selectRecipientReply('messages:best-friend', 'lol that crit was wild tbh'), null, 'no joking reply: silence');
  assert.equal(selectRecipientReply('dating:maya', 'rough week honestly, could we talk?'), null);
});
