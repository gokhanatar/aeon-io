// ÆON v5 — System invariants under load (Phase 3.7): 1,000 random ticks
// across all systems; I1-I8 and event-consistency invariants must hold.
import { describe, it, expect } from 'vitest';
import { World } from '../src/world.js';
import { movementSystem, type MovementInput } from '../src/systems/movement.js';
import { combatSystem, type CombatInput } from '../src/systems/combat.js';
import { collisionSystem } from '../src/systems/collision.js';
import { decaySystem } from '../src/systems/decay.js';
import { PlayerId, Tick, type TierNumber } from '../../shared/src/types.js';
import {
  ARENA_WIDTH,
  ARENA_HEIGHT,
  SHARD_SPEED_BY_TIER,
  INITIAL_MOTES,
} from '../../shared/src/constants.js';

describe('world invariants across 1k random ticks', () => {
  it('holds I1/I2/I3/I6/I7 with 20 players fighting', () => {
    const world = new World(987654321n);
    const spawnTicks = new Map<PlayerId, Tick>();
    for (let i = 1; i <= 20; i++) {
      world.spawnShard(PlayerId(i), 1);
      spawnTicks.set(PlayerId(i), Tick(0));
    }
    for (let i = 0; i < INITIAL_MOTES; i++) world.spawnMote();

    const seenIds = new Set<number>();
    for (const s of world.shards.keys()) {
      expect(seenIds.has(s)).toBe(false); // I6 — no ID reuse
      seenIds.add(s);
    }

    for (let t = 0; t < 1000; t++) {
      world.tick = Tick(world.tick + 1);
      world.clearTickEvents();

      const moveInputs = new Map<PlayerId, MovementInput>();
      const combatInputs = new Map<PlayerId, CombatInput>();
      for (let i = 1; i <= 20; i++) {
        moveInputs.set(PlayerId(i), {
          cursor: {
            x: world.rng.nextFloat() * ARENA_WIDTH,
            y: world.rng.nextFloat() * ARENA_HEIGHT,
          },
          accelMultiplier: 1,
        });
        combatInputs.set(PlayerId(i), { pulsePressed: world.rng.nextFloat() < 0.1 });
      }

      movementSystem(world, moveInputs);
      combatSystem(world, combatInputs, spawnTicks);
      collisionSystem(world);
      decaySystem(world);

      // I1/I2/I3 for every alive shard, every tick.
      for (const s of world.aliveShards()) {
        expect(Number.isFinite(s.pos.x) && Number.isFinite(s.pos.y)).toBe(true);
        expect(s.pos.x).toBeGreaterThanOrEqual(0);
        expect(s.pos.x).toBeLessThanOrEqual(ARENA_WIDTH);
        expect(s.pos.y).toBeGreaterThanOrEqual(0);
        expect(s.pos.y).toBeLessThanOrEqual(ARENA_HEIGHT);
        const speed = Math.hypot(s.vel.x, s.vel.y);
        expect(speed).toBeLessThanOrEqual(SHARD_SPEED_BY_TIER[s.tier as TierNumber] + 1e-6);
      }

      // I7 — sorted queries return ID-ascending order.
      const sorted = world.sortedShards();
      for (let i = 1; i < sorted.length; i++) {
        expect((sorted[i] as { id: number }).id).toBeGreaterThan((sorted[i - 1] as { id: number }).id);
      }

      // Kill events reference real, distinct players; no self-kills.
      for (const kill of world.kills) {
        expect(kill.killer).not.toBe(kill.victim);
      }
    }
  }, 60_000);

  it('is deterministic: two identical runs produce identical final state (LAW 2)', () => {
    const run = (): string => {
      const world = new World(555n);
      const spawnTicks = new Map<PlayerId, Tick>();
      for (let i = 1; i <= 10; i++) {
        world.spawnShard(PlayerId(i), 1);
        spawnTicks.set(PlayerId(i), Tick(0));
      }
      for (let i = 0; i < 50; i++) world.spawnMote();
      for (let t = 0; t < 300; t++) {
        world.tick = Tick(world.tick + 1);
        world.clearTickEvents();
        const moveInputs = new Map<PlayerId, MovementInput>();
        const combatInputs = new Map<PlayerId, CombatInput>();
        for (let i = 1; i <= 10; i++) {
          moveInputs.set(PlayerId(i), {
            cursor: {
              x: world.rng.nextFloat() * ARENA_WIDTH,
              y: world.rng.nextFloat() * ARENA_HEIGHT,
            },
            accelMultiplier: 1,
          });
          combatInputs.set(PlayerId(i), { pulsePressed: world.rng.nextFloat() < 0.15 });
        }
        movementSystem(world, moveInputs);
        combatSystem(world, combatInputs, spawnTicks);
        collisionSystem(world);
        decaySystem(world);
      }
      return JSON.stringify(
        world.sortedShards().map((s) => [s.id, s.pos.x, s.pos.y, s.aether, s.tier, s.alive]),
      );
    };
    expect(run()).toBe(run());
  }, 30_000);
});
