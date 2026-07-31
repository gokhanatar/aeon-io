// ÆON v5 — Wire protocol type definitions and codec entry points (LAW 11).
// See "THE WIRE PROTOCOL BYTE LAYOUT" section for the on-wire format.
// Every numeric field is LITTLE-ENDIAN. Every message starts with
// [VERSION 1 byte][TYPE 1 byte]. Version byte must equal 0x05 (I12).
// The foundational block's `declare` entry points are implemented in full
// below (decision logged in docs/decisions-log.md, D-005).

import type { Vec2 } from './types.js';
import type { Result } from './result.js';
import { ok, err } from './result.js';
import { PROTOCOL_VERSION, MAX_INBOUND_MSG_BYTES, MAX_OUTBOUND_MSG_BYTES } from './constants.js';

// A frozen const object rather than a TS `enum`: enums are erased syntax,
// which Node's type-stripping loader (used by Playwright) cannot execute.
// The object form keeps every `MessageType.X` call site identical and
// yields a literal-union type (decision D-046).
export const MessageType = {
  // Client → Server (0x10-0x1F)
  CLIENT_HELLO: 0x10,
  CLIENT_JOIN: 0x11,
  CLIENT_INPUT: 0x12,
  CLIENT_ACK: 0x13,
  CLIENT_EMOTE: 0x14,
  CLIENT_PING: 0x15,
  CLIENT_REPORT: 0x16,
  CLIENT_LEAVE: 0x17,
  // Server → Client (0x20-0x2F)
  SERVER_HELLO: 0x20,
  SERVER_SNAPSHOT_DELTA: 0x21,
  SERVER_SNAPSHOT_FULL: 0x22,
  SERVER_PONG: 0x23,
  SERVER_MATCH_START: 0x24,
  SERVER_MATCH_END: 0x25,
  SERVER_KILL_FEED: 0x26,
  SERVER_CLIP_DETECTED: 0x27,
  SERVER_ERROR: 0x28,
  SERVER_CLOSE_REJECT: 0x29,
} as const;

export type MessageType = (typeof MessageType)[keyof typeof MessageType];

export type DecodeError =
  | { kind: 'version-mismatch'; expected: number; got: number }
  | { kind: 'unknown-type'; got: number }
  | { kind: 'truncated'; needed: number; got: number }
  | { kind: 'oversize'; max: number; got: number };

// ---------------------------------------------------------------------------
// Message interfaces (one per wire type).
// ---------------------------------------------------------------------------

export interface ClientHelloMessage {
  type: typeof MessageType.CLIENT_HELLO;
  protocolVersion: number; // u8
  clientBuildHash: string; // exactly 8 ASCII chars
  guestToken: string; // UUIDv7 as 32-char lowercase hex (no dashes)
  locale: string; // BCP-47, ≤ 255 UTF-8 bytes
}

export interface ClientJoinMessage {
  type: typeof MessageType.CLIENT_JOIN;
  cosmeticId: number; // u16
  preferredRegion: string; // ≤ 255 UTF-8 bytes, '' = auto
}

export interface ClientInputMessage {
  type: typeof MessageType.CLIENT_INPUT;
  seq: number;
  cursor: Vec2;
  buttons: number;
}

export interface ClientAckMessage {
  type: typeof MessageType.CLIENT_ACK;
  lastSnapshotSeq: number; // u32
}

export interface ClientEmoteMessage {
  type: typeof MessageType.CLIENT_EMOTE;
  emoteId: number; // u8, 0..11
}

export interface ClientPingMessage {
  type: typeof MessageType.CLIENT_PING;
  clientTimestamp: number; // f64 ms epoch
}

export interface ClientReportMessage {
  type: typeof MessageType.CLIENT_REPORT;
  reportedPlayerId: number; // u32
  reasonCode: number; // u8
}

export interface ClientLeaveMessage {
  type: typeof MessageType.CLIENT_LEAVE;
}

export interface ServerHelloMessage {
  type: typeof MessageType.SERVER_HELLO;
  assignedPlayerId: number; // u32
  serverTimeUTC: number; // f64 ms epoch
  matchmakingRegion: string; // exactly 2 ASCII chars (ISO region)
  configFlags: number; // u32 bitmask
}

