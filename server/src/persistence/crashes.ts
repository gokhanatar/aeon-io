// ÆON v5 — Client crash report storage. Reports arrive pre-anonymized at
// ingest (crash/ingest.ts): no IPs, no UAs, stacks path-stripped (I39/I40).

import type { Db } from './db.js';
import { LOG_RETENTION_DAYS } from '../../../shared/src/constants.js';

export interface CrashReport {
  kind: string;
  message: string;
  stack: string | null;
  buildHash: string | null;
  protocolVersion: number | null;
}

export function storeCrash(db: Db, report: CrashReport): void {
  db.prepare(
    'INSERT INTO crashes (kind, message, stack, build_hash, protocol_version, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(
    report.kind,
    report.message.slice(0, 500),
    report.stack ? report.stack.slice(0, 2000) : null,
    report.buildHash,
    report.protocolVersion,
    new Date().toISOString(),
  );
}

export function crashCounts(db: Db, sinceIso: string): { kind: string; count: number }[] {
  return db
    .prepare(
      'SELECT kind, COUNT(*) AS count FROM crashes WHERE created_at >= ? GROUP BY kind ORDER BY count DESC',
    )
    .all(sinceIso) as { kind: string; count: number }[];
}

/** Retention sweep aligned with the 30-day log window. */
export function sweepExpiredCrashes(db: Db, nowUtcMs: number): number {
  const cutoff = new Date(nowUtcMs - LOG_RETENTION_DAYS * 86_400_000).toISOString();
  return db.prepare('DELETE FROM crashes WHERE created_at < ?').run(cutoff).changes;
}
