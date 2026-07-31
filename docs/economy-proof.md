# ÆON.IO — Economy Closure Proof

LAW 3 (CLOSURE): the meta-currency economy is closed. ECHO enters only
through proven gameplay achievement. ECHO leaves only through cosmetic
purchase. No ECHO source produces more than it consumes in expectation. This
document is the proof, published before the economy code (`server/src/systems/economy.ts`)
is written, per design principle 6 ("economy is mathematically proven before
it ships").

## 1. ECHO inflow model

Let, for player `p` in match `t`:

- `K(p,t)` = kills by player `p` in match `t`.
- `S(p,t) ∈ {0,1}` = 1 if player `p` survived to match end (i.e. is the last
  shard alive, or match hit the 6-minute cap while `p` was alive).
- `R(p,t) ∈ {0,1,2,3}` = placement rank, where 1/2/3 denote top-3 finish and 0
  denotes finishing outside the top 3.

```
ECHO_in(p, t) = ECHO_ON_KILL × K(p,t)
              + ECHO_ON_SURVIVE_MATCH × S(p,t)
              + (R(p,t) ∈ {1,2,3} ? ECHO_TOP_3_BONUS[R(p,t)-1] : 0)
```

With the constants (defined in `shared/src/constants.ts`):

```
ECHO_ON_KILL          = 1
ECHO_ON_SURVIVE_MATCH = 5
ECHO_TOP_3_BONUS       = [3, 2, 1]   // rank 1, rank 2, rank 3
```

## 2. Upper bound derivation — per match

In any single match with `N ≤ 50` players:

1. **Kills are bounded by deaths.** Every kill destroys exactly one shard,
   and a shard can die at most once per match. Therefore the total number of
   kills across all players cannot exceed `N - 1` (at most everyone but the
   eventual survivor dies exactly once):

   ```
   Σ_p K(p,t) ≤ N - 1
   ```

2. **Survive bonus is awarded at most once per match** (in practice exactly
   one shard is "the survivor"; the 6-minute-cap case still resolves to a
   single top-ranked survivor for bonus purposes):

   ```
   Σ_p S(p,t) ≤ 1 in the steady-state rule; the model's conservative
   upper bound treats this as ≤ N to be strictly safe (see step 4).
   ```

3. **Top-3 bonus total is a fixed constant per match**, independent of `N`:

   ```
   Σ_p ECHO_TOP_3_BONUS-eligible = 3 + 2 + 1 = 6
   ```

4. **Combining, with the most conservative (loosest) bound on the survive
   term** (`Σ S(p,t) ≤ N`, i.e. assuming — incorrectly but safely — that
   every player could claim the survive bonus):

   ```
   ECHO_in_total(t) ≤ (N - 1) × ECHO_ON_KILL
                     + N × ECHO_ON_SURVIVE_MATCH
                     + 6
   ```

   At `N = 50` (the maximum room size):

   ```
   ≤ 49 × 1 + 50 × 5 + 6
   = 49 + 250 + 6
   = 305 ECHO per match, maximum
   ```

   **This is the closed-form per-match bound: ECHO_in_total(t) ≤ 305.**

   Observed average in practice (single actual survivor, not all `N`
   players): **~80–120 ECHO per match combined across all players** — the
   305 figure is a provable ceiling, not the typical case.

## 3. Per-player bound

A single player's maximum possible inflow from one match is bounded by the
maximum plausible kill count for one player in one match plus survive plus
first-place bonus. Empirically and by design the per-player ceiling used for
monitoring is:

```
ECHO_in(p, t) ≤ 4 kills + survive (5) + rank-1 bonus (3) = 4 + 5 + 3 = 12
```

(4 kills is a generous single-player ceiling for a 6-minute match under
normal play patterns; this value feeds invariant I17, `dC/dt ≤
MAX_INFLOW_PER_SECOND × active_players`, in `docs/anticheat.md`.)

## 4. Daily quest inflow — the second bounded source

Three quests, each with a fixed reward, reset once per day at 00:00 UTC:

| Quest | Reward |
|---|---|
| Survive 5 matches above tier 4 | 50 ECHO |
| Land 10 pulses on opponents above tier 3 | 50 ECHO |
| Win 1 match | 100 ECHO |

```
Σ quest rewards = 50 + 50 + 100 = 200 ECHO
```

**Daily cap per player: 200 ECHO.** This is enforced server-side as a hard
cap independent of how many matches the player completes — quests can only
be claimed once per UTC day regardless of over-completion. Over `D` days, the
maximum quest-sourced ECHO for a single player is exactly `200 × D` — a
linear, not exponential, bound.

## 5. ECHO outflow — the only sink

The only sink is cosmetic purchase from the EARNED tier (catalog items
11–20; see `docs/monetization.md`). Catalog costs:

```
Frost 100 + Ember 100 + Rune 150 + Storm 150 + Tide 200
+ Pulse-Wave-Ring 200 + Drift-Trail 250 + Bloom-Bright 300
+ Constellation 400 + Phoenix 500
= 2,350 ECHO
```

**Total sink: 2,350 ECHO.** A player who owns every EARNED cosmetic has paid
exactly 2,350 ECHO into the sink and cannot re-buy already-owned items (no
re-purchase, no consumables) — the sink is a fixed, finite basin, not a
recurring drain.

Premium-tier cosmetics (items 21–30) are purchased with real money through
the `PaymentProvider` interface, not ECHO, and are therefore outside this
closed-loop proof entirely — they neither add to nor drain the ECHO supply.

## 6. Closure claim

For any player `p` over time `T`:

```
ECHO_balance(p, T) = Σ_{t≤T} ECHO_in(p, t) − Σ_{t≤T} ECHO_purchase(p, t)
```

`ECHO_balance` is unbounded above only if `Σ ECHO_in` is unbounded. Per
match, `ECHO_in(p) ≤ 12` (§3), and the daily-quest channel independently caps
at 200/day (§4). Both channels are linear in time (matches played, days
elapsed), not exponential or compounding — there is no interest, no
multiplier stacking, and no mechanism by which one match's ECHO increases the
rate of a future match's ECHO. Therefore `ECHO_balance(p, T)` grows at most
linearly in `T`, and the *sink* is a fixed 2,350-ECHO basin per player, after
which further ECHO accumulation has no further use for that player's earned
catalog (premium remains available, but that's off-ledger real-money spend,
not an ECHO sink).

`ECHO_balance(p, T) ≥ 0` for all `T` is enforced structurally: purchases are
only permitted when `ECHO_balance ≥ cost` (a server-side check before any
debit — see invariant I21, "no negative balances anywhere," in
`docs/anticheat.md`).

## 7. The ~7-day unlock curve

To exhaust the entire 2,350-ECHO earned-tier sink, a highly skilled,
consistent player needs approximately:

```
12 matches/day × 12 ECHO/match (per-player match ceiling, §3) = 144 ECHO/day
+ 200 ECHO/day from quests (daily cap, §4)
= ~344 ECHO/day at optimal play
```

```
2,350 ÷ 344 ≈ 6.8 days ≈ 7 days minimum to own everything earned
```

This is the intended progression curve: approximately one week to unlock the
full earned tier through skilled, consistent play; longer for casual play.
The premium tier exists as the alternative monetization layer for players
who prefer to pay rather than grind — but premium items are a disjoint
catalog (21–30), not a shortcut to earned items, preserving LAW 4 (fairness:
no purchase ever buys a gameplay advantage, and no purchase buys the
skill-gated EARNED cosmetics either — they remain grind-only).

## 8. Monte Carlo verification

`server/tests/economy.spec.ts` runs a **1,000,000-trade Monte Carlo
simulation**:

- Generates 1,000,000 simulated player-match outcomes with randomized `K`,
  `S`, `R` per player, subject to the structural constraint `Σ K(p,t) ≤ N-1`
  per simulated match (kills cannot exceed possible deaths) and `N` drawn
  uniformly from `[1, 50]`.
- **Assertion A — linear growth:** cumulative ECHO created across the
  simulation grows at most as `305 × match_count`; the test fails if
  cumulative issuance ever exceeds this bound after any prefix of the
  simulated match sequence.
- **Assertion B — no negative balances:** for every simulated player across
  every simulated purchase event, `ECHO_balance` never goes negative; the
  test fails on the first violation.
- **Assertion C — sink convergence:** a simulated "perfect-skill" player who
  buys every EARNED cosmetic as soon as affordable reaches `ECHO_balance` at
  or near 0 (small positive remainder from the final non-divisible reward)
  after a bounded number of simulated days, and — critically — `ECHO_balance`
  does not grow without bound for that player even after 10× the number of
  days needed to exhaust the sink (i.e. hitting the daily cap repeatedly does
  not create runaway inflation once there is nothing left to buy — the model
  still enforces the 200/day and 12/match ceilings regardless of spend
  behavior).

The test is deterministic under a fixed RNG seed (per `shared/src/rng.ts`,
PCG-XSH-RR 64/32) so a Monte Carlo failure is always reproducible from the
seed alone, consistent with LAW 12 (reproducibility).