// Delta flag bit positions for SHARD_DELTA (fields appear in flag order):
export const SHARD_DELTA_POS = 1 << 0;
export const SHARD_DELTA_VEL = 1 << 1;
export const SHARD_DELTA_ROT = 1 << 2;
export const SHARD_DELTA_AETHER = 1 << 3;
export const SHARD_DELTA_TIER = 1 << 4;
export const SHARD_DELTA_PULSE = 1 << 5;
export const SHARD_DELTA_COSMETIC = 1 << 6;
export const SHARD_DELTA_ALIVE = 1 << 7;

export interface ShardDelta {
  entityId: number; // u32
  pos?: Vec2;
  vel?: Vec2;
  rot?: number; // f32
  aether?: number; // u16
  tier?: number; // u8
  pulseCharge?: number; // u8
  cosmeticId?: number; // u16
  alive?: boolean; // u8
}

export const POINT_DELTA_POS = 1 << 0;
export const POINT_DELTA_VALUE = 1 << 1;

/** Delta shape shared by MOTE / DEBRIS / ECHO entities. */
export interface PointDelta {
  entityId: number; // u32
  pos?: Vec2;
  value?: number; // u8
}

export const WAVE_DELTA_CENTER = 1 << 0;
export const WAVE_DELTA_RADIUS = 1 << 1;
export const WAVE_DELTA_LETHAL = 1 << 2;

export interface WaveDelta {
  entityId: number; // u32
  center?: Vec2;
  radius?: number; // f32
  lethalTier?: number; // u8
}

// changedFlags bits for SERVER_SNAPSHOT_DELTA:
export const SNAP_SHARDS = 1 << 0;
export const SNAP_MOTES = 1 << 1;
export const SNAP_WAVES = 1 << 2;
export const SNAP_DEBRIS = 1 << 3;
export const SNAP_ECHOES = 1 << 4;

export interface ServerSnapshotDeltaMessage {
  type: typeof MessageType.SERVER_SNAPSHOT_DELTA;
  snapshotSeq: number; // u32
  baseSeqAck: number; // u32
  tickStartUTC: number; // f64
  shards: ShardDelta[];
  motes: PointDelta[];
  waves: WaveDelta[];
  debris: PointDelta[];
  echoes: PointDelta[];
}

export interface ShardFull {
  entityId: number; // u32
  playerId: number; // u32
  pos: Vec2;
  vel: Vec2;
  rot: number; // f32
  aether: number; // u16
  tier: number; // u8
  pulseCharge: number; // u8
  cosmeticId: number; // u16
  alive: boolean; // u8
}

export interface PointFull {
  entityId: number; // u32
  pos: Vec2;
  value: number; // u8
}

export interface WaveFull {
  entityId: number; // u32
  center: Vec2;
  radius: number; // f32
  growthRate: number; // f32
  lifeTicks: number; // u16
  emitterId: number; // u32
  lethalTier: number; // u8
}

export interface ServerSnapshotFullMessage {
  type: typeof MessageType.SERVER_SNAPSHOT_FULL;
  snapshotSeq: number; // u32
  tickStartUTC: number; // f64
  shards: ShardFull[];
  motes: PointFull[];
  waves: WaveFull[];
  debris: PointFull[];
  echoes: PointFull[];
}

export interface ServerPongMessage {
  type: typeof MessageType.SERVER_PONG;
  clientTimestamp: number; // f64
  serverTimestamp: number; // f64
}

export interface ServerMatchStartMessage {
  type: typeof MessageType.SERVER_MATCH_START;
  matchId: string; // UUID as 32-char hex, 16 bytes on wire
  roomSeed: bigint; // u64
  playerCount: number; // u16
  matchEndUTC: number; // f64
}

export interface ServerMatchEndMessage {
  type: typeof MessageType.SERVER_MATCH_END;
  matchId: string; // 16 bytes on wire
  placementRank: number; // u16
  echoesEarned: number; // u32
  durationMs: number; // u32
}

export interface ServerKillFeedMessage {
  type: typeof MessageType.SERVER_KILL_FEED;
  killerPlayerId: number; // u32
  victimPlayerId: number; // u32
  victimTier: number; // u8
  timestampMs: number; // f64
}

/** kindCode: 1=multikill 2=comeback 3=lastsecond 4=streak 5=perfectround 6=neardeath 7=giantslayer */
export interface ServerClipDetectedMessage {
  type: typeof MessageType.SERVER_CLIP_DETECTED;
  kindCode: number; // u8
  startTickOffset: number; // u16
}

export interface ServerErrorMessage {
  type: typeof MessageType.SERVER_ERROR;
  errorCode: number; // u16
  message: string; // ≤ 65535 UTF-8 bytes (bounded by outbound cap)
}

