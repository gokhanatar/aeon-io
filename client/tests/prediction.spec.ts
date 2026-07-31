import { describe, expect, it } from 'vitest';
import { Predictor, interpolateOthers } from '../src/net/reconcile.js';
import { stepShard } from '../../shared/src/physics.js';
import { RECONCILE_MAX_JUMP_PX } from '../../shared/src/constants.js';

describe('Predictor', () => {
  it('with zero divergence, predictFrame tracks stepShard exactly over several ticks', () => {
    const predictor = new Predictor();
    let direct = { pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 } };
    const cursor = { x: 500, y: 300 };

    for (let i = 0; i < 20; i++) {
      predictor.predictFrame(cursor, 1, 50);
      direct = stepShard(direct, cursor, 1);
      expect(predictor.position.x).toBeCloseTo(direct.pos.x, 5);
      expect(predictor.position.y).toBeCloseTo(direct.pos.y, 5);
    }
  });

  it('a correction beyond RECONCILE_MAX_JUMP_PX is consumed gradually over 3 frames', () => {
    const predictor = new Predictor();
    predictor.predictFrame({ x: 0, y: 0 }, 1, 50);
    const before = predictor.position;

    const farAway = { x: before.x + RECONCILE_MAX_JUMP_PX + 100, y: before.y };
    predictor.applyAuthoritative({ pos: farAway, vel: { x: 0, y: 0 } });

    // Immediately after applyAuthoritative, position should NOT have
    // jumped all the way (gradual correction, not instant snap).
    const afterApply = predictor.position;
    const immediateDist = Math.hypot(afterApply.x - farAway.x, afterApply.y - farAway.y);
    expect(immediateDist).toBeGreaterThan(0);

    // Advance 3 frames (no tick-worth of accumulator so stepShard doesn't
    // also move the point — use a tiny dt to isolate the correction).
    predictor.predictFrame(afterApply, 1, 0);
    predictor.predictFrame(afterApply, 1, 0);
    predictor.predictFrame(afterApply, 1, 0);

    const finalDist = Math.hypot(predictor.position.x - farAway.x, predictor.position.y - farAway.y);
    expect(finalDist).toBeLessThan(1);
  });

  it('a small divergence (<= RECONCILE_MAX_JUMP_PX) blends by 20% rather than a hard snap', () => {
    const predictor = new Predictor();
    predictor.predictFrame({ x: 0, y: 0 }, 1, 0);
    const before = predictor.position;
    const nearby = { x: before.x + 10, y: before.y };
    predictor.applyAuthoritative({ pos: nearby, vel: { x: 0, y: 0 } });
    const after = predictor.position;
    // 20% blend toward nearby: should have moved partway, not all the way.
    expect(after.x).toBeGreaterThan(before.x);
    expect(after.x).toBeLessThan(nearby.x);
  });
});

describe('interpolateOthers', () => {
  it('returns prev at alpha=0 and next at alpha=1', () => {
    const prev = { x: 0, y: 0 };
    const next = { x: 100, y: 200 };
    expect(interpolateOthers(prev, next, 0)).toEqual(prev);
    expect(interpolateOthers(prev, next, 1)).toEqual(next);
  });

  it('interpolates linearly at alpha=0.5', () => {
    const prev = { x: 0, y: 0 };
    const next = { x: 100, y: 200 };
    const mid = interpolateOthers(prev, next, 0.5);
    expect(mid.x).toBeCloseTo(50, 5);
    expect(mid.y).toBeCloseTo(100, 5);
  });

  it('clamps alpha outside [0,1]', () => {
    const prev = { x: 0, y: 0 };
    const next = { x: 100, y: 0 };
    expect(interpolateOthers(prev, next, -1)).toEqual(prev);
    expect(interpolateOthers(prev, next, 2)).toEqual(next);
  });
});
