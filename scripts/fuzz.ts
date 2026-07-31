// ÆON v5 — Protocol fuzzer (LAW 14: decode() must never throw; LAW 8: no
// single decode call may hang). Generates three classes of adversarial
// input against shared/src/protocol.ts `decode()`:
//   (a) fully random byte arrays, 0..1500 bytes
//   (b) valid-header (0x05 + a random known message type) + random body
//   (c) bit-flip / truncation / extension mutations of a validly-encoded
//       message
// Any thrown exception is a crash. Any single decode() call taking longer
// than 100ms is a hang. Both are fatal findings — the process exits 1 and
// prints the offending input so it can be replayed and fixed.

import { performance } from 'node:perf_hooks';
import { decode, encode, MessageType, type AnyMessage } from '../shared/src/protocol.js';
import { PCG32 } from '../shared/src/rng.js';

const HANG_THRESHOLD_MS = 100;
const PROGRESS_EVERY = 100_000;

interface Finding {
  readonly kind: 'crash' | 'hang';
  readonly generator: 'random' | 'valid-header' | 'mutation';
  readonly iteration: number;
  readonly inputHex: string;
  readonly detail: string;
}

function parseArgs(argv: readonly string[]): { seconds: number; seed: bigint } {
  let seconds = 60;
  let seed = 20260730n;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--seconds' && argv[i + 1] !== undefined) {
      seconds = Number(argv[i + 1]);
      i++;
    } else if (argv[i] === '--seed' && argv[i + 1] !== undefined) {
      seed = BigInt(argv[i + 1] as string);
      i++;
    }
  }
  if (!Number.isFinite(seconds) || seconds <= 0) seconds = 60;
  return { seconds, seed };
}

const KNOWN_CLIENT_TYPES = [
  MessageType.CLIENT_HELLO,
  MessageType.CLIENT_JOIN,
  MessageType.CLIENT_INPUT,
  MessageType.CLIENT_ACK,
  MessageType.CLIENT_EMOTE,
  MessageType.CLIENT_PING,
  MessageType.CLIENT_REPORT,
  MessageType.CLIENT_LEAVE,
] as const;

const KNOWN_SERVER_TYPES = [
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
] as const;

const ALL_KNOWN_TYPES = [...KNOWN_CLIENT_TYPES, ...KNOWN_SERVER_TYPES] as const;

