// ÆON v5 — branch-level anti-cheat coverage: every validator rejection
// reason, every token-bucket boundary, the KS statistic's own maths, and the
// audit/replay round-trips, pinned so mutated operators cannot survive.
import { describe, it, expect } from 'vitest';
import { validateInput, freshValidatorState } from '../src/anticheat/validator.js';
import { TokenBucket, ConnectionLimiter, newMessageBucket } from '../src/anticheat/ratelimit.js';
import {
  freshAnomalyState,
  observeInput,
  ksStatistic,
  ksThreshold,
} from '../src/anticheat/anomaly.js';
import { issueSessionToken, verifySessionToken, SequenceGuard } from '../src/anticheat/replay.js';
import { MatchAuditor, parseReplayBlob } from '../src/anticheat/audit.js';
import { MessageType } from '../../shared/src/protocol.js';
import { PlayerId, MatchId } from '../../shared/src/types.js';
import { ARENA_WIDTH, ARENA_HEIGHT } from '../../shared/src/constants.js';

const P = PlayerId(3);
const input = (seq: number, x = 100, y = 100, buttons = 0) => ({
  type: MessageType.CLIENT_INPUT,
  seq,
  cursor: { x, y },
  buttons,
});

describe('validator — cursor bounds branch', () => {
  it('accepts a cursor exactly on the arena corner', () => {
    const s = freshValidatorState(0);
    expect(validateInput(P, input(1, 0, 0), s, 0).ok).toBe(true);
    expect(validateInput(P, input(2, ARENA_WIDTH, ARENA_HEIGHT), s, 0).ok).toBe(true);
  });

  it('accepts a cursor within the 64px lead margin outside the arena', () => {
    const s = freshValidatorState(0);
    expect(validateInput(P, input(1, -63, -63), s, 0).ok).toBe(true);
    expect(validateInput(P, input(2, ARENA_WIDTH + 63, ARENA_HEIGHT + 63), s, 0).ok).toBe(true);
  });

  it('rejects a cursor beyond the margin on each axis independently', () => {
    for (const [x, y] of [
      [-65, 100],
      [100, -65],
      [ARENA_WIDTH + 65, 100],
      [100, ARENA_HEIGHT + 65],
    ] as const) {
      const s = freshValidatorState(0);
      const r = validateInput(P, input(1, x, y), s, 0);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.violated).toBe('I1');
    }
  });
});

describe('validator — sequence branch', () => {
  it('accepts strictly increasing sequence numbers and updates the state', () => {
    const s = freshValidatorState(0);
    expect(validateInput(P, input(1), s, 0).ok).toBe(true);
    expect(s.lastSeq).toBe(1);
    expect(validateInput(P, input(2), s, 0).ok).toBe(true);
    expect(s.lastSeq).toBe(2);
  });

  it('rejects an equal sequence number (exact boundary)', () => {
    const s = freshValidatorState(0);
    expect(validateInput(P, input(5), s, 0).ok).toBe(true);
    const r = validateInput(P, input(5), s, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.violated).toBe('I13');
  });

  it('does not advance lastSeq on a rejected input', () => {
    const s = freshValidatorState(0);
    validateInput(P, input(5), s, 0);
    validateInput(P, input(3), s, 0);
    expect(s.lastSeq).toBe(5);
  });
});

describe('validator — button bits branch', () => {
  it('accepts the two defined bits in every combination', () => {
    for (const buttons of [0, 1, 2, 3]) {
      const s = freshValidatorState(0);
      expect(validateInput(P, input(1, 100, 100, buttons), s, 0).ok).toBe(true);
    }
  });

  it('rejects each reserved bit on its own', () => {
    for (let bit = 2; bit <= 7; bit++) {
      const s = freshValidatorState(0);
      const r = validateInput(P, input(1, 100, 100, 1 << bit), s, 0);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.violated).toBe('I10');
    }
  });
});

describe('validator — rate window branch', () => {
  it('resets the window after one second and allows a fresh burst', () => {
    const s = freshValidatorState(0);
    let seq = 1;
    // Fill the first window until rejection.
    let rejectedAt = -1;
    for (let i = 0; i < 200; i++) {
      const r = validateInput(P, input(seq++), s, 500);
      if (!r.ok) {
        rejectedAt = i;
        break;
      }
    }
    expect(rejectedAt).toBeGreaterThan(0);
    // A later window starts a new allowance.
    expect(validateInput(P, input(seq++), s, 2000).ok).toBe(true);
  });
});

