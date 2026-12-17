// ÆON v5 — Server entry: raw node:http (no Express — locked stack) + ws.
// Routes: /healthz /readyz /metrics /api/crash /api/region /api/me (DELETE)
// /api/replay/:id /replay/:id /api/leaderboard /api/shop /admin. Game loop
// drives all rooms from a single monotonic interval.

import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { WebSocketServer } from 'ws';
import { openDb } from './persistence/db.js';
import { seedCosmetics, allCosmetics } from './persistence/cosmetics.js';
import {
  markInterruptedMatches,
  weeklyLeaderboard,
  sweepExpiredMatches,
} from './persistence/matches.js';
import { deleteAccount, ensureAccount, regenerateFriendCode } from './persistence/accounts.js';
import {
  purchaseWithEcho,
  grantPremium,
  balanceOf,
  ownedCosmetics,
} from './persistence/economy.js';
import { persistMatchEnd } from './match-persist.js';
import { sweepExpiredCrashes } from './persistence/crashes.js';
import { loadBans } from './persistence/moderation.js';
import { Matchmaker } from './matchmaker.js';
import type { RoomEndReport } from './room.js';
import { BanRegistry } from './anticheat/ban.js';
import { handleConnection } from './netcode/transport.js';
import { handleCrashIngest } from './crash/ingest.js';
import { handleAdmin } from './admin/panel.js';
import { handleReplayDownload, handleReplayViewer } from './replay/export.js';
import { handleHealthz, handleReadyz, readiness } from './observability/health.js';
import {
  registry,
  activePlayers,
  activeRooms,
  tickDuration,
  tickPanics,
  clipsDetected,
  currencyOut,
} from './observability/metrics.js';
import { log, logErr } from './observability/logging.js';
import { installShutdown } from './lifecycle/shutdown.js';
import { admitConnection, clientIp } from './lifecycle/ratelimit-tier.js';
import { startSpan } from './observability/tracing.js';
import { TICK_MS } from '../../shared/src/constants.js';
import { VERSION_STRING } from '../../shared/src/version.js';

const PORT = Number(process.env.AEON_PORT ?? 8787);
// In production only the local Caddy proxy should reach the server, so
// /admin and /metrics stay behind its localhost-only rules even when no
// host firewall is active (deploy.sh skips ufw when it is inactive).
// Set AEON_HOST=0.0.0.0 to listen on all interfaces on purpose.
const HOST =
  process.env.AEON_HOST ?? (process.env.NODE_ENV === 'production' ? '127.0.0.1' : undefined);

const db = openDb();
seedCosmetics(db);
const interrupted = markInterruptedMatches(db);
if (interrupted > 0) log.warn({ interrupted }, 'boot.recovered.interrupted.matches');
readiness.dbOpen = true;

const bans = new BanRegistry();
bans.load(loadBans(db));

const guestTokensByPlayer = new Map<number, string>();

const matchmaker = new Matchmaker({
  onClip: (roomId, clip) => {
    clipsDetected.inc({ kind: clip.kind });
    log.info({ roomId, kind: clip.kind, player: clip.player }, 'clip.detected');
  },
  onKill: (roomId, killer, victim, victimTier) => {
    log.debug({ roomId, killer, victim, victimTier }, 'kill');
  },
  onTickPanic: (roomId, error) => {
    tickPanics.inc();
    log.error(
      { roomId, error: error instanceof Error ? error.message : String(error) },
      'tick.panic',
    );
  },
  onTickDuration: (ms) => tickDuration.observe(ms / 1000),
  onEnd: (roomId, report) => {
    onMatchEnd(roomId, report);
  },
});

function onMatchEnd(roomId: number, report: RoomEndReport): void {
  const span = startSpan('match.end', { roomId });
  try {
    const room = matchmaker.roomById(roomId);
    const tokenOf = (playerId: number): string | null => {
      const member = room?.members.get(playerId as never);
      if (member && !member.isBot) return member.guestToken;
      return guestTokensByPlayer.get(playerId) ?? null;
    };
    const result = persistMatchEnd(db, report, tokenOf, Date.now() - report.durationMs);
    log.info(
      { roomId, matchId: report.matchId, ...result, durationMs: report.durationMs },
      'match.persisted',
    );
  } finally {
    span.end();
  }
}

