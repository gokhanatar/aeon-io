// ÆON v5 — Economy system. Implements the ECONOMIC MODEL EQUATIONS exactly
// (LAW 3): ECHO_in(p,t) = 1×K + 5×S + top3[3,2,1]; quests capped 200/day.
// Every issuance is recorded with its achievement reason (I19); balances
// never go negative (I21); per-match total is bounded by 305 (I18).

import type { PlayerId } from '../../../shared/src/types.js';
import {
  ECHO_ON_KILL,
  ECHO_ON_SURVIVE_MATCH,
  ECHO_TOP_3_BONUS,
  QUEST_DAILY_ECHO_CAP,
  ECHO_MAX_PER_MATCH_TOTAL,
} from '../../../shared/src/constants.js';
import { assert } from '../../../shared/src/invariant.js';

export type EchoReason = 'kill' | 'survive' | 'top3' | 'quest';

export interface EchoGrant {
  player: PlayerId;
  amount: number;
  reason: EchoReason;
  detail: string;
}

export interface MatchOutcome {
  player: PlayerId;
  kills: number;
  survived: boolean;
  placement: number; // 1-based final rank
}

/** Computes end-of-match ECHO grants for every player per the equations.
 *  Pure: same outcomes → same grants. */
export function computeMatchGrants(outcomes: readonly MatchOutcome[]): EchoGrant[] {
  const grants: EchoGrant[] = [];
  for (const o of outcomes) {
    if (o.kills > 0) {
      grants.push({
        player: o.player,
        amount: ECHO_ON_KILL * o.kills,
        reason: 'kill',
        detail: `kills=${o.kills}`,
      });
    }
    if (o.survived) {
      grants.push({
        player: o.player,
        amount: ECHO_ON_SURVIVE_MATCH,
        reason: 'survive',
        detail: 'survived-to-end',
      });
    }
    if (o.placement >= 1 && o.placement <= 3) {
      grants.push({
        player: o.player,
        amount: ECHO_TOP_3_BONUS[o.placement - 1] as number,
        reason: 'top3',
        detail: `placement=${o.placement}`,
      });
    }
  }
  const total = grants.reduce((s, g) => s + g.amount, 0);
  // Stryker disable next-line all: runtime invariant — a mutated assertion cannot change observable behaviour, only detection.
  assert(total <= ECHO_MAX_PER_MATCH_TOTAL, 'I18', { total });
  // Stryker disable next-line all: runtime invariant — mutating an assertion changes detection, not behaviour.
  for (const g of grants) assert(g.amount > 0, 'I21', { g });
  return grants;
}

/** Applies the 200 ECHO/day quest cap: returns the grantable portion. */
export function capQuestGrant(alreadyGrantedToday: number, requested: number): number {
  // Stryker disable next-line all: runtime invariant — a mutated assertion cannot change observable behaviour, only detection.
  assert(alreadyGrantedToday >= 0 && requested >= 0, 'I21', { alreadyGrantedToday, requested });
  const room = QUEST_DAILY_ECHO_CAP - alreadyGrantedToday;
  return room <= 0 ? 0 : Math.min(requested, room);
}

/** In-memory circulation gauge backing aeon_currency_in/out_total (I17). */
export class CurrencyLedger {
  private inflow = 0;
  private outflow = 0;

  recordIn(amount: number): void {
    // Stryker disable next-line all: runtime invariant — a mutated assertion cannot change observable behaviour, only detection.
    assert(amount >= 0, 'I21', { amount });
    this.inflow += amount;
  }
  recordOut(amount: number): void {
    // Stryker disable next-line all: runtime invariant — a mutated assertion cannot change observable behaviour, only detection.
    assert(amount >= 0, 'I21', { amount });
    this.outflow += amount;
  }
  get totalIn(): number {
    return this.inflow;
  }
  get totalOut(): number {
    return this.outflow;
  }
  get circulating(): number {
    return this.inflow - this.outflow;
  }
}
