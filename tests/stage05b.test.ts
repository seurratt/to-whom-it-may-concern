import assert from 'node:assert/strict';
import { test } from 'node:test';
import { event, semantics } from './translationFixtures.ts';
import { deriveSystemDiscardedMeanings, resolveCompletedOperations } from '../src/state/translationAccounting.ts';
import { buildTrashItems, mergeEmptiedTrashIds, retainVisibleDeletedTraces, trashPutBackNotice } from '../src/state/semanticTrash.ts';

const trace = {id:'del_test', appId:'notes' as const, recipientId:'default',text:'Participant removed this text.',timestamp:1000};

test('only actual semantic losses in completed transformations populate Trash', () => {
  const records = [event('loss'), event('changed-without-loss',{semantics:{...semantics,discardedMeanings:[]}}),
    event('unchanged',{unchanged:true}), event('unavailable',{semanticsStatus:'unavailable'}),
    event('intermediate',{countsAsCompletedOperation:false,operationClassification:'intermediate'})];
  const disposed=deriveSystemDiscardedMeanings(records,[]);
  assert.equal(disposed.length,1); assert.equal(disposed[0].description,'Financial necessity');
});

test('operation deduplication and repeated meaning descriptions produce one disposal', () => {
  const duplicated={...semantics,discardedMeanings:[{description:'Financial necessity'},{description:' Financial   necessity '}]};
  const records=[event('paste',{operationId:'cycle',semantics:duplicated}),event('send',{operationId:'cycle',semantics:duplicated,timestamp:2000})];
  assert.equal(deriveSystemDiscardedMeanings(records,[]).length,1);
});

test('emptied meaning stays hidden when Send changes the representative event and after reload', () => {
  const paste=event('paste',{operationId:'cycle'}),send=event('send',{operationId:'cycle',timestamp:2000});
  const initial=deriveSystemDiscardedMeanings([paste],[]);
  const emptied=JSON.parse(JSON.stringify(mergeEmptiedTrashIds([],initial.map(item=>item.id))));
  const recalculated=deriveSystemDiscardedMeanings([paste,send],emptied);
  assert.equal(recalculated[0].id,initial[0].id);
  assert.equal(recalculated[0].disposalState,'emptied');
  assert.equal(buildTrashItems(recalculated,resolveCompletedOperations([paste,send]),[]).length,0);
  assert.equal(send.translatedText,'I seek professional growth.');
});

test('Trash distinguishes participant deletions and exposes actual originating expressions', () => {
  const records=[event('loss')];
  const items=buildTrashItems(deriveSystemDiscardedMeanings(records,[]),records,[trace]);
  assert.equal(items.length,2);
  const system=items.find(item=>item.kind==='system')!;
  assert.equal(system.kind,'system');
  if(system.kind==='system') {assert.equal(system.event?.sourceText,records[0].sourceText);assert.equal(system.event?.translatedText,records[0].translatedText);assert.equal(system.meaning.parentEventId,'loss');}
  assert.equal(items.filter(item=>item.kind==='participant').length,1);
});

test('Put Back returns contextual refusal without mutating records, destinations, or accounting', () => {
  const records=[event('loss')]; const items=buildTrashItems(deriveSystemDiscardedMeanings(records,[]),records,[trace]);
  const before=JSON.stringify({records,items});
  assert.match(trashPutBackNotice(items.find(item=>item.kind==='system')!).body,/conditions.*have not changed/);
  assert.match(trashPutBackNotice(items.find(item=>item.kind==='participant')!).body,/original insertion location is not retained/);
  assert.equal(JSON.stringify({records,items}),before);
});

test('emptying hides both categories without deleting history or saved deletion traces', () => {
  const records=[event('loss')],traces=[trace];
  const items=buildTrashItems(deriveSystemDiscardedMeanings(records,[]),records,traces);
  const ids=mergeEmptiedTrashIds([],items.map(item=>item.id));
  assert.deepEqual(mergeEmptiedTrashIds(ids,ids),ids);
  assert.equal(buildTrashItems(deriveSystemDiscardedMeanings(records,ids),records,retainVisibleDeletedTraces(traces,ids)).length,0);
  assert.equal(records.length,1);assert.equal(traces.length,1);
  // Newly completed losses arriving after confirmation opened are not silently removed.
  const later=event('later');
  assert.equal(deriveSystemDiscardedMeanings([...records,later],ids).filter(item=>item.disposalState==='active').length,1);
});

test('guest reset clears items and tombstones; a new guest can discard the same meaning', () => {
  const old=event('loss');const oldIds=deriveSystemDiscardedMeanings([old],[]).map(item=>item.id);
  assert.deepEqual(buildTrashItems(deriveSystemDiscardedMeanings([],[]),[],retainVisibleDeletedTraces([],[])),[]);
  const fresh=event('loss',{sessionId:'guest-b'});
  assert.equal(deriveSystemDiscardedMeanings([fresh],oldIds)[0].disposalState,'active');
});

test('legacy emptied IDs remain honored and unavailable original records are tolerated', () => {
  const records=[event('loss')];
  assert.equal(deriveSystemDiscardedMeanings(records,['disc_loss_0'])[0].disposalState,'emptied');
  const items=buildTrashItems(deriveSystemDiscardedMeanings(records,[]),[],[]);
  assert.equal(items.length,1);assert.equal(items[0].kind==='system' && items[0].event,undefined);
});
