// ÆON v5 — per-entity 8-segment vector trails, opacity 1.0 (head) -> 0.0
// (tail). MASTER_PROMPT_v5 §TRAILS: "Vector trail per moving entity, opacity
// curve (1.0 at head -> 0.0 at tail), 8-segment polyline updated each tick.
// Trail color matches entity owner color."

import type { CameraState } from './camera.js';

const MAX_SEGMENTS = 8;

interface TrailPoint {
  x: number;
  y: number;
}

interface TrailData {
  points: TrailPoint[];
  color: string;
}

export class Trails {
  private byId = new Map<number, TrailData>();

  /** Pushes a new head point for entity `id`, evicting the oldest point once
   *  the trail exceeds MAX_SEGMENTS points. */
  push(id: number, x: number, y: number, color: string): void {
    let trail = this.byId.get(id);
    if (!trail) {
      trail = { points: [], color };
      this.byId.set(id, trail);
    }
    trail.color = color;
    trail.points.push({ x, y });
    if (trail.points.length > MAX_SEGMENTS) {
      trail.points.shift();
    }
  }

  /** Returns the current segment count for `id` (test/debug helper). */
  segmentCount(id: number): number {
    return this.byId.get(id)?.points.length ?? 0;
  }

  draw(ctx: CanvasRenderingContext2D, camera: CameraState): void {
    for (const trail of this.byId.values()) {
      const points = trail.points;
      const n = points.length;
      if (n < 2) {
        continue;
      }
      for (let i = 1; i < n; i++) {
        const a = points[i - 1];
        const b = points[i];
        if (!a || !b) {
          continue;
        }
        // Head (i = n-1) -> alpha 1.0; tail (i = 1) -> alpha near 0.
        const alpha = i / (n - 1);
        ctx.save();
        ctx.globalAlpha = alpha * 0.6;
        ctx.strokeStyle = trail.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x - camera.x + camera.shakeX, a.y - camera.y + camera.shakeY);
        ctx.lineTo(b.x - camera.x + camera.shakeX, b.y - camera.y + camera.shakeY);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  /** Clears the trail for `id`, or every trail when `id` is omitted. */
  clear(id?: number): void {
    if (id === undefined) {
      this.byId.clear();
      return;
    }
    this.byId.delete(id);
  }
}
