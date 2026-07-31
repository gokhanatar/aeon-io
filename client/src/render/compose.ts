// ÆON v5 — golden-ratio composition helpers for HUD/UI layout. Pure math, no
// canvas or DOM dependency, so layout code can compute focal positions
// deterministically and reuse them across the HUD and any debug overlays.

const PHI = 1.6180339887498948;

export interface GoldenFocalLines {
  readonly x1: number;
  readonly x2: number;
  readonly y1: number;
  readonly y2: number;
}

/** Returns the two vertical and two horizontal golden-ratio section lines
 *  for a `w`x`h` viewport: positions at 1/φ and 1 - 1/φ of each axis. */
export const goldenFocalLines = (w: number, h: number): GoldenFocalLines => {
  const inv = 1 / PHI;
  return {
    x1: w * inv,
    x2: w * (1 - inv),
    y1: h * inv,
    y2: h * (1 - inv),
  };
};

export interface FocalPoint {
  readonly x: number;
  readonly y: number;
}

export type FocalSlot = 'primary' | 'secondary';

/** Returns a single focal point for placing HUD elements: 'primary' sits at
 *  the upper-left golden intersection (x1, y1), 'secondary' at the
 *  lower-right intersection (x2, y2). */
export const focalBox = (w: number, h: number, slot: FocalSlot): FocalPoint => {
  const lines = goldenFocalLines(w, h);
  return slot === 'primary' ? { x: lines.x1, y: lines.y1 } : { x: lines.x2, y: lines.y2 };
};
