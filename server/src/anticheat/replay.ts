// ÆON v5 — Replay-attack defense (STRIDE S): per-session nonce issued at
// handshake, strictly monotonic sequence numbers per direction (I13, I14),
// and duplicate-frame detection at the connection layer.

import { randomBytes, createHmac } from 'node:crypto';

const SESSION_SECRET = randomBytes(32); // process-lifetime secret

export interface SessionNonce {
  nonce: string; // base64url, sent to the client in configFlags-adjacent state
  issuedAtUtc: number;
}

/** Issues an HMAC-signed session token bound to the guest token (soft-bound;
 *  IP+UA are deliberately NOT stored — privacy I39/I40). */
export function issueSessionToken(guestToken: string, nowUtc: number): string {
  const nonce = randomBytes(12).toString('base64url');
  const mac = createHmac('sha256', SESSION_SECRET)
    .update(guestToken)
    .update(nonce)
    .update(String(nowUtc))
    .digest('base64url');
  return `${nonce}.${nowUtc}.${mac}`;
}

/** Verifies a session token produced by issueSessionToken. */
export function verifySessionToken(guestToken: string, token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [nonce, ts, mac] = parts as [string, string, string];
  const expected = createHmac('sha256', SESSION_SECRET)
    .update(guestToken)
    .update(nonce)
    .update(ts)
    .digest('base64url');
  // Constant-time-ish compare (same length check + full scan).
  if (mac.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < mac.length; i++) diff |= mac.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

/** Per-connection duplicate/regression tracker (I13). */
export class SequenceGuard {
  private highest = -1;

  /** Returns false for any seq that is not strictly greater than all seen. */
  accept(seq: number): boolean {
    if (seq <= this.highest) return false;
    this.highest = seq;
    return true;
  }

  get highestSeen(): number {
    return this.highest;
  }
}
