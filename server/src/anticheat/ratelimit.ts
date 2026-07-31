// ÆON v5 — Token-bucket rate limiting (STRIDE D). Per-connection message
// buckets and per-IP connection buckets. Hashed IPs only (I39): the raw IP
// never persists beyond the bucket key derivation with a rotating salt.

import { createHash, randomBytes } from 'node:crypto';
import {
  MSG_BUCKET_CAPACITY,
  MSG_BUCKET_REFILL_PER_S,
  CONN_BUCKET_CAPACITY,
  CONN_BUCKET_REFILL_PER_S,
} from '../../../shared/src/constants.js';

export class TokenBucket {
  private tokens: number;
  private lastRefillMs: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerSecond: number,
    nowMs: number,
  ) {
    this.tokens = capacity;
    this.lastRefillMs = nowMs;
  }

  /** Attempts to consume one token; returns false when rate-limited. */
  tryConsume(nowMs: number): boolean {
    const elapsed = (nowMs - this.lastRefillMs) / 1000;
    if (elapsed > 0) {
      this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSecond);
      this.lastRefillMs = nowMs;
    }
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }
}

export const newMessageBucket = (nowMs: number): TokenBucket =>
  new TokenBucket(MSG_BUCKET_CAPACITY, MSG_BUCKET_REFILL_PER_S, nowMs);

/** Per-IP connection limiter with salted-hash keys; the salt rotates so a
 *  hashed IP is unlinkable across rotation windows (I39, I40). */
export class ConnectionLimiter {
  private buckets = new Map<string, TokenBucket>();
  private salt = randomBytes(16);
  private saltRotatedAt: number;

  constructor(
    private readonly rotateEveryMs: number,
    nowMs: number,
  ) {
    this.saltRotatedAt = nowMs;
  }

  private keyFor(ip: string, nowMs: number): string {
    if (nowMs - this.saltRotatedAt >= this.rotateEveryMs) {
      this.salt = randomBytes(16);
      this.saltRotatedAt = nowMs;
      this.buckets = new Map(); // old keys are unlinkable — drop them
    }
    return createHash('sha256').update(this.salt).update(ip).digest('base64url');
  }

  /** Returns true when a new connection from this IP is admitted. */
  admit(ip: string, nowMs: number): boolean {
    const key = this.keyFor(ip, nowMs);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = new TokenBucket(CONN_BUCKET_CAPACITY, CONN_BUCKET_REFILL_PER_S, nowMs);
      this.buckets.set(key, bucket);
    }
    // Bounded memory under distributed floods: cap tracked IPs, evict oldest.
    if (this.buckets.size > 50_000) {
      const first = this.buckets.keys().next();
      if (!first.done) this.buckets.delete(first.value);
    }
    return bucket.tryConsume(nowMs);
  }
}
