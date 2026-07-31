// ÆON v5 — pure canvas-path helpers. No fills/strokes performed here; callers
// build the path then paint it, keeping these functions reusable for both
// fill and hit-test-adjacent debug drawing.

/** Traces a regular polygon path (does not close/fill/stroke). */
export const pathRegularPolygon = (
  ctx: CanvasRenderingContext2D | Path2D,
  cx: number,
  cy: number,
  r: number,
  sides: number,
  rot: number,
): void => {
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * 2 * Math.PI) / sides;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
};

/** Traces a convex "shard" path: a regular polygon with per-vertex radial
 *  offsets (deterministic function of vertex index, not random) so the
 *  outline reads as a crystalline fragment rather than a perfect polygon.
 *  `irregularity` in [0,1] controls the offset magnitude as a fraction of r. */
export const pathShard = (
  ctx: CanvasRenderingContext2D | Path2D,
  cx: number,
  cy: number,
  r: number,
  rot: number,
  irregularity: number,
): void => {
  const sides = 6;
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * 2 * Math.PI) / sides;
    // Deterministic per-vertex wobble: alternating in/out offsets keep the
    // shape convex while breaking perfect symmetry.
    const wobble = 1 + irregularity * (i % 2 === 0 ? 0.12 : -0.08);
    const rad = r * wobble;
    const x = cx + rad * Math.cos(a);
    const y = cy + rad * Math.sin(a);
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
};

/** Traces a rounded-rectangle path centered at (cx, cy). */
export const pathRoundedBox = (
  ctx: CanvasRenderingContext2D | Path2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  radius: number,
): void => {
  const x = cx - w / 2;
  const y = cy - h / 2;
  const r = Math.min(radius, w / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
};

/** Runs `fn` with a shadow-blur glow of `color`/`blurPx` active, then
 *  restores the previous shadow state. */
export const withGlow = (
  ctx: CanvasRenderingContext2D,
  color: string,
  blurPx: number,
  fn: () => void,
): void => {
  const prevColor = ctx.shadowColor;
  const prevBlur = ctx.shadowBlur;
  ctx.shadowColor = color;
  ctx.shadowBlur = blurPx;
  fn();
  ctx.shadowColor = prevColor;
  ctx.shadowBlur = prevBlur;
};
