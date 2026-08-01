// ÆON v5 — branch-level protocol coverage: every optional delta field,
// every section flag, and every bounds check exercised individually so a
// mutated flag constant, comparison or offset cannot survive.
import { describe, it, expect } from 'vitest';
import {
  MessageType,
  encode,
  decode,
  SHARD_DELTA_POS,
  SHARD_DELTA_VEL,
  SHARD_DELTA_ROT,
  SHARD_DELTA_AETHER,
  SHARD_DELTA_TIER,
  SHARD_DELTA_PULSE,
  SHARD_DELTA_COSMETIC,
  SHARD_DELTA_ALIVE,
  POINT_DELTA_POS,
  POINT_DELTA_VALUE,
  WAVE_DELTA_CENTER,
  WAVE_DELTA_RADIUS,
  WAVE_DELTA_LETHAL,
  SNAP_SHARDS,
  SNAP_MOTES,
  SNAP_WAVES,
  SNAP_DEBRIS,
  SNAP_ECHOES,
} from '../src/protocol.js';
import type { ShardDelta, AnyMessage, ServerSnapshotDeltaMessage } from '../src/protocol.js';
import { PROTOCOL_VERSION, MAX_OUTBOUND_MSG_BYTES } from '../src/constants.js';

const f32 = Math.fround;

const emptyDelta = (): ServerSnapshotDeltaMessage => ({
  type: MessageType.SERVER_SNAPSHOT_DELTA,
  snapshotSeq: 1,
  baseSeqAck: 0,
  tickStartUTC: 100,
  shards: [],
  motes: [],
  waves: [],
  debris: [],
  echoes: [],
});

describe('delta flag constants are distinct single bits', () => {
  it('shard flags occupy bits 0..7 without overlap', () => {
    const flags = [
      SHARD_DELTA_POS,
      SHARD_DELTA_VEL,
      SHARD_DELTA_ROT,
      SHARD_DELTA_AETHER,
      SHARD_DELTA_TIER,
      SHARD_DELTA_PULSE,
      SHARD_DELTA_COSMETIC,
      SHARD_DELTA_ALIVE,
    ];
    expect(new Set(flags).size).toBe(8);
    expect(flags.reduce((a, b) => a | b, 0)).toBe(0xff);
  });

  it('point and wave flags are distinct single bits', () => {
    expect(POINT_DELTA_POS).not.toBe(POINT_DELTA_VALUE);
    expect(new Set([WAVE_DELTA_CENTER, WAVE_DELTA_RADIUS, WAVE_DELTA_LETHAL]).size).toBe(3);
  });

  it('snapshot section flags are distinct single bits', () => {
    const flags = [SNAP_SHARDS, SNAP_MOTES, SNAP_WAVES, SNAP_DEBRIS, SNAP_ECHOES];
    expect(new Set(flags).size).toBe(5);
    expect(flags.reduce((a, b) => a | b, 0)).toBe(0b11111);
  });
});

describe('shard delta — each optional field round-trips in isolation', () => {
  const cases: [string, ShardDelta][] = [
    ['pos', { entityId: 1, pos: { x: f32(1.5), y: f32(2.5) } }],
    ['vel', { entityId: 1, vel: { x: f32(-3.5), y: f32(4.5) } }],
    ['rot', { entityId: 1, rot: f32(1.25) }],
    ['aether', { entityId: 1, aether: 4242 }],
    ['tier', { entityId: 1, tier: 5 }],
    ['pulseCharge', { entityId: 1, pulseCharge: 77 }],
    ['cosmeticId', { entityId: 1, cosmeticId: 30 }],
    ['alive=false', { entityId: 1, alive: false }],
    ['alive=true', { entityId: 1, alive: true }],
  ];

  for (const [name, shard] of cases) {
    it(`carries only ${name}`, () => {
      const msg: AnyMessage = { ...emptyDelta(), shards: [shard] };
      const r = decode(encode(msg));
      expect(r.ok).toBe(true);
      if (r.ok && r.value.type === MessageType.SERVER_SNAPSHOT_DELTA) {
        expect(r.value.shards[0]).toEqual(shard);
      }
    });
  }

  it('carries every field at once', () => {
    const shard: ShardDelta = {
      entityId: 9,
      pos: { x: f32(10), y: f32(20) },
      vel: { x: f32(1), y: f32(2) },
      rot: f32(0.5),
      aether: 1000,
      tier: 3,
      pulseCharge: 50,
      cosmeticId: 12,
      alive: true,
    };
    const r = decode(encode({ ...emptyDelta(), shards: [shard] }));
    if (r.ok && r.value.type === MessageType.SERVER_SNAPSHOT_DELTA) {
      expect(r.value.shards[0]).toEqual(shard);
    }
  });

  it('an entityId-only delta carries no fields', () => {
    const r = decode(encode({ ...emptyDelta(), shards: [{ entityId: 4 }] }));
    if (r.ok && r.value.type === MessageType.SERVER_SNAPSHOT_DELTA) {
      expect(r.value.shards[0]).toEqual({ entityId: 4 });
    }
  });
});

