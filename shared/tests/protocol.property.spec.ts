// ÆON v5 — fast-check: round-trip for arbitrary messages; decoder never
// throws on arbitrary bytes (I9, I10 + fuzz layer in-suite).
import { describe, it } from 'vitest';
import fc from 'fast-check';
import { MessageType, encode, decode, type AnyMessage } from '../src/protocol.js';
import { PROTOCOL_VERSION } from '../src/constants.js';

const arbF32 = fc.float({ noNaN: true, noDefaultInfinity: true });
const arbVec2 = fc.record({ x: arbF32, y: arbF32 });
const arbU8 = fc.integer({ min: 0, max: 255 });
const arbU16 = fc.integer({ min: 0, max: 65535 });
const arbU32 = fc.integer({ min: 0, max: 0xffffffff });
const arbF64ms = fc.double({ min: 0, max: 4102444800000, noNaN: true, noDefaultInfinity: true });
const arbHex32 = fc
  .array(fc.integer({ min: 0, max: 15 }), { minLength: 32, maxLength: 32 })
  .map((ns) => ns.map((n) => n.toString(16)).join(''));
const arbAscii8 = fc
  .array(fc.integer({ min: 0x30, max: 0x7a }), { minLength: 8, maxLength: 8 })
  .map((cs) => String.fromCharCode(...cs));
const arbShortString = fc.string({ maxLength: 24 }).filter((s) => {
  const bytes = new TextEncoder().encode(s);
  return bytes.length <= 255 && new TextDecoder().decode(bytes) === s;
});

const arbClientInput = fc.record({
  type: fc.constant(MessageType.CLIENT_INPUT as const),
  seq: arbU32,
  cursor: arbVec2,
  buttons: arbU8,
});

const arbClientHello = fc.record({
  type: fc.constant(MessageType.CLIENT_HELLO as const),
  protocolVersion: arbU8,
  clientBuildHash: arbAscii8,
  guestToken: arbHex32,
  locale: arbShortString,
});

const arbShardDelta = fc.record(
  {
    entityId: arbU32,
    pos: arbVec2,
    vel: arbVec2,
    rot: arbF32,
    aether: arbU16,
    tier: fc.integer({ min: 1, max: 6 }),
    pulseCharge: fc.integer({ min: 0, max: 100 }),
    cosmeticId: fc.integer({ min: 1, max: 30 }),
    alive: fc.boolean(),
  },
  { requiredKeys: ['entityId'] },
);

const arbPointDelta = fc.record(
  { entityId: arbU32, pos: arbVec2, value: arbU8 },
  { requiredKeys: ['entityId'] },
);

const arbWaveDelta = fc.record(
  { entityId: arbU32, center: arbVec2, radius: arbF32, lethalTier: fc.integer({ min: 1, max: 6 }) },
  { requiredKeys: ['entityId'] },
);

const arbSnapshotDelta = fc.record({
  type: fc.constant(MessageType.SERVER_SNAPSHOT_DELTA as const),
  snapshotSeq: arbU32,
  baseSeqAck: arbU32,
  tickStartUTC: arbF64ms,
  shards: fc.array(arbShardDelta, { maxLength: 8 }),
  motes: fc.array(arbPointDelta, { maxLength: 8 }),
  waves: fc.array(arbWaveDelta, { maxLength: 4 }),
  debris: fc.array(arbPointDelta, { maxLength: 4 }),
  echoes: fc.array(arbPointDelta, { maxLength: 4 }),
});

const arbMessage: fc.Arbitrary<AnyMessage> = fc.oneof(
  arbClientInput,
  arbClientHello,
  arbSnapshotDelta,
  fc.record({ type: fc.constant(MessageType.CLIENT_ACK as const), lastSnapshotSeq: arbU32 }),
  fc.record({ type: fc.constant(MessageType.CLIENT_EMOTE as const), emoteId: arbU8 }),
  fc.record({ type: fc.constant(MessageType.CLIENT_PING as const), clientTimestamp: arbF64ms }),
  fc.record({
    type: fc.constant(MessageType.SERVER_KILL_FEED as const),
    killerPlayerId: arbU32,
    victimPlayerId: arbU32,
    victimTier: fc.integer({ min: 1, max: 6 }),
    timestampMs: arbF64ms,
  }),
  fc.record({
    type: fc.constant(MessageType.SERVER_CLOSE_REJECT as const),
    rejectCode: fc.integer({ min: 1, max: 5 }),
  }),
);

describe('protocol properties (property)', () => {
  it('I9: decode(encode(msg)) equals msg for arbitrary messages', () => {
    fc.assert(
      fc.property(arbMessage, (msg) => {
        const r = decode(encode(msg));
        if (!r.ok) return false;
        return JSON.stringify(sortKeys(r.value)) === JSON.stringify(sortKeys(msg));
      }),
      { numRuns: 1000 },
    );
  });

  it('decoder never throws on arbitrary byte arrays', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 300 }), (bytes) => {
        const r = decode(bytes);
        return typeof r.ok === 'boolean';
      }),
      { numRuns: 2000 },
    );
  });

  it('decoder never throws on version-and-type-valid but garbage bodies', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0x10, max: 0x29 }),
        fc.uint8Array({ maxLength: 200 }),
        (type, body) => {
          const buf = new Uint8Array(2 + body.length);
          buf[0] = PROTOCOL_VERSION;
          buf[1] = type;
          buf.set(body, 2);
          const r = decode(buf);
          return typeof r.ok === 'boolean';
        },
      ),
      { numRuns: 2000 },
    );
  });
});

/** Stable stringify helper: BigInt-safe, key-sorted, drops undefined. */
function sortKeys(v: unknown): unknown {
  if (typeof v === 'bigint') return v.toString();
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v !== null && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      const val = (v as Record<string, unknown>)[k];
      if (val !== undefined) out[k] = sortKeys(val);
    }
    return out;
  }
  return v;
}
