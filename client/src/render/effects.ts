// ÆON v5 — object-pooled particle bursts, hit-stop, and color-flash overlay.
// Particle pool is hard-capped at PARTICLE_BUDGET (200) per
// MASTER_PROMPT_v5 §TRAILS: "Particle count budget: ≤ 200 total active
// particles per frame (object-pooled)."

import { HIT_STOP_MS, PARTICLE_BUDGET } from '../../../shared/src/constants.js';
import type { CameraState } from './camera.js';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ageMs: number;
  lifeMs: number;
  color: string;
  size: number;
}

interface FlashState {
  color: string;
  ageMs: number;
  durationMs: number;
}

const PARTICLE_LIFE_MS = 500;
const PARTICLE_SPEED_MIN = 40;
const PARTICLE_SPEED_MAX = 180;

export class Effects {
  private pool: Particle[] = [];
  private hitStopRemainingMs = 0;
  private flashState: FlashState | null = null;

  constructor() {
    for (let i = 0; i < PARTICLE_BUDGET; i++) {
      this.pool.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        ageMs: 0,
        lifeMs: PARTICLE_LIFE_MS,
        color: '#ffffff',
        size: 2,
      });
    }
  }

  /** Activates up to `count` pooled particles at (x, y), radiating outward
   *  in a deterministic ring pattern (no RNG dependency in render code). */
  spawnBurst(x: number, y: number, color: string, count: number): void {
    let spawned = 0;
    const target = Math.min(count, PARTICLE_BUDGET);
    for (let i = 0; i < this.pool.length && spawned < target; i++) {
      const p = this.pool[i];
      if (!p || p.active) {
        continue;
      }
      const angle = (spawned / target) * Math.PI * 2;
      const speed =
        PARTICLE_SPEED_MIN + (PARTICLE_SPEED_MAX - PARTICLE_SPEED_MIN) * ((spawned % 3) / 3);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.ageMs = 0;
      p.lifeMs = PARTICLE_LIFE_MS;
      p.color = color;
      p.size = 2 + (spawned % 3);
      spawned++;
    }
  }

  /** Freezes simulated time (via `timeScale`) for `ms`. Callers gate their
   *  own dt multiplication on `timeScale`; this class does not mutate
   *  anything outside itself. */
  hitStop(ms: number): void {
    this.hitStopRemainingMs = Math.max(this.hitStopRemainingMs, ms);
  }

  get timeScale(): number {
    return this.hitStopRemainingMs > 0 ? 0 : 1;
  }

  /** Triggers a full-screen color flash lasting `ms`. */
  flash(color: string, ms: number): void {
    this.flashState = { color, ageMs: 0, durationMs: ms };
  }

  /** Advances particles, hit-stop countdown, and flash fade. `dtMs` is
   *  real (unscaled) time — hit-stop counts down in real time even though
   *  gameplay motion elsewhere is frozen via `timeScale`. */
  update(dtMs: number): void {
    if (this.hitStopRemainingMs > 0) {
      this.hitStopRemainingMs = Math.max(0, this.hitStopRemainingMs - dtMs);
    }
    const stepMs = this.timeScale === 0 ? 0 : dtMs;
    const stepS = stepMs / 1000;
    for (const p of this.pool) {
      if (!p.active) {
        continue;
      }
      p.ageMs += stepMs;
      if (p.ageMs >= p.lifeMs) {
        p.active = false;
        continue;
      }
      p.x += p.vx * stepS;
      p.y += p.vy * stepS;
    }
    if (this.flashState) {
      this.flashState.ageMs += dtMs;
      if (this.flashState.ageMs >= this.flashState.durationMs) {
        this.flashState = null;
      }
    }
  }

  /** Draws all active particles in camera space. */
  draw(ctx: CanvasRenderingContext2D, camera: CameraState): void {
    for (const p of this.pool) {
      if (!p.active) {
        continue;
      }
      const t = p.ageMs / p.lifeMs;
      const alpha = Math.max(0, 1 - t);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(
        p.x - camera.x + camera.shakeX,
        p.y - camera.y + camera.shakeY,
        p.size,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Draws screen-space overlays (color flash) after post-processing. */
  drawOverlays(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (!this.flashState) {
      return;
    }
    const t = this.flashState.ageMs / this.flashState.durationMs;
    const alpha = Math.max(0, 1 - t);
    ctx.save();
    ctx.globalAlpha = alpha * 0.5;
    ctx.fillStyle = this.flashState.color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

// Re-exported so callers referencing effects.ts can find the tuning constant
// without importing constants.ts directly for this one value.
export const DEFAULT_HIT_STOP_MS = HIT_STOP_MS;
