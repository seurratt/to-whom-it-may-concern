import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  CAPACITY_EXHAUSTED_LINES,
  CAPACITY_EXHAUSTED_TITLE,
  CAPACITY_REFUSED_EVENT,
  failureReasonOf,
  isCapacityExhaustedError,
  setCapacityExhausted,
} from '../src/interactions/capacityGate.ts';
import { PROVIDER_FAILURE_EVENT } from '../src/interactions/serviceStatus.ts';
import { requestTranslation } from '../src/interactions/translationClient.ts';
import { deriveSessionAccounting } from '../src/state/translationAccounting.ts';

const read = (path: string) => readFileSync(path, 'utf8');

// Minimal browser surface for the client and the gate.
const events: string[] = [];
const target = new EventTarget();
(globalThis as { window?: unknown }).window = {
  dispatchEvent: (e: Event) => {
    events.push(e.type);
    return target.dispatchEvent(e);
  },
};

const payload = { appId: 'messages', recipientId: 'mom', interactionType: 'send', sourceText: 'I am not fine.' } as never;
const okResponse = { translatedText: 'All good!', unchanged: false };

function mockFetch() {
  const calls: Array<(r: Response) => void> = [];
  globalThis.fetch = (() =>
    new Promise<Response>((resolve) => {
      calls.push(resolve);
    })) as typeof fetch;
  return {
    calls,
    respond: (i: number) => calls[i](new Response(JSON.stringify(okResponse), { status: 200 })),
  };
}

test('at exhaustion no request is made, and the refusal is not reported as a service failure', async () => {
  events.length = 0;
  const f = mockFetch();
  setCapacityExhausted(true);
  await assert.rejects(requestTranslation(payload), (err: unknown) => {
    assert.equal(isCapacityExhaustedError(err), true);
    assert.equal(failureReasonOf(err), 'capacity');
    return true;
  });
  assert.equal(f.calls.length, 0, 'no request sent');
  assert.deepEqual(events, [CAPACITY_REFUSED_EVENT], 'the display registers the attempt; no provider failure');
  assert.ok(!events.includes(PROVIDER_FAILURE_EVENT));
  setCapacityExhausted(false);
});

test('a request in progress when capacity runs out completes once; later attempts are refused', async () => {
  const f = mockFetch();
  setCapacityExhausted(false);
  const inFlight = requestTranslation(payload);
  await Promise.resolve();
  setCapacityExhausted(true);
  f.respond(0);
  const result = await inFlight;
  assert.equal(result.translatedText, okResponse.translatedText);
  await assert.rejects(requestTranslation(payload), (err: unknown) => isCapacityExhaustedError(err));
  await assert.rejects(requestTranslation(payload), (err: unknown) => isCapacityExhaustedError(err));
  assert.equal(f.calls.length, 1, 'retries and new attempts send nothing');
  setCapacityExhausted(false);
});

test('service failures remain distinct from exhaustion', () => {
  assert.equal(failureReasonOf(Object.assign(new Error('x'), { status: 503 })), 'service');
  assert.equal(isCapacityExhaustedError(new Error('Translation Services unavailable.')), false);
});

test('a new guest session begins with full capacity; capacity never goes below zero', () => {
  const counters = {
    completedOperations: 0,
    intermediateRequests: 0,
    passthroughOperations: 0,
    failedRequests: 0,
    canceledRequests: 0,
    supersededRequests: 0,
  };
  assert.equal(deriveSessionAccounting([], [], new Set(), counters).emotionalCapacity, 100);
  const heavy = Array.from({ length: 40 }, (_, i) => ({
    id: `e${i}`,
    operationId: `op${i}`,
    countsAsCompletedOperation: true,
    operationClassification: 'completed',
    emotionalLaborCost: 15,
    unchanged: false,
    semantics: null,
    appId: 'messages',
    destinationApp: 'messages',
    policyKey: 'messages:family',
    sourceText: 'x',
    translatedText: 'y',
    resourceMetadata: {},
  })) as never[];
  assert.equal(deriveSessionAccounting(heavy, [], new Set(), counters).emotionalCapacity, 0);
  const session = read('src/state/SessionContext.tsx');
  assert.match(session, /lifecycleState === 'active' && accounting\.emotionalCapacity <= 0/);
  assert.match(session, /setCapacityExhausted\(capacityExhausted\)/);
});