function toHex(buf: Uint8Array): string {
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomBytes(rng: PCG32, length: number): Uint8Array {
  const buf = new Uint8Array(length);
  for (let i = 0; i < length; i++) buf[i] = rng.nextIntRange(0, 255);
  return buf;
}

/** (a) Fully random byte array, 0..1500 bytes. */
function genFullyRandom(rng: PCG32): Uint8Array {
  const len = rng.nextIntRange(0, 1500);
  return randomBytes(rng, len);
}

/** (b) Valid version+type header, random body of random length. */
function genValidHeader(rng: PCG32): Uint8Array {
  const idx = rng.nextIntRange(0, ALL_KNOWN_TYPES.length - 1);
  const type = ALL_KNOWN_TYPES[idx] as number;
  const bodyLen = rng.nextIntRange(0, 512);
  const body = randomBytes(rng, bodyLen);
  const out = new Uint8Array(2 + body.length);
  out[0] = 0x05;
  out[1] = type;
  out.set(body, 2);
  return out;
}

/** Builds one syntactically valid encoded message per known type, used as
 *  raw material for mutation-based fuzzing (class c). */
function buildSampleMessages(): AnyMessage[] {
  return [
    {
      type: MessageType.CLIENT_HELLO,
      protocolVersion: 0x05,
      clientBuildHash: 'abcd1234',
      guestToken: '0123456789abcdef0123456789abcdef',
      locale: 'en-US',
    },
    { type: MessageType.CLIENT_JOIN, cosmeticId: 1, preferredRegion: 'us-east' },
    { type: MessageType.CLIENT_INPUT, seq: 42, cursor: { x: 100, y: 200 }, buttons: 1 },
    { type: MessageType.CLIENT_ACK, lastSnapshotSeq: 7 },
    { type: MessageType.CLIENT_EMOTE, emoteId: 3 },
    { type: MessageType.CLIENT_PING, clientTimestamp: 1234.5 },
    { type: MessageType.CLIENT_REPORT, reportedPlayerId: 9, reasonCode: 2 },
    { type: MessageType.CLIENT_LEAVE },
    {
      type: MessageType.SERVER_HELLO,
      assignedPlayerId: 5,
      serverTimeUTC: 1000,
      matchmakingRegion: 'US',
      configFlags: 0,
    },
    {
      type: MessageType.SERVER_SNAPSHOT_DELTA,
      snapshotSeq: 1,
      baseSeqAck: 0,
      tickStartUTC: 500,
      shards: [{ entityId: 1, pos: { x: 1, y: 2 }, tier: 3 }],
      motes: [{ entityId: 2, value: 5 }],
      waves: [{ entityId: 3, radius: 10 }],
      debris: [],
      echoes: [],
    },
    {
      type: MessageType.SERVER_SNAPSHOT_FULL,
      snapshotSeq: 1,
      tickStartUTC: 500,
      shards: [
        {
          entityId: 1,
          playerId: 1,
          pos: { x: 0, y: 0 },
          vel: { x: 0, y: 0 },
          rot: 0,
          aether: 0,
          tier: 1,
          pulseCharge: 0,
          cosmeticId: 1,
          alive: true,
        },
      ],
      motes: [{ entityId: 2, pos: { x: 3, y: 4 }, value: 1 }],
      waves: [
        {
          entityId: 3,
          center: { x: 5, y: 5 },
          radius: 10,
          growthRate: 1,
          lifeTicks: 60,
          emitterId: 1,
          lethalTier: 2,
        },
      ],
      debris: [],
      echoes: [],
    },
    { type: MessageType.SERVER_PONG, clientTimestamp: 1, serverTimestamp: 2 },
    {
      type: MessageType.SERVER_MATCH_START,
      matchId: '0123456789abcdef0123456789abcdef',
      roomSeed: 12345n,
      playerCount: 10,
      matchEndUTC: 9999,
    },
    {
      type: MessageType.SERVER_MATCH_END,
      matchId: '0123456789abcdef0123456789abcdef',
      placementRank: 1,
      echoesEarned: 5,
      durationMs: 360000,
    },
    {
      type: MessageType.SERVER_KILL_FEED,
      killerPlayerId: 1,
      victimPlayerId: 2,
      victimTier: 3,
      timestampMs: 1,
    },
    { type: MessageType.SERVER_CLIP_DETECTED, kindCode: 1, startTickOffset: 0 },
    { type: MessageType.SERVER_ERROR, errorCode: 1, message: 'bad thing happened' },
    { type: MessageType.SERVER_CLOSE_REJECT, rejectCode: 3 },
  ];
}

/** (c) Mutates a validly-encoded sample message via bit flips, truncation,
 *  or extension. Returns the mutated bytes. */
function genMutation(rng: PCG32, samples: readonly Uint8Array[]): Uint8Array {
  const base = samples[rng.nextIntRange(0, samples.length - 1)] as Uint8Array;
  const mutationKind = rng.nextIntRange(0, 2);
  if (mutationKind === 0) {
    // Bit flips: flip 1..8 random bits.
    const out = base.slice();
    const flips = rng.nextIntRange(1, 8);
    for (let i = 0; i < flips; i++) {
      if (out.length === 0) break;
      const byteIdx = rng.nextIntRange(0, out.length - 1);
      const bit = rng.nextIntRange(0, 7);
      (out[byteIdx] as number) ^= 1 << bit;
    }
    return out;
  } else if (mutationKind === 1) {
    // Truncation: cut to a random shorter length (including 0).
    if (base.length === 0) return base.slice();
    const cutAt = rng.nextIntRange(0, base.length - 1);
    return base.slice(0, cutAt);
  } else {
    // Extension: append random garbage bytes.
    const extra = randomBytes(rng, rng.nextIntRange(1, 256));
    const out = new Uint8Array(base.length + extra.length);
    out.set(base, 0);
    out.set(extra, base.length);
    return out;
  }
}

function timedDecode(input: Uint8Array): { durationMs: number; threw: Error | undefined } {
  const start = performance.now();
  try {
    decode(input);
    return { durationMs: performance.now() - start, threw: undefined };
  } catch (e) {
    return {
      durationMs: performance.now() - start,
      threw: e instanceof Error ? e : new Error(String(e)),
    };
  }
}

function main(): void {
  const { seconds, seed } = parseArgs(process.argv.slice(2));
  const rng = new PCG32(seed);
  const samples = buildSampleMessages().map((m) => encode(m));

  const deadline = performance.now() + seconds * 1000;
  const findings: Finding[] = [];
  let iterations = 0;
  let crashes = 0;
  let hangs = 0;

  const generators: Array<{
    name: 'random' | 'valid-header' | 'mutation';
    gen: (rng: PCG32) => Uint8Array;
  }> = [
    { name: 'random', gen: genFullyRandom },
    { name: 'valid-header', gen: genValidHeader },
    { name: 'mutation', gen: (r) => genMutation(r, samples) },
  ];

  while (performance.now() < deadline) {
    const g = generators[iterations % generators.length] as (typeof generators)[number];
    const input = g.gen(rng);
    const { durationMs, threw } = timedDecode(input);
    iterations++;

    if (threw !== undefined) {
      crashes++;
      findings.push({
        kind: 'crash',
        generator: g.name,
        iteration: iterations,
        inputHex: toHex(input),
        detail: threw.stack ?? threw.message,
      });
    } else if (durationMs > HANG_THRESHOLD_MS) {
      hangs++;
      findings.push({
        kind: 'hang',
        generator: g.name,
        iteration: iterations,
        inputHex: toHex(input),
        detail: `${durationMs.toFixed(2)}ms`,
      });
    }

    if (iterations % PROGRESS_EVERY === 0) {
      const elapsedS = ((seconds * 1000 - (deadline - performance.now())) / 1000).toFixed(1);
      process.stdout.write(
        `fuzz: ${iterations} iterations, ${elapsedS}s elapsed, ${crashes} crashes, ${hangs} hangs\n`,
      );
    }
  }

  const elapsedSeconds = seconds;
  for (const f of findings.slice(0, 25)) {
    process.stdout.write(
      `FINDING[${f.kind}] gen=${f.generator} iter=${f.iteration} input=${f.inputHex}\n  ${f.detail}\n`,
    );
  }
  if (findings.length > 25) {
    process.stdout.write(`... and ${findings.length - 25} more findings\n`);
  }

  process.stdout.write(
    `FUZZ: ${elapsedSeconds}s, ${iterations} iterations, ${crashes} crashes, ${hangs} hangs\n`,
  );

  process.exit(crashes + hangs > 0 ? 1 : 0);
}

main();
