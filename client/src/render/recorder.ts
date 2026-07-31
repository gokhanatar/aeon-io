// ÆON v5 — client-side clip recorder: a ring buffer of compact per-frame
// snapshots covering the last CLIP_BUFFER_SECONDS of play, exportable as a
// JSON blob for the "share a clip" flow. No video encoding here — that is
// out of scope for this module; it captures replay-shaped data only.

import { CLIP_BUFFER_SECONDS } from '../../../shared/src/constants.js';
import type { WorldView } from './canvas.js';

const CLIP_FPS = 20;
export const CLIP_BUFFER_FRAMES = CLIP_BUFFER_SECONDS * CLIP_FPS;

const CLIP_FORMAT_VERSION = 5;

interface CompactShard {
  readonly id: number;
  readonly playerId: number;
  readonly x: number;
  readonly y: number;
  readonly rot: number;
  readonly tier: number;
  readonly cosmeticId: number;
  readonly isSelf: boolean;
}

interface CompactFrame {
  readonly selfId: number;
  readonly shards: readonly CompactShard[];
  readonly matchRemainingMs: number;
}

interface ClipExport {
  readonly version: number;
  readonly frames: readonly CompactFrame[];
}

const toCompactFrame = (view: WorldView): CompactFrame => ({
  selfId: view.selfId,
  matchRemainingMs: view.matchRemainingMs,
  shards: view.shards.map((s) => ({
    id: s.id,
    playerId: s.playerId,
    x: s.x,
    y: s.y,
    rot: s.rot,
    tier: s.tier,
    cosmeticId: s.cosmeticId,
    isSelf: s.isSelf,
  })),
});

/** Ring buffer of compact match frames, capped at CLIP_BUFFER_FRAMES (6s at
 *  20fps = 120 frames). Oldest frames are evicted once the cap is reached. */
export class ClipRecorder {
  private frames: CompactFrame[] = [];

  /** Appends a compact snapshot of `view`, evicting the oldest frame once
   *  the ring buffer exceeds CLIP_BUFFER_FRAMES. */
  pushFrame(view: WorldView): void {
    this.frames.push(toCompactFrame(view));
    if (this.frames.length > CLIP_BUFFER_FRAMES) {
      this.frames.shift();
    }
  }

  get hasContent(): boolean {
    return this.frames.length > 0;
  }

  /** Returns the current frame count (test/debug helper). */
  get frameCount(): number {
    return this.frames.length;
  }

  /** Serializes the buffered frames into a JSON Blob, or null when the
   *  buffer is empty (nothing to export). */
  exportClip(): Blob | null {
    if (this.frames.length === 0) {
      return null;
    }
    const payload: ClipExport = {
      version: CLIP_FORMAT_VERSION,
      frames: this.frames,
    };
    return new Blob([JSON.stringify(payload)], { type: 'application/json' });
  }

  /** Clears the buffer (called on match end / room leave). */
  clear(): void {
    this.frames = [];
  }
}
