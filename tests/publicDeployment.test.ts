import assert from 'node:assert/strict';
import test from 'node:test';
import { DailyQuota } from '../server/translation/rateLimiter.ts';

test('daily quota enforces per-client and global ceilings and resets at UTC midnight', () => {
  const quota = new DailyQuota(3, 2);
  const day = Date.UTC(2026, 11, 11, 12);
  assert.equal(quota.check('a', day).allowed, true);
  assert.equal(quota.check('a', day).allowed, true);
  assert.deepEqual(quota.check('a', day), { allowed: false, scope: 'client' });
  assert.equal(quota.check('b', day).allowed, true);
  assert.deepEqual(quota.check('c', day), { allowed: false, scope: 'global' });
  const nextDay = Date.UTC(2026, 11, 12, 0, 0, 1);
  assert.equal(quota.check('a', nextDay).allowed, true);
});

test('a ceiling of 0 means no daily limit', () => {
  const quota = new DailyQuota(0, 0);
  for (let i = 0; i < 1000; i += 1) assert.equal(quota.check('a').allowed, true);
});
