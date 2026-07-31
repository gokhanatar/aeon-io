// ÆON v5 — the top-level Canvas 2D renderer. Composes six layers per frame:
// VOID background + grid, entities, trails, particles, post-processing
// (bloom -> chromatic -> vignette), and HUD-canvas floaters. Feature
// availability (bloom/chromatic support) and a runtime degrade level are
// both honored so low-end devices fall back gracefully (MASTER_PROMPT_v5
// §POST-PROCESSING, §PERFORMANCE).

import { activePalette, setPaletteMode } from './palette.js';
import type { CameraState } from './camera.js';
import { Trails } from './trail.js';
import { Effects } from './effects.js';
import { Bloom } from './bloom.js';
import { Chromatic } from './chromatic.js';
import { drawVignette } from './vignette.js';
import { debugOverlay } from './debug.js';
import { Floaters } from './floaters.js';
import { drawGrid, drawWaves, drawPoints, drawMotes, drawShards } from './draw-entities.js';
import type { WorldView } from './types.js';

export type { RenderShard, RenderPoint, RenderPointKind, RenderWave, WorldView } from './types.js';
export { cosmeticStyle } from './cosmetics.js';
export type { CosmeticStyle } from './cosmetics.js';

interface DegradeState {
  bloomDisabled: boolean;
  chromaticDisabled: boolean;
  particleHalved: boolean;
}

const degradeForLevel = (level: number): DegradeState => ({
  bloomDisabled: level >= 1,
  chromaticDisabled: level >= 2,
  particleHalved: level >= 3,
});

const GRID_SPACING_PX = 120;

export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sceneCanvas: HTMLCanvasElement;
  private readonly sceneCtx: CanvasRenderingContext2D;
  private readonly trails = new Trails();
  private readonly effects = new Effects();
  private readonly bloom = new Bloom();
  private readonly chromatic = new Chromatic();
  private readonly floaters = new Floaters();

  private cleanUi = false;
  private degradeLevel = 0;
  private clockMs = 0;
  private lastShardHp = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('canvas 2D context unavailable');
    }
    this.ctx = ctx;

    this.sceneCanvas = document.createElement('canvas');
    const sceneCtx = this.sceneCanvas.getContext('2d');
    if (!sceneCtx) {
      throw new Error('offscreen canvas 2D context unavailable');
    }
    this.sceneCtx = sceneCtx;

    try {
      document.addEventListener('aeon:degrade', (ev: Event) => {
        const detail = (ev as CustomEvent<{ level?: number }>).detail;
        if (detail && typeof detail.level === 'number') {
          this.setDegradeLevel(detail.level);
        }
      });
    } catch {
      // No document/CustomEvent in this environment — degrade stays at 0.
    }

    this.resize();
  }

  /** Explicit degrade-level setter (0 = full fidelity, 3 = heaviest). Level
   *  1 disables bloom, 2 additionally disables chromatic aberration, 3
   *  additionally halves the particle spawn budget (read via
   *  `particleCountScale` by callers that spawn Effects bursts). */
  setDegradeLevel(n: number): void {
    this.degradeLevel = Math.max(0, Math.min(3, Math.trunc(n)));
  }

  /** Multiplier callers should apply to particle burst counts before
   *  calling `effects.spawnBurst(...)`; 0.5 once degrade level 3 is active,
   *  1 otherwise. Exposed rather than mutating Effects directly since the
   *  particle pool's hard cap already lives in effects.ts. */
  get particleCountScale(): number {
    return this.degradeLevel >= 3 ? 0.5 : 1;
  }

  setCleanUi(on: boolean): void {
    this.cleanUi = on;
  }

  setHighContrast(on: boolean): void {
    setPaletteMode(on);
  }

  resize(): void {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const w = this.canvas.clientWidth || this.canvas.width || 1;
    const h = this.canvas.clientHeight || this.canvas.height || 1;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.sceneCanvas.width = this.canvas.width;
    this.sceneCanvas.height = this.canvas.height;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.sceneCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private cssSize(): { w: number; h: number } {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    return { w: this.canvas.width / dpr, h: this.canvas.height / dpr };
  }

  render(view: WorldView, camera: CameraState, dtMs: number): void {
    this.clockMs += dtMs;
    const { w, h } = this.cssSize();
    const palette = activePalette();
    const degrade = degradeForLevel(this.degradeLevel);
    const ctx = this.sceneCtx;

    // Layer 1: VOID background + faint grid.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.sceneCanvas.width, this.sceneCanvas.height);
    ctx.restore();
    ctx.fillStyle = palette.VOID;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h, camera, palette.CYAN, GRID_SPACING_PX);

    // Layer 2: entities (shards, motes, waves, debris, echoes).
    this.effects.update(dtMs * this.effects.timeScale);
    const selfShard = view.shards.find((s) => s.isSelf);
    drawWaves(ctx, view.waves, camera, selfShard?.tier ?? 1, palette);
    drawPoints(ctx, view.debris, camera, palette.AMBER, 2);
    drawPoints(ctx, view.echoes, camera, palette.VIOLET, 3);
    drawMotes(ctx, view.motes, camera, palette.AMBER, this.clockMs);
    drawShards(ctx, view.shards, camera, palette, this.trails);

    // Layer 3: trails (existing Trails class).
    this.trails.draw(ctx, camera);

    // Layer 4: particles (existing Effects.draw).
    this.effects.draw(ctx, camera);

    // Layer 5: post-processing — Bloom -> Chromatic -> vignette.
    this.ctx.save();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.restore();
    this.ctx.drawImage(
      this.sceneCanvas,
      0,
      0,
      this.sceneCanvas.width,
      this.sceneCanvas.height,
      0,
      0,
      this.canvas.width,
      this.canvas.height,
    );

    if (!degrade.bloomDisabled) {
      this.bloom.apply(this.sceneCanvas, this.ctx);
    }
    if (!degrade.chromaticDisabled) {
      this.chromatic.apply(this.sceneCanvas, this.ctx, dtMs);
    }

    const hpFraction = selfShard ? Math.max(0, Math.min(1, this.lastShardHp)) : 1;
    const vignetteIntensity = 0.15 + (1 - hpFraction) * 0.25;
    drawVignette(this.ctx, w, h, vignetteIntensity);

    this.effects.drawOverlays(this.ctx, w, h);

    // Layer 6: HUD-canvas floaters (+N pickup text) drawn last, screen-space.
    this.floaters.detect(view);
    this.floaters.update(dtMs);
    if (!this.cleanUi) {
      this.floaters.draw(this.ctx, camera);
    }

    debugOverlay.frame({
      dtMs,
      shards: view.shards.length,
      motes: view.motes.length,
      waves: view.waves.length,
    });
    debugOverlay.draw(this.ctx);
  }

  /** Records the self-shard HP fraction so the vignette can escalate on low
   *  HP (0..1, 1 = full). Passed in externally since HP is derived from
   *  aether/tier by simulation code the renderer does not own. */
  setSelfHpFraction(fraction: number): void {
    this.lastShardHp = Math.max(0, Math.min(1, fraction));
  }
}