/** rejectCode: 1=version mismatch 2=region not available 3=rate limited 4=banned 5=age gate failed */
export interface ServerCloseRejectMessage {
  type: typeof MessageType.SERVER_CLOSE_REJECT;
  rejectCode: number; // u8
}

export type AnyMessage =
  | ClientHelloMessage
  | ClientJoinMessage
  | ClientInputMessage
  | ClientAckMessage
  | ClientEmoteMessage
  | ClientPingMessage
  | ClientReportMessage
  | ClientLeaveMessage
  | ServerHelloMessage
  | ServerSnapshotDeltaMessage
  | ServerSnapshotFullMessage
  | ServerPongMessage
  | ServerMatchStartMessage
  | ServerMatchEndMessage
  | ServerKillFeedMessage
  | ServerClipDetectedMessage
  | ServerErrorMessage
  | ServerCloseRejectMessage;

// ---------------------------------------------------------------------------
// Encoder — writes into a scratch buffer, returns an exact-size copy.
// Server-outbound messages are bounded by MAX_OUTBOUND_MSG_BYTES; the
// snapshot builders in server/src/netcode/snapshot.ts guarantee entity
// counts that fit (AOI_MAX_* constants). encode() asserts the bound.
// ---------------------------------------------------------------------------

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

class Writer {
  private readonly buf: Uint8Array;
  private readonly view: DataView;
  private off = 0;

  constructor(capacity: number) {
    this.buf = new Uint8Array(capacity);
    this.view = new DataView(this.buf.buffer);
  }

  u8(v: number): void {
    this.view.setUint8(this.off, v);
    this.off += 1;
  }
  u16(v: number): void {
    this.view.setUint16(this.off, v, true);
    this.off += 2;
  }
  u32(v: number): void {
    this.view.setUint32(this.off, v >>> 0, true);
    this.off += 4;
  }
  u64(v: bigint): void {
    this.view.setBigUint64(this.off, v & 0xffffffffffffffffn, true);
    this.off += 8;
  }
  f32(v: number): void {
    this.view.setFloat32(this.off, v, true);
    this.off += 4;
  }
  f64(v: number): void {
    this.view.setFloat64(this.off, v, true);
    this.off += 8;
  }
  vec2(v: Vec2): void {
    this.f32(v.x);
    this.f32(v.y);
  }
  bytes(b: Uint8Array): void {
    this.buf.set(b, this.off);
    this.off += b.length;
  }
  /** Writes exactly 16 bytes from a 32-char hex string (UUID without dashes). */
  hex16(hex: string): void {
    for (let i = 0; i < 16; i++) {
      this.u8(parseInt(hex.substring(i * 2, i * 2 + 2), 16) | 0);
    }
  }
  /** Writes exactly 8 ASCII chars (padded/truncated to 8). */
  ascii8(s: string): void {
    for (let i = 0; i < 8; i++) {
      this.u8(i < s.length ? s.charCodeAt(i) & 0x7f : 0x30);
    }
  }
  done(): Uint8Array {
    return this.buf.slice(0, this.off);
  }
  get length(): number {
    return this.off;
  }
}

const clientTypes: ReadonlySet<number> = new Set([
  MessageType.CLIENT_HELLO,
  MessageType.CLIENT_JOIN,
  MessageType.CLIENT_INPUT,
  MessageType.CLIENT_ACK,
  MessageType.CLIENT_EMOTE,
  MessageType.CLIENT_PING,
  MessageType.CLIENT_REPORT,
  MessageType.CLIENT_LEAVE,
]);

const knownTypes: ReadonlySet<number> = new Set([
  ...clientTypes,
  MessageType.SERVER_HELLO,
  MessageType.SERVER_SNAPSHOT_DELTA,
  MessageType.SERVER_SNAPSHOT_FULL,
  MessageType.SERVER_PONG,
  MessageType.SERVER_MATCH_START,
  MessageType.SERVER_MATCH_END,
  MessageType.SERVER_KILL_FEED,
  MessageType.SERVER_CLIP_DETECTED,
  MessageType.SERVER_ERROR,
  MessageType.SERVER_CLOSE_REJECT,
]);