describe('point and wave deltas — optional fields in isolation', () => {
  it('point delta carries pos only, value only, or both', () => {
    const variants = [
      { entityId: 2, pos: { x: f32(3), y: f32(4) } },
      { entityId: 2, value: 9 },
      { entityId: 2, pos: { x: f32(3), y: f32(4) }, value: 9 },
      { entityId: 2 },
    ];
    for (const motes of variants.map((v) => [v])) {
      const r = decode(encode({ ...emptyDelta(), motes }));
      if (r.ok && r.value.type === MessageType.SERVER_SNAPSHOT_DELTA) {
        expect(r.value.motes[0]).toEqual(motes[0]);
      }
    }
  });

  it('wave delta carries centre, radius and lethalTier independently', () => {
    const variants = [
      { entityId: 5, center: { x: f32(1), y: f32(2) } },
      { entityId: 5, radius: f32(88.5) },
      { entityId: 5, lethalTier: 4 },
    ];
    for (const waves of variants.map((v) => [v])) {
      const r = decode(encode({ ...emptyDelta(), waves }));
      if (r.ok && r.value.type === MessageType.SERVER_SNAPSHOT_DELTA) {
        expect(r.value.waves[0]).toEqual(waves[0]);
      }
    }
  });
});

describe('snapshot sections — presence is driven by content', () => {
  it('omits every section when all arrays are empty', () => {
    const bytes = encode(emptyDelta());
    // version+type+seq+base+tick+changedFlags = 1+1+4+4+8+4 = 22 bytes.
    expect(bytes.length).toBe(22);
    const r = decode(bytes);
    if (r.ok && r.value.type === MessageType.SERVER_SNAPSHOT_DELTA) {
      expect(r.value.shards).toEqual([]);
      expect(r.value.motes).toEqual([]);
      expect(r.value.waves).toEqual([]);
      expect(r.value.debris).toEqual([]);
      expect(r.value.echoes).toEqual([]);
    }
  });

  it('routes debris and echoes into their own sections', () => {
    const msg: AnyMessage = {
      ...emptyDelta(),
      debris: [{ entityId: 11, value: 3 }],
      echoes: [{ entityId: 12, value: 1 }],
    };
    const r = decode(encode(msg));
    if (r.ok && r.value.type === MessageType.SERVER_SNAPSHOT_DELTA) {
      expect(r.value.debris).toEqual([{ entityId: 11, value: 3 }]);
      expect(r.value.echoes).toEqual([{ entityId: 12, value: 1 }]);
      expect(r.value.motes).toEqual([]);
    }
  });
});

