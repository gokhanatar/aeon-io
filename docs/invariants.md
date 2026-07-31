# Invariant Catalog

All 40 invariants are asserted in code via `shared/src/invariant.ts`'s
`assert(cond, msg, ctx)`. In dev and test environments, every assertion
runs unconditionally. **In production, assertions are sampled at 1% via
`invariantSampler(rate, fn)`**; violations are logged at `ERROR` with full
context, and an alert fires if the violation rate exceeds 0.

Each invariant below lists the file that asserts it and the test file
that covers it.

## Physics

Asserting file: `shared/src/physics.ts`
Covering tests: `shared/tests/physics.spec.ts` (unit) +
`shared/tests/physics.property.spec.ts` (fast-check property tests)

| ID | Invariant |
|---|---|
| I1 | Every player position is within arena AABB. |
| I2 | Every player speed ≤ `MAX_PLAYER_SPEED`. |
| I3 | Every entity velocity is finite (no NaN, no Infinity). |
| I4 | Sum of momenta is conserved across elastic collisions (within ε). |
| I5 | No entity overlaps another by more than 1px after collision resolution. |

## ECS

Asserting file: `server/src/world.ts`
Covering tests: `server/tests/world.spec.ts`

| ID | Invariant |
|---|---|
| I6 | No entity ID is recycled while still referenced. |
| I7 | Every component query returns entities in stable (ID-sorted) order. |
| I8 | System iteration order is deterministic. |

## Protocol

Asserting file: `shared/src/protocol.ts`
Covering tests: `shared/tests/protocol.spec.ts` +
`shared/tests/protocol.property.spec.ts` (round-trip encode/decode property)

| ID | Invariant |
|---|---|
| I9 | Every encoded message decodes to a structurally equal value. |
| I10 | Every decoded message has a known type byte. |
| I11 | Message size ≤ 1 KB (server inbound); ≤ 2 KB (server outbound). |
| I12 | Protocol version byte present in every message. |

## Netcode

Asserting file: `server/src/netcode/*`
Covering tests: `server/tests/netcode/*.spec.ts`

| ID | Invariant |
|---|---|
| I13 | Input sequence numbers are strictly monotonic per player. |
| I14 | Snapshot sequence numbers are strictly monotonic per room. |
| I15 | Snapshot ack from client is ≤ latest snapshot sent. |
| I16 | Reconciliation never produces a position delta > `MAX_RECONCILE_JUMP`. |

## Economy

Asserting file: `server/src/systems/economy.ts`
Covering tests: `server/tests/systems/economy.spec.ts`

| ID | Invariant |
|---|---|
| I17 | dC/dt ≤ `MAX_INFLOW_PER_SECOND` × active_players. |
| I18 | C(t) ≤ `THEORETICAL_CEILING` at all times. |
| I19 | Every issuance has a matching skill-gated achievement record. |
| I20 | Every burn has a matching cosmetic purchase record. |
| I21 | No negative balances anywhere. |

## Anti-cheat

Asserting file: `server/src/anticheat/*`
Covering tests: `server/tests/anticheat/*.spec.ts`

| ID | Invariant |
|---|---|
| I22 | No input passes through to world state without validator approval. |
| I23 | Every banned account's matches contain only banned/bot opponents. |
| I24 | Replay verification: input-stream + seed → bit-identical match outcome. |

## State Machines (FSM)

Asserting file: state-machine modules under `shared/src/fsm/*` and
`client/src/state.ts` (client-facing states)
Covering tests: `shared/tests/fsm/*.spec.ts`

| ID | Invariant |
|---|---|
| I25 | Every transition is one of the declared transitions. |
| I26 | State is always one of the declared states. |
| I27 | Cleanup on exit transition occurs before entry transition. |

## UI

Asserting file: `client/src/state.ts`
Covering tests: `client/tests/state.spec.ts` +
`client/tests/e2e/ui-transitions.spec.ts` (Playwright)

| ID | Invariant |
|---|---|
| I28 | Every screen has a deterministic transition out. |
| I29 | No two screens are active simultaneously. |
| I30 | Focus is always on exactly one element when keyboard-only. |

## Persistence

Asserting file: `server/src/persistence/*`
Covering tests: `server/tests/persistence/*.spec.ts`

| ID | Invariant |
|---|---|
| I31 | Every write uses a prepared statement. |
| I32 | No raw SQL string interpolation anywhere. |
| I33 | Schema migrations are linearly versioned. |
| I34 | Foreign keys are enforced. |

## Anti-toxicity

Asserting file: `server/src/systems/toxicity.ts`
Covering tests: `server/tests/systems/toxicity.spec.ts`

| ID | Invariant |
|---|---|
| I35 | Emote rate ≤ 5 per 30 seconds per player. |
| I36 | Names pass the filter or are replaced. |

## Crash

Asserting file: `server/src/observability/crash.ts` and
`client/src/observability/crash.ts`
Covering tests: `server/tests/observability/crash.spec.ts`

| ID | Invariant |
|---|---|
| I37 | Every uncaught promise rejection is logged. |
| I38 | Every uncaught exception triggers a crash report. |

## Privacy

Asserting file: `server/src/persistence/logging.ts`
Covering tests: `server/tests/persistence/logging.spec.ts`

| ID | Invariant |
|---|---|
| I39 | No plaintext IP stored. |
| I40 | UUIDv7 tokens are the only identifier in logs by default. |

## Production Sampling

Every invariant in this catalog runs unconditionally in dev/test. In
production, `invariantSampler` samples assertions at **1%** to bound the
performance cost of always-on checking at scale, while still surfacing
systemic violations statistically. A violation rate above 0 in the sampled
stream triggers an alert (see `docs/observability.md` — owned by another
agent — for the dashboard wiring).