function writeShardDelta(w: Writer, d: ShardDelta): void {
  w.u32(d.entityId);
  let flags = 0;
  if (d.pos !== undefined) flags |= SHARD_DELTA_POS;
  if (d.vel !== undefined) flags |= SHARD_DELTA_VEL;
  if (d.rot !== undefined) flags |= SHARD_DELTA_ROT;
  if (d.aether !== undefined) flags |= SHARD_DELTA_AETHER;
  if (d.tier !== undefined) flags |= SHARD_DELTA_TIER;
  if (d.pulseCharge !== undefined) flags |= SHARD_DELTA_PULSE;
  if (d.cosmeticId !== undefined) flags |= SHARD_DELTA_COSMETIC;
  if (d.alive !== undefined) flags |= SHARD_DELTA_ALIVE;
  w.u8(flags);
  if (d.pos !== undefined) w.vec2(d.pos);
  if (d.vel !== undefined) w.vec2(d.vel);
  if (d.rot !== undefined) w.f32(d.rot);
  if (d.aether !== undefined) w.u16(d.aether);
  if (d.tier !== undefined) w.u8(d.tier);
  if (d.pulseCharge !== undefined) w.u8(d.pulseCharge);
  if (d.cosmeticId !== undefined) w.u16(d.cosmeticId);
  if (d.alive !== undefined) w.u8(d.alive ? 1 : 0);
}

function writePointDelta(w: Writer, d: PointDelta): void {
  w.u32(d.entityId);
  let flags = 0;
  if (d.pos !== undefined) flags |= POINT_DELTA_POS;
  if (d.value !== undefined) flags |= POINT_DELTA_VALUE;
  w.u8(flags);
  if (d.pos !== undefined) w.vec2(d.pos);
  if (d.value !== undefined) w.u8(d.value);
}

function writeWaveDelta(w: Writer, d: WaveDelta): void {
  w.u32(d.entityId);
  let flags = 0;
  if (d.center !== undefined) flags |= WAVE_DELTA_CENTER;
  if (d.radius !== undefined) flags |= WAVE_DELTA_RADIUS;
  if (d.lethalTier !== undefined) flags |= WAVE_DELTA_LETHAL;
  w.u8(flags);
  if (d.center !== undefined) w.vec2(d.center);
  if (d.radius !== undefined) w.f32(d.radius);
  if (d.lethalTier !== undefined) w.u8(d.lethalTier);
}

