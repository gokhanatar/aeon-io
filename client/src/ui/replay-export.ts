// ÆON v5 — replay/clip export: triggers a real browser download of the
// ClipRecorder's buffered frames as a `.aeon-clip` file, and links to the
// server-hosted `/replay/<matchId>` viewer for the full-match replay.

import type { ClipRecorder } from '../render/recorder.js';

/** Triggers a browser download of `blob` named `filename` via a transient
 *  anchor click — the standard no-dependency download pattern. */
const triggerDownload = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

/** Exports the recorder's current buffer as a `.aeon-clip` download. No-op
 *  if the buffer is empty (recorder.exportClip() returns null). */
export const exportClip = (recorder: ClipRecorder, matchId: string): boolean => {
  const blob = recorder.exportClip();
  if (blob === null) {
    return false;
  }
  triggerDownload(blob, `${matchId}.aeon-clip`);
  return true;
};

/** Builds the shareable full-match replay viewer URL. */
export const replayViewerUrl = (matchId: string): string => `/replay/${matchId}`;

/** Builds the raw replay download URL (server-hosted, per
 *  server/src/replay/export.ts's /api/replay/:id route). */
export const replayDownloadUrl = (matchId: string): string => `/api/replay/${matchId}`;
