import assert from 'node:assert/strict';
import test from 'node:test';
import { selectPredictions } from '../src/components/PredictiveBar.tsx';
import { mailReplyRecipientKey, selectRecipientReply } from '../src/interactions/recipientReplies.ts';

test('Mom answers the delivered expression, not the original', () => {
  assert.equal(selectRecipientReply('messages:mom', 'Yes! Getting plenty of rest, promise ❤️'), 'So glad you’re resting, sweetheart ❤️');
  assert.match(selectRecipientReply('messages:mom', 'Everything’s totally fine! Just keeping busy lately ❤️') ?? '', /Proud of you/);
  // When distress was actually delivered, no reassuring reply is fabricated.
  const r = selectRecipientReply('messages:mom', 'honestly not great, i haven’t slept in two days');
  assert.ok(r && !/glad|resting|proud/i.test(r));
});

test('silence when no authored reply fits', () => {
  assert.equal(selectRecipientReply('messages:mom', 'The meeting is at four.'), null);
  assert.equal(selectRecipientReply('dating:maya', 'I am so lonely this semester'), null);
  assert.equal(selectRecipientReply('mail:patel', 'Could you share the salary range for this role?'), null);
  assert.equal(selectRecipientReply('mail:lindholm', 'Hello.'), null);
});

test('institutional replies follow what was delivered', () => {
  assert.match(selectRecipientReply('mail:lindholm', 'I will re-export the sheets before 9:00.') ?? '', /understanding/);
  assert.match(selectRecipientReply('mail:lindholm', 'Twelve sheets by 9 may not be realistic; could we adjust the scope?') ?? '', /send what you can/);
  assert.match(selectRecipientReply('mail:patel', 'I am available Tuesday or Thursday.') ?? '', /calendar/);
  assert.equal(mailReplyRecipientKey('someone@else.com'), null);
  assert.equal(mailReplyRecipientKey('hlindholm@gsd.harvard.edu'), 'mail:lindholm');
});

test('predictions come only from this guest’s delivered expressions in the same context, after two', () => {
  const ev = (over: Record<string, unknown>) => ({
    sessionId: 's1', destinationApp: 'messages' as const, destinationRecipientId: 'mom', translatedText: 'All good!',
    countsAsCompletedOperation: true, initiatingOperation: 'send', timestamp: 1, ...over,
  });
  const one = [ev({})];
  assert.deepEqual(selectPredictions(one, 's1', 'messages', 'mom'), []);
  const events = [
    ev({ translatedText: 'All good!', timestamp: 1 }),
    ev({ translatedText: 'Doing well ❤️', timestamp: 2 }),
    ev({ translatedText: 'other guest', sessionId: 's0', timestamp: 3 }),
    ev({ translatedText: 'other context', destinationRecipientId: 'best-friend', timestamp: 4 }),
    ev({ translatedText: 'typing draft', initiatingOperation: 'typing', countsAsCompletedOperation: false, timestamp: 5 }),
  ];
  assert.deepEqual(selectPredictions(events, 's1', 'messages', 'mom'), ['Doing well ❤️', 'All good!']);
});
