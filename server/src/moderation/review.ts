// ÆON v5 — Admin review actions: resolve reports, apply/lift bans with
// evidence, all audit-logged (STRIDE R/E). Called only from the passkey-
// protected admin panel.

import type { Db } from '../persistence/db.js';
import { resolveReport, persistBan, liftBan, auditAdminAction } from '../persistence/moderation.js';
import type { BanRegistry, BanKind } from '../anticheat/ban.js';
import type { CheatEvidence } from '../anticheat/validator.js';
import { log } from '../observability/logging.js';

export function reviewReport(
  db: Db,
  reportId: number,
  outcome: 'dismissed' | 'warned' | 'banned',
): void {
  resolveReport(db, reportId, outcome);
  auditAdminAction(db, 'report.review', String(reportId), outcome);
  log.info({ reportId, outcome }, 'admin.report.reviewed');
}

export function applyBan(
  db: Db,
  registry: BanRegistry,
  guestToken: string,
  kind: BanKind,
  reason: string,
  evidence: CheatEvidence[],
): void {
  const record = { guestToken, kind, reason, evidence, issuedAtUtc: Date.now() };
  registry.issue(record);
  persistBan(db, record);
  auditAdminAction(db, 'ban.apply', guestToken, `${kind}: ${reason}`);
  log.warn({ guestToken, kind, reason }, 'admin.ban.applied');
}

export function removeBan(db: Db, registry: BanRegistry, guestToken: string): void {
  registry.lift(guestToken);
  liftBan(db, guestToken);
  auditAdminAction(db, 'ban.lift', guestToken, '');
  log.info({ guestToken }, 'admin.ban.lifted');
}
