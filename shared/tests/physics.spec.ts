// ÆON v5 — LAW 2 determinism: 10,000 scenarios, hash comparison.
import { describe, it, expect } from 'vitest';
import { PCG32 } from '../src/rng.js';
import { stepShard, stepWave, stepScatter, tierForAether, DT_S } from '../src/physics.js';
import type { TierNumber } from '../src/types.js';
import { ARENA_WIDTH, ARENA_HEIGHT, SHARD_SPEED_BY_TIER } from '../src/constants.js';

/** FNV-1a over the byte representation of a Float64Array — order-sensitive. */
function hashStates(values: number[]): string {
  const bytes = new Uint8Array(new Float64Array(values).buffer);
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

function runScenario(seed: bigint): string {
  const rng = new PCG32(seed);
  const tier = (1 + rng.nextIntRange(0, 5)) as TierNumber;
  let state = {
    pos: { x: rng.nextFloat() * ARENA_WIDTH, y: rng.nextFloat() * ARENA_HEIGHT },
    vel: { x: 0, y: 0 },
  };
  const out: number[] = [];
  for (let t = 0; t < 40; t++) {
    const cursor = {
      x: rng.nextFloat() * ARENA_WIDTH,
      y: rng.nextFloat() * ARENA_HEIGHT,
    };
    state = stepShard(state, cursor, tier);
    out.push(state.pos.x, state.pos.y, state.vel.x, state.vel.y);
  }
  let wave = { radius: 0, lifeTicks: 30 };
  for (let t = 0; t < 30; t++) {
    wave = stepWave(wave, 22, 260);
    out.push(wave.radius, wave.lifeTicks);
  }
  let scatter = {
    pos: { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 },
    scatterVel: { x: rng.nextFloat() * 140 - 70, y: rng.nextFloat() * 140 - 70 },
  };
  for (let t = 0; t < 20; t++) {
    scatter = stepScatter(scatter);
    out.push(scatter.pos.x, scatter.pos.y);
  }
  return hashStates(out);
}

describe('physics determinism (I-LAW2)', () => {
  it('10,000 scenarios produce identical hashes on repeated runs', () => {
    for (let i = 0; i < 10_000; i++) {
      const seed = BigInt(i) * 2654435761n + 1n;
      expect(runScenario(seed)).toBe(runScenario(seed));
    }
  });

  it('uses a fixed 50ms timestep', () => {
    expect(DT_S).toBe(0.05);
  });
});

describe('tierForAether thresholds', () => {
  it('matches the spec table [0,200,600,1200,2100,3500]', () => {
    expect(tierForAether(0)).toBe(1);
    expect(tierForAether(199)).toBe(1);
    expect(tierForAether(200)).toBe(2);
    expect(tierForAether(599)).toBe(2);
    expect(tierForAether(600)).toBe(3);
    expect(tierForAether(1199)).toBe(3);
    expect(tierForAether(1200)).toBe(4);
    expect(tierForAether(2099)).toBe(4);
    expect(tierForAether(2100)).toBe(5);
    expect(tierForAether(3499)).toBe(5);
    expect(tierForAether(3500)).toBe(6);
    expect(tierForAether(65535)).toBe(6);
  });
});

describe('terminal speed clamp (I2)', () => {
  it('never exceeds the tier speed table', () => {
    for (let tier = 1 as TierNumber; tier <= 6; tier++) {
      let state = { pos: { x: 2000, y: 2000 }, vel: { x: 0, y: 0 } };
      for (let t = 0; t < 200; t++) {
        state = stepShard(state, { x: 4000, y: 2000 }, tier as TierNumber);
        const speed = Math.hypot(state.vel.x, state.vel.y);
        expect(speed).toBeLessThanOrEqual(SHARD_SPEED_BY_TIER[tier as TierNumber] + 1e-6);
      }
    }
  });
});
