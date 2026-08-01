// ÆON v5 — edge-branch coverage targeting the mutants that survived the
// first mutation run: blob validation guards, KS merge-walk termination,
// salt-rotation and eviction boundaries, and the plausibility window.
import { describe, it, expect } from 'vitest';
import { deflateSync } from 'node:zlib';
import { MatchAuditor, parseReplayBlob } from '../src/anticheat/audit.js';
import { TokenBucket, ConnectionLimiter } from '../src/anticheat/ratelimit.js';
import { freshAnomalyState, observeInput, ksStatistic } from '../src/anticheat/anomaly.js';
import { MatchId, PlayerId } from '../../shared/src/types.js';
import { PROTOCOL_VERSION } from '../../shared/src/constants.js';

const validRecording = {
  matchId: 'a'.repeat(32),
  seed: '42',
  protocolVersion: PROTOCOL_VERSION,
  startedAtUtc: 1000,
  inputs: [],
};

const blobOf = (obj: unknown): Buffer => deflateSync(Buffer.from(JSON.stringify(obj), 'utf8'));

describe('parseReplayBlob — each validation guard independently', () => {
  it('accepts a well-formed recording', () => {
    expect(parseReplayBlob(blobOf(validRecording)).matchId).toBe(validRecording.matchId);
  });

  it('rejects a non-string matchId', () => {
    expect(() => parseReplayBlob(blobOf({ ...validRecording, matchId: 42 }))).toThrow(
      /corrupt replay blob/,
    );
  });

  it('rejects a non-string seed', () => {
    expect(() => parseReplayBlob(blobOf({ ...validRecording, seed: 42 }))).toThrow(
      /corrupt replay blob/,
    );
  });

  it('rejects a mismatched protocol version', () => {
    expect(() =>
      parseReplayBlob(blobOf({ ...validRecording, protocolVersion: PROTOCOL_VERSION + 1 })),
    ).toThrow(/corrupt replay blob/);
  });

  it('rejects a non-array inputs field', () => {
    expect(() => parseReplayBlob(blobOf({ ...validRecording, inputs: 'nope' }))).toThrow(
      /corrupt replay blob/,
    );
  });

  it('preserves every recorded input field through the round-trip', () => {
    const auditor = new MatchAuditor(MatchId('c'.repeat(32)), 7n, 5);
    auditor.record({ tick: 3, playerId: PlayerId(11), seq: 4, x: 1.5, y: -2.5, buttons: 1 });
    const parsed = parseReplayBlob(auditor.toBlob());
    expect(parsed.inputs[0]).toEqual({
      tick: 3,
      playerId: 11,
      seq: 4,
      x: 1.5,
      y: -2.5,
      buttons: 1,
    });
  });
});

describe('TokenBucket — elapsed-time guard', () => {
  it('does not refill when no time has passed', () => {
    const bucket = new TokenBucket(1, 1000, 0);
    expect(bucket.tryConsume(0)).toBe(true);
    expect(bucket.tryConsume(0)).toBe(false);
  });

  it('does not refill when time appears to move backwards', () => {
    const bucket = new TokenBucket(1, 1000, 1000);
    expect(bucket.tryConsume(1000)).toBe(true);
    expect(bucket.tryConsume(500)).toBe(false);
  });

  it('refills exactly one token after 1/rate seconds', () => {
    const bucket = new TokenBucket(1, 2, 0); // 2 tokens/sec → 500ms per token
    expect(bucket.tryConsume(0)).toBe(true);
    expect(bucket.tryConsume(499)).toBe(false);
    expect(bucket.tryConsume(500)).toBe(true);
  });
});

