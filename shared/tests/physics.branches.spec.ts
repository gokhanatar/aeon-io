// ÆON v5 — branch-level physics coverage. The property suites prove the
// invariants hold; these tests pin the *specific behaviours* each branch
// implements, so a mutated comparison or arithmetic operator cannot survive.
import { describe, it, expect } from 'vitest';
import {
  stepShard,
  stepWave,
  stepScatter,
  stepPulseCharge,
  tierForAether,
  radiusForTier,
  speedForTier,
  waveHitsShard,
  DT_S,
} from '../src/physics.js';
import type { TierNumber } from '../src/types.js';
import {
  ARENA_WIDTH,
  ARENA_HEIGHT,
  SHARD_RADIUS_BY_TIER,
  SHARD_SPEED_BY_TIER,
  SHARD_ACCEL_PX_S2,
  ONBOARDING_ACCEL_MULTIPLIER,
  WAVE_THICKNESS_PX,
  TICK_MS,
  DEBRIS_SCATTER_DECAY_MS,
} from '../src/constants.js';

describe('stepShard — acceleration branch', () => {
  it('accelerates toward the cursor by exactly accel × dt on the first tick', () => {
    const start = { pos: { x: 1000, y: 1000 }, vel: { x: 0, y: 0 } };
    const next = stepShard(start, { x: 2000, y: 1000 }, 1);
    // dir = +x, so vx = accel*dt then damped, then position += v*dt.
    const damping = 1 - 3.2 * DT_S;
    expect(next.vel.x).toBeCloseTo(SHARD_ACCEL_PX_S2 * DT_S * damping, 6);
    expect(next.vel.y).toBeCloseTo(0, 9);
    expect(next.pos.x).toBeGreaterThan(1000);
  });

  it('applies the onboarding multiplier only when passed (110%)', () => {
    const start = { pos: { x: 1000, y: 1000 }, vel: { x: 0, y: 0 } };
    const normal = stepShard(start, { x: 2000, y: 1000 }, 1);
    const boosted = stepShard(start, { x: 2000, y: 1000 }, 1, ONBOARDING_ACCEL_MULTIPLIER);
    expect(boosted.vel.x).toBeGreaterThan(normal.vel.x);
    expect(boosted.vel.x / normal.vel.x).toBeCloseTo(ONBOARDING_ACCEL_MULTIPLIER, 6);
  });

  it('stops accelerating inside the 2px deadband (no jitter at the cursor)', () => {
    const atCursor = { pos: { x: 1000, y: 1000 }, vel: { x: 0, y: 0 } };
    const next = stepShard(atCursor, { x: 1000.5, y: 1000 }, 1);
    expect(next.vel.x).toBe(0);
    expect(next.vel.y).toBe(0);
    expect(next.pos).toEqual({ x: 1000, y: 1000 });
  });

  it('damps an existing velocity when the cursor is inside the deadband', () => {
    const moving = { pos: { x: 1000, y: 1000 }, vel: { x: 100, y: 0 } };
    const next = stepShard(moving, { x: 1000, y: 1000 }, 1);
    expect(next.vel.x).toBeLessThan(100);
    expect(next.vel.x).toBeGreaterThan(0);
  });
});

describe('stepShard — arena clamp branch', () => {
  it('clamps to the left/top wall and zeroes only the clamped axis', () => {
    const r = SHARD_RADIUS_BY_TIER[1];
    const s = { pos: { x: r + 1, y: 2000 }, vel: { x: -200, y: 50 } };
    const next = stepShard(s, { x: 0, y: 2000 }, 1);
    expect(next.pos.x).toBe(r);
    expect(next.vel.x).toBe(0);
    expect(next.pos.y).toBeGreaterThan(0);
  });

  it('clamps to the right/bottom wall at ARENA - radius', () => {
    const r = SHARD_RADIUS_BY_TIER[6];
    const s = { pos: { x: ARENA_WIDTH - r - 1, y: ARENA_HEIGHT - r - 1 }, vel: { x: 300, y: 300 } };
    const next = stepShard(s, { x: ARENA_WIDTH, y: ARENA_HEIGHT }, 6);
    expect(next.pos.x).toBe(ARENA_WIDTH - r);
    expect(next.pos.y).toBe(ARENA_HEIGHT - r);
    expect(next.vel.x).toBe(0);
    expect(next.vel.y).toBe(0);
  });

  it('does not clamp or zero velocity away from the walls', () => {
    const s = { pos: { x: 2000, y: 2000 }, vel: { x: 50, y: 50 } };
    const next = stepShard(s, { x: 3000, y: 3000 }, 3);
    expect(next.vel.x).toBeGreaterThan(0);
    expect(next.vel.y).toBeGreaterThan(0);
  });
});

