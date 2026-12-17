// ÆON v5 — Economy persistence: the ECHO ledger (I19/I20: every issuance
// and burn has a recorded reason), balances never negative (I21, enforced
// by both CHECK constraint and guarded UPDATE).

import type { Db } from './db.js';
import type { EchoGrant } from '../systems/economy.js';

/** Applies match grants atomically: ledger rows + balance updates. */
export function applyGrants(
  db: Db,
  grants: readonly (EchoGrant & { guestToken: string })[],
  matchId: string,
): void {
  const insert = db.prepare(
    'INSERT INTO echo_ledger (guest_token, amount, reason, detail, match_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const update = db.prepare(
    'UPDATE accounts SET echo_balance = echo_balance + ? WHERE guest_token = ?',
  );
  const now = new Date().toISOString();
  const run = db.transaction(() => {
    for (const g of grants) {
      insert.run(g.guestToken, g.amount, g.reason, g.detail, matchId, now);
      update.run(g.amount, g.guestToken);
    }
  });
  run();
}

export function balanceOf(db: Db, guestToken: string): number {
  const row = db
    .prepare('SELECT echo_balance FROM accounts WHERE guest_token = ? AND deleted_at IS NULL')
    .get(guestToken) as { echo_balance: number } | undefined;
  return row?.echo_balance ?? 0;
}

export type PurchaseError = 'insufficient' | 'already-owned' | 'not-purchasable' | 'no-account';

/** Buys an EARNED-tier cosmetic with ECHO. Atomic; I20/I21 enforced. */
export function purchaseWithEcho(
  db: Db,
  guestToken: string,
  cosmeticId: number,
): { ok: true; newBalance: number } | { ok: false; error: PurchaseError } {
  const run = db.transaction(
    (): { ok: true; newBalance: number } | { ok: false; error: PurchaseError } => {
      const cosmetic = db
        .prepare("SELECT echo_cost FROM cosmetics WHERE id = ? AND tier = 'earned'")
        .get(cosmeticId) as { echo_cost: number } | undefined;
      if (!cosmetic) return { ok: false, error: 'not-purchasable' };
      const owned = db
        .prepare('SELECT 1 FROM account_cosmetics WHERE guest_token = ? AND cosmetic_id = ?')
        .get(guestToken, cosmeticId);
      if (owned) return { ok: false, error: 'already-owned' };
      const account = db
        .prepare('SELECT echo_balance FROM accounts WHERE guest_token = ? AND deleted_at IS NULL')
        .get(guestToken) as { echo_balance: number } | undefined;
      if (!account) return { ok: false, error: 'no-account' };
      if (account.echo_balance < cosmetic.echo_cost) return { ok: false, error: 'insufficient' };

      const now = new Date().toISOString();
      db.prepare('UPDATE accounts SET echo_balance = echo_balance - ? WHERE guest_token = ?').run(
        cosmetic.echo_cost,
        guestToken,
      );
      db.prepare(
        'INSERT INTO echo_ledger (guest_token, amount, reason, detail, match_id, created_at) VALUES (?, ?, ?, ?, NULL, ?)',
      ).run(guestToken, -cosmetic.echo_cost, 'purchase', `cosmetic=${cosmeticId}`, now);
      db.prepare(
        "INSERT INTO account_cosmetics (guest_token, cosmetic_id, acquired_at, acquired_via) VALUES (?, ?, ?, 'echo')",
      ).run(guestToken, cosmeticId, now);
      return { ok: true, newBalance: account.echo_balance - cosmetic.echo_cost };
    },
  );
  return run();
}

/** Grants a premium cosmetic after a (stub) payment confirmation. */
export function grantPremium(db: Db, guestToken: string, cosmeticId: number): boolean {
  const cosmetic = db
    .prepare("SELECT 1 FROM cosmetics WHERE id = ? AND tier = 'premium'")
    .get(cosmeticId);
  if (!cosmetic) return false;
  // The account must exist (foreign key) and must not be deleted or under
  // age: the premium section is hidden for minors in the client, and the
  // server must enforce the same rule.
  const account = db
    .prepare('SELECT under_age FROM accounts WHERE guest_token = ? AND deleted_at IS NULL')
    .get(guestToken) as { under_age: number } | undefined;
  if (!account || account.under_age === 1) return false;
  db.prepare(
    "INSERT OR IGNORE INTO account_cosmetics (guest_token, cosmetic_id, acquired_at, acquired_via) VALUES (?, ?, ?, 'purchase')",
  ).run(guestToken, cosmeticId, new Date().toISOString());
  return true;
}

/** Grants a milestone (FREE-tier) cosmetic unlock. */
export function grantMilestone(db: Db, guestToken: string, cosmeticId: number): void {
  db.prepare(
    "INSERT OR IGNORE INTO account_cosmetics (guest_token, cosmetic_id, acquired_at, acquired_via) VALUES (?, ?, ?, 'milestone')",
  ).run(guestToken, cosmeticId, new Date().toISOString());
}

export function ownedCosmetics(db: Db, guestToken: string): number[] {
  return (
    db
      .prepare(
        'SELECT cosmetic_id FROM account_cosmetics WHERE guest_token = ? ORDER BY cosmetic_id',
      )
      .all(guestToken) as { cosmetic_id: number }[]
  ).map((r) => r.cosmetic_id);
}

/** Quest progress persistence keyed by (token, utcDay, questId). */
export function questRowsFor(
  db: Db,
  guestToken: string,
  utcDay: number,
): Map<string, { progress: number; claimed: boolean }> {
  const rows = db
    .prepare(
      'SELECT quest_id, progress, claimed FROM quest_progress WHERE guest_token = ? AND utc_day = ?',
    )
    .all(guestToken, utcDay) as { quest_id: string; progress: number; claimed: number }[];
  return new Map(rows.map((r) => [r.quest_id, { progress: r.progress, claimed: r.claimed === 1 }]));
}

export function upsertQuestRow(
  db: Db,
  guestToken: string,
  utcDay: number,
  questId: string,
  progress: number,
  claimed: boolean,
): void {
  db.prepare(
    `INSERT INTO quest_progress (guest_token, utc_day, quest_id, progress, claimed)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (guest_token, utc_day, quest_id) DO UPDATE SET progress = excluded.progress, claimed = excluded.claimed`,
  ).run(guestToken, utcDay, questId, progress, claimed ? 1 : 0);
}

/** ECHO granted today via quests (for the 200/day cap). */
export function questEchoToday(db: Db, guestToken: string, utcDayStartIso: string): number {
  const row = db
    .prepare(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM echo_ledger WHERE guest_token = ? AND reason = 'quest' AND created_at >= ?",
    )
    .get(guestToken, utcDayStartIso) as { total: number };
  return row.total;
}
