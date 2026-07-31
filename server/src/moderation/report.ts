// ÆON v5 — In-match report flow: CLIENT_REPORT (0x16) → structured log +
// admin queue row. Reports never trigger automatic punishment — a human
// reviews with the ±15s replay window (ANTI-TOXICITY stack).

import type { Db } from '../persistence/db.js';
import { fileReport } from '../persistence/moderation.js';
import { log } from '../observability/logging.js';

const REASON_CODES: Record<number, string> = {
  1: 'cheating-suspected',
  2: 'inappropriate-name',
  3: 'harassment-emotes',
  4: 'other',
};

/** Handles a validated report message. Rate limiting happens at the
 *  connection layer; here we persist + log. */
export function handleReport(
  db: Db,
  reporterToken: string,
  reportedToken: string,
  matchId: string | null,
  reasonCode: number,
): void {
  const reason = REASON_CODES[reasonCode] ?? 'unknown';
  fileReport(db, reporterToken, reportedToken, matchId, reasonCode);
  log.info(
    { reporter: reporterToken, reported: reportedToken, matchId, reason },
    'moderation.report.filed',
  );
}
