// ÆON v5 — Chaos engineering scenarios (LAYER 9): jitter, duplication,
// malformed frames, invariant violation mid-tick, crash-ingest floods.
// Assert: no desync, no crash, no permanent state corruption.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Matchmaker } from '../src/matchmaker.js';
import type { RoomMember } from '../src/room.js';
import { InputBuffer } from '../src/netcode/input.js';
import { ClientSnapshotState } from '../src/netcode/snapshot.js';
import { freshReconciliationStats } from '../src/netcode/reconciliation.js';
import { decode } from '../../shared/src/protocol.js';
import { PCG32 } from '../../shared/src/rng.js';
import { sanitizeStack } from '../src/crash/ingest.js';
import { Tick } from '../../shared/src/types.js';
import { TICK_MS } from '../../shared/src/constants.js';

afterEach(() => {
  vi.restoreAllMocks();
});

function member(room: { allocPlayerId: () => number }, token: string): RoomMember {
  return {
    playerId: room.allocPlayerId() as never,
    guestToken: token,
    name: 'chaos',
    cosmeticId: 1,
    isBot: false,
    isSpectator: false,
    shadowed: false,
    rttMs: 40,
    kills: 0,
    pulseHitsOnTier3Plus: 0,
    diedThisMatch: false,
    spawnTick: Tick(0),
    inputBuffer: new InputBuffer(),
    snapshotState: new ClientSnapshotState(0),
    reconStats: freshReconciliationStats(),
    send: () => undefined,
  };
}

describe('chaos scenarios', () => {
  it('malformed frame flood: decoder rejects a 100k random-byte storm without throwing', () => {
    const rng = new PCG32(666n);
    for (let i = 0; i < 100_000; i++) {
      const len = rng.nextIntRange(0, 64);
      const bytes = new Uint8Array(len);
      for (let j = 0; j < len; j++) bytes[j] = rng.nextUint32() & 0xff;
      const result = decode(bytes);
      expect(typeof result.ok).toBe('boolean');
    }
  }, 30_000);

  it('tick-body exception is contained at the room boundary (no process crash)', () => {
    let panics = 0;
    const mm = new Matchmaker({ onTickPanic: () => panics++ });
    const room = mm.roomFor(false);
    room.addMember(member(room, 'z'.repeat(32)));
    // Reach ACTIVE.
    let t = 0;
    while (room.phase !== 'ACTIVE' && t < 10_000) {
      room.advance(TICK_MS, t);
      t += TICK_MS;
    }
    expect(room.phase).toBe('ACTIVE');
    // Inject a poisoned member whose send throws mid-broadcast — armed
    // only AFTER joining so the failure hits inside the tick body.
    const poison = member(room, 'p'.repeat(32));
    let armed = false;
    poison.send = () => {
      if (armed) throw new Error('socket exploded mid-write');
    };
    room.addMember(poison);
    armed = true;
    // The room keeps ticking; the panic is contained + counted.
    for (let i = 0; i < 40; i++) {
      room.advance(TICK_MS, t);
      t += TICK_MS;
    }
    expect(panics).toBeGreaterThan(0);
    expect(['ACTIVE', 'ENDING', 'ARCHIVED']).toContain(room.phase);
  }, 30_000);

  it('input duplication storm: buffer + consume stays coherent', () => {
    const buf = new InputBuffer();
    // The same packet delivered 1,000 times (network duplication).
    for (let i = 0; i < 1000; i++) {
      buf.push(
        { type: 0x12 as never, seq: 7, cursor: { x: 50, y: 60 }, buttons: 1 },
        i,
      );
    }
    const consumed = buf.consume(1000);
    expect(consumed?.cursor).toEqual({ x: 50, y: 60 });
    // Rising edge fires exactly once despite duplication.
    expect(consumed?.pulsePressed).toBe(true);
    buf.push({ type: 0x12 as never, seq: 8, cursor: { x: 50, y: 60 }, buttons: 1 }, 1001);
    expect(buf.consume(1002)?.pulsePressed).toBe(false);
  });

  it('extreme clock jitter: a 5-second stall does not spiral the accumulator', () => {
    const mm = new Matchmaker({});
    const room = mm.roomFor(false);
    room.addMember(member(room, 'j'.repeat(32)));
    let t = 0;
    while (room.phase !== 'ACTIVE' && t < 10_000) {
      room.advance(TICK_MS, t);
      t += TICK_MS;
    }
    const before = room.world.tick;
    room.advance(5000, t); // one giant delta (GC pause / laptop sleep)
    const caughtUp = room.world.tick - before;
    // Capped catch-up: at most 10 ticks run, remainder dropped (DoD #27).
    expect(caughtUp).toBeLessThanOrEqual(10);
  });

  it('crash-report stack sanitizer strips paths and query strings', () => {
    const dirty = `Error: boom
    at fire (https://cdn.example.com/assets/aeon/main.js?v=123:10:5)
    at /Users/someone/secret/path/client/src/net/client.ts:44:12`;
    const clean = sanitizeStack(dirty);
    expect(clean).not.toContain('https://');
    expect(clean).not.toContain('/Users/someone');
    expect(clean).not.toContain('?v=123');
    expect(clean).toContain('boom');
  });
});
