// ÆON v5 — Match-end persistence (extracted from the entry point so the
// path is unit-testable; a code path that never runs is a bug waiting).
// Writes the match record, its replay blob, participants, and the ECHO
// ledger rows for every human player (I19/I20).

import type { Db } from './persistence/db.js';
import type { RoomEndReport } from './room.js';
import { beginMatch, completeMatch } from './persistence/matches.js';
import { applyGrants } from './persistence/economy.js';
import { currencyIn } from './observability/metrics.js';
import { log } from './observability/logging.js';

/** Resolves a room player id to its account token; bots return null. */
export type TokenResolver = (playerId: number) => string | null;

export interface PersistResult {
  grantsWritten: number;
  participantsWritten: number;
  echoTotal: number;
}

/** Persists one finished match. Never throws: a persistence failure must not
 *  take down the room loop (ERROR HANDLING DOCTRINE). */
export function persistMatchEnd(
  db: Db,
  report: RoomEndReport,
  tokenOf: TokenResolver,
  startedAtUtc: number,
): PersistResult {
  const empty: PersistResult = { grantsWritten: 0, participantsWritten: 0, echoTotal: 0 };
  try {
    beginMatch(db, report.matchId, startedAtUtc);

    const grantRows = report.grants
      .map((g) => {
        const guestToken = tokenOf(g.player);
        return guestToken === null ? null : { ...g, guestToken };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null);
    applyGrants(db, grantRows, report.matchId);
    for (const g of grantRows) currencyIn.inc({ reason: g.reason }, g.amount);

    const participants = report.outcomes
      .map((o) => {
        const guestToken = tokenOf(o.player);
        if (guestToken === null) return null;
        const echoEarned = report.grants
          .filter((g) => g.player === o.player)
          .reduce((sum, g) => sum + g.amount, 0);
        return { guestToken, placement: o.placement, kills: o.kills, echoEarned };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    completeMatch(
      db,
      report.matchId,
      report.durationMs,
      report.winner !== null ? tokenOf(report.winner) : null,
      report.replayBlob,
      participants,
    );

    return {
      grantsWritten: grantRows.length,
      participantsWritten: participants.length,
      echoTotal: grantRows.reduce((sum, g) => sum + g.amount, 0),
    };
  } catch (error) {
    log.error(
      { matchId: report.matchId, error: error instanceof Error ? error.message : String(error) },
      'match.persist.failed',
    );
    return empty;
  }
}
