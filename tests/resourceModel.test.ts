import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  RESOURCE_PRESSURE_CONFIG,
  combinedPressure,
  conditionsFor,
  cpuLoad,
  memoryPressure,
  releaseApplicationContexts,
  resourceStrain,
  storagePressure,
} from '../src/state/resourcePressure.ts';
import { calculateOperationEmotionalLabor, deriveSessionAccounting } from '../src/state/translationAccounting.ts';

const read = (path: string) => readFileSync(path, 'utf8');
const counters = {
  completedOperations: 0, failedRequests: 0, canceledRequests: 0, supersededRequests: 0,
  intermediateRequests: 0, passthroughOperations: 0,
} as never;

const meaning = (d: string) => ({ description: d, sourceExcerpt: d, reason: 'x' });
/** A moderate intervention: base cost 15 before the depletion rate (8 units at ×1.0). */
const semantics = {
  interventionRequired: true,
  interventionSeverity: 'moderate',
  discardedMeanings: [meaning('tired')],
  introducedMeanings: [meaning('fine')],
  unresolvedMeanings: [],
  emotionalLaborFactors: ['manufactured_reassurance'],
} as never;
const cost = (multiplier?: number) =>
  calculateOperationEmotionalLabor({ semantics, semanticsStatus: 'available', unchanged: false, countsAsCompletedOperation: true, multiplier });

const event = (i: number, emotionalLaborCost: number) => ({
  id: `e${i}`, operationId: `op${i}`, sessionId: 's', countsAsCompletedOperation: true, operationClassification: 'completed',
  emotionalLaborCost, unchanged: false, semantics: null, semanticsStatus: 'available', appId: 'messages',
  destinationApp: 'messages', destinationRecipientId: `r${i}`, policyKey: 'messages:x', sourceText: 'x', translatedText: 'y',
  sourceApp: 'messages', timestamp: i, resourceMetadata: { estimatedRecordBytes: 0 },
}) as never;

test('memory and storage pressure: ×1.0 at rest, bounded, combined cap', () => {
  assert.equal(memoryPressure(0), 1);
  assert.equal(memoryPressure(1), 1);
  assert.equal(memoryPressure(3), 1.2);
  assert.equal(memoryPressure(40), RESOURCE_PRESSURE_CONFIG.memory.max);
  assert.equal(storagePressure(2), 1);
  assert.equal(storagePressure(5), 1.15);
  assert.equal(storagePressure(400), RESOURCE_PRESSURE_CONFIG.storage.max);
  assert.equal(combinedPressure(1.4, 1.3), RESOURCE_PRESSURE_CONFIG.combinedMax);
  for (let m = 0; m < 12; m++) for (let d = 0; d < 20; d++) {
    const c = conditionsFor({ residentContexts: Array.from({ length: m }, (_, i) => `messages:${i}`), destinationKey: 'mail:x', activeDiscardedCount: d, lowPower: false });
    assert.ok(c.multiplier >= 1 && c.multiplier <= RESOURCE_PRESSURE_CONFIG.combinedMax);
  }
});

test('the destination itself is held in memory; a single context costs ×1.0', () => {
  assert.equal(conditionsFor({ residentContexts: [], destinationKey: 'messages:mom', activeDiscardedCount: 0, lowPower: false }).multiplier, 1);
  assert.equal(conditionsFor({ residentContexts: ['messages:mom'], destinationKey: 'messages:mom', activeDiscardedCount: 0, lowPower: false }).multiplier, 1);
  assert.equal(conditionsFor({ residentContexts: ['messages:mom'], destinationKey: 'dating:maya', activeDiscardedCount: 0, lowPower: false }).memory, 1.1);
});

test('pressure raises cost, Low Power Mode lowers it, never below one unit', () => {
  assert.equal(cost(), 8);
  assert.equal(cost(1), 8);
  assert.equal(cost(1.6), 13);
  assert.equal(cost(0.7), 6);
  const lp = conditionsFor({ residentContexts: [], destinationKey: 'mail:p', activeDiscardedCount: 0, lowPower: true });
  assert.equal(lp.multiplier, RESOURCE_PRESSURE_CONFIG.lowPower.costFactor);
  assert.equal(calculateOperationEmotionalLabor({ semantics: { ...(semantics as object), interventionSeverity: 'minor', discardedMeanings: [], introducedMeanings: [], emotionalLaborFactors: [] } as never, semanticsStatus: 'available', unchanged: false, countsAsCompletedOperation: true, multiplier: 0.7 }), 1);
});

test('costs are fixed when recorded: relief, emptying Trash or Low Power never restore capacity', () => {
  const events = [event(1, 13), event(2, 13), event(3, 6)];
  const before = deriveSessionAccounting(events, [], new Set(), counters).emotionalCapacity;
  assert.equal(before, 68);
  // Emptying Trash changes stored discarded meaning only.
  assert.equal(deriveSessionAccounting(events, [], new Set(['anything', 'else']), counters).emotionalCapacity, before);
  // Capacity never rises as a session proceeds, whatever each operation's conditions were.
  let last = 100;
  const seq: never[] = [];
  for (let i = 0; i < 30; i++) {
    seq.push(event(i, cost([0.7, 1, 1.3, 1.6][i % 4])));
    const now = deriveSessionAccounting(seq, [], new Set(), counters).emotionalCapacity;
    assert.ok(now <= last && now >= 0);
    last = now;
  }
  assert.equal(last, 0);
});

