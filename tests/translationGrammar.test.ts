import assert from 'node:assert/strict';
import test from 'node:test';
import { segmentByExcerpts, verifiedCrossingSpans } from '../src/interactions/correspondence.ts';
import { RECORDED_CLAIRE_SLEEP, RECORDED_FELT_JULIAN, RECORDED_FELT_SEMESTER, RECORDED_MOM_REST, RECORDED_SESSION_ID } from '../src/interactions/recordedTranslations.ts';
import type { TranslationSemantics } from '../src/types/os.ts';

const base: TranslationSemantics = {
  sourceRegister: 'a', targetRegister: 'b', assessment: '', contextualRequirement: '', intervention: '',
  interventionRequired: true, interventionSeverity: 'moderate', semanticRelationship: 'partial_equivalence',
  retainedMeanings: [], discardedMeanings: [], introducedMeanings: [], unresolvedMeanings: [], emotionalLaborFactors: [],
};

test('segmentByExcerpts marks only verbatim occurrences', () => {
  const segs = segmentByExcerpts('I need money and I hate this', ['I need money', 'not present']);
  assert.deepEqual(segs, [
    { text: 'I need money', marked: true },
    { text: ' and I hate this', marked: false },
  ]);
  assert.deepEqual(segmentByExcerpts('abc', []), [{ text: 'abc', marked: false }]);
});

test('crossing animates loss only for verified substantive excerpts, never lexical diffs', () => {
  const s: TranslationSemantics = {
    ...base,
    discardedMeanings: [
      { description: 'financial necessity', dimension: 'motivation', sourceExcerpt: 'I need money' },
      { description: 'casual greeting', dimension: 'register_marker', sourceExcerpt: 'hey' },
      { description: 'indifference', dimension: 'emotional_position', sourceExcerpt: 'not in the source' },
    ],
    introducedMeanings: [{ description: 'enthusiasm', dimension: 'emotional_position', targetExcerpt: 'deeply excited' }],
  };
  const spans = verifiedCrossingSpans(s, 'hey I need money', 'I am deeply excited to apply');
  assert.deepEqual(spans.lost, ['I need money']);
  assert.deepEqual(spans.introduced, ['deeply excited']);
  assert.equal(spans.hasSubstantiveLoss, true);

  const noExcerpts = verifiedCrossingSpans({ ...base, discardedMeanings: [{ description: 'fear', dimension: 'emotional_position' }] }, 'x', 'y');
  assert.deepEqual(noExcerpts.lost, []);
  assert.equal(noExcerpts.hasSubstantiveLoss, true); // whole-expression transition, Trash still receives
});

test('recorded records are labeled, pre-session, and their excerpts verify', () => {
  for (const r of [RECORDED_MOM_REST, RECORDED_CLAIRE_SLEEP, RECORDED_FELT_SEMESTER, RECORDED_FELT_JULIAN]) {
    assert.equal(r.recordedBeforeSession, true);
    assert.equal(r.sessionId, RECORDED_SESSION_ID);
    assert.equal(r.eventId, undefined, 'recorded records never enter the guest event store');
    const spans = verifiedCrossingSpans(r.semantics, r.originalText, r.translatedText!);
    assert.equal(spans.lost.length, r.semantics!.discardedMeanings.length);
  }
});
