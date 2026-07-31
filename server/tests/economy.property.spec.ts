// ÆON v5 — fast-check economy properties (DoD #39): grants are always
// non-negative, per-player per-match income is ≤ 12 + quest cap, and
// match totals never exceed the 305 ceiling for any legal outcome set.
import { describe, it } from 'vitest';
import fc from 'fast-check';
import { computeMatchGrants, capQuestGrant } from '../src/systems/economy.js';
import type { MatchOutcome } from '../src/systems/economy.js';
import { PlayerId } from '../../shared/src/types.js';
import { ECHO_MAX_PER_MATCH_TOTAL, QUEST_DAILY_ECHO_CAP } from '../../shared/src/constants.js';

/** Legal outcome set generator: Σ kills ≤ N-1, unique placements. */
const arbOutcomes = fc
  .integer({ min: 1, max: 50 })
  .chain((n) =>
    fc
      .array(fc.integer({ min: 0, max: 4 }), { minLength: n, maxLength: n })
      .map((rawKills) => {
        let budget = n - 1;
        const outcomes: MatchOutcome[] = rawKills.map((k, i) => {
          const kills = Math.min(k, budget);
          budget -= kills;
          return { player: PlayerId(i + 1), kills, survived: i === 0, placement: i + 1 };
        });
        return outcomes;
      }),
  );

describe('economy properties (property)', () => {
  it('I18: match total never exceeds 305 for any legal outcome set', () => {
    fc.assert(
      fc.property(arbOutcomes, (outcomes) => {
        const grants = computeMatchGrants(outcomes);
        const total = grants.reduce((s, g) => s + g.amount, 0);
        return total <= ECHO_MAX_PER_MATCH_TOTAL;
      }),
      { numRuns: 1000 },
    );
  });

  it('I21: every grant is strictly positive with a recorded reason (I19)', () => {
    fc.assert(
      fc.property(arbOutcomes, (outcomes) => {
        const grants = computeMatchGrants(outcomes);
        return grants.every(
          (g) => g.amount > 0 && ['kill', 'survive', 'top3'].includes(g.reason) && g.detail.length > 0,
        );
      }),
      { numRuns: 1000 },
    );
  });

  it('per-player match income is bounded by 12 (4 kills + survive + 1st)', () => {
    fc.assert(
      fc.property(arbOutcomes, (outcomes) => {
        const grants = computeMatchGrants(outcomes);
        const perPlayer = new Map<number, number>();
        for (const g of grants) perPlayer.set(g.player, (perPlayer.get(g.player) ?? 0) + g.amount);
        // Max: kills ≤ 4 in generator → 4 + 5 + 3 = 12 (spec's own example).
        return [...perPlayer.values()].every((v) => v <= 12);
      }),
      { numRuns: 1000 },
    );
  });

  it('quest cap: granted quest ECHO can never push a day past 200', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 400 }),
        fc.integer({ min: 0, max: 400 }),
        (already, requested) => {
          const grantable = capQuestGrant(Math.min(already, QUEST_DAILY_ECHO_CAP), requested);
          return Math.min(already, QUEST_DAILY_ECHO_CAP) + grantable <= QUEST_DAILY_ECHO_CAP;
        },
      ),
      { numRuns: 1000 },
    );
  });
});
