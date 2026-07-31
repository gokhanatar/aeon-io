// ÆON v5 — critically-damped spring camera with anticipation lead and bounded
// screen shake. See MASTER_PROMPT_v5 §CAMERA (NEW v3):
// "Smoothed follow with anticipation: camera leads the player by 80ms on
// movement direction... Smoothing curve: critically-damped spring (no
// overshoot). Screen shake: bounded amplitude (4px max), bounded duration
// (180ms), high-frequency only. Reduced-motion mode: camera lock with no
// anticipation, no shake."

import { CAMERA_LEAD_MS, SHAKE_MAX_MS, SHAKE_MAX_PX } from '../../../shared/src/constants.js';

export interface CameraState {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
  readonly shakeX: number;
  readonly shakeY: number;
}

/** Critically-damped spring stiffness (1/s). Higher = snappier, still no
 *  overshoot when combined with the matching damping ratio below. */
const SPRING_STIFFNESS = 42;

/** High-frequency shake oscillation (Hz-equivalent radians/ms). */
const SHAKE_FREQUENCY = 0.09;

export class Camera {
  x = 0;
  y = 0;
  zoom = 1;

  private velX = 0;
  private velY = 0;
  private shakeRemainingMs = 0;
  private shakeDurationMs = SHAKE_MAX_MS;
  private shakeIntensityPx = 0;
  private shakeClockMs = 0;
  private reducedMotion = false;

  constructor(reducedMotion = false) {
    this.reducedMotion = reducedMotion;
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    if (on) {
      this.shakeRemainingMs = 0;
    }
  }

  /** Advances the spring toward (targetX, targetY), leading by the target's
   *  velocity over CAMERA_LEAD_MS (zeroed under reduced motion). */
  update(targetX: number, targetY: number, velX: number, velY: number, dtMs: number): void {
    const dt = dtMs / 1000;
    const leadSeconds = this.reducedMotion ? 0 : CAMERA_LEAD_MS / 1000;
    const desiredX = targetX + velX * leadSeconds;
    const desiredY = targetY + velY * leadSeconds;

    // Critically-damped spring: damping = 2 * sqrt(stiffness) eliminates
    // overshoot for any stiffness value.
    const damping = 2 * Math.sqrt(SPRING_STIFFNESS);
    const dx = desiredX - this.x;
    const dy = desiredY - this.y;

    const accX = SPRING_STIFFNESS * dx - damping * this.velX;
    const accY = SPRING_STIFFNESS * dy - damping * this.velY;

    this.velX += accX * dt;
    this.velY += accY * dt;
    this.x += this.velX * dt;
    this.y += this.velY * dt;

    if (this.shakeRemainingMs > 0) {
      this.shakeRemainingMs = Math.max(0, this.shakeRemainingMs - dtMs);
      this.shakeClockMs += dtMs;
    }
  }

  /** Triggers bounded, high-frequency screen shake. No-op under reduced
   *  motion. Intensity is clamped to SHAKE_MAX_PX; duration is fixed at
   *  SHAKE_MAX_MS (the contract's bounded duration). */
  shake(intensityPx: number): void {
    if (this.reducedMotion) {
      return;
    }
    const clamped = Math.min(Math.abs(intensityPx), SHAKE_MAX_PX);
    // A stronger request restarts/extends the shake; a weaker one while a
    // shake is active does not shorten it.
    if (clamped >= this.shakeIntensityPx || this.shakeRemainingMs <= 0) {
      this.shakeIntensityPx = clamped;
      this.shakeRemainingMs = this.shakeDurationMs;
      this.shakeClockMs = 0;
    }
  }

  get state(): CameraState {
    let shakeX = 0;
    let shakeY = 0;
    if (!this.reducedMotion && this.shakeRemainingMs > 0) {
      const falloff = this.shakeRemainingMs / this.shakeDurationMs;
      const envelope = this.shakeIntensityPx * falloff;
      shakeX = Math.sin(this.shakeClockMs * SHAKE_FREQUENCY) * envelope;
      shakeY = Math.cos(this.shakeClockMs * SHAKE_FREQUENCY * 1.3) * envelope;
    }
    return { x: this.x, y: this.y, zoom: this.zoom, shakeX, shakeY };
  }
}