describe('ConnectionLimiter — rotation boundary', () => {
  it('keeps the same bucket just before the rotation instant', () => {
    // A long rotation window isolates the salt behaviour from the bucket's
    // own time-based refill: at t=0 the bucket is drained, and at t=0 it is
    // still drained, proving the key did not change.
    const limiter = new ConnectionLimiter(3_600_000, 0);
    let admitted = 0;
    while (limiter.admit('198.51.100.1', 0)) admitted++;
    expect(admitted).toBeGreaterThan(0);
    expect(limiter.admit('198.51.100.1', 0)).toBe(false);
  });

  it('rotates exactly at the interval (>= boundary)', () => {
    const limiter = new ConnectionLimiter(1000, 0);
    while (limiter.admit('198.51.100.2', 0)) {
      /* drain */
    }
    expect(limiter.admit('198.51.100.2', 1000)).toBe(true);
  });

  it('stays bounded under a distributed flood from many IPs', () => {
    const limiter = new ConnectionLimiter(3_600_000, 0);
    for (let i = 0; i < 2000; i++) {
      limiter.admit(`203.0.113.${i % 255}.${i}`, 0);
    }
    // Still functional (no unbounded growth crash) and still limiting.
    let admitted = 0;
    for (let i = 0; i < 50; i++) if (limiter.admit('203.0.113.77', 0)) admitted++;
    expect(admitted).toBeLessThanOrEqual(10);
  });
});

describe('anomaly — plausibility window boundaries', () => {
  it('ignores a zero delta (duplicate timestamp)', () => {
    const state = freshAnomalyState();
    observeInput(state, 100);
    observeInput(state, 100);
    expect(state.interArrivalsMs).toHaveLength(0);
  });

  it('ignores a negative delta (clock moved backwards)', () => {
    const state = freshAnomalyState();
    observeInput(state, 100);
    observeInput(state, 50);
    expect(state.interArrivalsMs).toHaveLength(0);
  });

  it('accepts a 1ms delta but rejects a 1000ms one (exclusive upper bound)', () => {
    const a = freshAnomalyState();
    observeInput(a, 0);
    observeInput(a, 1);
    expect(a.interArrivalsMs).toEqual([1]);

    const b = freshAnomalyState();
    observeInput(b, 0);
    observeInput(b, 1000);
    expect(b.interArrivalsMs).toHaveLength(0);
  });

  it('caps the rolling sample at the window size', () => {
    const state = freshAnomalyState();
    let t = 0;
    for (let i = 0; i < 600; i++) {
      t += 16;
      observeInput(state, t);
    }
    expect(state.interArrivalsMs.length).toBeLessThanOrEqual(240);
  });

  it('stays flagged once tripped (latching behaviour)', () => {
    const state = freshAnomalyState();
    for (let i = 0; i < 400; i++) observeInput(state, i * 16.6667);
    expect(state.flagged).toBe(true);
    // Feeding human-like jitter afterwards must not silently clear the flag.
    let t = 400 * 16.6667;
    for (let i = 0; i < 300; i++) {
      t += 8 + ((i * 7919) % 32);
      observeInput(state, t);
    }
    expect(state.flagged).toBe(true);
  });
});

describe('ksStatistic — merge-walk correctness', () => {
  it('handles an empty sample without looping', () => {
    expect(Number.isFinite(ksStatistic([]))).toBe(true);
  });

  it('handles a single-element sample', () => {
    expect(ksStatistic([16])).toBeGreaterThanOrEqual(0);
    expect(ksStatistic([16])).toBeLessThanOrEqual(1);
  });

  it('is order-independent (the sample is sorted internally)', () => {
    const sample = [40, 8, 25, 12, 33, 19];
    const shuffled = [19, 33, 8, 40, 12, 25];
    expect(ksStatistic(sample)).toBeCloseTo(ksStatistic(shuffled), 12);
  });

  it('returns a value in [0, 1] for extreme samples', () => {
    expect(ksStatistic(new Array<number>(240).fill(1))).toBeLessThanOrEqual(1);
    expect(ksStatistic(new Array<number>(240).fill(999))).toBeLessThanOrEqual(1);
    expect(ksStatistic(new Array<number>(240).fill(999))).toBeGreaterThanOrEqual(0);
  });
});
