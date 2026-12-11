import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  INSTABILITY_CONFIG,
  capacityFactor,
  chanceFor,
  createFault,
  isLossyOperation,
  minGapMs,
  visibleRegions,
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

test('frequency rises as capacity declines', () => {
  assert.equal(capacityFactor(100), 1);
  assert.equal(capacityFactor(0), 2.5);
  assert.ok(chanceFor(INSTABILITY_CONFIG.lossChance, 100) < chanceFor(INSTABILITY_CONFIG.lossChance, 30));
  assert.ok(chanceFor(INSTABILITY_CONFIG.lossChance, 0) <= INSTABILITY_CONFIG.maxChance);
  assert.equal(minGapMs(100), 6000);
  assert.equal(minGapMs(0), 2500);
  assert.ok(minGapMs(0) >= 2000, 'never more than one disturbance every two seconds');
});

test('faults last 300–500 ms and grow more severe as capacity declines', () => {
  const stats = (capacity: number) => {
    let bands = 0;
    let shift = 0;
    for (let i = 0; i < 2000; i += 1) {
      const fault = createFault(i, capacity, 900);
      assert.ok(fault.durationMs >= 300 && fault.durationMs <= 500);
      assert.ok(fault.bands.length >= 1 && fault.bands.length <= 3);
      for (const band of fault.bands) {
        assert.ok(band.y >= 0 && band.y + band.height <= 900);
        assert.ok(Math.abs(band.dx) >= 3 && Math.abs(band.dx) <= 70);
        assert.ok(band.height >= 14 && band.height <= 140);
      }
      bands += fault.bands.length;
      shift += fault.bands.reduce((sum, b) => sum + Math.abs(b.dx) + b.height, 0);
    }
    return { bands, shift };
  };
  const full = stats(100);
  const depleted = stats(0);
  assert.ok(depleted.bands > full.bands * 1.3);
  assert.ok(depleted.shift > full.shift * 1.3);
  const atFull = Array.from({ length: 500 }, (_, i) => createFault(i, 100, 900));
  assert.ok(atFull.every((f) => f.bands.every((b) => b.dy === 0)), 'no repeated bands at full capacity');
});

test('displacement is rendering-only, Notes stays stable, reduced motion disables it', () => {
  const src = readFileSync('src/desktop/DisplayInstability.tsx', 'utf8');
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(src, /activeAppId === 'notes'/);
  assert.match(src, /feOffset/);
  assert.match(src, /result=\{`notes\$\{i\}`\}/);
  assert.doesNotMatch(src, /transform|translate\(|fetch\(|requestTranslation|feColorMatrix|hue-rotate|opacity/);
  const disclosure = readFileSync('src/desktop/DisclosureSheet.tsx', 'utf8');
  assert.match(disclosure, /Occasional visual disturbances are part of the experience\./);
});

test('only the visible part of Notes is held still', () => {
  const notes = { x: 0, y: 0, width: 100, height: 100 };
  assert.deepEqual(visibleRegions(notes, []), [notes]);
  assert.deepEqual(visibleRegions(notes, [{ x: 200, y: 0, width: 50, height: 50 }]), [notes]);
  assert.deepEqual(visibleRegions(notes, [{ x: -10, y: -10, width: 200, height: 200 }]), []);
  const pieces = visibleRegions(notes, [{ x: 60, y: 20, width: 100, height: 50 }]);
  const area = pieces.reduce((sum, r) => sum + r.width * r.height, 0);
  assert.equal(area, 100 * 100 - 40 * 50);
  for (const r of pieces) assert.ok(r.x + r.width <= 60 || r.y + r.height <= 20 || r.y >= 70);
});