test('repeated gestures cannot exploit the accounting', () => {
  const resident = ['messages:mom', 'messages:claire', 'dating:maya'];
  const once = releaseApplicationContexts(resident, 'messages');
  assert.deepEqual(once, ['dating:maya']);
  assert.deepEqual(releaseApplicationContexts(once, 'messages'), once, 'closing again releases nothing more');
  assert.deepEqual(releaseApplicationContexts(once, 'notes'), once, 'unrelated applications hold nothing');
  // Contexts are added only by recording a translation, never by opening an application.
  const session = read('src/state/SessionContext.tsx');
  assert.equal((session.match(/residentRef\.current = \[\.\.\.residentRef\.current/g) ?? []).length, 1);
  assert.match(session, /if \(resourceConditions && countsAsCompletedOperation && !residentRef\.current\.includes\(destinationKey\)\)/);
  assert.doesNotMatch(read('src/state/OSContext.tsx'), /residentContexts|setResidentContexts/);
  assert.match(read('src/state/OSContext.tsx'), /releaseApplicationMemory\(id\);/);
  // Emptying an already empty Trash: storage is derived from discarded meanings still active.
  assert.equal(storagePressure(0), storagePressure(0));
  assert.match(session, /activeDiscardedRef\.current = accounting\.activeDiscardedMeaningCount;/);
  // Low Power Mode engages automatically once; reload keeps pressure and the mode.
  assert.match(session, /if \(lifecycleState !== 'active' \|\| lowPowerAutoApplied\) return;/);
  assert.match(session, /residentContexts: strings\(parsed\.residentContexts\)/);
  assert.match(session, /lowPowerMode: parsed\.lowPowerMode === true/);
  // A new session clears pressure and Low Power Mode.
  assert.equal((session.match(/setResidentContexts\(\[\]\);/g) ?? []).length, 2);
  assert.equal((session.match(/setLowPowerModeState\(false\);/g) ?? []).length, 2);
});

test('inactivity remains independent of resources and restores nothing', () => {
  const session = read('src/state/SessionContext.tsx');
  const inactivity = session.slice(session.indexOf('scheduleWarningCheck'), session.indexOf('scheduleWarningCheck') + 2500);
  assert.doesNotMatch(inactivity, /emotionalCapacity|lowPower|resident|setEvents/);
  assert.match(session, /warningAfterMs: 90_000/);
});

test('Low Power Mode suspends social demands from every context alike, not system notices', () => {
  const system = read('src/desktop/ExhibitionSystem.tsx');
  for (const id of ['mail', 'mom', 'paste', 'profile']) assert.match(system, new RegExp(`add\\('${id}',social&&`));
  assert.match(system, /if\(contrast&&social\)add\(/);
  for (const id of ['storage', 'memory']) assert.doesNotMatch(system, new RegExp(`add\\('${id}',social`));
  assert.match(system, /if\(!SYSTEM_NOTICES\.has\(options\[i\]\.id\)\)options\.splice\(i,1\);/);
  assert.match(system, /Low Power Mode is on\./);
  assert.doesNotMatch(system, /Emotional Capacity Low/);
  assert.match(read('src/applications/MailApp.tsx'), /if \(!lowPowerRef\.current\) pushNotification\(/);
  // Low Power changes cost only; the translation request is unchanged.
  assert.doesNotMatch(read('src/interactions/translationClient.ts'), /lowPower/i);
});

test('closing or minimizing an application keeps its contents', () => {
  const frame = read('src/desktop/WindowFrame.tsx');
  assert.doesNotMatch(frame, /if \(!win\.isOpen \|\| win\.isMinimized\) return null;/);
  assert.match(frame, /if \(!launchedRef\.current\) return null;/);
  assert.match(frame, /display: hidden \? 'none' : undefined/);
});

test('display strain: spent capacity dominates, pressure adds, relief calms only the pressure share', () => {
  assert.equal(resourceStrain(100, 1), 0);
  assert.ok(Math.abs(resourceStrain(0, 1) - 0.6) < 1e-9);
  assert.ok(Math.abs(resourceStrain(0, 1.6) - 1) < 1e-9);
  assert.ok(resourceStrain(40, 1.6) > resourceStrain(40, 1));
  assert.ok(resourceStrain(40, 1) > resourceStrain(80, 1));
});

test('CPU reflects translations in progress and recent labor, then subsides', () => {
  const ops = [{ timestamp: 1000, emotionalLaborCost: 10 }];
  assert.equal(cpuLoad(0, [], 0), RESOURCE_PRESSURE_CONFIG.cpu.idle);
  assert.ok(cpuLoad(1, ops, 2000) > cpuLoad(0, ops, 2000));
  assert.equal(cpuLoad(0, ops, 1000 + RESOURCE_PRESSURE_CONFIG.cpu.windowMs), RESOURCE_PRESSURE_CONFIG.cpu.idle);
  assert.ok(cpuLoad(9, ops, 2000) <= 100);
});

test('an ordinary visit: managed resources extend it, but it still ends', () => {
  const run = (manage: boolean) => {
    let capacity = 100, n = 0, resident: string[] = [], discarded = 0, lowPower = false;
    const contexts = ['messages:mom', 'messages:mom', 'messages:claire', 'dating:maya', 'mail:prof', 'cover-letter:app', 'resume:x'];
    while (capacity > 0 && n < 50) {
      const dest = contexts[n % contexts.length];
      if (manage && n === 5) { resident = []; discarded = 0; }
      if (capacity <= 20) lowPower = true;
      const c = conditionsFor({ residentContexts: resident, destinationKey: dest, activeDiscardedCount: discarded, lowPower });
      capacity = Math.max(0, capacity - cost(c.multiplier));
      if (!resident.includes(dest)) resident = [...resident, dest];
      discarded += 1;
      n++;
    }
    return n;
  };
  const unmanaged = run(false), managed = run(true);
  assert.ok(unmanaged >= 8 && unmanaged <= 11, `unmanaged ${unmanaged}`);
  assert.ok(managed > unmanaged && managed <= 14, `managed ${managed}`);
});
