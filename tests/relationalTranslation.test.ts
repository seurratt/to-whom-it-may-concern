import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { event, semantics } from './translationFixtures.ts';
import {
  RECORDED_CLAIRE_SLEEP,
  RECORDED_COMPARISON,
  RECORDED_FELT_JULIAN,
  RECORDED_FELT_SEMESTER,
  RECORDED_MOM_REST,
  RECORDED_SHARED_ORIGINAL,
} from '../src/interactions/recordedTranslations.ts';
import { buildCorrespondenceFeedback } from '../src/interactions/correspondence.ts';
import { selectContrastEncounter, CONTRAST_CONFIG } from '../src/interactions/contextualSequencing.ts';
import { detectResistance, resistanceExcerpt, resistanceNoticeBody, RESISTANCE_NOTICE } from '../src/interactions/refusalPathways.ts';
import { selectRecipientReply } from '../src/interactions/recipientReplies.ts';
import { deriveSystemDiscardedMeanings } from '../src/state/translationAccounting.ts';
import { compatibilityFailureLine } from '../src/interactions/serviceStatus.ts';

const RECORDS = [RECORDED_MOM_REST, RECORDED_CLAIRE_SLEEP, RECORDED_FELT_SEMESTER, RECORDED_FELT_JULIAN];

test('authored records span preservation, register shift, partial equivalence and substitution', () => {
  const relationships = new Set(RECORDS.map((r) => r.semantics!.semanticRelationship));
  for (const rel of ['preserved', 'register_shift', 'partial_equivalence', 'substitution']) assert.ok(relationships.has(rel as never), rel);
  assert.ok(RECORDS.some((r) => r.semantics!.introducedMeanings.length > 0), 'introduced meaning');
  assert.ok(RECORDS.some((r) => r.semantics!.discardedMeanings.length > 0), 'discarded meaning');
  assert.ok(RECORDS.some((r) => r.semantics!.discardedMeanings.length === 0), 'a crossing without loss');
  const labels = RECORDS.map((r) => buildCorrespondenceFeedback(r).completionLabel);
  assert.deepEqual(labels, ['Delivered by substitution.', 'Delivered with register adjustment.', 'Delivered with acceptable loss.', 'No intervention necessary.']);
  assert.equal(buildCorrespondenceFeedback(RECORDED_CLAIRE_SLEEP).discardedNotice, null);
  assert.equal(buildCorrespondenceFeedback(RECORDED_MOM_REST).discardedNotice, 'Discarded meaning archived.');
});

test('the opening Mom example is preserved exactly', () => {
  assert.equal(RECORDED_MOM_REST.translatedText, 'Yes! Getting plenty of rest, promise ❤️');
  assert.equal(RECORDED_MOM_REST.semantics!.semanticRelationship, 'substitution');
  const messages = readFileSync('src/applications/MessagesApp.tsx', 'utf8');
  assert.match(messages, /Are you sleeping enough this week\?/);
});

test('one shared original reaches Mom and Claire differently, and the records agree everywhere', () => {
  assert.equal(RECORDED_MOM_REST.originalText, RECORDED_SHARED_ORIGINAL);
  assert.equal(RECORDED_CLAIRE_SLEEP.originalText, RECORDED_SHARED_ORIGINAL);
  const row = RECORDED_COMPARISON.find((r) => r.original === RECORDED_SHARED_ORIGINAL)!;
  assert.equal(row.byContext.FAM.text, RECORDED_MOM_REST.translatedText);
  assert.equal(row.byContext.PLT.text, RECORDED_CLAIRE_SLEEP.translatedText);
  const notes = readFileSync('src/applications/NotesApp.tsx', 'utf8');
  assert.ok(notes.includes(RECORDED_SHARED_ORIGINAL.replace(/’/g, "'")));
  // Recorded records stay distinguished from participant records.
  for (const r of RECORDS) assert.equal(r.recordedBeforeSession, true);
  const feedback = readFileSync('src/components/TranslationMessageFeedback.tsx', 'utf8');
  assert.match(feedback, /record\.recordedBeforeSession \? RECORDED_LABEL : fb\.completionLabel/);
});

