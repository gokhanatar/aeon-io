// ÆON v5 — Replay export endpoint (STREAMER & CREATOR FEATURES): serves
// the .aeon-replay blob and a minimal server-rendered viewer page at
// /replay/<matchId>. Blobs contain only seed + inputs + protocol version
// (failure-mode catalog: no metadata leaks).

import type { ServerResponse } from 'node:http';
import type { Db } from '../persistence/db.js';
import { replayBlobFor } from '../persistence/matches.js';
import { escapeHtml } from '../admin/panel.js';

const MATCH_ID_RE = /^[0-9a-f]{32}$/;

export function handleReplayDownload(db: Db, matchId: string, res: ServerResponse): void {
  if (!MATCH_ID_RE.test(matchId)) {
    res.writeHead(400);
    res.end();
    return;
  }
  const blob = replayBlobFor(db, matchId);
  if (!blob) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('replay not found (retention window may have passed)');
    return;
  }
  res.writeHead(200, {
    'content-type': 'application/octet-stream',
    'content-disposition': `attachment; filename="${matchId}.aeon-replay"`,
    'content-length': blob.length,
  });
  res.end(blob);
}

/** Shareable viewer page: OG tags for link previews + download link.
 *  In-browser playback loads the client bundle's replay mode. */
export function handleReplayViewer(db: Db, matchId: string, res: ServerResponse): void {
  if (!MATCH_ID_RE.test(matchId)) {
    res.writeHead(400);
    res.end();
    return;
  }
  const exists = replayBlobFor(db, matchId) !== null;
  const safe = escapeHtml(matchId);
  res.writeHead(exists ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>ÆON.IO replay ${safe}</title>
<meta property="og:title" content="ÆON.IO match replay">
<meta property="og:description" content="Gather. Pulse. Outlast. Watch this ÆON.IO match replay.">
<meta property="og:image" content="/og-image.svg">
<style>body{font-family:system-ui;background:#0A0B14;color:#F8FAFC;display:grid;place-items:center;min-height:100vh}
a{color:#00D4D8;font-size:18px}</style></head><body>
<div style="text-align:center"><h1 style="color:#00D4D8">ÆON.IO</h1>
${
  exists
    ? `<p>Match replay <code>${safe}</code></p>
       <p><a href="/?replay=${safe}">▶ Watch in browser</a></p>
       <p><a href="/api/replay/${safe}">⬇ Download .aeon-replay</a></p>`
    : '<p>Replay not found — the retention window may have passed.</p><p><a href="/">Play ÆON.IO</a></p>'
}</div></body></html>`);
}
