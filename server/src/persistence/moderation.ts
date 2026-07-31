// ÆON v5 — Moderation persistence: reports (with replay window pointers),
// bans with JSON evidence, admin audit log (STRIDE R/E).

import type { Db } from './db.js';
import type { BanRecord } from '../anticheat/ban.js';

export function fileReport(
  db: Db,
  reporterToken: string,
  reportedToken: string,
  matchId: string | null,
  reasonCode: number,
): void {
  db.prepare(
    'INSERT INTO reports (reporter_token, reported_token, match_id, reason_code, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(reporterToken, reportedToken, matchId, reasonCode, new Date().toISOString());
}

export interface ReportRow {
  id: number;
  reporterToken: string;
  reportedToken: string;
  matchId: string | null;
  reasonCode: number;
  createdAt: string;
  reviewed: boolean;
}

/** Admin queue sorted by report density per reported account. */
export function reportQueue(db: Db, limit = 100): ReportRow[] {
  return (
    db
      .prepare(
        `SELECT r.id, r.reporter_token AS reporterToken, r.reported_token AS reportedToken,
                r.match_id AS matchId, r.reason_code AS reasonCode, r.created_at AS createdAt,
                r.reviewed
         FROM reports r
         WHERE r.reviewed = 0
         ORDER BY (SELECT COUNT(*) FROM reports r2 WHERE r2.reported_token = r.reported_token) DESC,
                  r.created_at ASC
         LIMIT ?`,
      )
      .all(limit) as (Omit<ReportRow, 'reviewed'> & { reviewed: number })[]
  ).map((r) => ({ ...r, reviewed: r.reviewed === 1 }));
}

export function resolveReport(db: Db, reportId: number, outcome: string): void {
  db.prepare('UPDATE reports SET reviewed = 1, review_outcome = ? WHERE id = ?').run(
    outcome,
    reportId,
  );
}

export function persistBan(db: Db, ban: BanRecord): void {
  db.prepare(
    'INSERT OR REPLACE INTO bans (guest_token, kind, reason, evidence_json, issued_at) VALUES (?, ?, ?, ?, ?)',
  ).run(
    ban.guestToken,
    ban.kind,
    ban.reason,
    JSON.stringify(ban.evidence),
    new Date(ban.issuedAtUtc).toISOString(),
  );
}

export function liftBan(db: Db, guestToken: string): void {
  db.prepare('DELETE FROM bans WHERE guest_token = ?').run(guestToken);
}

export function loadBans(db: Db): BanRecord[] {
  return (
    db.prepare('SELECT * FROM bans').all() as {
      guest_token: string;
      kind: 'shadow' | 'hard';
      reason: string;
      evidence_json: string;
      issued_at: string;
    }[]
  ).map((r) => ({
    guestToken: r.guest_token,
    kind: r.kind,
    reason: r.reason,
    evidence: JSON.parse(r.evidence_json) as BanRecord['evidence'],
    issuedAtUtc: Date.parse(r.issued_at),
  }));
}

/** Every admin action is audit-logged (STRIDE E). */
export function auditAdminAction(
  db: Db,
  action: string,
  target: string | null,
  detail: string,
): void {
  db.prepare(
    'INSERT INTO admin_audit (action, target, detail, created_at) VALUES (?, ?, ?, ?)',
  ).run(action, target, detail, new Date().toISOString());
}
