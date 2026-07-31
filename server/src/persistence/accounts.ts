// ÆON v5 — Account persistence: guest-token accounts, friend codes,
// DELETE /me cascade (LAW 18: deletion everywhere within 24h — here it is
// immediate). All statements prepared (I31/I32).

import type { Db } from './db.js';
import { generateFriendCode } from '../matchmaker.js';

export interface Account {
  guestToken: string;
  displayName: string | null;
  underAge: boolean;
  region: string | null;
  friendCode: string;
  echoBalance: number;
}

export function ensureAccount(db: Db, guestToken: string, region: string | null): Account {
  const found = db
    .prepare('SELECT * FROM accounts WHERE guest_token = ? AND deleted_at IS NULL')
    .get(guestToken) as
    | {
        guest_token: string;
        display_name: string | null;
        under_age: number;
        region: string | null;
        friend_code: string | null;
        echo_balance: number;
      }
    | undefined;
  if (found) {
    return {
      guestToken: found.guest_token,
      displayName: found.display_name,
      underAge: found.under_age === 1,
      region: found.region,
      friendCode: found.friend_code ?? assignFriendCode(db, guestToken),
      echoBalance: found.echo_balance,
    };
  }
  const friendCode = uniqueFriendCode(db);
  db.prepare(
    'INSERT INTO accounts (guest_token, created_at, region, friend_code) VALUES (?, ?, ?, ?)',
  ).run(guestToken, new Date().toISOString(), region, friendCode);
  // Everyone owns the Default cosmetic (id 1) from first spawn.
  db.prepare(
    "INSERT OR IGNORE INTO account_cosmetics (guest_token, cosmetic_id, acquired_at, acquired_via) VALUES (?, 1, ?, 'default')",
  ).run(guestToken, new Date().toISOString());
  return {
    guestToken,
    displayName: null,
    underAge: false,
    region,
    friendCode,
    echoBalance: 0,
  };
}

function uniqueFriendCode(db: Db): string {
  const exists = db.prepare('SELECT 1 FROM accounts WHERE friend_code = ?');
  for (let i = 0; i < 32; i++) {
    const code = generateFriendCode();
    if (!exists.get(code)) return code;
  }
  // 31^6 space — 32 collisions in a row is effectively impossible; final
  // fallback appends entropy to remain unique.
  return `${generateFriendCode().slice(0, 4)}${Date.now().toString(36).slice(-2).toUpperCase()}`;
}

function assignFriendCode(db: Db, guestToken: string): string {
  const code = uniqueFriendCode(db);
  db.prepare('UPDATE accounts SET friend_code = ? WHERE guest_token = ?').run(code, guestToken);
  return code;
}

/** Regenerates a friend code on request (STREAMER & CREATOR FEATURES). */
export function regenerateFriendCode(db: Db, guestToken: string): string {
  return assignFriendCode(db, guestToken);
}

export function setDisplayName(db: Db, guestToken: string, name: string | null): void {
  db.prepare('UPDATE accounts SET display_name = ? WHERE guest_token = ?').run(name, guestToken);
}

export function setUnderAge(db: Db, guestToken: string, underAge: boolean): void {
  db.prepare('UPDATE accounts SET under_age = ? WHERE guest_token = ?').run(
    underAge ? 1 : 0,
    guestToken,
  );
}

export function tokenForFriendCode(db: Db, code: string): string | null {
  const row = db
    .prepare('SELECT guest_token FROM accounts WHERE friend_code = ? AND deleted_at IS NULL')
    .get(code.toUpperCase()) as { guest_token: string } | undefined;
  return row?.guest_token ?? null;
}

/** DELETE /me — removes the account and every linked record (DoD #168).
 *  Cascades cover cosmetics/ledger/quests; reports and match participation
 *  rows are anonymized rather than destroyed (moderation integrity). */
export function deleteAccount(db: Db, guestToken: string): boolean {
  const run = db.transaction(() => {
    const res = db.prepare('DELETE FROM accounts WHERE guest_token = ?').run(guestToken);
    db.prepare("UPDATE match_participants SET guest_token = '[deleted]' WHERE guest_token = ?").run(
      guestToken,
    );
    db.prepare("UPDATE reports SET reporter_token = '[deleted]' WHERE reporter_token = ?").run(
      guestToken,
    );
    db.prepare("UPDATE matches SET winner_token = '[deleted]' WHERE winner_token = ?").run(
      guestToken,
    );
    return res.changes > 0;
  });
  return run();
}
