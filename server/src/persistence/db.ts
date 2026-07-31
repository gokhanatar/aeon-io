// ÆON v5 — better-sqlite3 setup + linear migrations (I33), WAL mode,
// foreign keys enforced (I34). Every statement is prepared (I31, I32).

import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { log } from '../observability/logging.js';
import { MIGRATIONS } from './migrations/index.js';

export type Db = Database.Database;

let db: Db | null = null;

/** Opens (or returns) the singleton database, running pending migrations. */
export function openDb(path = process.env.AEON_DB_PATH ?? './data/aeon.db'): Db {
  if (db) return db;
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- path comes from operator env config, not user input
  mkdirSync(dirname(path), { recursive: true });
  db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db);
  return db;
}

/** For tests: an isolated in-memory database with the full schema. */
export function openMemoryDb(): Db {
  const mem = new Database(':memory:');
  mem.pragma('foreign_keys = ON');
  migrate(mem);
  return mem;
}

function migrate(d: Db): void {
  d.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)',
  );
  const applied = new Set(
    (d.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map(
      (r) => r.version,
    ),
  );
  const record = d.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)');
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    const run = d.transaction(() => {
      d.exec(migration.sql);
      record.run(migration.version, new Date().toISOString());
    });
    run();
    log.info({ version: migration.version, name: migration.name }, 'db.migrated');
  }
}

/** Closes the singleton (graceful shutdown). */
export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
