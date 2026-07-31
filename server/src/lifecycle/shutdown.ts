// ÆON v5 — Graceful drain on SIGTERM (CRASH RESILIENCE, DoD #144):
// stop accepting, notify rooms, persist match states, close DB cleanly.

import type { Server } from 'node:http';
import type { WebSocketServer } from 'ws';
import type { Matchmaker } from '../matchmaker.js';
import { readiness } from '../observability/health.js';
import { closeDb } from '../persistence/db.js';
import { log } from '../observability/logging.js';

export function installShutdown(
  httpServer: Server,
  wss: WebSocketServer,
  matchmaker: Matchmaker,
): void {
  let shuttingDown = false;

  const drain = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    readiness.draining = true;
    log.info({ signal }, 'shutdown.drain.start');

    // 1. Stop accepting new work.
    httpServer.close();
    // 2. Give rooms a beat to finish their current state, then close sockets.
    matchmaker.drainAll();
    for (const client of wss.clients) {
      client.close(1001, 'server-restarting');
    }
    // 3. Close the DB and exit; systemd restarts us on deploy.
    setTimeout(() => {
      try {
        closeDb();
      } finally {
        log.info('shutdown.complete');
        process.exit(0);
      }
    }, 1500).unref();
  };

  process.on('SIGTERM', () => drain('SIGTERM'));
  process.on('SIGINT', () => drain('SIGINT'));

  // I37/I38 — no silent async failures at the process level.
  process.on('unhandledRejection', (reason) => {
    log.error(
      { reason: reason instanceof Error ? reason.message : String(reason) },
      'unhandled.rejection',
    );
  });
  process.on('uncaughtException', (error) => {
    log.fatal({ error: error.message, stack: error.stack }, 'uncaught.exception');
    // Corrupted state is unrecoverable — exit; systemd restarts in ~3s and
    // boot-time recovery marks interrupted matches (matches.ts).
    process.exit(1);
  });
}
