// ÆON v5 — the last mutation gaps: defence-in-depth branches that normal
// traffic never reaches (bucket eviction, salt rotation at the exact
// boundary, constant-time MAC length check, baseline sort stability).
import { describe, it, expect } from 'vitest';
import { ConnectionLimiter, TokenBucket } from '../src/anticheat/ratelimit.js';
import { ksStatistic } from '../src/anticheat/anomaly.js';
import { issueSessionToken, verifySessionToken } from '../src/anticheat/replay.js';
import { CONN_BUCKET_CAPACITY } from '../../shared/src/constants.js';

/** Drains a limiter for one IP and reports how many connections were admitted. */
const drain = (limiter: ConnectionLimiter, ip: string, nowMs: number): number => {
  let admitted = 0;
  while (limiter.admit(ip, nowMs)) admitted++;
  return admitted;
};

describe('ConnectionLimiter — salt rotation boundary is >=, not >', () => {
  it('does not rotate one millisecond before the interval', () => {
    const limiter = new ConnectionLimiter(1000, 0);
    // Drain at t=0, then probe at t=1 so the bucket's own refill (2/sec →
    // 500ms per token) cannot mask the salt behaviour.
    expect(drain(limiter, '192.0.2.1', 0)).toBe(CONN_BUCKET_CAPACITY);
    expect(limiter.admit('192.0.2.1', 1)).toBe(false);
  });

  it('rotates exactly at the interval, clearing the tracked buckets', () => {
    const limiter = new ConnectionLimiter(1000, 0);
    drain(limiter, '192.0.2.2', 0);
    // At exactly rotateEveryMs the salt changes and every old key is dropped,
    // so a full fresh allowance is available again.
    expect(drain(limiter, '192.0.2.2', 1000)).toBe(CONN_BUCKET_CAPACITY);
  });

  it('rotates only once per interval, not on every call', () => {
    const limiter = new ConnectionLimiter(1000, 0);
    drain(limiter, '192.0.2.3', 1000);
    // Same rotation window → the drained bucket is still the current one.
    expect(limiter.admit('192.0.2.3', 1001)).toBe(false);
  });
});

describe('ConnectionLimiter — bucket-map eviction under a distributed flood', () => {
  it('evicts the oldest key once the map exceeds its cap, staying responsive', () => {
    const limiter = new ConnectionLimiter(3_600_000, 0);
    // Push well past the 50k eviction threshold with unique IPs. Without
    // eviction this map would grow unbounded; the assertion is that the
    // limiter keeps working and keeps limiting afterwards.
    for (let i = 0; i < 50_050; i++) {
      limiter.admit(`198.18.${(i >> 8) & 0xff}.${i & 0xff}#${i}`, 0);
    }
    expect(drain(limiter, '198.18.255.254', 0)).toBe(CONN_BUCKET_CAPACITY);
  }, 60_000);
});

describe('TokenBucket — elapsed guard is > 0, not >= 0', () => {
  it('a zero elapsed interval performs no refill at all', () => {
    const bucket = new TokenBucket(1, 1_000_000, 0);
    expect(bucket.tryConsume(0)).toBe(true);
    // With a huge refill rate, any refill at all would immediately restore a
    // token; the guard must skip refilling when elapsed is exactly zero.
    expect(bucket.tryConsume(0)).toBe(false);
  });

  it('a one-millisecond interval does refill at a high rate', () => {
    const bucket = new TokenBucket(1, 1_000_000, 0);
    bucket.tryConsume(0);
    expect(bucket.tryConsume(1)).toBe(true);
  });
});

describe('verifySessionToken — length check precedes comparison', () => {
  it('rejects a MAC that is shorter than expected', () => {
    const token = issueSessionToken('a'.repeat(32), 1000);
    const [nonce, ts, mac] = token.split('.') as [string, string, string];
    expect(verifySessionToken('a'.repeat(32), `${nonce}.${ts}.${mac.slice(0, -1)}`)).toBe(false);
  });

  it('rejects a MAC that is longer than expected', () => {
    const token = issueSessionToken('a'.repeat(32), 1000);
    const [nonce, ts, mac] = token.split('.') as [string, string, string];
    expect(verifySessionToken('a'.repeat(32), `${nonce}.${ts}.${mac}A`)).toBe(false);
  });

  it('rejects an empty MAC', () => {
    const token = issueSessionToken('a'.repeat(32), 1000);
    const [nonce, ts] = token.split('.') as [string, string, string];
    expect(verifySessionToken('a'.repeat(32), `${nonce}.${ts}.`)).toBe(false);
  });

  it('rejects a same-length MAC that differs in exactly one character', () => {
    const token = issueSessionToken('a'.repeat(32), 1000);
    const [nonce, ts, mac] = token.split('.') as [string, string, string];
    const flipped = (mac[0] === 'A' ? 'B' : 'A') + mac.slice(1);
    expect(verifySessionToken('a'.repeat(32), `${nonce}.${ts}.${flipped}`)).toBe(false);
  });
});

describe('ksStatistic — baseline is compared in sorted order', () => {
  it('a strictly decreasing sample scores the same as its sorted form', () => {
    const descending = Array.from({ length: 60 }, (_, i) => 60 - i);
    const ascending = [...descending].sort((a, b) => a - b);
    expect(ksStatistic(descending)).toBeCloseTo(ksStatistic(ascending), 12);
  });

  it('scores a degenerate constant sample far above a well-spread one', () => {
    const constant = new Array<number>(240).fill(16.7);
    const spread = Array.from({ length: 240 }, (_, i) => 8 + (32 * i) / 239);
    expect(ksStatistic(constant)).toBeGreaterThan(ksStatistic(spread) + 0.3);
  });

  it('a sample spanning the whole baseline range scores low', () => {
    const spread = Array.from({ length: 240 }, (_, i) => 8 + (32 * i) / 239);
    expect(ksStatistic(spread)).toBeLessThan(0.2);
  });
});
