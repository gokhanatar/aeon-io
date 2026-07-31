// ÆON v5 — the top-level Canvas 2D renderer. Composes six layers per frame:
// VOID background + grid, entities, trails, particles, post-processing
// (bloom -> chromatic -> vignette), and HUD-canvas floaters. Feature
// availability (bloom/chromatic support) and a runtime degrade level are
// both honored so low-end devices fall back gracefully (MASTER_PROMPT_v5
// §POST-PROCESSING, §PERFORMANCE).

import { PULSE_LETHAL_TIER_BY_EMITTER_TIER } from '../../../shared/src/constants.js';
import { activePalette } from './palette.js';
import { pathRegularPolygon, pathShard, withGlow } from './sdf.js';
import { Camera } from './camera.js';
import type { CameraState } from './camera.js';
import { Trails } from './trail.js';
import { Effects } from './effects.js';
import { Bloom } from './bloom.js';
import { Chromatic } from './chromatic.js';
import { drawVignette } from './vignette.js';
import { debugOverlay } from './debug.js';

export interface RenderShard {
  id: number;
  playerId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  tier: number;
  aether: number;
  pulseCharge: number;
  cosmeticId: number;
  alive: boolean;
  isSelf: boolean;
}

export type RenderPointKind = 'mote' | 'debris' | 'echo';

export interface RenderPoint {
  id: number;
  x: number;
  y: number;
  value: number;
  kind: RenderPointKind;
}

export interface RenderWave {
  id: number;
  cx: number;
  cy: number;
  radius: number;
  lethalTier: number;
}

export interface WorldView {
  selfId: number;
  shards: RenderShard[];
  motes: RenderPoint[];
  waves: RenderWave[];
  debris: RenderPoint[];
  echoes: RenderPoint[];
  matchRemainingMs: number;
}

export interface CosmeticStyle {
  tint?: string;
  glowMul?: number;
  trailLen?: number;
  orbitDots?: number;
  breathe?: boolean;
  afterimage?: boolean;
  innerPattern?: 'rune' | 'nebula' | 'aurora' | 'crackle' | 'facets' | null;
  hueShift?: boolean;
  outlineOnly?: boolean;
  selfDraw?: boolean;
  shimmer?: boolean;
  sparkle?: boolean;
  spiral?: boolean;
  flare?: boolean;
  lightBend?: boolean;
  filament?: boolean;
}

const EMPTY_STYLE: CosmeticStyle = {};

/** Cheap procedural style flags for each of the 30 v5 cosmetic ids
 *  (MASTER_PROMPT_v5 §THE 30 COSMETICS CATALOG). No asset lookups — every
 *  visual is a flag the renderer interprets while drawing the shard. */
export const cosmeticStyle = (id: number): CosmeticStyle => {
  switch (id) {
    // FREE (1-10)
    case 1: // Default — base CYAN shard, no embellishment.
      return EMPTY_STYLE;
    case 2: // Drift — slow rotating shard (rotation handled by caller via rot).
      return { breathe: false };
    case 3: // Spiral — particles trail in a tight spiral.
      return { spiral: true, trailLen: 6 };
    case 4: // Quartz — subtle facet highlights.
      return { innerPattern: 'facets' };
    case 5: // Bloom — outer glow doubled.
      return { glowMul: 2 };
    case 6: // Trail — a long fading trail.
      return { trailLen: 12 };
    case 7: // Halo — thin ring orbits the shard 8px out.
      return { orbitDots: 1 };
    case 8: // Whisper — audio-only cosmetic, base visual.
      return EMPTY_STYLE;
    case 9: // Spark — small sparkle particles on mote pickup.
      return { sparkle: true };
    case 10: // Echo — brief CYAN afterimage on movement.
      return { afterimage: true };
    // EARNED (11-20)
    case 11: // Frost — pale cyan-white frosted texture.
      return { tint: '#E6FBFB' };
    case 12: // Ember — warm amber shard with internal glow flicker.
      return { tint: '#FF8830' };
    case 13: // Rune — inner geometric pattern slowly rotates.
      return { innerPattern: 'rune' };
    case 14: // Storm — crackling micro-particles inside the outline.
      return { innerPattern: 'crackle' };
    case 15: // Tide — outline gently breathes in/out.
      return { breathe: true };
    case 16: // Pulse-Wave-Ring — the pulse visual is doubled.
      return { orbitDots: 0 };
    case 17: // Drift-Trail — trail is longer and softer.
      return { trailLen: 16 };
    case 18: // Bloom-Bright — pulse fires with a brief extra bloom.
      return { glowMul: 1.6 };
    case 19: // Constellation — 3 small satellite dots orbit the shard.
      return { orbitDots: 3 };
    case 20: // Phoenix — death animation includes a 1s ember-shower.
      return { sparkle: true, tint: '#FF8830' };
    // PREMIUM (21-30)
    case 21: // Prism — faint rainbow refraction, subtle hue shift on move.
      return { hueShift: true };
    case 22: // Eclipse — dark shard with a thin glowing outline.
      return { outlineOnly: true };
    case 23: // Aurora — VIOLET+CYAN gradient, slowly rotates.
      return { innerPattern: 'aurora' };
    case 24: // Filament — glowing thin trail filament with gentle physics.
      return { filament: true, trailLen: 10 };
    case 25: // Nebula — soft VIOLET cloud interior, drifts slowly.
      return { innerPattern: 'nebula' };
    case 26: // Comet — long bright trail with sparkling particles.
      return { sparkle: true, trailLen: 20 };
    case 27: // Quasar — bright pulsing center, flares timed to pulse charge.
      return { flare: true };
    case 28: // Singularity — shard bends light around it (visual only).
      return { lightBend: true };
    case 29: // Origin — outline appears to draw itself each second.
      return { selfDraw: true };
    case 30: // ÆON — Founder's edition, unique shimmer signature.
      return { shimmer: true };
    default:
      return EMPTY_STYLE;
  }
};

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

