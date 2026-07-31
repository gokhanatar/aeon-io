// ÆON v5 — Build identification (LAW 12).

import { PROTOCOL_VERSION } from './constants.js';

// Replaced at build time by Vite / esbuild via DefinePlugin equivalent:
export const BUILD_HASH: string = '__BUILD_HASH__';
export const BUILD_TIME_UTC: string = '__BUILD_TIME_UTC__';
export const VERSION_STRING = `ÆON.IO v5.0 (protocol 0x${PROTOCOL_VERSION.toString(16).padStart(2, '0')}, build ${BUILD_HASH})`;
