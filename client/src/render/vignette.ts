// ÆON v5 — radial vignette + static 1% grain. MASTER_PROMPT_v5
// §POST-PROCESSING: "VIGNETTE: subtle base vignette (0.15 opacity at
// corners), intensifies to 0.4 on low HP (< 25%)." and "GRAIN: 1% opacity
// grain texture (procedurally generated, not asset). Static grain (not
// animated) to keep perf cheap."

const GRAIN_TILE_SIZE = 128;
const GRAIN_OPACITY = 0.01;
const GRAIN_SEED = 1337;

let grainCanvas: HTMLCanvasElement | null = null;
let grainPattern: CanvasPattern | null = null;

/** Deterministic pseudo-random generator (mulberry32) so the grain texture
 *  is reproducible and never depends on Math.random at draw time. */
const mulberry32 = (seed: number): (() => number) => {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const buildGrainCanvas = (): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = GRAIN_TILE_SIZE;
  canvas.height = GRAIN_TILE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }
  const imageData = ctx.createImageData(GRAIN_TILE_SIZE, GRAIN_TILE_SIZE);
  const rand = mulberry32(GRAIN_SEED);
  for (let i = 0; i < imageData.data.length; i += 4) {
    const v = Math.floor(rand() * 255);
    imageData.data[i] = v;
    imageData.data[i + 1] = v;
    imageData.data[i + 2] = v;
    imageData.data[i + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
};

/** Draws the base+intensified vignette and static grain onto `ctx`.
 *  `intensity` in [0.15, 0.4] per the spec's low-HP escalation. */
export const drawVignette = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity: number,
): void => {
  const clamped = Math.min(0.4, Math.max(0.15, intensity));
  const cx = w / 2;
  const cy = h / 2;
  const outerRadius = Math.sqrt(cx * cx + cy * cy);

  ctx.save();
  const gradient = ctx.createRadialGradient(cx, cy, outerRadius * 0.55, cx, cy, outerRadius);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, `rgba(0,0,0,${clamped})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  if (!grainCanvas) {
    grainCanvas = buildGrainCanvas();
    grainPattern = ctx.createPattern(grainCanvas, 'repeat');
  }
  if (grainPattern) {
    ctx.save();
    ctx.globalAlpha = GRAIN_OPACITY;
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
};
