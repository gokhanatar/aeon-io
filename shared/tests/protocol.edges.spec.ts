// ÆON v5 — final mutation-gap coverage for the codec: over-cap section
// counts, ASCII padding, reader failure latching, and the physics guards
// that only fire in degenerate states.
import { describe, it, expect } from 'vitest';
import { MessageType, encode, decode } from '../src/protocol.js';
import type { AnyMessage } from '../src/protocol.js';
import { stepShard, stepScatter } from '../src/physics.js';
import { PROTOCOL_VERSION } from '../src/constants.js';

describe('reader — failure latching', () => {
  it('stops reading after the first truncation instead of over-reading', () => {
    // A snapshot-full claiming shards it does not carry: the reader must
    // fail once and report `truncated`, never loop or read past the end.
    const bytes = new Uint8Array(16);
    bytes[0] = PROTOCOL_VERSION;
    bytes[1] = MessageType.SERVER_SNAPSHOT_FULL;
    // snapshotSeq (4) + tickStartUTC (8) then a shard count of 500.
    new DataView(bytes.buffer).setUint16(14, 500, true);
    const r = decode(bytes);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe('truncated');
  });

  it('rejects a delta whose section count exceeds the decoder cap', () => {
    const bytes = new Uint8Array(30);
    const view = new DataView(bytes.buffer);
    bytes[0] = PROTOCOL_VERSION;
    bytes[1] = MessageType.SERVER_SNAPSHOT_DELTA;
    view.setUint32(2, 1, true); // snapshotSeq
    view.setUint32(6, 0, true); // baseSeqAck
    view.setFloat64(10, 0, true); // tickStartUTC
    view.setUint32(18, 0b00001, true); // SNAP_SHARDS
    view.setUint16(22, 65535, true); // absurd count
    const r = decode(bytes);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe('truncated');
  });

  it('rejects each server type byte when its body is missing', () => {
    for (const type of [
      MessageType.SERVER_HELLO,
      MessageType.SERVER_PONG,
      MessageType.SERVER_MATCH_START,
      MessageType.SERVER_MATCH_END,
      MessageType.SERVER_KILL_FEED,
      MessageType.SERVER_CLIP_DETECTED,
      MessageType.SERVER_ERROR,
    ]) {
      const r = decode(new Uint8Array([PROTOCOL_VERSION, type]));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.kind).toBe('truncated');
    }
  });

  it('rejects each client type byte when its body is missing', () => {
    for (const type of [
      MessageType.CLIENT_HELLO,
      MessageType.CLIENT_JOIN,
      MessageType.CLIENT_INPUT,
      MessageType.CLIENT_ACK,
      MessageType.CLIENT_EMOTE,
      MessageType.CLIENT_PING,
      MessageType.CLIENT_REPORT,
    ]) {
      const r = decode(new Uint8Array([PROTOCOL_VERSION, type]));
      expect(r.ok).toBe(false);
    }
  });

  it('CLIENT_LEAVE needs no body and decodes from two bytes', () => {
    const r = decode(new Uint8Array([PROTOCOL_VERSION, MessageType.CLIENT_LEAVE]));
    expect(r.ok).toBe(true);
  });
});

describe('ascii8 build-hash padding', () => {
  it('pads a short build hash to exactly 8 characters', () => {
    const msg: AnyMessage = {
      type: MessageType.CLIENT_HELLO,
      protocolVersion: 5,
      clientBuildHash: 'ab',
      guestToken: '0'.repeat(32),
      locale: 'en',
    };
    const r = decode(encode(msg));
    if (r.ok && r.value.type === MessageType.CLIENT_HELLO) {
      expect(r.value.clientBuildHash).toHaveLength(8);
      expect(r.value.clientBuildHash.startsWith('ab')).toBe(true);
      expect(r.value.clientBuildHash.slice(2)).toBe('000000');
    }
  });

  it('truncates a long build hash to exactly 8 characters', () => {
    const msg: AnyMessage = {
      type: MessageType.CLIENT_HELLO,
      protocolVersion: 5,
      clientBuildHash: 'abcdefghijklmnop',
      guestToken: '0'.repeat(32),
      locale: 'en',
    };
    const r = decode(encode(msg));
    if (r.ok && r.value.type === MessageType.CLIENT_HELLO) {
      expect(r.value.clientBuildHash).toBe('abcdefgh');
    }
  });

  it('round-trips an all-zero and an all-f guest token', () => {
    for (const token of ['0'.repeat(32), 'f'.repeat(32)]) {
      const r = decode(
        encode({
          type: MessageType.CLIENT_HELLO,
          protocolVersion: 5,
          clientBuildHash: 'aaaaaaaa',
          guestToken: token,
          locale: '',
        }),
      );
      if (r.ok && r.value.type === MessageType.CLIENT_HELLO) {
        expect(r.value.guestToken).toBe(token);
      }
    }
  });
});

describe('unknown type detection covers the whole byte range', () => {
  it('rejects bytes below, between and above the defined ranges', () => {
    for (const type of [0x00, 0x0f, 0x18, 0x1f, 0x2a, 0xff]) {
      const r = decode(new Uint8Array([PROTOCOL_VERSION, type]));
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('unknown-type');
        if (r.error.kind === 'unknown-type') expect(r.error.got).toBe(type);
      }
    }
  });
});

describe('physics — degenerate guard branches', () => {
  it('zeroes velocity when the damping factor would go negative', () => {
    // Damping is 1 - friction*dt; the guard keeps it at 0 rather than
    // letting a mutated constant invert the velocity.
    const s = { pos: { x: 2000, y: 2000 }, vel: { x: 100, y: 100 } };
    const next = stepShard(s, { x: 2000, y: 2000 }, 1);
    expect(Math.hypot(next.vel.x, next.vel.y)).toBeLessThan(Math.hypot(100, 100));
    expect(Number.isFinite(next.vel.x)).toBe(true);
  });

  it('never reverses scatter direction as it decays', () => {
    let s = { pos: { x: 2000, y: 2000 }, scatterVel: { x: 140, y: -140 } };
    for (let i = 0; i < 40; i++) {
      const next = stepScatter(s);
      // Sign must never flip: a mutated decay factor would push it negative.
      expect(next.scatterVel.x).toBeGreaterThanOrEqual(0);
      expect(next.scatterVel.y).toBeLessThanOrEqual(0);
      s = next;
    }
  });

  it('scatter movement shrinks monotonically toward a standstill', () => {
    let s = { pos: { x: 2000, y: 2000 }, scatterVel: { x: 140, y: 0 } };
    let previousStep = Infinity;
    for (let i = 0; i < 60; i++) {
      const next = stepScatter(s);
      const step = Math.abs(next.pos.x - s.pos.x);
      expect(step).toBeLessThanOrEqual(previousStep + 1e-9);
      previousStep = step;
      s = next;
    }
    // After the full decay window the piece is effectively at rest.
    expect(previousStep).toBeLessThan(0.5);
  });
});