describe('stepShard — terminal speed branch', () => {
  it('scales an over-speed velocity down to exactly the tier maximum', () => {
    for (let tier = 1; tier <= 6; tier++) {
      const max = SHARD_SPEED_BY_TIER[tier as TierNumber];
      const s = { pos: { x: 2000, y: 2000 }, vel: { x: max * 10, y: 0 } };
      const next = stepShard(s, { x: 4000, y: 2000 }, tier as TierNumber);
      expect(Math.hypot(next.vel.x, next.vel.y)).toBeCloseTo(max, 6);
    }
  });

  it('leaves an under-speed velocity unscaled', () => {
    const s = { pos: { x: 2000, y: 2000 }, vel: { x: 5, y: 0 } };
    const next = stepShard(s, { x: 2000, y: 2000 }, 1);
    // Deadband → no accel; only damping applies, so speed shrinks but the
    // clamp branch must not have fired (which would pin it to the maximum).
    expect(Math.hypot(next.vel.x, next.vel.y)).toBeLessThan(SHARD_SPEED_BY_TIER[1]);
  });
});

describe('tier tables', () => {
  it('radiusForTier and speedForTier read the spec tables exactly', () => {
    for (let tier = 1; tier <= 6; tier++) {
      expect(radiusForTier(tier as TierNumber)).toBe(SHARD_RADIUS_BY_TIER[tier as TierNumber]);
      expect(speedForTier(tier as TierNumber)).toBe(SHARD_SPEED_BY_TIER[tier as TierNumber]);
    }
  });

  it('tierForAether is monotonic and never leaves the 1..6 range', () => {
    let previous = 1;
    for (let aether = 0; aether <= 5000; aether += 17) {
      const tier = tierForAether(aether);
      expect(tier).toBeGreaterThanOrEqual(previous);
      expect(tier).toBeGreaterThanOrEqual(1);
      expect(tier).toBeLessThanOrEqual(6);
      previous = tier;
    }
  });
});

describe('stepWave — growth and expiry branches', () => {
  it('grows by exactly growthRate while below the maximum', () => {
    const next = stepWave({ radius: 10, lifeTicks: 5 }, 22, 500);
    expect(next.radius).toBe(32);
    expect(next.lifeTicks).toBe(4);
  });

  it('clamps growth at the maximum radius', () => {
    const next = stepWave({ radius: 495, lifeTicks: 5 }, 22, 500);
    expect(next.radius).toBe(500);
  });

  it('freezes (never shrinks) once already at or beyond the maximum', () => {
    expect(stepWave({ radius: 500, lifeTicks: 3 }, 22, 500).radius).toBe(500);
    expect(stepWave({ radius: 620, lifeTicks: 3 }, 22, 500).radius).toBe(620);
  });

  it('decrements lifeTicks by exactly one per tick', () => {
    let w = { radius: 0, lifeTicks: 3 };
    w = stepWave(w, 10, 100);
    expect(w.lifeTicks).toBe(2);
    w = stepWave(w, 10, 100);
    expect(w.lifeTicks).toBe(1);
    w = stepWave(w, 10, 100);
    expect(w.lifeTicks).toBe(0);
  });
});

describe('waveHitsShard — annulus branch', () => {
  const centre = { x: 1000, y: 1000 };

  it('hits a shard sitting on the ring', () => {
    expect(waveHitsShard(centre, 100, { x: 1100, y: 1000 }, 5)).toBe(true);
  });

  it('misses a shard well inside the ring (the wave has passed it)', () => {
    expect(waveHitsShard(centre, 300, { x: 1010, y: 1000 }, 5)).toBe(false);
  });

  it('misses a shard well outside the ring (the wave has not reached it)', () => {
    expect(waveHitsShard(centre, 100, { x: 1400, y: 1000 }, 5)).toBe(false);
  });

  it('respects the annulus half-width at both edges', () => {
    const r = 100;
    const justInside = r - WAVE_THICKNESS_PX + 0.5;
    const justOutside = r + WAVE_THICKNESS_PX - 0.5;
    expect(waveHitsShard(centre, r, { x: 1000 + justInside, y: 1000 }, 0)).toBe(true);
    expect(waveHitsShard(centre, r, { x: 1000 + justOutside, y: 1000 }, 0)).toBe(true);
    expect(waveHitsShard(centre, r, { x: 1000 + r + WAVE_THICKNESS_PX + 1, y: 1000 }, 0)).toBe(
      false,
    );
  });
});

describe('stepScatter — decay branch', () => {
  it('decays scatter velocity by exactly one tick of the decay window', () => {
    const factor = 1 - TICK_MS / DEBRIS_SCATTER_DECAY_MS;
    const next = stepScatter({ pos: { x: 100, y: 100 }, scatterVel: { x: 100, y: 0 } });
    expect(next.scatterVel.x).toBeCloseTo(100 * factor, 9);
    expect(next.pos.x).toBeCloseTo(100 + 100 * factor * DT_S, 9);
  });

  it('clamps drifting debris to the arena bounds', () => {
    const next = stepScatter({ pos: { x: 5, y: 5 }, scatterVel: { x: -100_000, y: -100_000 } });
    expect(next.pos.x).toBe(0);
    expect(next.pos.y).toBe(0);
  });
});

describe('stepPulseCharge — cap branch', () => {
  it('advances by exactly one tick of the tier charge time', () => {
    expect(stepPulseCharge(0, 3000)).toBeCloseTo((TICK_MS / 3000) * 100, 9);
  });

  it('caps at 100 and never exceeds it', () => {
    expect(stepPulseCharge(99.9, 3000)).toBe(100);
    expect(stepPulseCharge(100, 3000)).toBe(100);
  });
});
