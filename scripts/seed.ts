// ÆON v5 — Seeds the SQLite database with the 30-item cosmetic catalog
// (COSMETIC CATALOG, MASTER_PROMPT_v5.md §4554, "identical to v2"; ids
// 1-10 FREE, 11-20 EARNED, 21-30 PREMIUM — mirrors shared/src/constants.ts
// COSMETIC_COUNT). Idempotent: INSERT OR REPLACE keyed on id.
//
// better-sqlite3 lives only in server/node_modules under pnpm's strict
// resolution; this script resolves it relative to server/package.json so
// bare `import 'better-sqlite3'` works when invoked from the repo root.

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

interface CosmeticRow {
  readonly id: number;
  readonly name: string;
  readonly tier: 'free' | 'earned' | 'premium';
  readonly concept: string;
  readonly unlockCondition: string | null;
  readonly echoCost: number | null;
  readonly priceUsdCents: number | null;
}

const CATALOG: readonly CosmeticRow[] = [
  {
    id: 1,
    name: 'Default',
    tier: 'free',
    concept: 'The base CYAN shard',
    unlockCondition: 'always',
    echoCost: null,
    priceUsdCents: null,
  },
  {
    id: 2,
    name: 'Drift',
    tier: 'free',
    concept: 'Slow rotating shard, default outline',
    unlockCondition: 'play-1-match',
    echoCost: null,
    priceUsdCents: null,
  },
  {
    id: 3,
    name: 'Spiral',
    tier: 'free',
    concept: 'Particles trail behind in a tight spiral',
    unlockCondition: 'reach-tier-3',
    echoCost: null,
    priceUsdCents: null,
  },
  {
    id: 4,
    name: 'Quartz',
    tier: 'free',
    concept: 'Subtle facet highlights on the shard polygon',
    unlockCondition: 'survive-5-matches',
    echoCost: null,
    priceUsdCents: null,
  },
  {
    id: 5,
    name: 'Bloom',
    tier: 'free',
    concept: 'Outer glow doubled',
    unlockCondition: 'win-1-match',
    echoCost: null,
    priceUsdCents: null,
  },
  {
    id: 6,
    name: 'Trail',
    tier: 'free',
    concept: 'A long fading trail behind the shard',
    unlockCondition: 'land-25-pulses',
    echoCost: null,
    priceUsdCents: null,
  },
  {
    id: 7,
    name: 'Halo',
    tier: 'free',
    concept: 'A thin ring orbits the shard 8px out',
    unlockCondition: 'reach-tier-5',
    echoCost: null,
    priceUsdCents: null,
  },
  {
    id: 8,
    name: 'Whisper',
    tier: 'free',
    concept: 'Movement sound is quieter',
    unlockCondition: 'survive-100-minutes',
    echoCost: null,
    priceUsdCents: null,
  },
  {
    id: 9,
    name: 'Spark',
    tier: 'free',
    concept: 'Small sparkle particles on Mote pickup',
    unlockCondition: 'collect-1000-motes',
    echoCost: null,
    priceUsdCents: null,
  },
  {
    id: 10,
    name: 'Echo',
    tier: 'free',
    concept: 'Brief CYAN afterimage on movement',
    unlockCondition: 'win-10-matches',
    echoCost: null,
    priceUsdCents: null,
  },
  {
    id: 11,
    name: 'Frost',
    tier: 'earned',
    concept: 'Pale cyan-white shard with a frosted texture',
    unlockCondition: null,
    echoCost: 100,
    priceUsdCents: null,
  },
  {
    id: 12,
    name: 'Ember',
    tier: 'earned',
    concept: 'Warm amber shard with internal glow flicker',
    unlockCondition: null,
    echoCost: 100,
    priceUsdCents: null,
  },
  {
    id: 13,
    name: 'Rune',
    tier: 'earned',
    concept: 'Inner geometric pattern slowly rotates in the shard center',
    unlockCondition: null,
    echoCost: 150,
    priceUsdCents: null,
  },
  {
    id: 14,
    name: 'Storm',
    tier: 'earned',
    concept: 'Crackling micro-particles inside the shard outline',
    unlockCondition: null,
    echoCost: 150,
    priceUsdCents: null,
  },
  {
    id: 15,
    name: 'Tide',
    tier: 'earned',
    concept: 'The shard outline gently breathes in/out (2% scale)',
    unlockCondition: null,
    echoCost: 200,
    priceUsdCents: null,
  },
  {
    id: 16,
    name: 'Pulse-Wave-Ring',
    tier: 'earned',
    concept: 'The pulse visual is doubled — only your pulses',
    unlockCondition: null,
    echoCost: 200,
    priceUsdCents: null,
  },
  {
    id: 17,
    name: 'Drift-Trail',
    tier: 'earned',
    concept: 'Trail is longer and softer',
    unlockCondition: null,
    echoCost: 250,
    priceUsdCents: null,
  },
  {
    id: 18,
    name: 'Bloom-Bright',
    tier: 'earned',
    concept: 'Pulse fires with a brief extra bloom',
    unlockCondition: null,
    echoCost: 300,
    priceUsdCents: null,
  },
  {
    id: 19,
    name: 'Constellation',
    tier: 'earned',
    concept: '3 small satellite dots orbit your shard',
    unlockCondition: null,
    echoCost: 400,
    priceUsdCents: null,
  },
  {
    id: 20,
    name: 'Phoenix',
    tier: 'earned',
    concept: 'Death animation includes a 1-second ember-shower',
    unlockCondition: null,
    echoCost: 500,
    priceUsdCents: null,
  },
  {
    id: 21,
    name: 'Prism',
    tier: 'premium',
    concept: 'Shard refracts inner light into a faint rainbow',
    unlockCondition: null,
    echoCost: null,
    priceUsdCents: 99,
  },
  {
    id: 22,
    name: 'Eclipse',
    tier: 'premium',
    concept: 'Shard is dark with a thin glowing outline',
    unlockCondition: null,
    echoCost: null,
    priceUsdCents: 99,
  },
  {
    id: 23,
    name: 'Aurora',
    tier: 'premium',
    concept: 'VIOLET + CYAN gradient inside the shard',
    unlockCondition: null,
    echoCost: null,
    priceUsdCents: 149,
  },
  {
    id: 24,
    name: 'Filament',
    tier: 'premium',
    concept: 'Trail is a glowing thin filament with subtle wave',
    unlockCondition: null,
    echoCost: null,
    priceUsdCents: 149,
  },
  {
    id: 25,
    name: 'Nebula',
    tier: 'premium',
    concept: 'Shard interior contains soft VIOLET cloud',
    unlockCondition: null,
    echoCost: null,
    priceUsdCents: 199,
  },
  {
    id: 26,
    name: 'Comet',
    tier: 'premium',
    concept: 'Long bright trail with sparkling particles',
    unlockCondition: null,
    echoCost: null,
    priceUsdCents: 199,
  },
  {
    id: 27,
    name: 'Quasar',
    tier: 'premium',
    concept: 'Bright pulsing center, intermittent flares',
    unlockCondition: null,
    echoCost: null,
    priceUsdCents: 299,
  },
  {
    id: 28,
    name: 'Singularity',
    tier: 'premium',
    concept: 'Shard appears to bend light around it (visual only)',
    unlockCondition: null,
    echoCost: null,
    priceUsdCents: 299,
  },
  {
    id: 29,
    name: 'Origin',
    tier: 'premium',
    concept: 'Shard outline appears to draw itself each second',
    unlockCondition: null,
    echoCost: null,
    priceUsdCents: 399,
  },
  {
    id: 30,
    name: 'ÆON',
    tier: 'premium',
    concept: "Founder's edition — first 1,000 owners get a unique badge",
    unlockCondition: null,
    echoCost: null,
    priceUsdCents: 499,
  },
];