// --- HTTP routes ---
// A synchronous throw inside a route (for example a SQLite constraint error)
// would reach process 'uncaughtException', which exits the whole game
// server. Catch it here and answer 500 so one bad request cannot stop every
// running match.
const httpServer = createServer((req, res) => {
  try {
    routeHttp(req, res);
  } catch (error) {
    log.error(
      {
        path: req.url?.split('?')[0],
        error: error instanceof Error ? error.message : String(error),
      },
      'http.route.error',
    );
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});

function routeHttp(req: IncomingMessage, res: ServerResponse): void {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const path = url.pathname;

  if (path === '/healthz') return handleHealthz(res);
  if (path === '/readyz') return handleReadyz(res);
  if (path === '/metrics') {
    registry
      .metrics()
      .then((body) => {
        res.writeHead(200, { 'content-type': registry.contentType });
        res.end(body);
      })
      .catch(logErr('metrics'));
    return;
  }
  if (path === '/api/crash' && req.method === 'POST') return handleCrashIngest(db, req, res);
  if (path === '/api/region') {
    // CF-IPCountry is set by Cloudflare when proxied; no GeoIP service.
    const country = (req.headers['cf-ipcountry'] as string | undefined) ?? null;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ country }));
    return;
  }
  if (path === '/api/me' && req.method === 'DELETE') {
    const token = (req.headers['x-aeon-token'] as string | undefined) ?? '';
    if (!/^[0-9a-f]{32}$/.test(token)) {
      res.writeHead(400);
      res.end();
      return;
    }
    const deleted = deleteAccount(db, token);
    log.info({ deleted }, 'account.delete.requested');
    res.writeHead(deleted ? 204 : 404);
    res.end();
    return;
  }
  if (path === '/api/friend-code') {
    const token = (req.headers['x-aeon-token'] as string | undefined) ?? '';
    if (!/^[0-9a-f]{32}$/.test(token)) {
      res.writeHead(400);
      res.end();
      return;
    }
    const code =
      req.method === 'POST' && url.searchParams.get('regenerate') === '1'
        ? regenerateFriendCode(db, token)
        : ensureAccount(db, token, null).friendCode;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ code }));
    return;
  }
  if (path === '/api/leaderboard') {
    const weekStart = new Date(Date.now() - ((new Date().getUTCDay() + 6) % 7) * 86_400_000);
    weekStart.setUTCHours(0, 0, 0, 0);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(weeklyLeaderboard(db, weekStart.toISOString())));
    return;
  }
  if (path === '/api/shop') {
    const token = (req.headers['x-aeon-token'] as string | undefined) ?? '';
    const owned = /^[0-9a-f]{32}$/.test(token) ? ownedCosmetics(db, token) : [];
    const balance = /^[0-9a-f]{32}$/.test(token) ? balanceOf(db, token) : 0;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ catalog: allCosmetics(db), owned, balance }));
    return;
  }
  if (path === '/api/shop/buy' && req.method === 'POST') {
    const token = (req.headers['x-aeon-token'] as string | undefined) ?? '';
    const cosmeticId = Number(url.searchParams.get('id'));
    if (!/^[0-9a-f]{32}$/.test(token) || !Number.isInteger(cosmeticId)) {
      res.writeHead(400);
      res.end();
      return;
    }
    const result = purchaseWithEcho(db, token, cosmeticId);
    if (result.ok) currencyOut.inc(0); // amount tracked in ledger; gauge below
    res.writeHead(result.ok ? 200 : 409, { 'content-type': 'application/json' });
    res.end(JSON.stringify(result));
    return;
  }
  if (path === '/api/shop/premium-grant' && req.method === 'POST') {
    // Called after the Stripe-stub confirms (MVP: simulated success only).
    const token = (req.headers['x-aeon-token'] as string | undefined) ?? '';
    const cosmeticId = Number(url.searchParams.get('id'));
    if (!/^[0-9a-f]{32}$/.test(token) || !Number.isInteger(cosmeticId)) {
      res.writeHead(400);
      res.end();
      return;
    }
    const granted = grantPremium(db, token, cosmeticId);
    res.writeHead(granted ? 200 : 409);
    res.end();
    return;
  }
  if (path.startsWith('/api/replay/')) {
    return handleReplayDownload(db, path.slice('/api/replay/'.length), res);
  }
  if (path.startsWith('/replay/')) {
    return handleReplayViewer(db, path.slice('/replay/'.length), res);
  }
  if (path === '/.well-known/security.txt') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end(
      'Contact: mailto:security@aeon-io.example\nExpires: 2027-12-31T00:00:00Z\nPreferred-Languages: en\n',
    );
    return;
  }
  if (path.startsWith('/admin')) {
    return handleAdmin(db, matchmaker, bans, req, res, url);
  }
  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('not found');
}

// --- WebSocket ---
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
httpServer.on('upgrade', (req, socket, head) => {
  const ip = clientIp(req);
  if (!admitConnection(ip)) {
    socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    handleConnection(ws, req.url, {
      db,
      matchmaker,
      bans,
      isSpectator: (u) => (u ?? '').includes('spectate=1'),
      friendCodeFrom: (u) => {
        const m = /[?&]code=([A-Za-z0-9]{4,8})/.exec(u ?? '');
        return m ? (m[1] as string) : null;
      },
    });
  });
});

// --- Game loop: one monotonic driver for all rooms ---
let lastLoopAt = performance.now();
setInterval(() => {
  const now = performance.now();
  const delta = now - lastLoopAt;
  lastLoopAt = now;
  // Remember guest tokens before rooms archive (match persistence needs them).
  for (const room of matchmaker.allRooms()) {
    for (const m of room.members.values()) {
      if (!m.isBot) guestTokensByPlayer.set(m.playerId, m.guestToken);
    }
  }
  matchmaker.advanceAll(delta, Date.now());
  activeRooms.set(matchmaker.activeRooms);
  activePlayers.set(matchmaker.activePlayers);
  if (guestTokensByPlayer.size > 20_000) guestTokensByPlayer.clear();
}, TICK_MS / 2);

// --- Daily retention sweep (privacy windows) ---
setInterval(
  () => {
    const swept = sweepExpiredMatches(db, Date.now());
    const crashesSwept = sweepExpiredCrashes(db, Date.now());
    if (swept + crashesSwept > 0) log.info({ swept, crashesSwept }, 'retention.sweep');
  },
  6 * 60 * 60 * 1000,
).unref();

httpServer.listen(PORT, HOST, () => {
  readiness.wsListening = true;
  log.info({ port: PORT, version: VERSION_STRING }, 'server.listening');
});

installShutdown(httpServer, wss, matchmaker);

export { matchmaker, db, bans };
