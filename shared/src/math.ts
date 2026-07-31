// ÆON v5 — Vec2 / AABB / SAT / SDF helpers (LAW 2).
// Pure functions on plain {x,y} objects. Only IEEE-deterministic operations
// (+ - * / sqrt comparisons) — no transcendental functions in anything the
// simulation touches, so server and client evolve byte-identically.

import type { Vec2 } from './types.js';

export const vAdd = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const vSub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const vScale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s });
export const vDot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const vLenSq = (a: Vec2): number => a.x * a.x + a.y * a.y;
export const vLen = (a: Vec2): number => Math.sqrt(vLenSq(a));
export const vDistSq = (a: Vec2, b: Vec2): number => vLenSq(vSub(a, b));
export const vDist = (a: Vec2, b: Vec2): number => Math.sqrt(vDistSq(a, b));

/** Normalizes a vector; returns the zero vector for zero-length input. */
export const vNorm = (a: Vec2): Vec2 => {
  const l = vLen(a);
  return l > 0 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
};

/** Clamps the vector's length to at most `max`. */
export const vClampLen = (a: Vec2, max: number): Vec2 => {
  const l = vLen(a);
  return l > max ? vScale(a, max / l) : a;
};

export const vLerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export interface AABB {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export const aabbContains = (b: AABB, p: Vec2): boolean =>
  p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY;

export const aabbOverlap = (a: AABB, b: AABB): boolean =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

/** Circle vs circle intersection. */
export const circlesOverlap = (a: Vec2, ra: number, b: Vec2, rb: number): boolean => {
  const r = ra + rb;
  return vDistSq(a, b) <= r * r;
};

/** Circle (shard) vs expanding-ring annulus (wave) intersection.
 *  The wave is lethal in the annulus [radius - halfWidth, radius + halfWidth]. */
export const circleIntersectsRing = (
  center: Vec2,
  radius: number,
  halfWidth: number,
  p: Vec2,
  pr: number,
): boolean => {
  const d = vDist(center, p);
  return d + pr >= radius - halfWidth && d - pr <= radius + halfWidth;
};

/** Basic SAT test for two convex polygons given as vertex arrays. */
export const satOverlap = (a: readonly Vec2[], b: readonly Vec2[]): boolean => {
  const axes = (poly: readonly Vec2[]): Vec2[] => {
    const out: Vec2[] = [];
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i] as Vec2;
      const p2 = poly[(i + 1) % poly.length] as Vec2;
      const edge = vSub(p2, p1);
      out.push({ x: -edge.y, y: edge.x });
    }
    return out;
  };
  const project = (poly: readonly Vec2[], axis: Vec2): { min: number; max: number } => {
    let min = Infinity;
    let max = -Infinity;
    for (const p of poly) {
      const d = vDot(p, axis);
      if (d < min) min = d;
      if (d > max) max = d;
    }
    return { min, max };
  };
  for (const axis of [...axes(a), ...axes(b)]) {
    const pa = project(a, axis);
    const pb = project(b, axis);
    if (pa.max < pb.min || pb.max < pa.min) return false;
  }
  return true;
};

// --- SDF helpers (used by the renderer; pure and shareable) ---

/** Signed distance from point p to a circle of radius r centered at c. */
export const sdCircle = (p: Vec2, c: Vec2, r: number): number => vDist(p, c) - r;

/** Signed distance from point p to an axis-aligned box (center c, half-extents h). */
export const sdBox = (p: Vec2, c: Vec2, h: Vec2): number => {
  const dx = Math.abs(p.x - c.x) - h.x;
  const dy = Math.abs(p.y - c.y) - h.y;
  const ox = dx > 0 ? dx : 0;
  const oy = dy > 0 ? dy : 0;
  const outside = Math.sqrt(ox * ox + oy * oy);
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside;
};

/** Vertices of a regular polygon (client rendering + SAT tests). Uses
 *  Math.cos/sin, so it must NOT be called from simulation code (LAW 2);
 *  gameplay hit-tests are circle-based. */
export const regularPolygon = (
  center: Vec2,
  radius: number,
  sides: number,
  rotation: number,
): Vec2[] => {
  const out: Vec2[] = [];
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i * 2 * Math.PI) / sides;
    out.push({ x: center.x + radius * Math.cos(a), y: center.y + radius * Math.sin(a) });
  }
  return out;
};
