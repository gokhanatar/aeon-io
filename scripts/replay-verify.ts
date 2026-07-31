// ÆON v5 — Deterministic replay verifier (LAW 2: identical inputs in the
// same order produce byte-identical state evolutions, server and client
// alike). A `.aeon-replay` file is a JSON header line followed by one
// base64-encoded input-stream line per recorded input:
//
//   line 1: {"seed":"<decimal-bigint-string>","protocolVersion":5,
//            "tickCount":200,"expectedHash":"<hex-fnv1a>"}
//   line 2..N: base64({"tick":0,"playerId":0,"seq":0,"x":0,"y":0,"buttons":0})
//
// Re-simulation replays every recorded input for every tick through
// stepShard (shared/src/physics.ts), then hashes the final per-player
// state (FNV-1a 64-bit over a Float64Array built from [pos.x, pos.y,
// vel.x, vel.y] per player in playerId order) and compares against the
// header's expectedHash. Prints VERIFIED or MISMATCH.
//
// --selftest generates a synthetic 200-tick, 4-player replay in-memory,
// round-trips it through serialize()/parseReplay(), verifies it, and
// prints SELFTEST PASS.

import { readFileSync } from 'node:fs';
import { PCG32 } from '../shared/src/rng.js';
import { stepShard, type ShardMotion } from '../shared/src/physics.js';
import type { TierNumber, Vec2 } from '../shared/src/types.js';
import { ARENA_WIDTH, ARENA_HEIGHT } from '../shared/src/constants.js';

interface ReplayHeader {
  readonly seed: string;
  readonly protocolVersion: number;
  readonly tickCount: number;
  readonly expectedHash: string;
}

interface ReplayInput {
  readonly tick: number;
  readonly playerId: number;
  readonly seq: number;
  readonly x: number;
  readonly y: number;
  readonly buttons: number;
}

interface Replay {
  readonly header: ReplayHeader;
  readonly inputs: readonly ReplayInput[];
}

// ---------------------------------------------------------------------------
// Serialize / parse — the on-disk .aeon-replay format.
// ---------------------------------------------------------------------------

export function serializeReplay(replay: Replay): string {
  const lines: string[] = [JSON.stringify(replay.header)];
  for (const input of replay.inputs) {
    lines.push(Buffer.from(JSON.stringify(input), 'utf8').toString('base64'));
  }
  return lines.join('\n');
}

export function parseReplay(text: string): Replay {
  const lines = text.split('\n').filter((l) => l.length > 0);
  if (lines.length === 0) throw new Error('empty replay file');
  const header = JSON.parse(lines[0] as string) as ReplayHeader;
  const inputs: ReplayInput[] = [];
  for (let i = 1; i < lines.length; i++) {
    const json = Buffer.from(lines[i] as string, 'base64').toString('utf8');
    inputs.push(JSON.parse(json) as ReplayInput);
  }
  return { header, inputs };
}

// ---------------------------------------------------------------------------
// FNV-1a 64-bit hash over a Float64Array (byte-level, little-endian).
// ---------------------------------------------------------------------------

const FNV_OFFSET_BASIS = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const MASK64 = 0xffffffffffffffffn;

export function fnv1a64(bytes: Uint8Array): bigint {
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= BigInt(bytes[i] as number);
    hash = (hash * FNV_PRIME) & MASK64;
  }
  return hash;
}

export function hashFloat64Array(values: readonly number[]): string {
  const arr = new Float64Array(values);
  const bytes = new Uint8Array(arr.buffer);
  return fnv1a64(bytes).toString(16).padStart(16, '0');
}

// ---------------------------------------------------------------------------
// Re-simulation.
// ---------------------------------------------------------------------------

interface PlayerState {
  motion: ShardMotion;
  tier: TierNumber;
}

/** Replays every recorded input through stepShard, tick by tick, in
 *  playerId order (deterministic iteration order — LAW 2). Returns the
 *  final hash of all players' [pos.x, pos.y, vel.x, vel.y]. */
