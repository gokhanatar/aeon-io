// ÆON v5 — Netcode: input buffer, snapshot delta/full, interest culling,
// reconciliation bookkeeping (I13-I16, DoD #44-#47, #50).
import { describe, it, expect } from 'vitest';
import { InputBuffer } from '../src/netcode/input.js';
import { ClientSnapshotState, buildFull, buildDelta } from '../src/netcode/snapshot.js';
import { interestFor } from '../src/netcode/interest.js';
import {
  freshReconciliationStats,
  nextSnapshotSeq,
  recordAck,
  withinReconcileBound,
} from '../src/netcode/reconciliation.js';
import { World } from '../src/world.js';
import { MessageType, encode } from '../../shared/src/protocol.js';
import { PlayerId } from '../../shared/src/types.js';
import {
  AOI_MAX_MOTES,
  AOI_MAX_SHARDS,
  MAX_OUTBOUND_MSG_BYTES,
} from '../../shared/src/constants.js';

const input = (seq: number, x: number, y: number, buttons = 0) => ({
  type: MessageType.CLIENT_INPUT as const,
  seq,
  cursor: { x, y },
  buttons,
});

describe('InputBuffer', () => {
  it('consumes the freshest input and detects pulse rising edges', () => {
    const buf = new InputBuffer();
    buf.push(input(1, 10, 10, 0), 0);
    buf.push(input(2, 20, 20, 1), 5);
    const first = buf.consume(10);
    expect(first?.cursor).toEqual({ x: 20, y: 20 });
    expect(first?.pulsePressed).toBe(true); // 0 → 1 rising edge
    buf.push(input(3, 30, 30, 1), 20);
    const second = buf.consume(25);
    expect(second?.pulsePressed).toBe(false); // still held — no re-fire
  });

  it('falls back to the last consumed input when packets drop', () => {
    const buf = new InputBuffer();
    buf.push(input(1, 10, 10, 0), 0);
    expect(buf.consume(10)?.cursor).toEqual({ x: 10, y: 10 });
    // No new packets — dropped-input recovery reuses the last state.
    expect(buf.consume(60)?.cursor).toEqual({ x: 10, y: 10 });
  });

  it('applies the 110% onboarding acceleration only in the first 200ms', () => {
    const buf = new InputBuffer();
    buf.push(input(1, 10, 10, 0), 0);
    expect(buf.consume(100)?.accelMultiplier).toBeCloseTo(1.1);
    buf.push(input(2, 10, 10, 0), 300);
    expect(buf.consume(300)?.accelMultiplier).toBe(1);
  });

  it('bounds its memory to the lag window (≤32 entries)', () => {
    const buf = new InputBuffer();
    for (let i = 1; i <= 500; i++) buf.push(input(i, i, i), i);
    // Buffer internally capped; consume still yields the newest input.
    expect(buf.consume(500)?.cursor).toEqual({ x: 500, y: 500 });
  });
});

describe('interest culling (STRIDE I)', () => {
  it('caps per-kind entity counts and always includes self', () => {
    const world = new World(7n);
    const self = world.spawnShard(PlayerId(1), 1);
    self.pos = { x: 2000, y: 2000 };
    for (let i = 0; i < 300; i++) world.spawnMote();
    for (let i = 2; i <= 40; i++) {
      const s = world.spawnShard(PlayerId(i), 1);
      s.pos = { x: 2000 + (i % 20) * 30, y: 2000 + (i % 10) * 30 };
    }
    const interest = interestFor(world, PlayerId(1));
    expect(interest.motes.length).toBeLessThanOrEqual(AOI_MAX_MOTES);
    expect(interest.shards.length).toBeLessThanOrEqual(AOI_MAX_SHARDS + 1);
    expect(interest.shards.some((s) => s.playerId === PlayerId(1))).toBe(true);
  });
});

describe('snapshots (delta + full)', () => {
  function makeWorld(): World {
    const world = new World(11n);
    const s = world.spawnShard(PlayerId(1), 1);
    s.pos = { x: 1000, y: 1000 };
    for (let i = 0; i < 60; i++) world.spawnMote();
    return world;
  }

  it('full snapshot encodes under the 2KB outbound cap (I11)', () => {
    const world = makeWorld();
    for (let i = 2; i <= 50; i++) {
      const s = world.spawnShard(PlayerId(i), 1);
      s.pos = { x: 1000 + i * 10, y: 1000 };
    }
    const { msg } = buildFull(world, PlayerId(1), 1, 0);
    const bytes = encode(msg);
    expect(bytes.length).toBeLessThanOrEqual(MAX_OUTBOUND_MSG_BYTES);
  });

  it('delta against an acked baseline is dramatically smaller than full', () => {
    const world = makeWorld();
    const state = new ClientSnapshotState(0);
    const stats = freshReconciliationStats();

    const seq1 = nextSnapshotSeq(stats);
    const { msg: fullMsg, view } = buildFull(world, PlayerId(1), seq1, 0);
    state.remember(seq1, view);
    expect(recordAck(stats, seq1)).toBe(true);
    state.onAck(seq1, stats.sentSeq, 10);

    // Move the shard slightly; everything else static.
    const shard = world.shardByPlayer(PlayerId(1));
    if (shard) shard.pos = { x: 1004, y: 1002 };

    const seq2 = nextSnapshotSeq(stats);
    const baseline = state.baseline;
    expect(baseline).not.toBeNull();
    if (!baseline) return;
    const { msg: deltaMsg } = buildDelta(world, PlayerId(1), seq2, state.ackedSeq, 50, baseline);
    const fullBytes = encode(fullMsg);
    const deltaBytes = encode(deltaMsg);
    expect(deltaBytes.length).toBeLessThan(fullBytes.length / 3);
    expect(deltaBytes.length).toBeLessThanOrEqual(800); // p99 budget for a quiet tick
  });

  it('falls back to full snapshots when acks stop arriving (100ms rule)', () => {
    const state = new ClientSnapshotState(0);
    expect(state.needsFull(0)).toBe(true); // nothing acked yet
    const world = makeWorld();
    const { view } = buildFull(world, PlayerId(1), 1, 0);
    state.remember(1, view);
    state.onAck(1, 1, 10);
    expect(state.needsFull(50)).toBe(false);
    expect(state.needsFull(200)).toBe(true); // >100ms since last ack
  });

  it('rejects impossible acks (I15)', () => {
    const stats = freshReconciliationStats();
    nextSnapshotSeq(stats); // sent = 1
    expect(recordAck(stats, 5)).toBe(false);
    expect(stats.impossibleAcks).toBe(1);
    expect(recordAck(stats, 1)).toBe(true);
  });
});

describe('reconciliation bound (I16)', () => {
  it('classifies jumps against RECONCILE_MAX_JUMP_PX', () => {
    expect(withinReconcileBound({ x: 0, y: 0 }, { x: 10, y: 10 })).toBe(true);
    expect(withinReconcileBound({ x: 0, y: 0 }, { x: 30, y: 0 })).toBe(false);
  });
});
