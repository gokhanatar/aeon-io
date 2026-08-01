// ÆON v5 — Pure deterministic physics (LAW 2). Fixed timestep, semi-implicit
// Euler. Given the same inputs in the same order, server and client produce
// byte-identical state evolutions. No RNG, no wall clock, no transcendentals.

import type { Vec2, TierNumber } from './types.js';
import {
  ARENA_WIDTH,
  ARENA_HEIGHT,
  TICK_MS,
  TIER_THRESHOLDS,
  SHARD_RADIUS_BY_TIER,
  SHARD_SPEED_BY_TIER,
  SHARD_ACCEL_PX_S2,
  SHARD_FRICTION_PER_S,
  WAVE_THICKNESS_PX,
  DEBRIS_SCATTER_DECAY_MS,
} from './constants.js';
import { vSub, vNorm, vScale, vAdd, vLen, clamp, circleIntersectsRing } from './math.js';
import { assert } from './invariant.js';

export const DT_S = TICK_MS / 1000; // 0.05 — the only timestep that exists

/** Maps accumulated ÆTHER to its tier (1-6) via TIER_THRESHOLDS. */
export function tierForAether(aether: number): TierNumber {
  let tier: TierNumber = 1;
  for (let i = TIER_THRESHOLDS.length - 1; i >= 1; i--) {
    if (aether >= (TIER_THRESHOLDS[i] as number)) {
      tier = (i + 1) as TierNumber;
      break;
    }
  }
  return tier;
}

/** Shard collision radius for a tier. */
export function radiusForTier(tier: TierNumber): number {
  return SHARD_RADIUS_BY_TIER[tier];
}

/** Terminal speed (px/s) for a tier — smaller shards are faster. */
export function speedForTier(tier: TierNumber): number {
  return SHARD_SPEED_BY_TIER[tier];
}

export interface ShardMotion {
  readonly pos: Vec2;
  readonly vel: Vec2;
}

/** One fixed-timestep integration of a shard toward the cursor.
 *  Semi-implicit Euler: velocity updates first, then position uses the new
 *  velocity. `accelMultiplier` is 1.0 except during the 200ms onboarding
 *  window (110%). Pure — returns a new state (immutability rule). */
export function stepShard(
  state: ShardMotion,
  cursor: Vec2,
  tier: TierNumber,
  accelMultiplier = 1,
): ShardMotion {
  const maxSpeed = speedForTier(tier);
  const toCursor = vSub(cursor, state.pos);
  const dir = vNorm(toCursor);
  // Deadband: within 2px of the cursor, stop accelerating (prevents jitter).
  const near = vLen(toCursor) < 2;
  const accel = near ? { x: 0, y: 0 } : vScale(dir, SHARD_ACCEL_PX_S2 * accelMultiplier);

  let vel = vAdd(state.vel, vScale(accel, DT_S));
  // Polynomial friction (no exp — determinism):
  const damping = 1 - SHARD_FRICTION_PER_S * DT_S;
  vel = vScale(vel, damping > 0 ? damping : 0);
  // Clamp to tier terminal speed:
  const speed = vLen(vel);
  if (speed > maxSpeed) vel = vScale(vel, maxSpeed / speed);

  let pos = vAdd(state.pos, vScale(vel, DT_S));
  // Arena AABB clamp (I1), zeroing velocity on the clamped axis:
  const r = radiusForTier(tier);
  let vx = vel.x;
  let vy = vel.y;
  const cx = clamp(pos.x, r, ARENA_WIDTH - r);
  const cy = clamp(pos.y, r, ARENA_HEIGHT - r);
  if (cx !== pos.x) vx = 0;
  if (cy !== pos.y) vy = 0;
  pos = { x: cx, y: cy };
  vel = { x: vx, y: vy };

  // Stryker disable next-line all: runtime invariant — a mutated assertion cannot change observable behaviour, only detection.
  assert(Number.isFinite(pos.x) && Number.isFinite(pos.y), 'I3', { pos });
  // Stryker disable next-line all: runtime invariant — a mutated assertion cannot change observable behaviour, only detection.
  assert(vLen(vel) <= maxSpeed + 1e-6, 'I2', { vel, maxSpeed });
  // Stryker disable next-line all: runtime invariant — a mutated assertion cannot change observable behaviour, only detection.
  assert(pos.x >= 0 && pos.x <= ARENA_WIDTH && pos.y >= 0 && pos.y <= ARENA_HEIGHT, 'I1', {
    pos,
  });
  return { pos, vel };
}

export interface WaveMotion {
  readonly radius: number;
  readonly lifeTicks: number;
}

/** One fixed-timestep growth of a wave ring. Pure. */
export function stepWave(state: WaveMotion, growthRate: number, maxRadius: number): WaveMotion {
  const radius =
    state.radius >= maxRadius ? state.radius : Math.min(state.radius + growthRate, maxRadius);
  const lifeTicks = state.lifeTicks - 1;
  // Stryker disable next-line all: runtime invariant — a mutated assertion cannot change observable behaviour, only detection.
  assert(radius >= state.radius, 'I-wave-monotonic', { radius, prev: state.radius });
  return { radius, lifeTicks };
}

/** Whether a wave at `center` with current `radius` lethally intersects a
 *  shard at `pos` with collision radius `shardRadius`. The lethal region is
 *  the expanding annulus of half-width WAVE_THICKNESS_PX. */
export function waveHitsShard(
  center: Vec2,
  radius: number,
  pos: Vec2,
  shardRadius: number,
): boolean {
  return circleIntersectsRing(center, radius, WAVE_THICKNESS_PX, pos, shardRadius);
}

export interface ScatterMotion {
  readonly pos: Vec2;
  readonly scatterVel: Vec2;
}

/** One fixed-timestep drift of a debris/echo piece; scatter velocity decays
 *  linearly to zero over DEBRIS_SCATTER_DECAY_MS. Pure. */
export function stepScatter(state: ScatterMotion): ScatterMotion {
  const decayPerTick = TICK_MS / DEBRIS_SCATTER_DECAY_MS;
  const factor = 1 - decayPerTick;
  const scatterVel = factor > 0 ? vScale(state.scatterVel, factor) : { x: 0, y: 0 };
  const pos = {
    x: clamp(state.pos.x + scatterVel.x * DT_S, 0, ARENA_WIDTH),
    y: clamp(state.pos.y + scatterVel.y * DT_S, 0, ARENA_HEIGHT),
  };
  return { pos, scatterVel };
}

/** Pulse charge advance for one tick: returns new 0..100 charge given the
 *  tier's full-charge duration. Pure. */
export function stepPulseCharge(charge: number, fullChargeMs: number): number {
  const next = charge + (TICK_MS / fullChargeMs) * 100;
  return next > 100 ? 100 : next;
}