export function resimulate(replay: Replay): string {
  const playerIds = [...new Set(replay.inputs.map((i) => i.playerId))].sort((a, b) => a - b);
  const players = new Map<number, PlayerState>();
  for (const id of playerIds) {
    players.set(id, {
      motion: { pos: { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 }, vel: { x: 0, y: 0 } },
      tier: 1,
    });
  }

  const byTick = new Map<number, ReplayInput[]>();
  for (const input of replay.inputs) {
    const list = byTick.get(input.tick) ?? [];
    list.push(input);
    byTick.set(input.tick, list);
  }

  for (let tick = 0; tick < replay.header.tickCount; tick++) {
    const tickInputs = byTick.get(tick) ?? [];
    const cursorByPlayer = new Map<number, Vec2>();
    for (const input of tickInputs) cursorByPlayer.set(input.playerId, { x: input.x, y: input.y });

    for (const id of playerIds) {
      const state = players.get(id) as PlayerState;
      const cursor = cursorByPlayer.get(id) ?? state.motion.pos;
      const nextMotion = stepShard(state.motion, cursor, state.tier);
      players.set(id, { motion: nextMotion, tier: state.tier });
    }
  }

  const flat: number[] = [];
  for (const id of playerIds) {
    const state = players.get(id) as PlayerState;
    flat.push(state.motion.pos.x, state.motion.pos.y, state.motion.vel.x, state.motion.vel.y);
  }
  return hashFloat64Array(flat);
}

// ---------------------------------------------------------------------------
// Self-test: synthetic 200-tick, 4-player replay.
// ---------------------------------------------------------------------------

function buildSyntheticReplay(): Replay {
  const seed = 20260730n;
  const rng = new PCG32(seed);
  const tickCount = 200;
  const playerCount = 4;

  const inputs: ReplayInput[] = [];
  const cursors: Vec2[] = Array.from({ length: playerCount }, () => ({
    x: rng.nextFloat() * ARENA_WIDTH,
    y: rng.nextFloat() * ARENA_HEIGHT,
  }));

  let seq = 0;
  for (let tick = 0; tick < tickCount; tick++) {
    for (let playerId = 0; playerId < playerCount; playerId++) {
      const prev = cursors[playerId] as Vec2;
      const next: Vec2 = {
        x: Math.min(Math.max(prev.x + (rng.nextFloat() * 2 - 1) * 30, 0), ARENA_WIDTH),
        y: Math.min(Math.max(prev.y + (rng.nextFloat() * 2 - 1) * 30, 0), ARENA_HEIGHT),
      };
      cursors[playerId] = next;
      inputs.push({
        tick,
        playerId,
        seq: seq++,
        x: next.x,
        y: next.y,
        buttons: rng.nextFloat() < 0.05 ? 1 : 0,
      });
    }
  }

  const withoutHash: Replay = {
    header: { seed: seed.toString(), protocolVersion: 5, tickCount, expectedHash: '' },
    inputs,
  };
  const expectedHash = resimulate(withoutHash);

  return {
    header: { seed: seed.toString(), protocolVersion: 5, tickCount, expectedHash },
    inputs,
  };
}

function runSelfTest(): void {
  const original = buildSyntheticReplay();
  const serialized = serializeReplay(original);
  const roundTripped = parseReplay(serialized);

  const computedHash = resimulate(roundTripped);
  if (computedHash !== roundTripped.header.expectedHash) {
    process.stderr.write(
      `SELFTEST FAIL: hash mismatch (computed=${computedHash} expected=${roundTripped.header.expectedHash})\n`,
    );
    process.exit(1);
    return;
  }
  if (roundTripped.inputs.length !== original.inputs.length) {
    process.stderr.write('SELFTEST FAIL: round-trip input count mismatch\n');
    process.exit(1);
    return;
  }
  process.stdout.write('SELFTEST PASS\n');
}

function main(): void {
  const argv = process.argv.slice(2);
  if (argv.includes('--selftest')) {
    runSelfTest();
    return;
  }

  const filePath = argv[0];
  if (filePath === undefined) {
    process.stderr.write('usage: replay-verify.ts <path.aeon-replay> | --selftest\n');
    process.exit(1);
    return;
  }

  let text: string;
  try {
    text = readFileSync(filePath, 'utf8');
  } catch (e) {
    process.stderr.write(`replay-verify: cannot read ${filePath}: ${String(e)}\n`);
    process.exit(1);
    return;
  }

  const replay = parseReplay(text);
  const computedHash = resimulate(replay);

  if (computedHash === replay.header.expectedHash) {
    process.stdout.write(`VERIFIED: ${filePath} (hash=${computedHash})\n`);
    process.exit(0);
  } else {
    process.stdout.write(
      `MISMATCH: ${filePath} (computed=${computedHash} expected=${replay.header.expectedHash})\n`,
    );
    process.exit(1);
  }
}

main();
