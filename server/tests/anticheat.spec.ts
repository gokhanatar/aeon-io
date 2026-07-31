// ÆON v5 — Adversarial anti-cheat suite (DoD #21, #53-#59): hostile bots
// TRY to cheat; every attack category must be caught with evidence.
import { describe, it, expect } from 'vitest';
import { validateInput, freshValidatorState } from '../src/anticheat/validator.js';
import { TokenBucket, ConnectionLimiter } from '../src/anticheat/ratelimit.js';
import { freshAnomalyState, observeInput } from '../src/anticheat/anomaly.js';
import { issueSessionToken, verifySessionToken, SequenceGuard } from '../src/anticheat/replay.js';
import { BanRegistry, decideEscalation } from '../src/anticheat/ban.js';
import { MatchAuditor, parseReplayBlob } from '../src/anticheat/audit.js';
import { MessageType } from '../../shared/src/protocol.js';
import { PlayerId, MatchId } from '../../shared/src/types.js';

const P1 = PlayerId(1);
const input = (seq: number, x = 100, y = 100, buttons = 0) => ({
  type: MessageType.CLIENT_INPUT as const,
  seq,
  cursor: { x, y },
  buttons,
});

describe('validator (I22): attack categories', () => {
  it('rejects replayed/duplicated sequence numbers with evidence (I13)', () => {
    const state = freshValidatorState(0);
    expect(validateInput(P1, input(5), state, 0).ok).toBe(true);
    const replayed = validateInput(P1, input(5), state, 10);
    expect(replayed.ok).toBe(false);
    if (!replayed.ok) {
      expect(replayed.error.violated).toBe('I13');
      expect(replayed.error.playerId).toBe(P1);
      expect(replayed.error.input.seq).toBe(5);
    }
  });

  it('rejects teleport-class cursor coordinates far outside the arena (I1)', () => {
    const state = freshValidatorState(0);
    const r = validateInput(P1, input(1, 99999, 100), state, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.violated).toBe('I1');
  });

  it('rejects NaN / Infinity cursor payloads (I3)', () => {
    const state = freshValidatorState(0);
    const r = validateInput(P1, input(1, Number.NaN, 0), state, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.violated).toBe('I3');
    const r2 = validateInput(P1, input(2, Number.POSITIVE_INFINITY, 0), state, 0);
    expect(r2.ok).toBe(false);
  });

  it('rejects reserved button bits (protocol contract)', () => {
    const state = freshValidatorState(0);
    const r = validateInput(P1, input(1, 0, 0, 0b1000_0000), state, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.violated).toBe('I10');
  });

  it('rejects impossible input bursts (speed-hack transport signature)', () => {
    const state = freshValidatorState(0);
    let rejected = false;
    for (let i = 1; i <= 200; i++) {
      const r = validateInput(P1, input(i), state, 500); // all within one second
      if (!r.ok) {
        rejected = true;
        expect(r.error.violated).toBe('rate');
        break;
      }
    }
    expect(rejected).toBe(true);
  });
});

describe('token buckets (STRIDE D)', () => {
  it('per-connection bucket limits sustained flooding', () => {
    const bucket = new TokenBucket(10, 5, 0);
    let accepted = 0;
    for (let i = 0; i < 100; i++) if (bucket.tryConsume(0)) accepted++;
    expect(accepted).toBe(10); // burst capacity only
    expect(bucket.tryConsume(2000)).toBe(true); // refills over time
  });

  it('per-IP limiter survives a 10k-attempt flood without admitting more than capacity', () => {
    const limiter = new ConnectionLimiter(3_600_000, 0);
    let admitted = 0;
    for (let i = 0; i < 10_000; i++) if (limiter.admit('203.0.113.7', 0)) admitted++;
    expect(admitted).toBeLessThanOrEqual(10);
    expect(limiter.admit('203.0.113.8', 0)).toBe(true); // other IPs unaffected
  });
});

describe('anomaly detection (KS test)', () => {
  it('flags robotically-uniform input timing', () => {
    const state = freshAnomalyState();
    let flagged = false;
    for (let i = 0; i < 400; i++) flagged = observeInput(state, i * 16.6667); // perfect metronome
    expect(flagged).toBe(true);
  });

  it('does not flag human-like jittered timing', () => {
    const state = freshAnomalyState();
    let t = 0;
    let flagged = false;
    // Triangular jitter 8..40ms mirroring the human baseline distribution.
    for (let i = 0; i < 400; i++) {
      const u = ((i * 2654435761) % 1000) / 1000;
      const jitter = u < 0.5 ? 8 + 32 * (2 * u * u) : 8 + 32 * (1 - 2 * (1 - u) * (1 - u));
      t += jitter;
      flagged = observeInput(state, t);
    }
    expect(flagged).toBe(false);
  });
});

describe('session tokens + sequence guard (STRIDE S)', () => {
  it('round-trips a valid token and rejects forgeries', () => {
    const token = issueSessionToken('a'.repeat(32), 1000);
    expect(verifySessionToken('a'.repeat(32), token)).toBe(true);
    expect(verifySessionToken('b'.repeat(32), token)).toBe(false);
    expect(verifySessionToken('a'.repeat(32), token.slice(0, -2) + 'xx')).toBe(false);
    expect(verifySessionToken('a'.repeat(32), 'garbage')).toBe(false);
  });

  it('sequence guard drops duplicates and regressions', () => {
    const guard = new SequenceGuard();
    expect(guard.accept(1)).toBe(true);
    expect(guard.accept(1)).toBe(false);
    expect(guard.accept(0)).toBe(false);
    expect(guard.accept(2)).toBe(true);
  });
});

describe('ban registry + escalation (I23 policy)', () => {
  it('escalates shadow at 5 evidences and hard at 20', () => {
    expect(decideEscalation(null, 4)).toBeNull();
    expect(decideEscalation(null, 5)).toBe('shadow');
    expect(decideEscalation('shadow', 10)).toBeNull();
    expect(decideEscalation('shadow', 20)).toBe('hard');
    expect(decideEscalation('hard', 100)).toBeNull();
  });

  it('registry tracks shadow vs hard', () => {
    const reg = new BanRegistry();
    reg.issue({ guestToken: 't1', kind: 'shadow', reason: 'r', evidence: [], issuedAtUtc: 0 });
    expect(reg.isShadowed('t1')).toBe(true);
    expect(reg.isHardBanned('t1')).toBe(false);
    reg.issue({ guestToken: 't1', kind: 'hard', reason: 'r', evidence: [], issuedAtUtc: 0 });
    expect(reg.isHardBanned('t1')).toBe(true);
    reg.lift('t1');
    expect(reg.kindFor('t1')).toBeNull();
  });
});

describe('match audit (LAW 12, I24)', () => {
  it('records inputs and round-trips the replay blob', () => {
    const auditor = new MatchAuditor(MatchId('m'.repeat(32)), 42n, 1000);
    for (let i = 0; i < 100; i++) {
      auditor.record({ tick: i, playerId: P1, seq: i, x: i, y: i * 2, buttons: i % 2 });
    }
    const blob = auditor.toBlob();
    const parsed = parseReplayBlob(blob);
    expect(parsed.seed).toBe('42');
    expect(parsed.inputs).toHaveLength(100);
    expect(parsed.inputs[50]).toEqual({ tick: 50, playerId: 1, seq: 50, x: 50, y: 100, buttons: 0 });
  });
});
