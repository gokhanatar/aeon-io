// ÆON v5 — protocol round-trip for every message type + rejection paths
// (I9, I10, I11, I12; DoD #25, #233, #234).
import { describe, it, expect } from 'vitest';
import { MessageType, encode, decode, type AnyMessage } from '../src/protocol.js';
import { PROTOCOL_VERSION, MAX_INBOUND_MSG_BYTES } from '../src/constants.js';

const f32 = Math.fround;

const samples: AnyMessage[] = [
  {
    type: MessageType.CLIENT_HELLO,
    protocolVersion: 5,
    clientBuildHash: 'abc12345',
    guestToken: '0192aab5c3d84f00b1c2d3e4f5a6b7c8',
    locale: 'pt-BR',
  },
  { type: MessageType.CLIENT_JOIN, cosmeticId: 21, preferredRegion: 'eu-central' },
  {
    type: MessageType.CLIENT_INPUT,
    seq: 123456,
    cursor: { x: f32(1023.5), y: f32(-2.25) },
    buttons: 0b00000001,
  },
  { type: MessageType.CLIENT_ACK, lastSnapshotSeq: 99 },
  { type: MessageType.CLIENT_EMOTE, emoteId: 11 },
  { type: MessageType.CLIENT_PING, clientTimestamp: 1753862400123 },
  { type: MessageType.CLIENT_REPORT, reportedPlayerId: 42, reasonCode: 3 },
  { type: MessageType.CLIENT_LEAVE },
  {
    type: MessageType.SERVER_HELLO,
    assignedPlayerId: 7,
    serverTimeUTC: 1753862400500,
    matchmakingRegion: 'DE',
    configFlags: 0b1010,
  },
  {
    type: MessageType.SERVER_SNAPSHOT_DELTA,
    snapshotSeq: 1000,
    baseSeqAck: 998,
    tickStartUTC: 1753862401000,
    shards: [
      {
        entityId: 1,
        pos: { x: f32(100.5), y: f32(200.25) },
        vel: { x: f32(-3.5), y: f32(4.75) },
        rot: f32(1.5),
        aether: 250,
        tier: 2,
        pulseCharge: 55,
        cosmeticId: 3,
        alive: true,
      },
      { entityId: 2, alive: false },
      { entityId: 3, pos: { x: f32(1.5), y: f32(2.5) } },
    ],
    motes: [
      { entityId: 10, pos: { x: f32(5), y: f32(6) }, value: 7 },
      { entityId: 11, value: 2 },
    ],
    waves: [{ entityId: 20, center: { x: f32(50), y: f32(60) }, radius: f32(88.5), lethalTier: 3 }],
    debris: [{ entityId: 30, pos: { x: f32(7), y: f32(8) }, value: 9 }],
    echoes: [{ entityId: 40, value: 1 }],
  },
  {
    type: MessageType.SERVER_SNAPSHOT_FULL,
    snapshotSeq: 2000,
    tickStartUTC: 1753862402000,
    shards: [
      {
        entityId: 1,
        playerId: 7,
        pos: { x: f32(100), y: f32(200) },
        vel: { x: f32(0), y: f32(0) },
        rot: f32(0.25),
        aether: 900,
        tier: 3,
        pulseCharge: 100,
        cosmeticId: 15,
        alive: true,
      },
    ],
    motes: [{ entityId: 10, pos: { x: f32(5), y: f32(6) }, value: 7 }],
    waves: [
      {
        entityId: 20,
        center: { x: f32(50), y: f32(60) },
        radius: f32(88.5),
        growthRate: f32(22),
        lifeTicks: 14,
        emitterId: 7,
        lethalTier: 3,
      },
    ],
    debris: [{ entityId: 30, pos: { x: f32(7), y: f32(8) }, value: 9 }],
    echoes: [{ entityId: 40, pos: { x: f32(9), y: f32(10) }, value: 1 }],
  },
  { type: MessageType.SERVER_PONG, clientTimestamp: 1, serverTimestamp: 2 },
  {
    type: MessageType.SERVER_MATCH_START,
    matchId: '0192aab5c3d84f00b1c2d3e4f5a6b7c8',
    roomSeed: 0x1234567890abcdefn,
    playerCount: 50,
    matchEndUTC: 1753862760000,
  },
  {
    type: MessageType.SERVER_MATCH_END,
    matchId: '0192aab5c3d84f00b1c2d3e4f5a6b7c8',
    placementRank: 2,
    echoesEarned: 8,
    durationMs: 360000,
  },
  {
    type: MessageType.SERVER_KILL_FEED,
    killerPlayerId: 7,
    victimPlayerId: 9,
    victimTier: 4,
    timestampMs: 1753862500000,
  },
  { type: MessageType.SERVER_CLIP_DETECTED, kindCode: 2, startTickOffset: 120 },
  { type: MessageType.SERVER_ERROR, errorCode: 12, message: 'transient — retrying' },
  { type: MessageType.SERVER_CLOSE_REJECT, rejectCode: 4 },
];

describe('protocol round-trip (I9)', () => {
  for (const msg of samples) {
    it(`0x${msg.type.toString(16)} round-trips losslessly`, () => {
      const decoded = decode(encode(msg));
      expect(decoded.ok).toBe(true);
      if (decoded.ok) expect(decoded.value).toEqual(msg);
    });
  }
});

describe('wire size compliance', () => {
  it('CLIENT_INPUT is exactly 15 bytes (DoD #234)', () => {
    const bytes = encode({
      type: MessageType.CLIENT_INPUT,
      seq: 1,
      cursor: { x: 0, y: 0 },
      buttons: 0,
    });
    expect(bytes.length).toBe(15);
  });

  it('every message starts with [0x05][type] (I12, DoD #233)', () => {
    for (const msg of samples) {
      const bytes = encode(msg);
      expect(bytes[0]).toBe(PROTOCOL_VERSION);
      expect(bytes[1]).toBe(msg.type);
    }
  });
});

describe('rejection paths (I10, I11, I12)', () => {
  it('rejects a wrong version byte', () => {
    const bytes = encode({ type: MessageType.CLIENT_LEAVE });
    bytes[0] = 0x04;
    const r = decode(bytes);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe('version-mismatch');
  });

  it('rejects an unknown type byte', () => {
    const bytes = encode({ type: MessageType.CLIENT_LEAVE });
    bytes[1] = 0x7f;
    const r = decode(bytes);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe('unknown-type');
  });

  it('rejects a truncated frame', () => {
    const bytes = encode(samples[9] as AnyMessage); // snapshot delta
    const r = decode(bytes.slice(0, bytes.length - 3));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe('truncated');
  });

  it('rejects an oversized inbound frame (>1KB)', () => {
    const big = new Uint8Array(MAX_INBOUND_MSG_BYTES + 1);
    big[0] = PROTOCOL_VERSION;
    big[1] = MessageType.CLIENT_INPUT;
    const r = decode(big);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe('oversize');
  });

  it('rejects an empty frame', () => {
    const r = decode(new Uint8Array(0));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe('truncated');
  });
});