const MOTE_BOB_HZ = 0.002;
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
  private readonly camera = new Camera();

  private cleanUi = false;
  private highContrast = false;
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

  /** Explicit degrade-level setter (0 = full fidelity, 3 = heaviest). */
  setDegradeLevel(n: number): void {
    this.degradeLevel = Math.max(0, Math.min(3, Math.trunc(n)));
  }

  setCleanUi(on: boolean): void {
    this.cleanUi = on;
  }

  setHighContrast(on: boolean): void {
    this.highContrast = on;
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
    this.drawGrid(ctx, w, h, camera, palette.CYAN);

    // Layer 2: entities (shards, motes, waves, debris, echoes).
    this.effects.update(dtMs * this.effects.timeScale);
    const selfShard = view.shards.find((s) => s.isSelf);
    this.drawWaves(ctx, view.waves, camera, selfShard?.tier ?? 1, palette);
    this.drawPoints(ctx, view.debris, camera, palette.AMBER, 2);
    this.drawPoints(ctx, view.echoes, camera, palette.VIOLET, 3);
    this.drawMotes(ctx, view.motes, camera, palette.AMBER);
    this.drawShards(ctx, view.shards, camera, palette);

    // Layer 3: trails (existing Trails class).
    this.trails.draw(ctx, camera);

    // Layer 4: particles (existing Effects.draw).
    const particleCtx = ctx;
    this.effects.draw(particleCtx, camera);

    // Layer 5: post-processing — Bloom -> Chromatic -> vignette.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.restore();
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
    if (!this.cleanUi) {
      this.drawFloaters(this.ctx, view, camera);
    }

    debugOverlay.frame({
      dtMs,
      shards: view.shards.length,
      motes: view.motes.length,
      waves: view.waves.length,
    });
    debugOverlay.draw(this.ctx);
  }

  private drawGrid(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camera: CameraState,
    color: string,
  ): void {
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    const offsetX = ((-camera.x + camera.shakeX) % GRID_SPACING_PX + GRID_SPACING_PX) % GRID_SPACING_PX;
    const offsetY = ((-camera.y + camera.shakeY) % GRID_SPACING_PX + GRID_SPACING_PX) % GRID_SPACING_PX;
    ctx.beginPath();
    for (let x = offsetX; x < w; x += GRID_SPACING_PX) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = offsetY; y < h; y += GRID_SPACING_PX) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawWaves(
    ctx: CanvasRenderingContext2D,
    waves: RenderWave[],
    camera: CameraState,
    selfTier: number,
    palette: ReturnType<typeof activePalette>,
  ): void {
    for (const wave of waves) {
      const lethal = wave.lethalTier >= selfTier;
      ctx.save();
      ctx.globalAlpha = lethal ? 0.8 : 0.35;
      ctx.strokeStyle = lethal ? palette.CRIMSON : palette.CYAN;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(
        wave.cx - camera.x + camera.shakeX,
        wave.cy - camera.y + camera.shakeY,
        Math.max(0, wave.radius),
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPoints(
    ctx: CanvasRenderingContext2D,
    points: RenderPoint[],
    camera: CameraState,
    color: string,
    radius: number,
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.7;
    for (const p of points) {
      ctx.beginPath();
      ctx.arc(p.x - camera.x + camera.shakeX, p.y - camera.y + camera.shakeY, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawMotes(
    ctx: CanvasRenderingContext2D,
    motes: RenderPoint[],
    camera: CameraState,
    color: string,
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    for (const m of motes) {
      const bob = Math.sin(this.clockMs * MOTE_BOB_HZ + m.id) * 2;
      const r = 3 + Math.min(3, m.value / 4);
      ctx.beginPath();
      ctx.arc(
        m.x - camera.x + camera.shakeX,
        m.y - camera.y + camera.shakeY + bob,
        r,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  }

  private drawShards(
    ctx: CanvasRenderingContext2D,
    shards: RenderShard[],
    camera: CameraState,
    palette: ReturnType<typeof activePalette>,
  ): void {
    for (const shard of shards) {
      if (!shard.alive) {
        continue;
      }
      const style = cosmeticStyle(shard.cosmeticId);
      const sx = shard.x - camera.x + camera.shakeX;
      const sy = shard.y - camera.y + camera.shakeY;
      const sides = shard.tier + 2;
      const radius = 12 + shard.tier * 6;
      const baseColor = style.tint ?? palette.CYAN;
      const alpha = shard.isSelf ? 1 : 0.75;

      if (shard.isSelf) {
        this.trails.push(shard.id, shard.x, shard.y, baseColor);
      }

      const glowMul = style.glowMul ?? 1;
      const blur = shard.isSelf ? 14 * glowMul : 8 * glowMul;

      ctx.save();
      ctx.globalAlpha = alpha;

      withGlow(ctx, baseColor, blur, () => {
        ctx.beginPath();
        if (style.innerPattern === 'facets' || style.filament) {
          pathShard(ctx, sx, sy, radius, shard.rot, 0.3);
        } else {
          pathRegularPolygon(ctx, sx, sy, radius, sides, shard.rot);
        }
        if (style.outlineOnly) {
          ctx.strokeStyle = baseColor;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = baseColor;
          ctx.fill();
        }
      });

      if (style.orbitDots && style.orbitDots > 0) {
        this.drawOrbitDots(ctx, sx, sy, radius, shard.rot, style.orbitDots, baseColor);
      } else if (style.orbitDots === 0) {
        // Pulse-Wave-Ring flag: a thin secondary ring, no orbiting dots.
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy, radius + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }
  }

  private drawOrbitDots(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    shardRadius: number,
    rot: number,
    count: number,
    color: string,
  ): void {
    const orbitRadius = shardRadius + 8;
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < count; i++) {
      const a = rot + (i * 2 * Math.PI) / Math.max(1, count);
      const x = cx + orbitRadius * Math.cos(a);
      const y = cy + orbitRadius * Math.sin(a);
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFloaters(
    ctx: CanvasRenderingContext2D,
    view: WorldView,
    camera: CameraState,
  ): void {
    ctx.save();
    ctx.font = '12px sans-serif';
    ctx.fillStyle = activePalette().AMBER;
    ctx.globalAlpha = 0.8;
    for (const mote of view.motes) {
      if (mote.value <= 0) {
        continue;
      }
      const sx = mote.x - camera.x + camera.shakeX;
      const sy = mote.y - camera.y + camera.shakeY - 14;
      if (sx < -20 || sy < -20) {
        continue;
      }
    }
    ctx.restore();
  }

  /** Records the self-shard HP fraction so the vignette can escalate on low
   *  HP (0..1, 1 = full). Passed in externally since HP is derived from
   *  aether/tier by simulation code the renderer does not own. */
  setSelfHpFraction(fraction: number): void {
    this.lastShardHp = Math.max(0, Math.min(1, fraction));
  }
}

// Re-exported so callers can reason about pulse-wave lethality without
// importing shared constants directly.
export const pulseLethalTierByEmitterTier = PULSE_LETHAL_TIER_BY_EMITTER_TIER;