/** Encodes any protocol message to its exact wire bytes. */
export function encode(msg: AnyMessage): Uint8Array {
  const w = new Writer(MAX_OUTBOUND_MSG_BYTES);
  w.u8(PROTOCOL_VERSION);
  w.u8(msg.type);
  switch (msg.type) {
    case MessageType.CLIENT_HELLO: {
      w.u8(msg.protocolVersion);
      w.ascii8(msg.clientBuildHash);
      w.hex16(msg.guestToken);
      const locale = textEncoder.encode(msg.locale).slice(0, 255);
      w.u8(locale.length);
      w.bytes(locale);
      break;
    }
    case MessageType.CLIENT_JOIN: {
      w.u16(msg.cosmeticId);
      const region = textEncoder.encode(msg.preferredRegion).slice(0, 255);
      w.u8(region.length);
      w.bytes(region);
      break;
    }
    case MessageType.CLIENT_INPUT: {
      w.u32(msg.seq);
      w.f32(msg.cursor.x);
      w.f32(msg.cursor.y);
      w.u8(msg.buttons);
      break;
    }
    case MessageType.CLIENT_ACK:
      w.u32(msg.lastSnapshotSeq);
      break;
    case MessageType.CLIENT_EMOTE:
      w.u8(msg.emoteId);
      break;
    case MessageType.CLIENT_PING:
      w.f64(msg.clientTimestamp);
      break;
    case MessageType.CLIENT_REPORT:
      w.u32(msg.reportedPlayerId);
      w.u8(msg.reasonCode);
      break;
    case MessageType.CLIENT_LEAVE:
      break;
    case MessageType.SERVER_HELLO: {
      w.u32(msg.assignedPlayerId);
      w.f64(msg.serverTimeUTC);
      w.u8(msg.matchmakingRegion.charCodeAt(0) & 0x7f);
      w.u8(msg.matchmakingRegion.charCodeAt(1) & 0x7f);
      w.u32(msg.configFlags);
      break;
    }
    case MessageType.SERVER_SNAPSHOT_DELTA: {
      w.u32(msg.snapshotSeq);
      w.u32(msg.baseSeqAck);
      w.f64(msg.tickStartUTC);
      let changed = 0;
      if (msg.shards.length > 0) changed |= SNAP_SHARDS;
      if (msg.motes.length > 0) changed |= SNAP_MOTES;
      if (msg.waves.length > 0) changed |= SNAP_WAVES;
      if (msg.debris.length > 0) changed |= SNAP_DEBRIS;
      if (msg.echoes.length > 0) changed |= SNAP_ECHOES;
      w.u32(changed);
      if (changed & SNAP_SHARDS) {
        w.u16(msg.shards.length);
        for (const d of msg.shards) writeShardDelta(w, d);
      }
      if (changed & SNAP_MOTES) {
        w.u16(msg.motes.length);
        for (const d of msg.motes) writePointDelta(w, d);
      }
      if (changed & SNAP_WAVES) {
        w.u16(msg.waves.length);
        for (const d of msg.waves) writeWaveDelta(w, d);
      }
      if (changed & SNAP_DEBRIS) {
        w.u16(msg.debris.length);
        for (const d of msg.debris) writePointDelta(w, d);
      }
      if (changed & SNAP_ECHOES) {
        w.u16(msg.echoes.length);
        for (const d of msg.echoes) writePointDelta(w, d);
      }
      break;
    }
    case MessageType.SERVER_SNAPSHOT_FULL: {
      w.u32(msg.snapshotSeq);
      w.f64(msg.tickStartUTC);
      w.u16(msg.shards.length);
      for (const s of msg.shards) {
        w.u32(s.entityId);
        w.u32(s.playerId);
        w.vec2(s.pos);
        w.vec2(s.vel);
        w.f32(s.rot);
        w.u16(s.aether);
        w.u8(s.tier);
        w.u8(s.pulseCharge);
        w.u16(s.cosmeticId);
        w.u8(s.alive ? 1 : 0);
      }
      w.u16(msg.motes.length);
      for (const m of msg.motes) {
        w.u32(m.entityId);
        w.vec2(m.pos);
        w.u8(m.value);
      }
      w.u16(msg.waves.length);
      for (const v of msg.waves) {
        w.u32(v.entityId);
        w.vec2(v.center);
        w.f32(v.radius);
        w.f32(v.growthRate);
        w.u16(v.lifeTicks);
        w.u32(v.emitterId);
        w.u8(v.lethalTier);
      }
      w.u16(msg.debris.length);
      for (const m of msg.debris) {
        w.u32(m.entityId);
        w.vec2(m.pos);
        w.u8(m.value);
      }
      w.u16(msg.echoes.length);
      for (const m of msg.echoes) {
        w.u32(m.entityId);
        w.vec2(m.pos);
        w.u8(m.value);
      }
      break;
    }
    case MessageType.SERVER_PONG:
      w.f64(msg.clientTimestamp);
      w.f64(msg.serverTimestamp);
      break;
    case MessageType.SERVER_MATCH_START:
      w.hex16(msg.matchId);
      w.u64(msg.roomSeed);
      w.u16(msg.playerCount);
      w.f64(msg.matchEndUTC);
      break;
    case MessageType.SERVER_MATCH_END:
      w.hex16(msg.matchId);
      w.u16(msg.placementRank);
      w.u32(msg.echoesEarned);
      w.u32(msg.durationMs);
      break;
    case MessageType.SERVER_KILL_FEED:
      w.u32(msg.killerPlayerId);
      w.u32(msg.victimPlayerId);
      w.u8(msg.victimTier);
      w.f64(msg.timestampMs);
      break;
    case MessageType.SERVER_CLIP_DETECTED:
      w.u8(msg.kindCode);
      w.u16(msg.startTickOffset);
      break;
    case MessageType.SERVER_ERROR: {
      w.u16(msg.errorCode);
      const bytes = textEncoder.encode(msg.message).slice(0, 512);
      w.u16(bytes.length);
      w.bytes(bytes);
      break;
    }
    case MessageType.SERVER_CLOSE_REJECT:
      w.u8(msg.rejectCode);
      break;
  }
  return w.done();
}

// ---------------------------------------------------------------------------
// Decoder — bounds-checked, Result-returning (LAW 14). Rejects unknown
// versions (I12), unknown types (I10), truncated frames, and oversized
// frames (I11) without throwing.
// ---------------------------------------------------------------------------

class Reader {
  private readonly view: DataView;
  private readonly buf: Uint8Array;
  private off = 2; // caller consumed [version][type]
  failedAt = -1;

