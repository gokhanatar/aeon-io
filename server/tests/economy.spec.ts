// ÆON v5 — Economy closure Monte Carlo (LAW 3, DoD #20, #244): 1,000,000
// simulated player-match outcomes; total ECHO grows linearly (≤305/match),
// never exponentially; no negative balances; a perfect-skill player who
// buys everything lands at a bounded balance.
import { describe, it, expect } from 'vitest';
import { computeMatchGrants, capQuestGrant, CurrencyLedger } from '../src/systems/economy.js';
import type { MatchOutcome } from '../src/systems/economy.js';
import { PCG32 } from '../../shared/src/rng.js';
import { PlayerId } from '../../shared/src/types.js';
import { ECHO_MAX_PER_MATCH_TOTAL, QUEST_DAILY_ECHO_CAP } from '../../shared/src/constants.js';

describe('economy Monte Carlo (1M outcomes)', () => {
  it('total ECHO stays ≤ 305 × matches (linear, bounded) with no negative balance', () => {
    const rng = new PCG32(20260730n);
    const balances = new Map<number, number>();
    let totalIssued = 0;
    let matches = 0;
    let outcomesSimulated = 0;

    while (outcomesSimulated < 1_000_000) {
      const n = rng.nextIntRange(2, 50);
      // Σ kills ≤ N-1 (only N-1 players can die at most once each).
      let killsRemaining = n - 1;
      const outcomes: MatchOutcome[] = [];
      const survivorIndex = rng.nextIntRange(0, n - 1);
      for (let i = 0; i < n; i++) {
        const kills = killsRemaining > 0 ? rng.nextIntRange(0, Math.min(4, killsRemaining)) : 0;
        killsRemaining -= kills;
        outcomes.push({
          player: PlayerId(i + 1),
          kills,
          survived: i === survivorIndex,
          placement: i + 1,
        });
      }
      const grants = computeMatchGrants(outcomes);
      const matchTotal = grants.reduce((s, g) => s + g.amount, 0);
      expect(matchTotal).toBeLessThanOrEqual(ECHO_MAX_PER_MATCH_TOTAL);
      for (const g of grants) {
        const bal = (balances.get(g.player) ?? 0) + g.amount;
        expect(bal).toBeGreaterThanOrEqual(0);
        balances.set(g.player, bal);
      }
      totalIssued += matchTotal;
      matches += 1;
      outcomesSimulated += n;
    }

    // Linear bound: total ≤ 305 × match count (never exponential).
    expect(totalIssued).toBeLessThanOrEqual(ECHO_MAX_PER_MATCH_TOTAL * matches);
    // Sanity: issuance actually happened.
    expect(totalIssued).toBeGreaterThan(0);
  }, 120_000);

  it('a perfect-skill player who buys everything reaches a small bounded balance', () => {
    // Optimal day: 12 matches × 12 ECHO (4 kills + survive + 1st) + 200 quest.
    let balance = 0;
    const SINK_TOTAL = 2350; // Σ earned-tier costs (economy-proof.md)
    const COSTS = [100, 100, 150, 150, 200, 200, 250, 300, 400, 500] as const;
    let days = 0;
    let spent = 0;
    let nextItem = 0;
    while (spent < SINK_TOTAL && days < 30) {
      days += 1;
      for (let m = 0; m < 12; m++) {
        const grants = computeMatchGrants([
          { player: PlayerId(1), kills: 4, survived: true, placement: 1 },
        ]);
        balance += grants.reduce((s, g) => s + g.amount, 0);
      }
      balance += capQuestGrant(0, QUEST_DAILY_ECHO_CAP);
      // Buy each item once, in catalog order, whenever affordable.
      while (nextItem < COSTS.length && balance >= (COSTS[nextItem] as number)) {
        balance -= COSTS[nextItem] as number;
        spent += COSTS[nextItem] as number;
        nextItem += 1;
      }
    }
    expect(spent).toBe(SINK_TOTAL);
    // ~7 days per the proof; allow margin but require the intended curve.
    expect(days).toBeGreaterThanOrEqual(6);
    expect(days).toBeLessThanOrEqual(9);
    expect(balance).toBeGreaterThanOrEqual(0);
    expect(balance).toBeLessThan(1000); // bounded residual, not unbounded growth
  });
});

describe('quest cap (200/day)', () => {
  it('caps the daily quest inflow exactly', () => {
    expect(capQuestGrant(0, 50)).toBe(50);
    expect(capQuestGrant(150, 100)).toBe(50);
    expect(capQuestGrant(200, 100)).toBe(0);
    expect(capQuestGrant(199, 100)).toBe(1);
  });
});

describe('currency ledger gauge (I17/I18)', () => {
  it('tracks inflow/outflow and circulation', () => {
    const ledger = new CurrencyLedger();
    ledger.recordIn(305);
    ledger.recordOut(100);
    expect(ledger.totalIn).toBe(305);
    expect(ledger.totalOut).toBe(100);
    expect(ledger.circulating).toBe(205);
  });
});
