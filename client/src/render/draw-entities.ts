// ÆON v5 — entity-layer draw helpers (shards, motes, debris/echo points,
// wave rings, orbit-dot cosmetics). Free functions rather than Renderer
// methods so canvas.ts stays focused on frame orchestration.

import type { ActivePalette } from './palette.js';
import { pathRegularPolygon, pathShard, withGlow } from './sdf.js';
import { cosmeticStyle } from './cosmetics.js';
import type { Trails } from './trail.js';
import type { CameraState } from './camera.js';
import type { RenderPoint, RenderShard, RenderWave } from './types.js';

type Palette = ActivePalette;

const MOTE_BOB_HZ = 0.002;

export const drawGrid = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  camera: CameraState,
  color: string,
  spacingPx: number,
): void => {
  ctx.save();
  ctx.globalAlpha = 0.06;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  const offsetX = (((-camera.x + camera.shakeX) % spacingPx) + spacingPx) % spacingPx;
  const offsetY = (((-camera.y + camera.shakeY) % spacingPx) + spacingPx) % spacingPx;
  ctx.beginPath();
  for (let x = offsetX; x < w; x += spacingPx) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = offsetY; y < h; y += spacingPx) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
  ctx.restore();
};

export const drawWaves = (
  ctx: CanvasRenderingContext2D,
  waves: RenderWave[],
  camera: CameraState,
  selfTier: number,
  palette: Palette,
): void => {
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
};

export const drawPoints = (
  ctx: CanvasRenderingContext2D,
  points: RenderPoint[],
  camera: CameraState,
  color: string,
  radius: number,
): void => {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.7;
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x - camera.x + camera.shakeX, p.y - camera.y + camera.shakeY, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

export const drawMotes = (
  ctx: CanvasRenderingContext2D,
  motes: RenderPoint[],
  camera: CameraState,
  color: string,
  clockMs: number,
): void => {
  ctx.save();
  ctx.fillStyle = color;
  for (const m of motes) {
    const bob = Math.sin(clockMs * MOTE_BOB_HZ + m.id) * 2;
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
};

const drawOrbitDots = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  shardRadius: number,
  rot: number,
  count: number,
  color: string,
): void => {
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
};

export const drawShards = (
  ctx: CanvasRenderingContext2D,
  shards: RenderShard[],
  camera: CameraState,
  palette: Palette,
  trails: Trails,
): void => {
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
      trails.push(shard.id, shard.x, shard.y, baseColor);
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
      drawOrbitDots(ctx, sx, sy, radius, shard.rot, style.orbitDots, baseColor);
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
};