/** Resolves `better-sqlite3` via server/package.json's node_modules so this
 *  script works when invoked from the repo root under pnpm's strict
 *  (non-hoisted) node_modules layout. */
async function loadBetterSqlite3(): Promise<typeof import('better-sqlite3')> {
  const here = fileURLToPath(import.meta.url);
  const serverPkg = new URL('../server/package.json', `file://${here}`);
  const req = createRequire(serverPkg);
  const resolved = req.resolve('better-sqlite3');
  const mod = (await import(resolved)) as { default: typeof import('better-sqlite3') };
  return mod.default;
}

async function main(): Promise<void> {
  const dbPath = process.env['AEON_DB_PATH'] ?? './data/aeon.db';
  mkdirSync(dirname(dbPath), { recursive: true });

  const Database = await loadBetterSqlite3();
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS cosmetics (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      tier TEXT CHECK(tier IN ('free','earned','premium')) NOT NULL,
      concept TEXT NOT NULL,
      unlock_condition TEXT,
      echo_cost INTEGER,
      price_usd_cents INTEGER
    )
  `);

  const insert = db.prepare(`
    INSERT OR REPLACE INTO cosmetics
      (id, name, tier, concept, unlock_condition, echo_cost, price_usd_cents)
    VALUES (@id, @name, @tier, @concept, @unlockCondition, @echoCost, @priceUsdCents)
  `);

  const insertAll = db.transaction((rows: readonly CosmeticRow[]) => {
    for (const row of rows) insert.run(row);
  });
  insertAll(CATALOG);

  const count = (db.prepare('SELECT COUNT(*) AS n FROM cosmetics').get() as { n: number }).n;
  db.close();

  process.stdout.write(`SEED: ${count} cosmetics in ${dbPath} (expected ${CATALOG.length})\n`);
  if (count !== CATALOG.length) {
    process.stderr.write('SEED: count mismatch\n');
    process.exit(1);
  }
}

main().catch((e: unknown) => {
  process.stderr.write(`SEED FAILED: ${e instanceof Error ? e.stack : String(e)}\n`);
  process.exit(1);
});
