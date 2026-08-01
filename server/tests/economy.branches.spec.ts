// ÆON v5 — branch-level economy coverage: each grant condition, each reason
// string, and each cap boundary is pinned so a mutated comparison, operator
// or literal cannot survive undetected.
import { describe, it, expect } from 'vitest';
import { computeMatchGrants, capQuestGrant, CurrencyLedger } from '../src/systems/economy.js';
import type { MatchOutcome } from '../src/systems/economy.js';
import { PlayerId } from '../../shared/src/types.js';
import {
  ECHO_ON_KILL,
  ECHO_ON_SURVIVE_MATCH,
  ECHO_TOP_3_BONUS,
  QUEST_DAILY_ECHO_CAP,
} from '../../shared/src/constants.js';

const p = (n: number): PlayerId => PlayerId(n);

describe('computeMatchGrants — kill branch', () => {
  it('emits no kill grant for zero kills', () => {
    const grants = computeMatchGrants([{ player: p(1), kills: 0, survived: false, placement: 9 }]);
    expect(grants.filter((g) => g.reason === 'kill')).toHaveLength(0);
  });

  it('emits exactly ECHO_ON_KILL per kill with the kill count in the detail', () => {
    const grants = computeMatchGrants([{ player: p(1), kills: 3, survived: false, placement: 9 }]);
    const kill = grants.find((g) => g.reason === 'kill');
    expect(kill?.amount).toBe(ECHO_ON_KILL * 3);
    expect(kill?.detail).toBe('kills=3');
    expect(kill?.player).toBe(p(1));
  });

  it('scales linearly with kill count', () => {
    const one = computeMatchGrants([{ player: p(1), kills: 1, survived: false, placement: 9 }]);
    const four = computeMatchGrants([{ player: p(1), kills: 4, survived: false, placement: 9 }]);
    expect((four[0]?.amount ?? 0) / (one[0]?.amount ?? 1)).toBe(4);
  });
});

describe('computeMatchGrants — survival branch', () => {
  it('grants ECHO_ON_SURVIVE_MATCH only when survived is true', () => {
    const survived = computeMatchGrants([
      { player: p(1), kills: 0, survived: true, placement: 9 },
    ]);
    expect(survived.find((g) => g.reason === 'survive')?.amount).toBe(ECHO_ON_SURVIVE_MATCH);
    expect(survived.find((g) => g.reason === 'survive')?.detail).toBe('survived-to-end');

    const died = computeMatchGrants([{ player: p(1), kills: 0, survived: false, placement: 9 }]);
    expect(died.find((g) => g.reason === 'survive')).toBeUndefined();
  });
});

describe('computeMatchGrants — placement branch', () => {
  it('grants the exact top-3 bonus for placements 1, 2 and 3', () => {
    for (let place = 1; place <= 3; place++) {
      const grants = computeMatchGrants([
        { player: p(1), kills: 0, survived: false, placement: place },
      ]);
      const bonus = grants.find((g) => g.reason === 'top3');
      expect(bonus?.amount).toBe(ECHO_TOP_3_BONUS[place - 1]);
      expect(bonus?.detail).toBe(`placement=${place}`);
    }
  });

  it('grants no bonus at placement 4 (the boundary just outside the podium)', () => {
    const grants = computeMatchGrants([{ player: p(1), kills: 0, survived: false, placement: 4 }]);
    expect(grants.find((g) => g.reason === 'top3')).toBeUndefined();
  });

  it('grants no bonus for a non-positive placement', () => {
    const grants = computeMatchGrants([{ player: p(1), kills: 0, survived: false, placement: 0 }]);
    expect(grants.find((g) => g.reason === 'top3')).toBeUndefined();
  });
});

describe('computeMatchGrants — combined outcome', () => {
  it('produces all three grant kinds for a winner with kills', () => {
    const grants = computeMatchGrants([{ player: p(7), kills: 4, survived: true, placement: 1 }]);
    const byReason = Object.fromEntries(grants.map((g) => [g.reason, g.amount]));
    expect(byReason['kill']).toBe(4);
    expect(byReason['survive']).toBe(5);
    expect(byReason['top3']).toBe(3);
    expect(grants.reduce((s, g) => s + g.amount, 0)).toBe(12);
  });

  it('returns an empty array when nobody earned anything', () => {
    const outcomes: MatchOutcome[] = [
      { player: p(1), kills: 0, survived: false, placement: 10 },
      { player: p(2), kills: 0, survived: false, placement: 11 },
    ];
    expect(computeMatchGrants(outcomes)).toEqual([]);
  });

  it('keeps grants attributed to the right players', () => {
    const grants = computeMatchGrants([
      { player: p(1), kills: 2, survived: false, placement: 5 },
      { player: p(2), kills: 0, survived: true, placement: 1 },
    ]);
    expect(grants.filter((g) => g.player === p(1)).map((g) => g.reason)).toEqual(['kill']);
    expect(grants.filter((g) => g.player === p(2)).map((g) => g.reason).sort()).toEqual([
      'survive',
      'top3',
    ]);
  });
});

describe('capQuestGrant — boundary branches', () => {
  it('grants the full request when there is room', () => {
    expect(capQuestGrant(0, 50)).toBe(50);
  });

  it('grants exactly the remaining room when the request overflows', () => {
    expect(capQuestGrant(QUEST_DAILY_ECHO_CAP - 30, 100)).toBe(30);
  });

  it('grants nothing at the cap and stays at zero beyond it', () => {
    expect(capQuestGrant(QUEST_DAILY_ECHO_CAP, 1)).toBe(0);
    expect(capQuestGrant(QUEST_DAILY_ECHO_CAP + 500, 100)).toBe(0);
  });

  it('grants the exact last unit at cap-1', () => {
    expect(capQuestGrant(QUEST_DAILY_ECHO_CAP - 1, 100)).toBe(1);
  });

  it('grants zero for a zero request', () => {
    expect(capQuestGrant(0, 0)).toBe(0);
  });
});

describe('CurrencyLedger', () => {
  it('tracks inflow, outflow and circulation independently', () => {
    const ledger = new CurrencyLedger();
    expect(ledger.circulating).toBe(0);
    ledger.recordIn(100);
    ledger.recordIn(50);
    expect(ledger.totalIn).toBe(150);
    ledger.recordOut(60);
    expect(ledger.totalOut).toBe(60);
    expect(ledger.circulating).toBe(90);
  });

  it('accepts zero amounts without changing the balance', () => {
    const ledger = new CurrencyLedger();
    ledger.recordIn(0);
    ledger.recordOut(0);
    expect(ledger.circulating).toBe(0);
  });
});
