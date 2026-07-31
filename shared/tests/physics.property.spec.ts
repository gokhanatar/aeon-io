// ÆON v5 — fast-check properties for physics invariants I1, I2, I3.
import { describe, it } from 'vitest';
import fc from 'fast-check';
import { stepShard, stepWave, stepScatter } from '../src/physics.js';
import type { TierNumber } from '../src/types.js';
import { ARENA_WIDTH, ARENA_HEIGHT, SHARD_SPEED_BY_TIER } from '../src/constants.js';

const arbCoordX = fc.double({ min: 0, max: ARENA_WIDTH, noNaN: true, noDefaultInfinity: true });
const arbCoordY = fc.double({ min: 0, max: ARENA_HEIGHT, noNaN: true, noDefaultInfinity: true });
const arbVel = fc.double({ min: -300, max: 300, noNaN: true, noDefaultInfinity: true });
const arbTier = fc.integer({ min: 1, max: 6 }) as fc.Arbitrary<TierNumber>;

describe('physics properties (property)', () => {
  it('I1: position stays within the arena AABB for any input', () => {
    fc.assert(
      fc.property(
        arbCoordX,
        arbCoordY,
        arbVel,
        arbVel,
        arbCoordX,
        arbCoordY,
        arbTier,
        (px, py, vx, vy, cx, cy, tier) => {
          let s = { pos: { x: px, y: py }, vel: { x: vx, y: vy } };
          for (let t = 0; t < 10; t++) s = stepShard(s, { x: cx, y: cy }, tier);
          return s.pos.x >= 0 && s.pos.x <= ARENA_WIDTH && s.pos.y >= 0 && s.pos.y <= ARENA_HEIGHT;
        },
      ),
      { numRuns: 1000 },
    );
  });

  it('I2: speed never exceeds the tier terminal speed', () => {
    fc.assert(
      fc.property(arbCoordX, arbCoordY, arbCoordX, arbCoordY, arbTier, (px, py, cx, cy, tier) => {
        let s = { pos: { x: px, y: py }, vel: { x: 0, y: 0 } };
        for (let t = 0; t < 30; t++) s = stepShard(s, { x: cx, y: cy }, tier);
        return Math.hypot(s.vel.x, s.vel.y) <= SHARD_SPEED_BY_TIER[tier] + 1e-6;
      }),
      { numRuns: 1000 },
    );
  });

  it('I3: no NaN / Infinity ever appears in state', () => {
    fc.assert(
      fc.property(
        arbCoordX,
        arbCoordY,
        arbVel,
        arbVel,
        arbCoordX,
        arbCoordY,
        arbTier,
        (px, py, vx, vy, cx, cy, tier) => {
          let s = { pos: { x: px, y: py }, vel: { x: vx, y: vy } };
          for (let t = 0; t < 10; t++) s = stepShard(s, { x: cx, y: cy }, tier);
          return [s.pos.x, s.pos.y, s.vel.x, s.vel.y].every(Number.isFinite);
        },
      ),
      { numRuns: 1000 },
    );
  });

  it('wave radius grows monotonically and respects its max', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 600, noNaN: true, noDefaultInfinity: true }),
        fc.integer({ min: 1, max: 60 }),
        fc.integer({ min: 12, max: 52 }),
        fc.integer({ min: 120, max: 620 }),
        (radius, life, growth, max) => {
          let w = { radius, lifeTicks: life };
          let prev = w.radius;
          for (let t = 0; t < 20; t++) {
            w = stepWave(w, growth, max);
            if (w.radius < prev || w.radius > Math.max(max, radius)) return false;
            prev = w.radius;
          }
          return true;
        },
      ),
      { numRuns: 1000 },
    );
  });

  it('scatter velocity decays toward zero, never grows', () => {
    fc.assert(
      fc.property(arbCoordX, arbCoordY, arbVel, arbVel, (px, py, vx, vy) => {
        let s = { pos: { x: px, y: py }, scatterVel: { x: vx, y: vy } };
        let prevMag = Math.hypot(vx, vy);
        for (let t = 0; t < 25; t++) {
          s = stepScatter(s);
          const mag = Math.hypot(s.scatterVel.x, s.scatterVel.y);
          if (mag > prevMag + 1e-9) return false;
          prevMag = mag;
        }
        return true;
      }),
      { numRuns: 1000 },
    );
  });
});
