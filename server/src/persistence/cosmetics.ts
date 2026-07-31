// ÆON v5 — Cosmetic catalog persistence: the 30-item catalog (DoD #218)
// seeded idempotently at boot. Names are the exact v5 catalog names.

import type { Db } from './db.js';

export interface CosmeticRow {
  id: number;
  name: string;
  tier: 'free' | 'earned' | 'premium';
  concept: string;
  unlockCondition: string | null;
  echoCost: number | null;
  priceUsdCents: number | null;
}

/** The exact 30-cosmetic MVP catalog (THE 30 COSMETICS CATALOG). */
export const COSMETIC_CATALOG: readonly CosmeticRow[] = [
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
    concept: 'Outer glow doubled (extra bloom on emissive)',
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
    concept: 'Movement sound is quieter (audio cosmetic)',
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
    concept: 'Pale cyan-white shard with a frosted texture (procedural)',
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

/** Idempotently seeds the catalog (also used by scripts/seed.ts). */
export function seedCosmetics(db: Db): void {
  const insert = db.prepare(
    'INSERT OR REPLACE INTO cosmetics (id, name, tier, concept, unlock_condition, echo_cost, price_usd_cents) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const run = db.transaction(() => {
    for (const c of COSMETIC_CATALOG) {
      insert.run(c.id, c.name, c.tier, c.concept, c.unlockCondition, c.echoCost, c.priceUsdCents);
    }
  });
  run();
}

export function allCosmetics(db: Db): CosmeticRow[] {
  return (
    db.prepare('SELECT * FROM cosmetics ORDER BY id').all() as {
      id: number;
      name: string;
      tier: 'free' | 'earned' | 'premium';
      concept: string;
      unlock_condition: string | null;
      echo_cost: number | null;
      price_usd_cents: number | null;
    }[]
  ).map((r) => ({
    id: r.id,
    name: r.name,
    tier: r.tier,
    concept: r.concept,
    unlockCondition: r.unlock_condition,
    echoCost: r.echo_cost,
    priceUsdCents: r.price_usd_cents,
  }));
}
