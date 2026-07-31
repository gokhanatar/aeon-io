// ÆON v5 — Persistence: migrations, accounts, economy ledger, cosmetics,
// DELETE /me cascade (I31-I34, DoD #132, #133, #168).
import { describe, it, expect, beforeEach } from 'vitest';
import type { Db } from '../src/persistence/db.js';
import { openMemoryDb } from '../src/persistence/db.js';
import { ensureAccount, deleteAccount, tokenForFriendCode, regenerateFriendCode } from '../src/persistence/accounts.js';
import { seedCosmetics, allCosmetics, COSMETIC_CATALOG } from '../src/persistence/cosmetics.js';
import { applyGrants, purchaseWithEcho, balanceOf, ownedCosmetics, grantPremium } from '../src/persistence/economy.js';
import { beginMatch, completeMatch, markInterruptedMatches, replayBlobFor, sweepExpiredMatches } from '../src/persistence/matches.js';
import { fileReport, reportQueue, persistBan, loadBans } from '../src/persistence/moderation.js';
import { storeCrash, crashCounts } from '../src/persistence/crashes.js';

const TOKEN = 'a'.repeat(32);
let db: Db;

beforeEach(() => {
  db = openMemoryDb();
  seedCosmetics(db);
});

describe('migrations + catalog', () => {
  it('applies all 6 migrations and seeds exactly 30 cosmetics', () => {
    const rows = allCosmetics(db);
    expect(rows).toHaveLength(30);
    expect(rows[0]?.name).toBe('Default');
    expect(rows[29]?.name).toBe('ÆON');
    expect(rows.filter((r) => r.tier === 'free')).toHaveLength(10);
    expect(rows.filter((r) => r.tier === 'earned')).toHaveLength(10);
    expect(rows.filter((r) => r.tier === 'premium')).toHaveLength(10);
    // Earned costs sum to the 2350 sink (economy-proof.md).
    const sink = COSMETIC_CATALOG.filter((c) => c.tier === 'earned').reduce(
      (s, c) => s + (c.echoCost ?? 0),
      0,
    );
    expect(sink).toBe(2350);
  });
});

describe('accounts', () => {
  it('creates an account with a unique friend code and the Default cosmetic', () => {
    const account = ensureAccount(db, TOKEN, 'DE');
    expect(account.friendCode).toHaveLength(6);
    expect(ownedCosmetics(db, TOKEN)).toContain(1);
    expect(tokenForFriendCode(db, account.friendCode)).toBe(TOKEN);
    // Idempotent.
    expect(ensureAccount(db, TOKEN, 'DE').friendCode).toBe(account.friendCode);
  });

  it('regenerates friend codes on demand', () => {
    const account = ensureAccount(db, TOKEN, null);
    const next = regenerateFriendCode(db, TOKEN);
    expect(next).not.toBe(account.friendCode);
    expect(tokenForFriendCode(db, account.friendCode)).toBeNull();
    expect(tokenForFriendCode(db, next)).toBe(TOKEN);
  });
});

describe('economy ledger (I19-I21)', () => {
  it('applies grants atomically and purchases burn ECHO', () => {
    ensureAccount(db, TOKEN, null);
    applyGrants(
      db,
      [{ player: 1 as never, amount: 150, reason: 'quest', detail: 'test', guestToken: TOKEN }],
      'm'.repeat(32),
    );
    expect(balanceOf(db, TOKEN)).toBe(150);
    const buy = purchaseWithEcho(db, TOKEN, 11); // Frost — 100 ECHO
    expect(buy.ok).toBe(true);
    expect(balanceOf(db, TOKEN)).toBe(50);
    expect(ownedCosmetics(db, TOKEN)).toContain(11);
    // Re-buy rejected; insufficient rejected; premium not ECHO-purchasable.
    expect(purchaseWithEcho(db, TOKEN, 11)).toEqual({ ok: false, error: 'already-owned' });
    expect(purchaseWithEcho(db, TOKEN, 20)).toEqual({ ok: false, error: 'insufficient' });
    expect(purchaseWithEcho(db, TOKEN, 21)).toEqual({ ok: false, error: 'not-purchasable' });
  });

  it('premium grant works only for premium-tier items', () => {
    ensureAccount(db, TOKEN, null);
    expect(grantPremium(db, TOKEN, 21)).toBe(true);
    expect(grantPremium(db, TOKEN, 11)).toBe(false);
    expect(ownedCosmetics(db, TOKEN)).toContain(21);
  });
});

