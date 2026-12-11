import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { RECORDED_COMPARISON, RECORDED_COMPARISON_CONTEXTS } from '../src/interactions/recordedTranslations.ts';

test('recorded comparison covers each authored Notes line in every context', () => {
  const note = readFileSync('src/applications/NotesApp.tsx', 'utf8');
  for (const row of RECORDED_COMPARISON) {
    const plain = row.original.replace(/’/g, "'");
    assert.ok(note.includes(plain), `authored line present in Notes: ${plain}`);
    for (const c of RECORDED_COMPARISON_CONTEXTS) assert.ok(row.byContext[c.code].text.length > 0);
  }
});

test('Pages and Résumé no longer rewrite during composition', () => {
  const pages = readFileSync('src/applications/CoverLetterApp.tsx', 'utf8');
  assert.match(pages, /autoTranslateMode: 'none'/);
  assert.doesNotMatch(pages, /autoTranslateMode: 'sentence'/);
  const resume = readFileSync('src/applications/ResumeApp.tsx', 'utf8');
  assert.doesNotMatch(resume, /translateBullet/);
  assert.match(resume, /Submit Résumé…/);
});