test('every translation-dependent operation preserves the original and reports exhaustion', () => {
  const mediated = read('src/interactions/useMediatedText.ts');
  // Revision, contextual paste, and committed sends: a refusal is never counted as a failed request.
  assert.equal((mediated.match(/isCapacityExhaustedError\(err\)/g) ?? []).length, 3);
  for (const path of ['src/interactions/useProfileImport.ts', 'src/applications/ResumeApp.tsx']) {
    assert.match(read(path), /if \(isCapacityExhaustedError\(err\)\) throw err;\n\s*recordRequestOutcome\('failed'\)/);
  }
  const submission = read('src/interactions/useDocumentSubmission.ts');
  assert.match(submission, /if \(reason === 'service'\) recordRequestOutcome\('failed'\)/);
  assert.match(submission, /status: 'failed', reason/);
  assert.match(read('src/components/SubmissionSheet.tsx'), /CAPACITY_EXHAUSTED_LINES\.submission/);
  for (const app of ['MessagesApp', 'DatingApp', 'MailApp']) {
    const src = read(`src/applications/${app}.tsx`);
    assert.match(src, /failureReason: failureReasonOf\(err\)/, app);
    assert.match(src, /CAPACITY_EXHAUSTED_LINES\.send : SERVICE_UNAVAILABLE_LINE/, app);
    assert.match(src, /phase: 'failed'/, app);
  }
  for (const app of ['MessagesApp', 'DatingApp']) {
    assert.match(read(`src/applications/${app}.tsx`), /failureReason === 'capacity'\s*\? 'Not Delivered'/);
  }
  const feedback = read('src/components/TranslationMessageFeedback.tsx');
  assert.match(feedback, /'Emotional capacity exhausted\. · Not delivered\.'/);
  assert.match(feedback, /'Translation unavailable\. · Not delivered\.'/);
  const os = read('src/state/OSContext.tsx');
  assert.match(os, /failureReason: failureReasonOf\(err\)/);
  // Contextual paste and profile import keep their existing "nothing changed" lines under the exhaustion title.
  assert.match(os, /errorMessage: compatibilityFailureLine\(request\.operationKind\)/);
  assert.match(read('src/components/CompatibilityDialog.tsx'), /failureReason === 'capacity' \? CAPACITY_EXHAUSTED_TITLE/);
});

test('unmediated expression and ordinary computation are unaffected', () => {
  const mediated = read('src/interactions/useMediatedText.ts');
  const run = mediated.slice(mediated.indexOf('const runTranslation'));
  assert.ok(run.indexOf('if (!trimmed || passthrough)') < run.indexOf('if (isCapacityExhausted())'), 'Notes passthrough precedes the gate');
  const paste = mediated.slice(mediated.indexOf('const performPaste'));
  const compatible = paste.slice(paste.indexOf('if (evaluation.compatible)'), paste.indexOf('openCompatibilityDialog('));
  assert.doesNotMatch(compatible, /requestTranslation|isCapacityExhausted/, 'same-context paste never consults capacity');
  // Nothing else is gated: Trash, History, Info, Finder, navigation and Notes make no translation requests.
  for (const app of ['TrashApp', 'TranslationHistoryApp', 'TranslationInfoApp', 'FinderApp', 'NotesApp']) {
    assert.doesNotMatch(read(`src/applications/${app}.tsx`), /requestTranslation|capacityGate/, app);
  }
  // The gate sits in the one place every request passes, before fetch.
  const client = read('src/interactions/translationClient.ts');
  assert.ok(client.indexOf('refuseIfCapacityExhausted();') < client.indexOf("fetch('/api/translate'"));
});

test('documents translate only when submitted or pasted into, never while typing', () => {
  for (const app of ['CoverLetterApp', 'MessagesApp', 'DatingApp', 'MailApp', 'NotesApp']) {
    assert.match(read(`src/applications/${app}.tsx`), /autoTranslateMode: 'none'/, app);
  }
  assert.doesNotMatch(read('src/applications/ResumeApp.tsx'), /useMediatedText\(/);
  assert.match(read('src/interactions/useMediatedText.ts'), /autoTranslateMode = 'none'/);
});

test('exhaustion ends in a minimal shutdown screen; messages keep the institutional voice', () => {
  const system = read('src/desktop/ExhibitionSystem.tsx');
  const screen = system.slice(system.indexOf("if(ending==='off')"), system.indexOf(' if(shutdown)return'));
  assert.match(screen, /<DepletedBattery\/>/);
  assert.match(screen, />Emotional Capacity Exhausted</);
  assert.match(screen, />Restart</);
  // Nothing else is said, and nothing leaves the page.
  const text = [...screen.matchAll(/>([^<>{}]+)</g)].map((m) => m[1].trim()).filter(Boolean);
  assert.deepEqual(text, ['Emotional Capacity Exhausted', 'Restart']);
  assert.doesNotMatch(system, /requestFullscreen|window\.close|location\.(href|assign|replace|reload)/);
  assert.doesNotMatch(system, /Operations requiring translation cannot be completed/);
  for (const line of [...Object.values(CAPACITY_EXHAUSTED_LINES), CAPACITY_EXHAUSTED_TITLE]) {
    assert.doesNotMatch(line, /!|recharge|restore|refill|regain|try again later/i);
  }
  assert.match(read('src/desktop/DisplayInstability.tsx'), /CAPACITY_REFUSED_EVENT/);
  assert.match(read('src/desktop/DisplayInstability.tsx'), /CAPACITY_FINAL_EVENT, onFinal/);
});
