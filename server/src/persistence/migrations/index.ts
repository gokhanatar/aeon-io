// ÆON v5 — Numbered SQL migrations (I33). Append-only; never edit an
// applied migration. Retention windows per docs/privacy.md.

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'accounts',
    sql: `
      CREATE TABLE accounts (
        guest_token TEXT PRIMARY KEY,
        display_name TEXT,
        created_at TEXT NOT NULL,
        under_age INTEGER NOT NULL DEFAULT 0,
        region TEXT,
        friend_code TEXT UNIQUE,
        echo_balance INTEGER NOT NULL DEFAULT 0 CHECK (echo_balance >= 0),
        deleted_at TEXT
      );
      CREATE INDEX idx_accounts_friend_code ON accounts (friend_code);
    `,
  },
  {
    version: 2,
    name: 'cosmetics',
    sql: `
      CREATE TABLE cosmetics (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        tier TEXT NOT NULL CHECK (tier IN ('free','earned','premium')),
        concept TEXT NOT NULL,
        unlock_condition TEXT,
        echo_cost INTEGER,
        price_usd_cents INTEGER
      );
      CREATE TABLE account_cosmetics (
        guest_token TEXT NOT NULL REFERENCES accounts(guest_token) ON DELETE CASCADE,
        cosmetic_id INTEGER NOT NULL REFERENCES cosmetics(id),
        acquired_at TEXT NOT NULL,
        acquired_via TEXT NOT NULL CHECK (acquired_via IN ('milestone','echo','purchase','default')),
        PRIMARY KEY (guest_token, cosmetic_id)
      );
    `,
  },
  {
    version: 3,
    name: 'economy',
    sql: `
      CREATE TABLE echo_ledger (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guest_token TEXT NOT NULL REFERENCES accounts(guest_token) ON DELETE CASCADE,
        amount INTEGER NOT NULL,
        reason TEXT NOT NULL CHECK (reason IN ('kill','survive','top3','quest','purchase')),
        detail TEXT NOT NULL,
        match_id TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_ledger_token ON echo_ledger (guest_token);
      CREATE TABLE quest_progress (
        guest_token TEXT NOT NULL REFERENCES accounts(guest_token) ON DELETE CASCADE,
        utc_day INTEGER NOT NULL,
        quest_id TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        claimed INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (guest_token, utc_day, quest_id)
      );
    `,
  },
  {
    version: 4,
    name: 'matches',
    sql: `
      CREATE TABLE matches (
        match_id TEXT PRIMARY KEY,
        started_at TEXT NOT NULL,
        duration_ms INTEGER,
        status TEXT NOT NULL CHECK (status IN ('active','completed','interrupted')),
        winner_token TEXT,
        replay_blob BLOB,
        is_top100 INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_matches_created ON matches (created_at);
      CREATE TABLE match_participants (
        match_id TEXT NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
        guest_token TEXT NOT NULL,
        placement INTEGER,
        kills INTEGER NOT NULL DEFAULT 0,
        echo_earned INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (match_id, guest_token)
      );
    `,
  },
  {
    version: 5,
    name: 'moderation',
    sql: `
      CREATE TABLE reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        reporter_token TEXT NOT NULL,
        reported_token TEXT NOT NULL,
        match_id TEXT,
        reason_code INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        reviewed INTEGER NOT NULL DEFAULT 0,
        review_outcome TEXT
      );
      CREATE INDEX idx_reports_reported ON reports (reported_token);
      CREATE TABLE bans (
        guest_token TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('shadow','hard')),
        reason TEXT NOT NULL,
        evidence_json TEXT NOT NULL,
        issued_at TEXT NOT NULL
      );
      CREATE TABLE admin_audit (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        target TEXT,
        detail TEXT,
        created_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 6,
    name: 'crashes',
    sql: `
      CREATE TABLE crashes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        message TEXT NOT NULL,
        stack TEXT,
        build_hash TEXT,
        protocol_version INTEGER,
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_crashes_created ON crashes (created_at);
    `,
  },
];
