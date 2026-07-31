// ÆON v5 — HUD-canvas "+N" pickup floaters. Detects motes that vanished
// near the self-shard between frames (picked up) and animates a rising,
// fading label for each.

import { activePalette } from './palette.js';
import type { CameraState } from './camera.js';
import type { RenderPoint, WorldView } from './types.js';

const PICKUP_RADIUS_PX = 40;
const FLOATER_LIFE_MS = 600;
const RISE_PX = 24;

interface Floater {
  x: number;
  y: number;
  value: number;
  ageMs: number;
}

export class Floaters {
  private items: Floater[] = [];
  private prevMotes = new Map<number, RenderPoint>();

  /** Compares `view.motes` against the previous frame's motes; any mote
   *  that disappeared within PICKUP_RADIUS_PX of the self-shard spawns a
   *  new floater. */
  detect(view: WorldView): void {
    const selfShard = view.shards.find((s) => s.isSelf);
    const seenIds = new Set(view.motes.map((m) => m.id));
    if (selfShard) {
      for (const [id, prev] of this.prevMotes) {
        if (seenIds.has(id)) {
          continue;
        }
        const dx = prev.x - selfShard.x;
        const dy = prev.y - selfShard.y;
        if (dx * dx + dy * dy <= PICKUP_RADIUS_PX * PICKUP_RADIUS_PX) {
          this.items.push({ x: prev.x, y: prev.y, value: prev.value, ageMs: 0 });
        }
      }
    }
    this.prevMotes.clear();
    for (const m of view.motes) {
      this.prevMotes.set(m.id, m);
    }
  }

  update(dtMs: number): void {
    for (const f of this.items) {
      f.ageMs += dtMs;
    }
    this.items = this.items.filter((f) => f.ageMs < FLOATER_LIFE_MS);
  }

  draw(ctx: CanvasRenderingContext2D, camera: CameraState): void {
    ctx.save();
    ctx.font = '12px sans-serif';
    ctx.fillStyle = activePalette().AMBER;
    ctx.textAlign = 'center';
    for (const f of this.items) {
      const t = f.ageMs / FLOATER_LIFE_MS;
      const sx = f.x - camera.x + camera.shakeX;
      const sy = f.y - camera.y + camera.shakeY - 14 - t * RISE_PX;
      ctx.globalAlpha = Math.max(0, 1 - t) * 0.9;
      ctx.fillText(`+${f.value}`, sx, sy);
    }
    ctx.restore();
  }
}
