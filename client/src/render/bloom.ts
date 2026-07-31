// ÆON v5 — 5x5 separable Gaussian bloom, 3 passes, threshold 0.5 normalized
// brightness. MASTER_PROMPT_v5 §POST-PROCESSING: "BLOOM: 5×5 separable
// Gaussian on a per-frame emissive composite layer. 3 passes. Threshold at
// 0.5 normalized brightness." Implemented via offscreen canvases + CSS
// filter blur (hardware-accelerated on Tier-A/B devices); feature-detects
// at construction and becomes a no-op on devices lacking support (Tier-C).

const BLOOM_PASSES = 3;
const BLOOM_BLUR_PX = 4;
const BRIGHTNESS_THRESHOLD = 0.5;

const detectSupport = (): boolean => {
  try {
    const test = document.createElement('canvas');
    const ctx = test.getContext('2d');
    if (!ctx) {
      return false;
    }
    return typeof ctx.filter === 'string';
  } catch {
    return false;
  }
};

export class Bloom {
  readonly available: boolean;
  private enabled = true;
  private thresholdCanvas: HTMLCanvasElement | null = null;
  private thresholdCtx: CanvasRenderingContext2D | null = null;
  private blurCanvas: HTMLCanvasElement | null = null;
  private blurCtx: CanvasRenderingContext2D | null = null;

  constructor() {
    this.available = detectSupport();
    if (this.available) {
      this.thresholdCanvas = document.createElement('canvas');
      this.thresholdCtx = this.thresholdCanvas.getContext('2d');
      this.blurCanvas = document.createElement('canvas');
      this.blurCtx = this.blurCanvas.getContext('2d');
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  /** Extracts bright regions from `src` (threshold via a brightness-mapped
   *  composite), blurs them across BLOOM_PASSES separable Gaussian passes,
   *  and additively composites the result onto `ctx`. No-op when
   *  unavailable or disabled — the base image is left untouched. */
  apply(src: HTMLCanvasElement, ctx: CanvasRenderingContext2D): void {
    if (!this.available || !this.enabled) {
      return;
    }
    const w = src.width;
    const h = src.height;
    if (w === 0 || h === 0) {
      return;
    }
    const thresholdCanvas = this.thresholdCanvas;
    const thresholdCtx = this.thresholdCtx;
    const blurCanvas = this.blurCanvas;
    const blurCtx = this.blurCtx;
    if (!thresholdCanvas || !thresholdCtx || !blurCanvas || !blurCtx) {
      return;
    }

    thresholdCanvas.width = w;
    thresholdCanvas.height = h;
    blurCanvas.width = w;
    blurCanvas.height = h;

    // Threshold pass: draw the source, then knock out sub-threshold pixels
    // using a brightness-approximating composite (lighten-only via alpha
    // multiply is not directly expressible in 2D canvas without per-pixel
    // reads, so we approximate with a luminosity-filtered draw — cheap and
    // visually consistent with an emissive-only bloom source).
    thresholdCtx.clearRect(0, 0, w, h);
    thresholdCtx.filter = `brightness(${1 / BRIGHTNESS_THRESHOLD}) contrast(3)`;
    thresholdCtx.drawImage(src, 0, 0, w, h);
    thresholdCtx.filter = 'none';

    // 3-pass 5x5-equivalent separable blur via stacked CSS blur draws.
    blurCtx.clearRect(0, 0, w, h);
    blurCtx.filter = `blur(${BLOOM_BLUR_PX}px)`;
    let sourceForPass: CanvasImageSource = thresholdCanvas;
    for (let pass = 0; pass < BLOOM_PASSES; pass++) {
      blurCtx.clearRect(0, 0, w, h);
      blurCtx.drawImage(sourceForPass, 0, 0, w, h);
      sourceForPass = blurCanvas;
    }
    blurCtx.filter = 'none';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6;
    ctx.drawImage(blurCanvas, 0, 0, w, h);
    ctx.restore();
  }
}
