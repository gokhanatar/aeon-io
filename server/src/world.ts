// ÆON v5 — ECS-lite world (~200 LoC). Entities are integer IDs; components
// are typed maps; systems are pure-ish functions over ID-sorted queries
// (I6, I7, I8). The world owns the per-room seeded RNG (LAW 2).

import type {
  Shard,
  Mote,
  Wave,
  Debris,
  Echo,
  PlayerId,
  TierNumber,
} from '../../shared/src/types.js';
import { EntityId, Tick } from '../../shared/src/types.js';
import { PCG32 } from '../../shared/src/rng.js';
import { assert } from '../../shared/src/invariant.js';
import {
  ARENA_WIDTH,
  ARENA_HEIGHT,
  MOTE_VALUE_MIN,
  MOTE_VALUE_MAX,
  SHARD_RADIUS_BY_TIER,
} from '../../shared/src/constants.js';

export interface KillEvent {
  killer: PlayerId;
  victim: PlayerId;
  victimTier: TierNumber;
  victimAether: number;
  pos: { x: number; y: number };
  tick: Tick;
}

export interface PickupEvent {
  player: PlayerId;
  kind: 'mote' | 'debris' | 'echo';
  value: number;
  tick: Tick;
}

/** One arena's complete authoritative state. */
export class World {
  readonly rng: PCG32;
  tick = Tick(0);
  private nextEntity = 1;

  readonly shards = new Map<EntityId, Shard>();
  readonly motes = new Map<EntityId, Mote>();
  readonly waves = new Map<EntityId, Wave>();
  readonly debris = new Map<EntityId, Debris>();
  readonly echoes = new Map<EntityId, Echo>();
  /** Echo entities are collectible only by their owner (economy closure, D-007). */
  readonly echoOwners = new Map<EntityId, PlayerId>();

  /** Events produced this tick, consumed by later systems then cleared. */
  kills: KillEvent[] = [];
  pickups: PickupEvent[] = [];

  constructor(readonly seed: bigint) {
    this.rng = new PCG32(seed);
  }

  allocId(): EntityId {
    const id = EntityId(this.nextEntity);
    this.nextEntity += 1;
    // Stryker disable next-line all: runtime invariant — mutating an assertion changes detection, not behaviour.
    assert(this.nextEntity < 0xffffffff, 'I6', { nextEntity: this.nextEntity });
    return id;
  }

  /** Stable ID-sorted views (I7) — deterministic system iteration (I8). */
  sortedShards(): Shard[] {
    return [...this.shards.values()].sort((a, b) => a.id - b.id);
  }
  sortedMotes(): Mote[] {
    return [...this.motes.values()].sort((a, b) => a.id - b.id);
  }
  sortedWaves(): Wave[] {
    return [...this.waves.values()].sort((a, b) => a.id - b.id);
  }
  sortedDebris(): Debris[] {
    return [...this.debris.values()].sort((a, b) => a.id - b.id);
  }
  sortedEchoes(): Echo[] {
    return [...this.echoes.values()].sort((a, b) => a.id - b.id);
  }

  aliveShards(): Shard[] {
    return this.sortedShards().filter((s) => s.alive);
  }

  shardByPlayer(playerId: PlayerId): Shard | undefined {
    for (const s of this.shards.values()) if (s.playerId === playerId) return s;
    return undefined;
  }

  spawnShard(playerId: PlayerId, cosmeticId: number): Shard {
    // Spawn around the perimeter, tier 1 (spec: THE LOOP).
    const edge = this.rng.nextIntRange(0, 3);
    const t = this.rng.nextFloat();
    const margin = SHARD_RADIUS_BY_TIER[1] + 8;
    const x =
      edge === 0
        ? margin + t * (ARENA_WIDTH - 2 * margin)
        : edge === 1
          ? ARENA_WIDTH - margin
          : edge === 2
            ? margin + t * (ARENA_WIDTH - 2 * margin)
            : margin;
    const y =
      edge === 0
        ? margin
        : edge === 1
          ? margin + t * (ARENA_HEIGHT - 2 * margin)
          : edge === 2
            ? ARENA_HEIGHT - margin
            : margin + t * (ARENA_HEIGHT - 2 * margin);
    const shard: Shard = {
      id: this.allocId(),
      playerId,
      pos: { x, y },
      vel: { x: 0, y: 0 },
      rot: 0,
      aether: 0,
      tier: 1,
      pulseCharge: 0,
      cosmeticId,
      alive: true,
    };
    this.shards.set(shard.id, shard);
    return shard;
  }

  spawnMote(): Mote {
    const mote: Mote = {
      id: this.allocId(),
      pos: {
        x: this.rng.nextFloat() * ARENA_WIDTH,
        y: this.rng.nextFloat() * ARENA_HEIGHT,
      },
      value: this.rng.nextIntRange(MOTE_VALUE_MIN, MOTE_VALUE_MAX),
      spawnTick: this.tick,
    };
    this.motes.set(mote.id, mote);
    return mote;
  }

  spawnWave(emitter: Shard, growthRate: number, lifeTicks: number, lethalTier: TierNumber): Wave {
    const wave: Wave = {
      id: this.allocId(),
      center: { x: emitter.pos.x, y: emitter.pos.y },
      radius: 0,
      growthRate,
      lifeTicks,
      emitterId: emitter.playerId,
      lethalTier,
    };
    this.waves.set(wave.id, wave);
    return wave;
  }

  spawnDebris(
    pos: { x: number; y: number },
    value: number,
    scatterVel: { x: number; y: number },
  ): Debris {
    const d: Debris = {
      id: this.allocId(),
      pos: { ...pos },
      value,
      spawnTick: this.tick,
      scatterVel,
    };
    this.debris.set(d.id, d);
    return d;
  }

  spawnEcho(
    pos: { x: number; y: number },
    value: number,
    owner: PlayerId,
    scatterVel: { x: number; y: number },
  ): Echo {
    const e: Echo = {
      id: this.allocId(),
      pos: { ...pos },
      value,
      spawnTick: this.tick,
      scatterVel,
    };
    this.echoes.set(e.id, e);
    this.echoOwners.set(e.id, owner);
    return e;
  }

  despawn(id: EntityId): void {
    this.shards.delete(id);
    this.motes.delete(id);
    this.waves.delete(id);
    this.debris.delete(id);
    this.echoes.delete(id);
    this.echoOwners.delete(id);
  }

  clearTickEvents(): void {
    this.kills = [];
    this.pickups = [];
  }
}

/** Uniform-grid spatial hash for O(n) broad-phase (Glossary: spatial hash). */
export class SpatialHash {
  private readonly cells = new Map<number, EntityId[]>();
  constructor(private readonly cellSize = 128) {}

  private key(x: number, y: number): number {
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    return (cx * 73856093) ^ (cy * 19349663);
  }

  clear(): void {
    this.cells.clear();
  }

  insert(id: EntityId, x: number, y: number): void {
    const k = this.key(x, y);
    const arr = this.cells.get(k);
    if (arr) arr.push(id);
    else this.cells.set(k, [id]);
  }

  /** IDs in the 3×3 cell neighborhood of (x, y), ID-sorted for determinism (I8). */
  queryNear(x: number, y: number): EntityId[] {
    const out: EntityId[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const arr = this.cells.get(this.key(x + dx * this.cellSize, y + dy * this.cellSize));
        if (arr) out.push(...arr);
      }
    }
    return out.sort((a, b) => a - b);
  }
}