describe('matches + crash recovery', () => {
  it('records a match with its replay blob and recovers interrupted ones', () => {
    const matchId = 'f'.repeat(32);
    beginMatch(db, matchId, Date.now());
    expect(markInterruptedMatches(db)).toBe(1); // simulated crash at boot
    const matchId2 = 'e'.repeat(32);
    beginMatch(db, matchId2, Date.now());
    completeMatch(db, matchId2, 360000, TOKEN, Buffer.from('blob'), [
      { guestToken: TOKEN, placement: 1, kills: 3, echoEarned: 9 },
    ]);
    expect(replayBlobFor(db, matchId2)?.toString()).toBe('blob');
    expect(markInterruptedMatches(db)).toBe(0);
  });

  it('retention sweep removes expired matches', () => {
    const matchId = 'd'.repeat(32);
    beginMatch(db, matchId, Date.now());
    completeMatch(db, matchId, 1000, null, Buffer.from('x'), []);
    // 8 days in the future → the 7-day default window has passed.
    expect(sweepExpiredMatches(db, Date.now() + 8 * 86_400_000)).toBe(1);
    expect(replayBlobFor(db, matchId)).toBeNull();
  });
});

describe('DELETE /me (DoD #168)', () => {
  it('deletes the account and cascades cosmetics/ledger, anonymizes matches', () => {
    ensureAccount(db, TOKEN, 'FR');
    applyGrants(
      db,
      [{ player: 1 as never, amount: 100, reason: 'quest', detail: 't', guestToken: TOKEN }],
      null as never,
    );
    const matchId = 'c'.repeat(32);
    beginMatch(db, matchId, Date.now());
    completeMatch(db, matchId, 1000, TOKEN, Buffer.from('x'), [
      { guestToken: TOKEN, placement: 1, kills: 0, echoEarned: 0 },
    ]);

    expect(deleteAccount(db, TOKEN)).toBe(true);
    expect(balanceOf(db, TOKEN)).toBe(0);
    expect(ownedCosmetics(db, TOKEN)).toHaveLength(0);
    const winner = (db.prepare('SELECT winner_token FROM matches WHERE match_id = ?').get(matchId) as { winner_token: string }).winner_token;
    expect(winner).toBe('[deleted]');
    expect(deleteAccount(db, TOKEN)).toBe(false); // already gone
  });
});

describe('moderation + crashes', () => {
  it('files reports into a density-sorted queue and persists bans', () => {
    fileReport(db, 'r1'.padEnd(32, '0'), 'bad'.padEnd(32, '0'), null, 1);
    fileReport(db, 'r2'.padEnd(32, '0'), 'bad'.padEnd(32, '0'), null, 3);
    fileReport(db, 'r3'.padEnd(32, '0'), 'other'.padEnd(32, '0'), null, 2);
    const queue = reportQueue(db);
    expect(queue).toHaveLength(3);
    expect(queue[0]?.reportedToken).toBe('bad'.padEnd(32, '0')); // highest density first

    persistBan(db, { guestToken: TOKEN, kind: 'shadow', reason: 'test', evidence: [], issuedAtUtc: Date.now() });
    expect(loadBans(db)).toHaveLength(1);
    expect(loadBans(db)[0]?.kind).toBe('shadow');
  });

  it('stores crash reports with bounded field sizes', () => {
    storeCrash(db, {
      kind: 'error',
      message: 'x'.repeat(10_000),
      stack: 'y'.repeat(10_000),
      buildHash: 'abc12345',
      protocolVersion: 5,
    });
    const counts = crashCounts(db, new Date(Date.now() - 1000).toISOString());
    expect(counts[0]).toEqual({ kind: 'error', count: 1 });
    const row = db.prepare('SELECT message, stack FROM crashes').get() as {
      message: string;
      stack: string;
    };
    expect(row.message.length).toBeLessThanOrEqual(500);
    expect(row.stack.length).toBeLessThanOrEqual(2000);
  });
});
