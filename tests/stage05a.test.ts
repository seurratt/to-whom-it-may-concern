import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveContextualLanguage } from '../src/interactions/contextualLanguage.ts';
import { buildTranslationLineage, formatSourceContextLabel } from '../src/interactions/provenance.ts';
import { deriveSessionAccounting, resolveCompletedOperations } from '../src/state/translationAccounting.ts';
import { executeTranslation } from '../server/translation/service.ts';

import { event } from './translationFixtures.ts';

test('all seven languages follow application/recipient context; utilities have no imposed language', () => {
  const cases = [
    [{appId:'notes'},'PER'], [{appId:'cover-letter'},'PRO'],
    [{appId:'mail',recipientName:'hlindholm@gsd.harvard.edu'},'ACD'],
    [{appId:'mail',recipientName:'Jordan Mercer'},'PRO'],
    [{appId:'messages',recipientId:'mom'},'FAM'],
    [{appId:'messages',recipientId:'best-friend'},'PLT'],
    [{appId:'messages',recipientId:'acquaintance'},'ACQ'], [{appId:'dating'},'ROM'],
    [{appId:'translation-history'},'NONE'], [{appId:'messages',isDesktopFocused:true},'NONE'],
  ] as const;
  for (const [context, code] of cases) assert.equal(deriveContextualLanguage(context).code, code);
  assert.equal(deriveContextualLanguage({appId:'dating',viewMode:'my-profile'}).policyKey,'dating:profile-import');
  assert.equal(deriveContextualLanguage({appId:'resume',viewMode:'profile'}).policyKey,'resume:profile-import');
});

test('history counts completed operations once and excludes intermediate/passthrough requests', () => {
  const records = [event('typing',{operationId:'draft',operationClassification:'intermediate',countsAsCompletedOperation:false,emotionalLaborCost:0}),
    event('send',{operationId:'draft'}), event('paste',{operationId:'paste-send'}),
    event('send-paste',{operationId:'paste-send',timestamp:2000}),
    event('notes',{operationClassification:'passthrough',countsAsCompletedOperation:false})];
  assert.equal(resolveCompletedOperations(records).length,2);
  const accounting = deriveSessionAccounting(records,[],[],{completedOperations:2,intermediateRequests:1,passthroughOperations:1,failedRequests:7,canceledRequests:8,supersededRequests:9});
  assert.equal(accounting.completedOperationCount,2);
  assert.equal(accounting.cumulativeEmotionalLabor,30);
});

test('lineage follows actual profile/paste parents without changing records or accounting', () => {
  const first=event('first',{sourceProfileId:'profile_notes',destinationProfileId:'profile_resume'});
  const second=event('second',{parentEventId:'first',sourceApp:'resume',destinationApp:'dating',sourceProfileId:'profile_resume',destinationProfileId:'profile_dating'});
  const third=event('third',{parentEventId:'second',sourceApp:'dating',interactionType:'paste',initiatingOperation:'paste'});
  const records=[first,second,third]; const before=JSON.stringify(records);
  for(let i=0;i<5;i++) {
    const chain=buildTranslationLineage(third,records);
    assert.deepEqual(chain.nodes.filter(n=>n.kind==='event').map(n=>n.id),['first','second','third']);
    assert.equal(chain.parentEvent?.id,'second');
  }
  assert.equal(JSON.stringify(records),before);
  assert.equal(resolveCompletedOperations(records).length,3);
});

test('expired parents and parents from another guest never become fabricated provenance', () => {
  const child=event('child',{parentEventId:'expired'});
  const missing=buildTranslationLineage(child,[child]);
  assert.equal(missing.missingParentId,'expired'); assert.equal(missing.parentEvent,null);
  const foreign=event('expired',{sessionId:'guest-b'});
  assert.equal(buildTranslationLineage(child,[child,foreign]).parentEvent,null);
  assert.equal(buildTranslationLineage(child,[child,foreign]).missingParentId,'expired');
});

test('lineage terminates on cycles and preserves unknown external origins', () => {
  const a=event('a',{parentEventId:'b'}),b=event('b',{parentEventId:'a'});
  assert.equal(buildTranslationLineage(a,[a,b]).nodes.filter(n=>n.kind==='event').length,2);
  assert.equal(buildTranslationLineage(event('external',{sourceApp:'unknown',sourceContextKind:'unknown'}),[]).isUnknownExternalSource,true);
});

test('same-application provenance keeps the source relationship', () => {
  assert.equal(formatSourceContextLabel(event('same',{sourceApp:'messages',destinationApp:'messages',sourceRelationship:'Claire (Close friend)'})), 'Messages · Claire (Close friend)');
});

test('mock service supplies inspectable semantics without network access or extra inspection requests', async () => {
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async () => {throw new Error('Network access forbidden in Stage 05A fixtures');};
  try {
    const result=await executeTranslation({appId:'messages',recipientId:'mom',interactionType:'send',sourceText:'I am exhausted.',requestId:'fixture',providerOverride:'mock'});
    assert.equal(result.isMock,true); assert.equal(result.semanticsStatus,'available');
    assert.equal(result.translationExplicitlyRequested,false); assert.equal(result.translationRequiredByContext,true);
    const passthrough=await executeTranslation({appId:'notes',interactionType:'paste',sourceText:'oiwejfoiqjdoiwjefoje',requestId:'notes',providerOverride:'mock'});
    assert.equal(passthrough.translatedText,'oiwejfoiqjdoiwjefoje');
  } finally {globalThis.fetch=originalFetch;}
});