describe('TokenBucket — refill maths', () => {
  it('starts full and empties after exactly `capacity` consumes', () => {
    const bucket = new TokenBucket(3, 1, 0);
    expect(bucket.tryConsume(0)).toBe(true);
    expect(bucket.tryConsume(0)).toBe(true);
    expect(bucket.tryConsume(0)).toBe(true);
    expect(bucket.tryConsume(0)).toBe(false);
  });

  it('refills proportionally to elapsed time and never past capacity', () => {
    const bucket = new TokenBucket(2, 1, 0);
    bucket.tryConsume(0);
    bucket.tryConsume(0);
    expect(bucket.tryConsume(999)).toBe(false); // <1s → less than one token
    expect(bucket.tryConsume(1000)).toBe(true); // exactly one token back
    // Long idle cannot exceed capacity: only 2 more consumes succeed.
    expect(bucket.tryConsume(100_000)).toBe(true);
    expect(bucket.tryConsume(100_000)).toBe(true);
    expect(bucket.tryConsume(100_000)).toBe(false);
  });

  it('newMessageBucket produces a usable bucket', () => {
    const bucket = newMessageBucket(0);
    expect(bucket.tryConsume(0)).toBe(true);
  });
});

describe('ConnectionLimiter — per-IP isolation and rotation', () => {
  it('keeps separate allowances per IP', () => {
    const limiter = new ConnectionLimiter(3_600_000, 0);
    let a = 0;
    let b = 0;
    for (let i = 0; i < 50; i++) {
      if (limiter.admit('10.0.0.1', 0)) a++;
      if (limiter.admit('10.0.0.2', 0)) b++;
    }
    expect(a).toBeGreaterThan(0);
    expect(a).toBe(b);
  });

  it('rotating the salt drops old buckets, restoring the allowance', () => {
    const limiter = new ConnectionLimiter(1000, 0);
    let exhausted = false;
    for (let i = 0; i < 50; i++) {
      if (!limiter.admit('10.0.0.9', 0)) {
        exhausted = true;
        break;
      }
    }
    expect(exhausted).toBe(true);
    expect(limiter.admit('10.0.0.9', 5000)).toBe(true);
  });
});

describe('anomaly — KS maths', () => {
  it('returns a zero-ish statistic for a sample drawn from the baseline shape', () => {
    const sample: number[] = [];
    for (let i = 0; i < 240; i++) {
      const t = i / 239;
      sample.push(8 + 32 * (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)));
    }
    expect(ksStatistic(sample)).toBeLessThan(0.05);
  });

  it('returns a large statistic for a degenerate constant sample', () => {
    expect(ksStatistic(new Array<number>(240).fill(16.6667))).toBeGreaterThan(0.4);
  });

  it('threshold shrinks as sample sizes grow', () => {
    expect(ksThreshold(240, 240)).toBeLessThan(ksThreshold(30, 30));
    expect(ksThreshold(240, 240)).toBeGreaterThan(0);
  });

  it('ignores deltas outside the 0..1000ms plausibility window', () => {
    const state = freshAnomalyState();
    observeInput(state, 0);
    observeInput(state, 5000); // 5s gap — discarded
    expect(state.interArrivalsMs).toHaveLength(0);
    observeInput(state, 5016);
    expect(state.interArrivalsMs).toHaveLength(1);
  });

  it('stays unflagged before the sample window is full', () => {
    const state = freshAnomalyState();
    for (let i = 0; i < 100; i++) observeInput(state, i * 16.6667);
    expect(state.flagged).toBe(false);
  });
});

describe('replay — session token and sequence guard', () => {
  it('rejects a token whose parts were tampered with', () => {
    const token = issueSessionToken('a'.repeat(32), 1000);
    const [nonce, ts, mac] = token.split('.') as [string, string, string];
    expect(verifySessionToken('a'.repeat(32), `${nonce}.${Number(ts) + 1}.${mac}`)).toBe(false);
    expect(verifySessionToken('a'.repeat(32), `${nonce}.${ts}`)).toBe(false);
    expect(verifySessionToken('a'.repeat(32), `${nonce}.${ts}.${mac}.extra`)).toBe(false);
  });

  it('tracks the highest sequence seen', () => {
    const guard = new SequenceGuard();
    expect(guard.highestSeen).toBe(-1);
    guard.accept(10);
    expect(guard.highestSeen).toBe(10);
    guard.accept(5);
    expect(guard.highestSeen).toBe(10);
  });
});

describe('audit — recording and blob integrity', () => {
  it('counts recorded inputs', () => {
    const auditor = new MatchAuditor(MatchId('a'.repeat(32)), 1n, 0);
    expect(auditor.inputCount).toBe(0);
    auditor.record({ tick: 1, playerId: P, seq: 1, x: 0, y: 0, buttons: 0 });
    expect(auditor.inputCount).toBe(1);
  });

  it('round-trips an empty recording', () => {
    const auditor = new MatchAuditor(MatchId('b'.repeat(32)), 99n, 42);
    const parsed = parseReplayBlob(auditor.toBlob());
    expect(parsed.inputs).toEqual([]);
    expect(parsed.seed).toBe('99');
    expect(parsed.startedAtUtc).toBe(42);
  });

  it('rejects a corrupt blob', () => {
    expect(() => parseReplayBlob(Buffer.from('not a deflate stream'))).toThrow();
  });
});
