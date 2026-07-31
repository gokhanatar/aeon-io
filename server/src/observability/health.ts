// ÆON v5 — /healthz (liveness) and /readyz (readiness) — LAW 9, DoD #142.

import type { ServerResponse } from 'node:http';

export interface ReadinessState {
  dbOpen: boolean;
  wsListening: boolean;
  draining: boolean;
}

export const readiness: ReadinessState = { dbOpen: false, wsListening: false, draining: false };

/** Liveness: the process is up and the event loop responds. */
export function handleHealthz(res: ServerResponse): void {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ ok: true, uptimeS: Math.round(process.uptime()) }));
}

/** Readiness: dependencies are open and we are not draining. */
export function handleReadyz(res: ServerResponse): void {
  const ready = readiness.dbOpen && readiness.wsListening && !readiness.draining;
  res.writeHead(ready ? 200 : 503, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ ready, ...readiness }));
}
