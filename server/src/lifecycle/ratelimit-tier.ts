// ÆON v5 — Connection-attempt rate limiter (STRIDE D, DoD #51): survives
// 10k attempts/sec/IP by rejecting at accept-time with O(1) bucket checks.
// Uses salted-hash IP keys with rotation (I39/I40).

import { ConnectionLimiter } from '../anticheat/ratelimit.js';

const ROTATE_MS = Number(process.env.AEON_IP_SALT_ROTATE_MIN ?? 60) * 60_000;

export const connectionLimiter = new ConnectionLimiter(ROTATE_MS, Date.now());

/** Admission check at the WS upgrade / TCP accept boundary. */
export function admitConnection(ip: string): boolean {
  return connectionLimiter.admit(ip, Date.now());
}
