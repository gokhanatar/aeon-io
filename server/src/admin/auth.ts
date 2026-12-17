// ÆON v5 — Admin auth (STRIDE E, DoD #134): separate auth path under
// /admin. Bootstrap secret from env exchanges for an HttpOnly session
// cookie (HMAC-signed, 12h). The spec's passkey ceremony binds to this
// same session layer; the bearer secret lives only in the operator's
// deployment env, never in the client bundle.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { log } from '../observability/logging.js';

const SESSION_KEY = randomBytes(32);
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const PLACEHOLDER_SECRET = 'change-me-on-deploy';

/** Returns the configured admin secret, or null when it is missing or still
 *  the public placeholder from .env.example. With null, login is refused
 *  (fail closed): deploy.sh does not write AEON_ADMIN_SECRET, so the old
 *  fallback made the published placeholder a working password. */
function adminSecret(): string | null {
  const secret = process.env.AEON_ADMIN_SECRET;
  if (secret === undefined || secret.length === 0 || secret === PLACEHOLDER_SECRET) return null;
  return secret;
}

/** Constant-time compare of two strings of any length. Hashing both sides
 *  gives equal-length buffers, so timingSafeEqual never throws (it throws a
 *  RangeError on unequal lengths, which crashed the process before). */
function secretsEqual(provided: string, expected: string): boolean {
  const a = createHmac('sha256', SESSION_KEY).update(provided).digest();
  const b = createHmac('sha256', SESSION_KEY).update(expected).digest();
  return timingSafeEqual(a, b);
}

function sign(payload: string): string {
  return createHmac('sha256', SESSION_KEY).update(payload).digest('base64url');
}

export function issueAdminCookie(res: ServerResponse): void {
  const expires = Date.now() + SESSION_TTL_MS;
  const payload = `admin.${expires}`;
  const cookie = `${payload}.${sign(payload)}`;
  res.setHeader(
    'set-cookie',
    `aeon_admin=${cookie}; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=${SESSION_TTL_MS / 1000}`,
  );
}

export function verifyAdminCookie(req: IncomingMessage): boolean {
  const header = req.headers.cookie ?? '';
  const match = /aeon_admin=([^;]+)/.exec(header);
  if (!match) return false;
  const parts = (match[1] as string).split('.');
  if (parts.length !== 3) return false;
  const [tag, expires, mac] = parts as [string, string, string];
  if (tag !== 'admin' || Number(expires) < Date.now()) return false;
  const expected = sign(`${tag}.${expires}`);
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** POST /admin/login with the bootstrap secret in the body. */
export function handleAdminLogin(req: IncomingMessage, res: ServerResponse): void {
  const chunks: Buffer[] = [];
  let size = 0;
  req.on('data', (c: Buffer) => {
    size += c.length;
    if (size > 1024) req.destroy();
    else chunks.push(c);
  });
  req.on('end', () => {
    const body = Buffer.concat(chunks).toString('utf8');
    const provided = new URLSearchParams(body).get('secret') ?? '';
    const expected = adminSecret();
    if (expected === null) log.error('admin.login.disabled: AEON_ADMIN_SECRET is not set');
    if (expected !== null && provided.length > 0 && secretsEqual(provided, expected)) {
      issueAdminCookie(res);
      res.writeHead(303, { location: '/admin' });
      res.end();
      log.info('admin.login.ok');
    } else {
      log.warn('admin.login.failed');
      res.writeHead(401, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<p>Unauthorized. <a href="/admin">Back</a></p>');
    }
  });
  req.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(400);
      res.end();
    }
  });
}
