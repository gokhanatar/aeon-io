// ÆON v5 — chromatic aberration: brief (80ms), ≤2px RGB channel offset,
// triggered on impactful events (damage, kill, victory). Disabled under
// reduced motion. MASTER_PROMPT_v5 §POST-PROCESSING.

import { CHROMATIC_ABERRATION_MS } from '../../../shared/src/constants.js';
import { effectiveReducedMotion } from '../persistence/settings.js';

const MAX_OFFSET_PX = 2;

export class Chromatic {
  private remainingMs = 0;

  /** Arms the aberration for CHROMATIC_ABERRATION_MS. No-op under reduced
   *  motion (checked lazily on apply, since motion preference can change
   *  mid-match via settings). */
  trigger(): void {
    this.remainingMs = CHROMATIC_ABERRATION_MS;
  }

  /** Draws `src` three times (R/G/B-approximating offset draws composited
   *  with 'lighter') onto `ctx`, offset by a magnitude that decays to 0 over
   *  the effect window. No-op once expired or under reduced motion. */
  apply(src: HTMLCanvasElement, ctx: CanvasRenderingContext2D, dtMs: number): void {
    if (this.remainingMs <= 0) {
      return;
    }
    if (effectiveReducedMotion()) {
      this.remainingMs = 0;
      return;
    }
    const w = src.width;
    const h = src.height;
    const t = this.remainingMs / CHROMATIC_ABERRATION_MS;
    const offset = MAX_OFFSET_PX * t;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5;
    ctx.drawImage(src, -offset, 0, w, h);
    ctx.drawImage(src, offset, 0, w, h);
    ctx.restore();

    this.remainingMs = Math.max(0, this.remainingMs - dtMs);
  }
}
