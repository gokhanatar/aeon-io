# ÆON.IO — Observability

Observability ships in the first commit, not bolted on after the first
outage (LAW 9: "if a code path is not instrumented, it does not exist").
Structured logs (Pino), Prometheus-format metrics, and OpenTelemetry-style
trace spans cover the critical path from day one.

## 1. Log events

Structured (Pino) logs, keyed by event name, each carrying structured
context fields (never string-interpolated messages for anything
machine-relevant):

| Event | Purpose |
|---|---|
| `player.connect` | New WS connection completes handshake; includes chosen/detected region. |
| `clip.detected` | Clip-worthy moment flagged by the clip detector. Fields: `{roomId, players, kind, durationMs}`. |
| `invariant.violation` | A sampled invariant assertion failed in production. Fields: `{id, ctx, sampleRate}`. |
| `crash.reported` | Client crash report ingested. Fields: `{kind, count}`. |
| Anti-cheat evidence events | See `docs/anticheat.md` §3 for the full evidence record shape (`playerId, timestamp, inputSnapshot, violatedInvariant`). |

Every code path that can meaningfully fail, reject, or make a
game-affecting decision logs an event — this is what makes every
game-affecting server decision reconstructible from logs alone (PRIME
DIRECTIVE item l).

## 2. Metrics (Prometheus format, `/metrics`)

| Metric | Type | Labels | Purpose |
|---|---|---|---|
| `aeon_tick_duration_seconds` | histogram | — | Server tick CPU time; watched against the ≤4ms (target 2ms) per-tick budget. |
| `aeon_players` | gauge | — | Current concurrent players across the process. |
| `aeon_ws_errors_total` | counter | — | WebSocket-layer error count (decode failures, abnormal closes, etc.). |
| `aeon_anticheat_rejections_total` | counter | — | Validator/rate-limit rejections; the primary false-positive/true-positive signal for anti-cheat tuning. |
| `aeon_currency_in_total` | counter | — | Cumulative ECHO issued; the live counterpart to the economy closure proof. |
| `aeon_currency_out_total` | counter | — | Cumulative ECHO spent (EARNED-tier purchases). |
| `aeon_invariant_violations_total` | counter | `{id}` | Sampled invariant failures, by invariant ID (I1–I40, see `docs/anticheat.md` and the invariant catalog). |
| `aeon_clips_detected_total` | counter | `{kind}` | Clip-detector firings, by kind (multikill, comeback, lastsecond, streak, perfectround, neardeath, giantslayer). |
| `aeon_crashes_reported_total` | counter | `{kind}` | Client crash reports ingested, by kind. |
| `aeon_tick_panic_total` | counter | — | Times a room's tick threw and was caught at the room boundary (should be ~0 in steady state). |
| `aeon_players_by_region` | gauge | `{region}` | Per-region player distribution; drives the multi-region migration decision (`docs/regions.md`). |
| `aeon_client_rtt_seconds` | histogram | `{region}` | Measured client RTT; the input to the RTT-tier acceptance criteria in `docs/netcode.md`. |
| `aeon_matchmaker_fill_seconds_by_region` | histogram | `{region}` | Time for the matchmaker to fill a room per region; a fairness/liveness signal for smaller player populations. |
| `aeon_match_outcome_by_rtt_tier` | counter | `{tier}` | Win/loss distribution bucketed by the winning/losing player's RTT tier; the direct evidence for "a player can win regardless of tier." |
| `aeon_anticheat_actions_by_region` | counter | `{region}` | Anti-cheat actions taken (shadow-ban, ban) per region; watched for a >3× global-mean spike as a false-positive signal, not a region-blame signal. |

Additional CI-time/quality metrics exported as gauges/counters:
`aeon_mutation_score`, `aeon_property_test_runs_total`,
`aeon_fuzz_runs_total`.

## 3. Trace spans

OpenTelemetry-style spans cover the critical path per tick and per
connection lifecycle event — at minimum: input intake → validator →
simulation apply → snapshot generation → socket write, so that a slow tick
can be attributed to a specific stage rather than diagnosed by guesswork.
Spans are correlated to the structured logs above via a shared trace/room/
tick identifier so a log line and a slow span for the same tick can be
cross-referenced directly.

## 4. What to look at when things feel off

A practical triage order, not an exhaustive list:

1. **`aeon_tick_duration_seconds` p99** — if this is creeping toward the
   4ms budget, the room is CPU-bound; check which sub-system (movement,
   collision, combat, economy, anti-cheat, snapshot, socket I/O) via trace
   spans before touching anything.
2. **`aeon_tick_panic_total`** — any non-zero rate here means a room's tick
   threw and was caught at the boundary; check the paired `invariant.violation`
   or error log for the room/tick in question immediately, since a caught
   panic still means a room was drained and players disrupted.
3. **`aeon_ws_errors_total`** and **`aeon_client_rtt_seconds` by region** —
   distinguish "our server is unhappy" from "the network path to one region
   degraded" before assuming a server-side regression.
4. **`aeon_anticheat_rejections_total`** and
   **`aeon_anticheat_actions_by_region`** — a spike here after a deploy
   usually means a validator threshold regression (too strict), not a
   sudden wave of cheaters; cross-check against player-facing complaints
   before tightening further.
5. **`aeon_currency_in_total` / `aeon_currency_out_total`** — the live
   counterpart to the economy closure proof (`docs/economy-proof.md`); if
   the inflow rate ever exceeds the theoretical per-match/per-day ceilings
   derived there, that is a LAW-3 violation and an incident, not a metrics
   curiosity.
6. **`aeon_invariant_violations_total{id}`** — look at which specific
   invariant ID is firing; the ID directly names the subsystem and the
   nature of the violation (see the invariant catalog referenced from
   `docs/anticheat.md`), so this is usually the fastest path from "alert
   fired" to "code location to look at."
7. **`aeon_crashes_reported_total{kind}`** — a rising rate immediately after
   a deploy is the first evidence of a client-side regression; check the
   deploy diff before anything else.
8. **`aeon_clips_detected_total{kind}`** — not an incident signal, but a
   sudden drop to zero across all kinds is a useful canary that the
   clip-detector subsystem itself broke silently (LAW 16: fun is measured,
   not assumed).
9. **CI-time quality gauges** (`aeon_mutation_score`,
   `aeon_property_test_runs_total`, `aeon_fuzz_runs_total`) — checked on
   every release, not during live incidents; a mutation-score regression
   below 90% on critical paths blocks the release rather than triggering a
   page.

The admin `/admin` status panel surfaces the above in one view: active
rooms, active players (overall and `aeon_players_by_region`), tick p99,
anti-cheat rejection rate, and currency in/out — the same signals an
operator would otherwise have to assemble manually from `/metrics` and
logs.
