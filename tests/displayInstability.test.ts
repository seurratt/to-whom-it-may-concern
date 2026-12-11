import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  INSTABILITY_CONFIG,
  capacityFactor,
  createArtifact,
  isLossyOperation,
} from '../src/interactions/displayInstability.ts';

const meaning = (description: string, dimension?: string) => ({ description, dimension }) as never;
const op = (unchanged: boolean, discarded: unknown[]) =>
  ({ unchanged, semantics: { discardedMeanings: discarded } }) as never;

test('only completed translations that discarded substantive meaning count as loss', () => {
  assert.equal(isLossyOperation(op(false, [meaning('Loneliness this semester')])), true);
  assert.equal(isLossyOperation(op(false, [meaning('Casual tone', 'register_marker')])), false);
  assert.equal(isLossyOperation(op(false, [])), false);
  assert.equal(isLossyOperation(op(true, [meaning('Loneliness')])), false);
  assert.equal(isLossyOperation({ unchanged: false, semantics: null } as never), false);
});

test('declining capacity raises frequency gradually, at most double', () => {
  assert.equal(capacityFactor(100), 1);
  assert.equal(capacityFactor(INSTABILITY_CONFIG.lowCapacity), 1);
  assert.equal(capacityFactor(25), 1.5);
  assert.equal(capacityFactor(0), 2);
});

test('artifacts stay brief, thin and slight at any capacity', () => {
  for (const capacity of [100, 40, 0]) {
    for (let i = 0; i < 500; i += 1) {
      const a = createArtifact(i, capacity);
      assert.ok(a.durationMs >= 60 && a.durationMs <= 140);
      assert.ok(a.y >= 0.06 && a.y <= 0.94);
      if (a.kind === 'line') {
        assert.ok(a.height <= 2);
        assert.equal(a.dx, 0);
      } else {
        assert.ok(a.height >= 3 && a.height <= 19);
        assert.ok(Math.abs(a.dx) >= 2 && Math.abs(a.dx) <= 7);
      }
    }
  }
  assert.ok(INSTABILITY_CONFIG.minGapMs >= 2000, 'never more than one artifact every two seconds');
});

test('the display stays stable in Notes, under reduced motion, and never intercepts input', () => {
  const src = readFileSync('src/desktop/DisplayInstability.tsx', 'utf8');
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(src, /activeAppId === 'notes'/);
  assert.equal((src.match(/pointer-events-none/g) ?? []).length, 2);
  assert.doesNotMatch(src, /fetch\(|requestTranslation/);
  const disclosure = readFileSync('src/desktop/DisclosureSheet.tsx', 'utf8');
  assert.match(disclosure, /Occasional visual disturbances are part of the experience\./);
});
