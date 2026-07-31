// ÆON v5 — small env/build-identity accessors used across the client.
// __BUILD_HASH__ / __BUILD_TIME_UTC__ are replaced at build time by Vite's
// `define` (see vite.config.ts); the ambient declarations below tell TS
// strict mode these globals exist without requiring a separate .d.ts file.

import { BUILD_HASH } from '../../shared/src/version.js';

declare const __BUILD_HASH__: string;
declare const __BUILD_TIME_UTC__: string;

/** WebSocket endpoint the client should connect to: `/ws` in production
 *  (same-origin, proxied by Caddy/Vite dev proxy), or VITE_AEON_WS when
 *  explicitly configured (e.g. pointing at a non-default server). */
export const serverWsUrl = (): string => {
  const raw: unknown = import.meta.env['VITE_AEON_WS'];
  const configured = typeof raw === 'string' ? raw : undefined;
  return configured !== undefined && configured.length > 0 ? configured : '/ws';
};

/** The 8-char build hash baked in at build time via vite.config.ts's
 *  `define`. Falls back to BUILD_HASH's un-substituted placeholder only if
 *  esbuild/vite somehow didn't replace it (never happens in a real build). */
export const buildHash = (): string => {
  const injected = typeof __BUILD_HASH__ === 'string' ? __BUILD_HASH__ : undefined;
  return injected ?? BUILD_HASH;
};

export const buildTimeUtc = (): string =>
  typeof __BUILD_TIME_UTC__ === 'string' ? __BUILD_TIME_UTC__ : '';
