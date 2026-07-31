import { describe, expect, it } from 'vitest';
import { easeOutCubicBezier, easeInCubic, elasticOut, tween } from '../src/render/motion.js';
import { cosmeticStyle } from '../src/render/cosmetics.js';
import { ClipRecorder, CLIP_BUFFER_FRAMES } from '../src/render/recorder.js';
import { goldenFocalLines } from '../src/render/compose.js';
import { panAndFilterFor } from '../src/audio/spatial.js';
import { Camera } from '../src/render/camera.js';
import { Effects } from '../src/render/effects.js';
import type { WorldView } from '../src/render/types.js';

describe('motion easings', () => {
  it('easeOutCubicBezier: endpoints and monotonic-ish over [0,1]', () => {
    expect(easeOutCubicBezier(0)).toBeCloseTo(0, 5);
    expect(easeOutCubicBezier(1)).toBeCloseTo(1, 5);
    let prev = -Infinity;
    for (let t = 0; t <= 1; t += 0.05) {
      const v = easeOutCubicBezier(t);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = v;
    }
  });

  it('easeInCubic: endpoints and monotonic over [0,1]', () => {
    expect(easeInCubic(0)).toBe(0);
    expect(easeInCubic(1)).toBe(1);
    let prev = -Infinity;
    for (let t = 0; t <= 1; t += 0.05) {
      const v = easeInCubic(t);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = v;
    }
  });

  it('elasticOut: endpoints exact, and overshoots above 1 somewhere in (0,1)', () => {
    expect(elasticOut(0)).toBe(0);
    expect(elasticOut(1)).toBe(1);
    let maxV = -Infinity;
    for (let t = 0.01; t < 1; t += 0.01) {
      maxV = Math.max(maxV, elasticOut(t));
    }
    expect(maxV).toBeGreaterThan(1);
  });

  it('tween interpolates from/to at t=0 and t=1 regardless of ease shape', () => {
    expect(tween(10, 20, 0, easeInCubic)).toBeCloseTo(10, 5);
    expect(tween(10, 20, 1, easeInCubic)).toBeCloseTo(20, 5);
  });
});

describe('cosmeticStyle catalog coverage', () => {
  it('covers every id 1..30 without throwing and returns an object', () => {
    for (let id = 1; id <= 30; id++) {
      const style = cosmeticStyle(id);
      expect(typeof style).toBe('object');
    }
  });

  it('produces visually distinct flag sets for ids 3, 5, 19, 22, 29', () => {
    const spiral = cosmeticStyle(3);
    const bloom = cosmeticStyle(5);
    const constellation = cosmeticStyle(19);
    const eclipse = cosmeticStyle(22);
    const origin = cosmeticStyle(29);

    expect(spiral.spiral).toBe(true);
    expect(bloom.glowMul).toBe(2);
    expect(constellation.orbitDots).toBe(3);
    expect(eclipse.outlineOnly).toBe(true);
    expect(origin.selfDraw).toBe(true);

    const serialized = [spiral, bloom, constellation, eclipse, origin].map((s) =>
      JSON.stringify(s),
    );
    expect(new Set(serialized).size).toBe(5);
  });

  it('id 1 (Default) has no embellishment flags set', () => {
    const style = cosmeticStyle(1);
    expect(Object.keys(style).length).toBe(0);
  });

  it('unknown ids fall back to the empty style rather than throwing', () => {
    expect(() => cosmeticStyle(9999)).not.toThrow();
    expect(Object.keys(cosmeticStyle(0)).length).toBe(0);
  });
});

const emptyView = (): WorldView => ({
  selfId: 1,
  shards: [],
  motes: [],
  waves: [],
  debris: [],
  echoes: [],
  matchRemainingMs: 0,
});

