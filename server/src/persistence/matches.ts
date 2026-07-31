// ÆON v5 — Match records + replay blobs (LAW 12). Retention: 7 days
// default, 90 days for top-100 matches (docs/privacy.md); crash-recovery
// marks stale 'active' matches as interrupted at boot.

import type { Db } from './db.js';
import {
  MATCH_RETENTION_DAYS_DEFAULT,
  MATCH_RETENTION_DAYS_TOP100,
} from '../../../shared/src/constants.js';

export function beginMatch(db: Db, matchId: string, startedAtUtc: number): void {
  db.prepare(
    "INSERT INTO matches (match_id, started_at, status, created_at) VALUES (?, ?, 'active', ?)",
  ).run(matchId, new Date(startedAtUtc).toISOString(), new Date().toISOString());
}

export interface ParticipantRecord {
  guestToken: string;
  placement: number;
  kills: number;
  echoEarned: number;
}

export function completeMatch(
  db: Db,
  matchId: string,
  durationMs: number,
  winnerToken: string | null,
  replayBlob: Buffer,
  participants: readonly ParticipantRecord[],
): void {
  const run = db.transaction(() => {
    db.prepare(
      "UPDATE matches SET status = 'completed', duration_ms = ?, winner_token = ?, replay_blob = ? WHERE match_id = ?",
    ).run(durationMs, winnerToken, replayBlob, matchId);
    const insert = db.prepare(
      'INSERT OR REPLACE INTO match_participants (match_id, guest_token, placement, kills, echo_earned) VALUES (?, ?, ?, ?, ?)',
    );
    for (const p of participants) {
      insert.run(matchId, p.guestToken, p.placement, p.kills, p.echoEarned);
    }
  });
  run();
}

/** Boot-time crash recovery: unfinished matches → interrupted (CRASH
 *  RESILIENCE; players are refund-flagged via the ledger reason). */
export function markInterruptedMatches(db: Db): number {
  const res = db
    .prepare("UPDATE matches SET status = 'interrupted' WHERE status = 'active'")
    .run();
  return res.changes;
}

export function replayBlobFor(db: Db, matchId: string): Buffer | null {
  const row = db
    .prepare('SELECT replay_blob FROM matches WHERE match_id = ?')
    .get(matchId) as { replay_blob: Buffer | null } | undefined;
  return row?.replay_blob ?? null;
}

export function markTop100(db: Db, matchId: string): void {
  db.prepare('UPDATE matches SET is_top100 = 1 WHERE match_id = ?').run(matchId);
}

/** Retention sweep — call daily. Deletes expired matches (and their
 *  participants via cascade). */
export function sweepExpiredMatches(db: Db, nowUtcMs: number): number {
  const defaultCutoff = new Date(
    nowUtcMs - MATCH_RETENTION_DAYS_DEFAULT * 86_400_000,
  ).toISOString();
  const top100Cutoff = new Date(
    nowUtcMs - MATCH_RETENTION_DAYS_TOP100 * 86_400_000,
  ).toISOString();
  const res = db
    .prepare(
      'DELETE FROM matches WHERE (is_top100 = 0 AND created_at < ?) OR (is_top100 = 1 AND created_at < ?)',
    )
    .run(defaultCutoff, top100Cutoff);
  return res.changes;
}

export interface LeaderboardEntry {
  guestToken: string;
  displayName: string | null;
  wins: number;
  totalKills: number;
}

/** Weekly global leaderboard (UTC-bucketed — GLOBAL TIME HANDLING). */
export function weeklyLeaderboard(db: Db, weekStartIso: string, limit = 100): LeaderboardEntry[] {
  return (
    db
      .prepare(
        `SELECT mp.guest_token AS guestToken, a.display_name AS displayName,
                SUM(CASE WHEN mp.placement = 1 THEN 1 ELSE 0 END) AS wins,
                SUM(mp.kills) AS totalKills
         FROM match_participants mp
         JOIN matches m ON m.match_id = mp.match_id
         LEFT JOIN accounts a ON a.guest_token = mp.guest_token
         WHERE m.created_at >= ? AND mp.guest_token != '[deleted]'
         GROUP BY mp.guest_token
         ORDER BY wins DESC, totalKills DESC
         LIMIT ?`,
      )
      .all(weekStartIso, limit) as LeaderboardEntry[]
  );
}
