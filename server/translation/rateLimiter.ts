interface BucketEntry {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(windowMs = 60_000, maxRequests = 60) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  check(key: string): { allowed: boolean; retryAfterSec?: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const entry = this.buckets.get(key) ?? { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    if (entry.timestamps.length >= this.maxRequests) {
      const oldest = entry.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(key, entry);
      return { allowed: false, retryAfterSec };
    }

    entry.timestamps.push(now);
    this.buckets.set(key, entry);

    if (this.buckets.size > 1000) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.timestamps.length === 0 || v.timestamps[v.timestamps.length - 1] < cutoff) {
          this.buckets.delete(k);
        }
      }
    }

    return { allowed: true };
  }
}

/**
 * Daily request ceilings for a public deployment: one shared across all
 * visitors and one per client address. Counts reset at 00:00 UTC and are held
 * in memory only; nothing about the request content is recorded.
 * A limit of 0 disables that ceiling.
 */
export class DailyQuota {
  private readonly globalLimit: number;
  private readonly perClientLimit: number;
  private day = '';
  private globalCount = 0;
  private readonly perClient = new Map<string, number>();

  constructor(globalLimit = 0, perClientLimit = 0) {
    this.globalLimit = globalLimit;
    this.perClientLimit = perClientLimit;
  }

  check(key: string, now = Date.now()): { allowed: boolean; scope?: 'global' | 'client' } {
    const today = new Date(now).toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.globalCount = 0;
      this.perClient.clear();
    }
    if (this.globalLimit > 0 && this.globalCount >= this.globalLimit) {
      return { allowed: false, scope: 'global' };
    }
    const used = this.perClient.get(key) ?? 0;
    if (this.perClientLimit > 0 && used >= this.perClientLimit) {
      return { allowed: false, scope: 'client' };
    }
    this.globalCount += 1;
    this.perClient.set(key, used + 1);
    return { allowed: true };
  }
}