  // Explicit field assignment rather than a constructor parameter property:
  // parameter properties are erased syntax that Node's type-stripping loader
  // (used by Playwright) cannot execute (decision D-046).
  constructor(buf: Uint8Array) {
    this.buf = buf;
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  private need(n: number): boolean {
    if (this.failedAt >= 0) return false;
    if (this.off + n > this.buf.length) {
      this.failedAt = this.off + n;
      return false;
    }
    return true;
  }
  u8(): number {
    if (!this.need(1)) return 0;
    const v = this.view.getUint8(this.off);
    this.off += 1;
    return v;
  }
  u16(): number {
    if (!this.need(2)) return 0;
    const v = this.view.getUint16(this.off, true);
    this.off += 2;
    return v;
  }
  u32(): number {
    if (!this.need(4)) return 0;
    const v = this.view.getUint32(this.off, true);
    this.off += 4;
    return v;
  }
  u64(): bigint {
    if (!this.need(8)) return 0n;
    const v = this.view.getBigUint64(this.off, true);
    this.off += 8;
    return v;
  }
  f32(): number {
    if (!this.need(4)) return 0;
    const v = this.view.getFloat32(this.off, true);
    this.off += 4;
    return v;
  }
  f64(): number {
    if (!this.need(8)) return 0;
    const v = this.view.getFloat64(this.off, true);
    this.off += 8;
    return v;
  }
  vec2(): Vec2 {
    return { x: this.f32(), y: this.f32() };
  }
  str(len: number): string {
    if (!this.need(len)) return '';
    const s = textDecoder.decode(this.buf.subarray(this.off, this.off + len));
    this.off += len;
    return s;
  }
  hex16(): string {
    if (!this.need(16)) return '0'.repeat(32);
    let s = '';
    for (let i = 0; i < 16; i++) {
      s += this.view
        .getUint8(this.off + i)
        .toString(16)
        .padStart(2, '0');
    }
    this.off += 16;
    return s;
  }
  ascii8(): string {
    if (!this.need(8)) return '00000000';
    let s = '';
    for (let i = 0; i < 8; i++) s += String.fromCharCode(this.view.getUint8(this.off + i));
    this.off += 8;
    return s;
  }
  get length(): number {
    return this.buf.length;
  }
}

function readShardDelta(r: Reader): ShardDelta {
  const entityId = r.u32();
  const flags = r.u8();
  const d: ShardDelta = { entityId };
  if (flags & SHARD_DELTA_POS) d.pos = r.vec2();
  if (flags & SHARD_DELTA_VEL) d.vel = r.vec2();
  if (flags & SHARD_DELTA_ROT) d.rot = r.f32();
  if (flags & SHARD_DELTA_AETHER) d.aether = r.u16();
  if (flags & SHARD_DELTA_TIER) d.tier = r.u8();
  if (flags & SHARD_DELTA_PULSE) d.pulseCharge = r.u8();
  if (flags & SHARD_DELTA_COSMETIC) d.cosmeticId = r.u16();
  if (flags & SHARD_DELTA_ALIVE) d.alive = r.u8() !== 0;
  return d;
}

function readPointDelta(r: Reader): PointDelta {
  const entityId = r.u32();
  const flags = r.u8();
  const d: PointDelta = { entityId };
  if (flags & POINT_DELTA_POS) d.pos = r.vec2();
  if (flags & POINT_DELTA_VALUE) d.value = r.u8();
  return d;
}

function readWaveDelta(r: Reader): WaveDelta {
  const entityId = r.u32();
  const flags = r.u8();
  const d: WaveDelta = { entityId };
  if (flags & WAVE_DELTA_CENTER) d.center = r.vec2();
  if (flags & WAVE_DELTA_RADIUS) d.radius = r.f32();
  if (flags & WAVE_DELTA_LETHAL) d.lethalTier = r.u8();
  return d;
}

/** Bounded count read: caps section counts so a hostile length prefix cannot
 *  force large allocations before the truncation check fires (LAW 11). */
function readCount(r: Reader, max: number): number {
  const n = r.u16();
  return n > max ? max + 1 : n; // over-cap → will run reader out of bytes → truncated
}

/** Decodes wire bytes into a protocol message. Never throws. */
export function decode(buf: Uint8Array): Result<AnyMessage, DecodeError> {
  if (buf.length > MAX_OUTBOUND_MSG_BYTES) {
    return err({ kind: 'oversize', max: MAX_OUTBOUND_MSG_BYTES, got: buf.length });
  }
  if (buf.length < 2) return err({ kind: 'truncated', needed: 2, got: buf.length });
  const version = buf[0] as number;
  const type = buf[1] as number;
  if (version !== PROTOCOL_VERSION) {
    return err({ kind: 'version-mismatch', expected: PROTOCOL_VERSION, got: version });
  }
  if (!knownTypes.has(type)) return err({ kind: 'unknown-type', got: type });
  if (clientTypes.has(type) && buf.length > MAX_INBOUND_MSG_BYTES) {
    return err({ kind: 'oversize', max: MAX_INBOUND_MSG_BYTES, got: buf.length });
  }

  const r = new Reader(buf);
  let msg: AnyMessage;
  switch (type as MessageType) {
    case MessageType.CLIENT_HELLO: {
      const protocolVersion = r.u8();
      const clientBuildHash = r.ascii8();
      const guestToken = r.hex16();
      const localeLen = r.u8();
      const locale = r.str(localeLen);
      msg = {
        type: MessageType.CLIENT_HELLO,
        protocolVersion,
        clientBuildHash,
        guestToken,
        locale,
      };
      break;
    }
    case MessageType.CLIENT_JOIN: {
      const cosmeticId = r.u16();
      const regionLen = r.u8();
      const preferredRegion = r.str(regionLen);
      msg = { type: MessageType.CLIENT_JOIN, cosmeticId, preferredRegion };
      break;
    }
    case MessageType.CLIENT_INPUT: {
      const seq = r.u32();
      const cursor = r.vec2();
      const buttons = r.u8();
      msg = { type: MessageType.CLIENT_INPUT, seq, cursor, buttons };
      break;
    }
    case MessageType.CLIENT_ACK:
      msg = { type: MessageType.CLIENT_ACK, lastSnapshotSeq: r.u32() };
      break;
    case MessageType.CLIENT_EMOTE:
      msg = { type: MessageType.CLIENT_EMOTE, emoteId: r.u8() };
      break;
    case MessageType.CLIENT_PING:
      msg = { type: MessageType.CLIENT_PING, clientTimestamp: r.f64() };
      break;
    case MessageType.CLIENT_REPORT: {
      const reportedPlayerId = r.u32();
      const reasonCode = r.u8();
      msg = { type: MessageType.CLIENT_REPORT, reportedPlayerId, reasonCode };
      break;
    }
    case MessageType.CLIENT_LEAVE:
      msg = { type: MessageType.CLIENT_LEAVE };
      break;
    case MessageType.SERVER_HELLO: {
      const assignedPlayerId = r.u32();
      const serverTimeUTC = r.f64();
      const c0 = r.u8();
      const c1 = r.u8();
      const configFlags = r.u32();
      msg = {
        type: MessageType.SERVER_HELLO,
        assignedPlayerId,
        serverTimeUTC,
        matchmakingRegion: String.fromCharCode(c0) + String.fromCharCode(c1),
        configFlags,
      };
      break;
    }
    case MessageType.SERVER_SNAPSHOT_DELTA: {
      const snapshotSeq = r.u32();
      const baseSeqAck = r.u32();
      const tickStartUTC = r.f64();
      const changed = r.u32();
      const shards: ShardDelta[] = [];
      const motes: PointDelta[] = [];
      const waves: WaveDelta[] = [];
      const debris: PointDelta[] = [];
      const echoes: PointDelta[] = [];
      if (changed & SNAP_SHARDS) {
        const n = readCount(r, 256);
        for (let i = 0; i < n && r.failedAt < 0; i++) shards.push(readShardDelta(r));
      }
      if (changed & SNAP_MOTES) {
        const n = readCount(r, 512);
        for (let i = 0; i < n && r.failedAt < 0; i++) motes.push(readPointDelta(r));
      }
      if (changed & SNAP_WAVES) {
        const n = readCount(r, 256);
        for (let i = 0; i < n && r.failedAt < 0; i++) waves.push(readWaveDelta(r));
      }
      if (changed & SNAP_DEBRIS) {
        const n = readCount(r, 512);
        for (let i = 0; i < n && r.failedAt < 0; i++) debris.push(readPointDelta(r));
      }
      if (changed & SNAP_ECHOES) {
        const n = readCount(r, 512);
        for (let i = 0; i < n && r.failedAt < 0; i++) echoes.push(readPointDelta(r));
      }
      msg = {
        type: MessageType.SERVER_SNAPSHOT_DELTA,
        snapshotSeq,
        baseSeqAck,
        tickStartUTC,
        shards,
        motes,
        waves,
        debris,
        echoes,
      };
      break;
    }
    case MessageType.SERVER_SNAPSHOT_FULL: {
      const snapshotSeq = r.u32();
      const tickStartUTC = r.f64();
      const shards: ShardFull[] = [];
      const motes: PointFull[] = [];
      const waves: WaveFull[] = [];
      const debris: PointFull[] = [];
      const echoes: PointFull[] = [];
      const nShards = readCount(r, 256);
      for (let i = 0; i < nShards && r.failedAt < 0; i++) {
        shards.push({
          entityId: r.u32(),
          playerId: r.u32(),
          pos: r.vec2(),
          vel: r.vec2(),
          rot: r.f32(),
          aether: r.u16(),
          tier: r.u8(),
          pulseCharge: r.u8(),
          cosmeticId: r.u16(),
          alive: r.u8() !== 0,
        });
      }
      const nMotes = readCount(r, 512);
      for (let i = 0; i < nMotes && r.failedAt < 0; i++) {
        motes.push({ entityId: r.u32(), pos: r.vec2(), value: r.u8() });
      }
      const nWaves = readCount(r, 256);
      for (let i = 0; i < nWaves && r.failedAt < 0; i++) {
        waves.push({
          entityId: r.u32(),
          center: r.vec2(),
          radius: r.f32(),
          growthRate: r.f32(),
          lifeTicks: r.u16(),
          emitterId: r.u32(),
          lethalTier: r.u8(),
        });
      }
      const nDebris = readCount(r, 512);
      for (let i = 0; i < nDebris && r.failedAt < 0; i++) {
        debris.push({ entityId: r.u32(), pos: r.vec2(), value: r.u8() });
      }
      const nEchoes = readCount(r, 512);
      for (let i = 0; i < nEchoes && r.failedAt < 0; i++) {
        echoes.push({ entityId: r.u32(), pos: r.vec2(), value: r.u8() });
      }
      msg = {
        type: MessageType.SERVER_SNAPSHOT_FULL,
        snapshotSeq,
        tickStartUTC,
        shards,
        motes,
        waves,
        debris,
        echoes,
      };
      break;
    }
    case MessageType.SERVER_PONG: {
      const clientTimestamp = r.f64();
      const serverTimestamp = r.f64();
      msg = { type: MessageType.SERVER_PONG, clientTimestamp, serverTimestamp };
      break;
    }
    case MessageType.SERVER_MATCH_START: {
      const matchId = r.hex16();
      const roomSeed = r.u64();
      const playerCount = r.u16();
      const matchEndUTC = r.f64();
      msg = { type: MessageType.SERVER_MATCH_START, matchId, roomSeed, playerCount, matchEndUTC };
      break;
    }
    case MessageType.SERVER_MATCH_END: {
      const matchId = r.hex16();
      const placementRank = r.u16();
      const echoesEarned = r.u32();
      const durationMs = r.u32();
      msg = {
        type: MessageType.SERVER_MATCH_END,
        matchId,
        placementRank,
        echoesEarned,
        durationMs,
      };
      break;
    }
    case MessageType.SERVER_KILL_FEED: {
      const killerPlayerId = r.u32();
      const victimPlayerId = r.u32();
      const victimTier = r.u8();
      const timestampMs = r.f64();
      msg = {
        type: MessageType.SERVER_KILL_FEED,
        killerPlayerId,
        victimPlayerId,
        victimTier,
        timestampMs,
      };
      break;
    }
    case MessageType.SERVER_CLIP_DETECTED: {
      const kindCode = r.u8();
      const startTickOffset = r.u16();
      msg = { type: MessageType.SERVER_CLIP_DETECTED, kindCode, startTickOffset };
      break;
    }
    case MessageType.SERVER_ERROR: {
      const errorCode = r.u16();
      const len = r.u16();
      const message = r.str(len);
      msg = { type: MessageType.SERVER_ERROR, errorCode, message };
      break;
    }
    case MessageType.SERVER_CLOSE_REJECT:
      msg = { type: MessageType.SERVER_CLOSE_REJECT, rejectCode: r.u8() };
      break;
    default:
      return err({ kind: 'unknown-type', got: type });
  }
  if (r.failedAt >= 0) {
    return err({ kind: 'truncated', needed: r.failedAt, got: r.length });
  }
  return ok(msg);
}