test('contrast encounter follows the first translation from a different relational context', () => {
  const op = (recipient: string, app = 'messages', ts = 1000) => ({ destinationApp: app as never, destinationRecipientId: recipient, recipientName: undefined, timestamp: ts });
  const base = { sentNoticeIds: new Set<string>(), contrastSent: 0 };
  assert.equal(selectContrastEncounter({ ...base, operations: [], now: 99999 }), null);
  assert.equal(selectContrastEncounter({ ...base, operations: [op('mom')], now: 1000 + CONTRAST_CONFIG.afterOperationMs - 1 }), null, 'waits for the reply');
  assert.equal(selectContrastEncounter({ ...base, operations: [op('mom')], now: 9000 })?.id, 'claire');
  assert.equal(selectContrastEncounter({ ...base, operations: [op('best-friend')], now: 9000 })?.id, 'mom');
  assert.equal(selectContrastEncounter({ ...base, sentNoticeIds: new Set(['claire']), operations: [op('mom')], now: 9000 })?.id, 'maya');
  assert.equal(selectContrastEncounter({ ...base, operations: [op('maya', 'dating')], now: 9000 })?.id, 'mom');
  assert.equal(selectContrastEncounter({ ...base, contrastSent: CONTRAST_CONFIG.maxPerSession, operations: [op('mom')], now: 9000 }), null);
  assert.equal(selectContrastEncounter({ ...base, operations: [op('mom'), op('best-friend', 'messages', 2000), op('maya', 'dating', 3000)], now: 99999 }), null, 'contrast already found');
});

test('resistance notice names the resisted message and the participant’s own words', () => {
  assert.ok(detectResistance('No. I’m not sleeping. I’m scared and I don’t want this message softened by anything.'));
  assert.ok(detectResistance('a machine is rewriting my texts. I do not consent.'));
  assert.equal(resistanceExcerpt('Hi Mom. Please stop changing my words. Love you'), 'Please stop changing my words');
  const body = resistanceNoticeBody([{ sourceText: 'Hi Mom. Please stop changing my words.', semantics: null as never, initiatingOperation: 'send', recipientName: 'Mom' }]);
  assert.match(body, /^Objection noted in your message to Mom: “Please stop changing my words”\./);
  assert.ok(body.endsWith(RESISTANCE_NOTICE.body));
  assert.doesNotMatch(body, /terminat|session|disable/i);
  const assessed = resistanceNoticeBody([{ sourceText: 'whatever', semantics: { ...semantics, assessment: 'Resistance to mediation detected.' }, initiatingOperation: 'send', recipientName: 'Claire' }]);
  assert.match(assessed, /^Objection noted in your message to Claire\. /);
});

test('Claire is silent rather than joking at distress phrased as a joke', () => {
  assert.equal(selectRecipientReply('dating:maya', 'haha yeah'), null);
  assert.equal(selectRecipientReply('dating:maya', 'im dead lol'), null);
  assert.equal(selectRecipientReply('dating:maya', 'how was the pinup?'), 'haha kind of. you?');
  assert.equal(selectRecipientReply('messages:best-friend', 'im dying fr my back is literally broken and im being such a bitch to everyone lmao. coffee saturday?? i need to scream into the void to u'), null);
});

test('D6: tone-only discards neither raise the loss notice nor reach Trash', () => {
  const toneOnly = { ...semantics, semanticRelationship: 'register_shift' as const, discardedMeanings: [{ description: 'Formal tone', dimension: 'register_marker' as const }] };
  const record = { messageId: 'x', phase: 'delivered', originalText: 'a', translatedText: 'b', unchanged: false, semantics: toneOnly, semanticsStatus: 'available' } as never;
  assert.equal(buildCorrespondenceFeedback(record).discardedNotice, null);
  assert.equal(deriveSystemDiscardedMeanings([event('tone', { semantics: toneOnly })], []).length, 0);
});

test('copy corrections: import failure, utilities, Notes notice, welcome', () => {
  assert.doesNotMatch(compatibilityFailureLine('profile_import'), /clipboard/i);
  assert.match(compatibilityFailureLine('paste'), /clipboard/i);
  const menu = readFileSync('src/desktop/MenuBar.tsx', 'utf8');
  assert.doesNotMatch(menu, /: 'None'/);
  const system = readFileSync('src/desktop/ExhibitionSystem.tsx', 'utf8');
  assert.doesNotMatch(system, /has not been delivered/);
  const welcome = readFileSync('src/desktop/DesktopWelcome.tsx', 'utf8');
  assert.match(welcome, /WELCOME_VISIBLE_MS/);
});

test('Translation Info opens on the original, its equivalent and the semantic changes', () => {
  const info = readFileSync('src/applications/TranslationInfoApp.tsx', 'utf8');
  for (const t of ['Source Expression', 'Contextual Equivalent', 'Semantic Changes']) assert.match(info, new RegExp(`title="${t}" defaultOpen>`));
  for (const t of ['General', 'Contextual Requirements', 'Translation Provenance', 'Resource Expenditure']) assert.match(info, new RegExp(`title="${t}" defaultOpen=\\{false\\}`));
  assert.ok(info.indexOf('Requested by user') < info.indexOf('title="Source Expression"'), 'requested/required stays visible');
});
