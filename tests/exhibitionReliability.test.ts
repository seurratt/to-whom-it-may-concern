import assert from 'node:assert/strict';
import test from 'node:test';
import { resetReprimandLedger, selectContextualReprimand } from '../src/interactions/correspondence.ts';
import { isSystemLevelFailure, SERVICE_UNAVAILABLE_LINE } from '../src/interactions/serviceStatus.ts';
import { clampWindowToViewport } from '../src/state/windowLayout.ts';
import type { DesktopWindowState, TranslationSemantics } from '../src/types/os.ts';

const semantics = (over: Partial<TranslationSemantics>): TranslationSemantics => ({
  sourceRegister: 'Vulnerable, exhausted disclosure',
  targetRegister: 'Light flirtation',
  assessment: 'a',
  contextualRequirement: 'b',
  intervention: 'c',
  interventionRequired: true,
  interventionSeverity: 'significant',
  semanticRelationship: 'substitution',
  retainedMeanings: [],
  discardedMeanings: [{ description: 'exhaustion', dimension: 'emotional_position' }],
  introducedMeanings: [],
  unresolvedMeanings: [],
  emotionalLaborFactors: ['suppression_of_emotion', 'semantic_substitution'],
  ...over,
});

test('a vulnerable Felt message is never told it is a business transaction', () => {
  for (let i = 0; i < 60; i++) {
    const line = selectContextualReprimand({
      semantics: semantics({}),
      semanticsStatus: 'available',
      unchanged: false,
      policyKey: 'dating:default',
      seed: `s${i}`,
    });
    assert.notEqual(line, 'This is a date, not a business transaction.');
  }
  const formal = selectContextualReprimand({
    semantics: semantics({ sourceRegister: 'Formal, transactional' }),
    semanticsStatus: 'available',
    unchanged: false,
    policyKey: 'dating:default',
    seed: 'x',
  });
  assert.equal(formal, 'This is a date, not a business transaction.');
});

test('reprimands: none on the first crossing, at most one per context per session', () => {
  resetReprimandLedger();
  const base = {
    semantics: semantics({ sourceRegister: 'Formal, transactional' }),
    semanticsStatus: 'available' as const,
    unchanged: false,
    policyKey: 'dating:default',
    sessionId: 'guest-1',
  };
  assert.equal(selectContextualReprimand({ ...base, seed: '1' }), null);
  assert.ok(selectContextualReprimand({ ...base, seed: '2' }));
  assert.equal(selectContextualReprimand({ ...base, seed: '3' }), null);
  // A new guest starts again.
  assert.equal(selectContextualReprimand({ ...base, seed: '4', sessionId: 'guest-2' }), null);
});

test('reprimands require significant, available, changed translations', () => {
  const base = { semanticsStatus: 'available' as const, policyKey: 'messages:mom', seed: 'z' };
  assert.equal(selectContextualReprimand({ ...base, semantics: semantics({ sourceRegister: 'Formal' }), unchanged: true }), null);
  assert.equal(
    selectContextualReprimand({ ...base, semantics: semantics({ sourceRegister: 'Formal', interventionSeverity: 'moderate' }), unchanged: false }),
    null,
  );
});

test('participant-safe failure classification', () => {
  assert.equal(isSystemLevelFailure({ name: 'AbortError' }), false);
  assert.equal(isSystemLevelFailure({ name: 'Error', status: 429 }), false);
  assert.equal(isSystemLevelFailure({ name: 'Error', status: 503 }), true);
  assert.equal(isSystemLevelFailure(new TypeError('Failed to fetch')), true);
  assert.doesNotMatch(SERVICE_UNAVAILABLE_LINE, /gemini|api|key|model|http|error/i);
});

test('windows are clamped inside the usable desktop', () => {
  const w: DesktopWindowState = {
    id: 'dating', title: 'Felt', isOpen: true, isMinimized: false, isMaximized: false,
    x: 520, y: 64, width: 760, height: 580, zIndex: 1, minWidth: 600, minHeight: 460,
  };
  const c = clampWindowToViewport(w, 1200, 706);
  assert.ok(c.x >= 0 && c.x + c.width <= 1200);
  assert.ok(c.y >= 30 && c.y + c.height <= 706 - 80);
  assert.ok(c.minHeight <= c.height && c.minWidth <= c.width);
  assert.equal(clampWindowToViewport(c, 1200, 706), c);
});
