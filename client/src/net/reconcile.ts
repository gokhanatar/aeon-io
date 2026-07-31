// ÆON v5 — client-side prediction + reconciliation. DOM-free (pure logic
// over shared/src/physics.ts's stepShard) so it's unit-testable without a
// browser. A fixed 50ms accumulator drives prediction ticks regardless of
// the caller's actual frame delta (matches the server's TICK_MS cadence).

import type { Vec2, TierNumber } from '../../../shared/src/types.js';
import { stepShard } from '../../../shared/src/physics.js';
import type { ShardMotion } from '../../../shared/src/physics.js';
import { TICK_MS, RECONCILE_MAX_JUMP_PX } from '../../../shared/src/constants.js';
import { vDist, vLerp } from '../../../shared/src/math.js';

const CORRECTION_FRAMES = 3;
const BLEND_FACTOR = 0.2;

export class Predictor {
  private state: ShardMotion = { pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 } };
  private accumulatorMs = 0;
  private correctionRemainingFrames = 0;
  private correctionDelta: Vec2 = { x: 0, y: 0 };

  /** Applies a fresh authoritative shard state from the server. If the
   *  divergence between the predictor's current position and the
   *  authoritative one exceeds RECONCILE_MAX_JUMP_PX (24px), the correction
   *  is consumed gradually over CORRECTION_FRAMES (3) subsequent predict
   *  calls; otherwise a small 20% blend is applied immediately. */
  applyAuthoritative(shard: ShardMotion): void {
    const divergence = vDist(this.state.pos, shard.pos);
    if (divergence > RECONCILE_MAX_JUMP_PX) {
      this.correctionDelta = {
        x: (shard.pos.x - this.state.pos.x) / CORRECTION_FRAMES,
        y: (shard.pos.y - this.state.pos.y) / CORRECTION_FRAMES,
      };
      this.correctionRemainingFrames = CORRECTION_FRAMES;
      this.state = { pos: this.state.pos, vel: shard.vel };
    } else {
      this.state = {
        pos: vLerp(this.state.pos, shard.pos, BLEND_FACTOR),
        vel: shard.vel,
      };
      this.correctionRemainingFrames = 0;
      this.correctionDelta = { x: 0, y: 0 };
    }
  }

  /** Advances prediction by `dtMs` of real time, using a fixed 50ms
   *  accumulator (may run 0, 1, or several stepShard ticks depending on
   *  how much time has accumulated). Any pending gradual correction is
   *  applied once per call, consuming one of its CORRECTION_FRAMES. */
  predictFrame(cursorWorld: Vec2, tier: TierNumber, dtMs: number): void {
    this.accumulatorMs += dtMs;
    while (this.accumulatorMs >= TICK_MS) {
      this.accumulatorMs -= TICK_MS;
      this.state = stepShard(this.state, cursorWorld, tier);
    }

    if (this.correctionRemainingFrames > 0) {
      this.state = {
        pos: {
          x: this.state.pos.x + this.correctionDelta.x,
          y: this.state.pos.y + this.correctionDelta.y,
        },
        vel: this.state.vel,
      };
      this.correctionRemainingFrames -= 1;
    }
  }

  get position(): Vec2 {
    return this.state.pos;
  }

  get velocity(): Vec2 {
    return this.state.vel;
  }

  /** Resets the predictor to a fresh state (e.g. on respawn). */
  reset(pos: Vec2): void {
    this.state = { pos, vel: { x: 0, y: 0 } };
    this.accumulatorMs = 0;
    this.correctionRemainingFrames = 0;
    this.correctionDelta = { x: 0, y: 0 };
  }
}

/** Interpolates another player's shard position between the previous and
 *  next authoritative snapshot positions by `alpha` (0..1). Pure. */
export const interpolateOthers = (prev: Vec2, next: Vec2, alpha: number): Vec2 =>
  vLerp(prev, next, Math.max(0, Math.min(1, alpha)));