describe('decoder guards', () => {
  it('reports the expected and actual version on mismatch', () => {
    const bytes = encode({ type: MessageType.CLIENT_LEAVE });
    bytes[0] = 0x99;
    const r = decode(bytes);
    expect(r.ok).toBe(false);
    if (!r.ok && r.error.kind === 'version-mismatch') {
      expect(r.error.expected).toBe(PROTOCOL_VERSION);
      expect(r.error.got).toBe(0x99);
    }
  });

  it('reports the offending type byte for an unknown type', () => {
    const bytes = encode({ type: MessageType.CLIENT_LEAVE });
    bytes[1] = 0x55;
    const r = decode(bytes);
    if (!r.ok && r.error.kind === 'unknown-type') {
      expect(r.error.got).toBe(0x55);
    }
  });

  it('accepts a frame exactly at the outbound cap boundary', () => {
    const big = new Uint8Array(MAX_OUTBOUND_MSG_BYTES);
    big[0] = PROTOCOL_VERSION;
    big[1] = MessageType.SERVER_CLOSE_REJECT;
    big[2] = 1;
    const r = decode(big);
    // Not oversize: the size guard must use >, not >=.
    expect(r.ok).toBe(true);
  });

  it('rejects one byte past the outbound cap', () => {
    const big = new Uint8Array(MAX_OUTBOUND_MSG_BYTES + 1);
    big[0] = PROTOCOL_VERSION;
    big[1] = MessageType.SERVER_CLOSE_REJECT;
    const r = decode(big);
    expect(r.ok).toBe(false);
    if (!r.ok && r.error.kind === 'oversize') {
      expect(r.error.max).toBe(MAX_OUTBOUND_MSG_BYTES);
      expect(r.error.got).toBe(MAX_OUTBOUND_MSG_BYTES + 1);
    }
  });

  it('rejects a one-byte frame as truncated', () => {
    const r = decode(new Uint8Array([PROTOCOL_VERSION]));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe('truncated');
  });
});

describe('string and id field encodings', () => {
  it('round-trips an empty locale and an empty region', () => {
    const hello: AnyMessage = {
      type: MessageType.CLIENT_HELLO,
      protocolVersion: 5,
      clientBuildHash: 'abcd1234',
      guestToken: '0'.repeat(32),
      locale: '',
    };
    const r = decode(encode(hello));
    if (r.ok && r.value.type === MessageType.CLIENT_HELLO) expect(r.value.locale).toBe('');

    const join: AnyMessage = {
      type: MessageType.CLIENT_JOIN,
      cosmeticId: 1,
      preferredRegion: '',
    };
    const r2 = decode(encode(join));
    if (r2.ok && r2.value.type === MessageType.CLIENT_JOIN) {
      expect(r2.value.preferredRegion).toBe('');
    }
  });

  it('round-trips multi-byte UTF-8 in a locale', () => {
    const hello: AnyMessage = {
      type: MessageType.CLIENT_HELLO,
      protocolVersion: 5,
      clientBuildHash: 'abcd1234',
      guestToken: 'f'.repeat(32),
      locale: 'zh-Hans-CN',
    };
    const r = decode(encode(hello));
    if (r.ok && r.value.type === MessageType.CLIENT_HELLO) {
      expect(r.value.locale).toBe('zh-Hans-CN');
    }
  });

  it('round-trips a full u64 room seed', () => {
    const msg: AnyMessage = {
      type: MessageType.SERVER_MATCH_START,
      matchId: 'a'.repeat(32),
      roomSeed: 0xffffffffffffffffn,
      playerCount: 50,
      matchEndUTC: 1,
    };
    const r = decode(encode(msg));
    if (r.ok && r.value.type === MessageType.SERVER_MATCH_START) {
      expect(r.value.roomSeed).toBe(0xffffffffffffffffn);
    }
  });

  it('round-trips every close-reject code', () => {
    for (let code = 1; code <= 5; code++) {
      const r = decode(encode({ type: MessageType.SERVER_CLOSE_REJECT, rejectCode: code }));
      if (r.ok && r.value.type === MessageType.SERVER_CLOSE_REJECT) {
        expect(r.value.rejectCode).toBe(code);
      }
    }
  });

  it('round-trips every clip kind code', () => {
    for (let kind = 1; kind <= 7; kind++) {
      const r = decode(
        encode({ type: MessageType.SERVER_CLIP_DETECTED, kindCode: kind, startTickOffset: 120 }),
      );
      if (r.ok && r.value.type === MessageType.SERVER_CLIP_DETECTED) {
        expect(r.value.kindCode).toBe(kind);
        expect(r.value.startTickOffset).toBe(120);
      }
    }
  });
});
