// ÆON v5 — /api/crash ingest: rate-limited (10/min/IP), 4KB payload cap,
// anonymized at the door (strip IPs, strip UA — I39/I40), circuit breaker
// (100 errors/60s → open 60s, returns 503) against feedback loops.

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Db } from '../persistence/db.js';
import { storeCrash } from '../persistence/crashes.js';
import { crashesReported } from '../observability/metrics.js';
import { log } from '../observability/logging.js';
import { TokenBucket } from '../anticheat/ratelimit.js';
import { clientIp } from '../lifecycle/ratelimit-tier.js';
import {
  CRASH_INGEST_PER_MIN,
  CRASH_INGEST_MAX_BYTES,
  CRASH_BREAKER_ERRORS,
  CRASH_BREAKER_WINDOW_MS,
  CRASH_BREAKER_OPEN_MS,
  PROTOCOL_VERSION,
} from '../../../shared/src/constants.js';
import { createHash } from 'node:crypto';

const ipBuckets = new Map<string, TokenBucket>();
let breakerErrors: number[] = [];
let breakerOpenUntil = 0;

function bucketFor(ip: string, nowMs: number): TokenBucket {
  // Hash the IP so the raw address never keys a long-lived structure (I39).
  const key = createHash('sha256').update('crash').update(ip).digest('base64url');
  let bucket = ipBuckets.get(key);
  if (!bucket) {
    bucket = new TokenBucket(CRASH_INGEST_PER_MIN, CRASH_INGEST_PER_MIN / 60, nowMs);
    ipBuckets.set(key, bucket);
    if (ipBuckets.size > 10_000) {
      const first = ipBuckets.keys().next();
      if (!first.done) ipBuckets.delete(first.value);
    }
  }
  return bucket;
}

/** Strips filesystem paths and query strings from a stack trace. */
export function sanitizeStack(stack: string): string {
  return stack
    .split('\n')
    .slice(0, 20)
    .map((line) =>
      line
        // eslint-disable-next-line security/detect-unsafe-regex -- input is capped at 4KB / 20 lines before this runs
        .replace(/\(([^)]*\/)?([^/):]+)(:\d+:\d+)?\)/g, '($2$3)')
        .replace(/https?:\/\/[^\s)]+\//g, '')
        .replace(/(^|\s)\/[^\s):]*\/([^/\s):]+)/g, '$1$2')
        .replace(/\?[^\s):]*/g, ''),
    )
    .join('\n');
}

export function handleCrashIngest(db: Db, req: IncomingMessage, res: ServerResponse): void {
  const nowMs = Date.now();
  if (nowMs < breakerOpenUntil) {
    res.writeHead(503, { 'retry-after': '60' });
    res.end();
    return;
  }
  const ip = clientIp(req);
  if (!bucketFor(ip, nowMs).tryConsume(nowMs)) {
    res.writeHead(429);
    res.end();
    return;
  }

  const chunks: Buffer[] = [];
  let size = 0;
  let aborted = false;
  req.on('data', (chunk: Buffer) => {
    size += chunk.length;
    if (size > CRASH_INGEST_MAX_BYTES) {
      aborted = true;
      res.writeHead(413);
      res.end();
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    if (aborted) return;
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
        kind?: unknown;
        message?: unknown;
        stack?: unknown;
        buildHash?: unknown;
        protocolVersion?: unknown;
      };
      if (typeof body.message !== 'string' || body.protocolVersion !== PROTOCOL_VERSION) {
        res.writeHead(400);
        res.end();
        return;
      }
      const kind = typeof body.kind === 'string' ? body.kind.slice(0, 40) : 'error';
      storeCrash(db, {
        kind,
        message: body.message,
        stack: typeof body.stack === 'string' ? sanitizeStack(body.stack) : null,
        buildHash: typeof body.buildHash === 'string' ? body.buildHash.slice(0, 16) : null,
        protocolVersion: PROTOCOL_VERSION,
      });
      crashesReported.inc({ kind });
      log.info({ kind }, 'crash.reported');
      res.writeHead(204);
      res.end();
    } catch {
      breakerErrors.push(nowMs);
      breakerErrors = breakerErrors.filter((t) => nowMs - t < CRASH_BREAKER_WINDOW_MS);
      if (breakerErrors.length >= CRASH_BREAKER_ERRORS) {
        breakerOpenUntil = nowMs + CRASH_BREAKER_OPEN_MS;
        log.warn('crash.ingest.breaker.open');
      }
      res.writeHead(400);
      res.end();
    }
  });
  req.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(400);
      res.end();
    }
  });
}
