// ÆON v5 — F3-style debug overlay: a monospace text block reporting live
// frame metrics (fps, frame ms, entity counts). Pure draw-time text layout,
// toggled by the caller's F3 key handler; this module owns only the on/off
// state and the last reported metrics.

const LINE_HEIGHT_PX = 14;
const PADDING_PX = 8;
const FONT = '11px monospace';

class DebugOverlay {
  private on = false;
  private info: Record<string, number> = {};

  /** Flips the overlay's visibility. */
  toggle(): void {
    this.on = !this.on;
  }

  get enabled(): boolean {
    return this.on;
  }

  /** Records the latest frame metrics to display. Callers pass whatever
   *  numeric fields are relevant (fps, ms, shardCount, particleCount, ...). */
  frame(info: Record<string, number>): void {
    this.info = info;
  }

  /** Draws the overlay as a translucent-backed monospace text block in the
   *  top-left corner. No-op when disabled. */
  draw(ctx: CanvasRenderingContext2D): void {
    if (!this.on) {
      return;
    }
    const entries = Object.entries(this.info);
    if (entries.length === 0) {
      return;
    }
    ctx.save();
    ctx.font = FONT;
    ctx.textBaseline = 'top';

    let maxWidth = 0;
    const lines = entries.map(([key, value]) => {
      const text = `${key}: ${formatValue(value)}`;
      const width = ctx.measureText(text).width;
      if (width > maxWidth) {
        maxWidth = width;
      }
      return text;
    });

    const boxWidth = maxWidth + PADDING_PX * 2;
    const boxHeight = lines.length * LINE_HEIGHT_PX + PADDING_PX * 2;

    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(4, 4, boxWidth, boxHeight);

    ctx.fillStyle = '#F8FAFC';
    lines.forEach((line, i) => {
      ctx.fillText(line, 4 + PADDING_PX, 4 + PADDING_PX + i * LINE_HEIGHT_PX);
    });
    ctx.restore();
  }
}

const formatValue = (v: number): string => (Number.isInteger(v) ? String(v) : v.toFixed(2));

export const debugOverlay = new DebugOverlay();
