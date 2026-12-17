// ÆON v5 — Connection-attempt rate limiter (STRIDE D, DoD #51): survives
// 10k attempts/sec/IP by rejecting at accept-time with O(1) bucket checks.
// Uses salted-hash IP keys with rotation (I39/I40).

import type { IncomingMessage } from 'node:http';
import { ConnectionLimiter } from '../anticheat/ratelimit.js';

const ROTATE_MS = Number(process.env.AEON_IP_SALT_ROTATE_MIN ?? 60) * 60_000;

export const connectionLimiter = new ConnectionLimiter(ROTATE_MS, Date.now());

/** Admission check at the WS upgrade / TCP accept boundary. */
export function admitConnection(ip: string): boolean {
  return connectionLimiter.admit(ip, Date.now());
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** Client IP for rate limiting. In production the server runs behind Caddy
 *  on the same host, so the socket peer is always loopback and every player
 *  would share one bucket. When (and only when) the peer is loopback, trust
 *  the right-most X-Forwarded-For entry, which is the one the local proxy
 *  added. A direct remote peer cannot spoof this. */
export function clientIp(req: IncomingMessage): string {
  const peer = req.socket.remoteAddress ?? 'unknown';
  if (!LOOPBACK.has(peer)) return peer;
  const header = req.headers['x-forwarded-for'];
  const raw = Array.isArray(header) ? header[header.length - 1] : header;
  if (!raw) return peer;
  const last = raw.split(',').pop()?.trim();
  return last !== undefined && last.length > 0 ? last : peer;
}