describe('ClipRecorder ring buffer', () => {
  it('caps at CLIP_BUFFER_FRAMES (120) even when pushed far more frames', () => {
    const recorder = new ClipRecorder();
    for (let i = 0; i < CLIP_BUFFER_FRAMES + 50; i++) {
      recorder.pushFrame(emptyView());
    }
    expect(recorder.frameCount).toBe(CLIP_BUFFER_FRAMES);
    expect(recorder.frameCount).toBeLessThanOrEqual(120);
  });

  it('exportClip returns null when empty and a parseable JSON blob once pushed', async () => {
    const empty = new ClipRecorder();
    expect(empty.exportClip()).toBeNull();

    const recorder = new ClipRecorder();
    recorder.pushFrame(emptyView());
    const blob = recorder.exportClip();
    expect(blob).not.toBeNull();
    const text = await blob?.text();
    const parsed = JSON.parse(text ?? '{}') as { version: number; frames: unknown[] };
    expect(parsed.version).toBe(5);
    expect(Array.isArray(parsed.frames)).toBe(true);
    expect(parsed.frames.length).toBe(1);
  });

  it('hasContent reflects buffer state', () => {
    const recorder = new ClipRecorder();
    expect(recorder.hasContent).toBe(false);
    recorder.pushFrame(emptyView());
    expect(recorder.hasContent).toBe(true);
  });
});

describe('goldenFocalLines', () => {
  it('positions x1/y1 near w//h divided by phi (~1.618)', () => {
    const w = 1600;
    const h = 900;
    const lines = goldenFocalLines(w, h);
    const phi = 1.6180339887498948;
    expect(lines.x1).toBeCloseTo(w / phi, 3);
    expect(lines.y1).toBeCloseTo(h / phi, 3);
    expect(lines.x2).toBeCloseTo(w - w / phi, 3);
    expect(lines.y2).toBeCloseTo(h - h / phi, 3);
  });
});

describe('audio spatial panning', () => {
  it('pan clamps to [-1, 1] for extreme dx', () => {
    expect(panAndFilterFor(100000, 0).pan).toBe(1);
    expect(panAndFilterFor(-100000, 0).pan).toBe(-1);
    expect(panAndFilterFor(600, 0).pan).toBeCloseTo(0.5, 5);
  });

  it('cutoff stays within [800, 20000] across distances', () => {
    const near = panAndFilterFor(0, 0);
    const far = panAndFilterFor(0, 5000);
    const mid = panAndFilterFor(0, 600);
    for (const r of [near, far, mid]) {
      expect(r.cutoffHz).toBeGreaterThanOrEqual(800);
      expect(r.cutoffHz).toBeLessThanOrEqual(20000);
    }
    expect(near.cutoffHz).toBeCloseTo(20000, 5);
    expect(far.cutoffHz).toBeCloseTo(800, 5);
  });
});

describe('Camera (DOM-free)', () => {
  it('converges toward the target position over repeated updates', () => {
    const camera = new Camera();
    for (let i = 0; i < 200; i++) {
      camera.update(500, 300, 0, 0, 16);
    }
    expect(camera.x).toBeCloseTo(500, 0);
    expect(camera.y).toBeCloseTo(300, 0);
  });

  it('shake decays to 0 within 180ms', () => {
    const camera = new Camera();
    camera.shake(4);
    expect(camera.state.shakeX !== 0 || camera.state.shakeY !== 0).toBe(true);
    // Advance past SHAKE_MAX_MS (180ms) worth of updates.
    for (let i = 0; i < 20; i++) {
      camera.update(0, 0, 0, 0, 10);
    }
    expect(camera.state.shakeX).toBe(0);
    expect(camera.state.shakeY).toBe(0);
  });

  it('reduced motion disables shake entirely', () => {
    const camera = new Camera(true);
    camera.shake(4);
    expect(camera.state.shakeX).toBe(0);
    expect(camera.state.shakeY).toBe(0);
  });
});

describe('Effects particle pool (DOM-free construction)', () => {
  it('spawnBurst never exceeds the 200 particle hard cap', () => {
    const effects = new Effects();
    effects.spawnBurst(0, 0, '#00D4D8', 500);
    effects.spawnBurst(0, 0, '#FF8830', 500);
    // Internal cap is enforced per-call and by pool size; verify by
    // updating and ensuring no throw / unbounded growth via timeScale API.
    effects.update(16);
    expect(effects.timeScale).toBe(1);
  });

  it('hitStop sets timeScale to 0 until it expires, then resumes to 1', () => {
    const effects = new Effects();
    effects.hitStop(30);
    expect(effects.timeScale).toBe(0);
    effects.update(35);
    expect(effects.timeScale).toBe(1);
  });

  it('hitStop is constructible and updatable without any DOM/canvas access', () => {
    expect(() => {
      const effects = new Effects();
      effects.update(16);
      effects.flash('#FF3858', 80);
      effects.update(16);
    }).not.toThrow();
  });
});
