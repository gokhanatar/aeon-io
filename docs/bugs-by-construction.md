# The Bug Prevention Stack

Bugs are prevented in layers. No single layer is trusted alone — each
layer catches a class of defect the others structurally cannot.

## Layer 1 — Types (compile-time)

- TypeScript strict mode + `noUncheckedIndexedAccess` +
  `exactOptionalPropertyTypes`.
- Branded types for all IDs (`PlayerId`, `RoomId`, `EntityId`, `MatchId`).
- Discriminated unions for state machines and protocol messages.
- Exhaustive switches enforced via a `never`-check helper.
- `Result<T,E>` for fallible operations (no implicit throws on the hot path).

**Tool:** `tsc --noEmit`
**Command:** `npm run typecheck`

## Layer 2 — Static Analysis (pre-commit)

- ESLint `@typescript-eslint/recommended-strict`, no warnings allowed.
- `knip`: zero unused exports.
- `madge`: zero circular dependencies.
- `ts-prune`: zero unused exports (cross-check with knip).
- Prettier: zero formatting diff.

**Tool:** ESLint, knip, madge, ts-prune, Prettier
**Command:** `npm run lint && npx knip && npx madge --circular . && npx ts-prune && npx prettier --check .`

## Layer 3 — Runtime Invariants (always-on, sampled in prod)

- `shared/src/invariant.ts` exports `assert(cond, msg, ctx)` and
  `invariantSampler(rate, fn)`.
- Each system declares its invariants at function boundaries.
- Dev/test: every assertion runs. Prod: assertions sampled at **1%** via
  `invariantSampler`; violations logged at `ERROR` with full context,
  alert fires if rate > 0.
- Full catalog: `docs/invariants.md` (I1–I40).

**Tool:** custom `shared/src/invariant.ts`
**Command:** enforced at runtime; validated via `npm run test:invariants`

## Layer 4 — Unit Tests

- Vitest. Every exported function with non-trivial logic has a unit test.
- Tests use fake timers (no real `setTimeout`).
- Tests use deterministic RNG seeds.

**Tool:** Vitest
**Command:** `npm run test:unit`

## Layer 5 — Property-Based Tests (fast-check)

- Every invariant is also a fast-check property.
- Example: `forAll(arbitraryInput, input => physics.step(input) is deterministic)`.
- Example: `forAll(arbitraryProtocolMessage, msg => decode(encode(msg)) === msg)`.
- **1,000 cases per property in CI; 10,000 cases nightly.**

**Tool:** fast-check
**Command:** `npm run test:property` (CI, 1000 runs) /
`npm run test:property:nightly` (10000 runs)

## Layer 6 — Mutation Testing (Stryker, critical code only)

- Mutates `physics.ts`, `protocol.ts`, `anticheat/`, `economy.ts`.
- Asserts **≥ 90% mutation score**: at least 90% of mutations are killed
  by some test.
- Anything < 90% means the test suite has a blind spot.

**Tool:** Stryker
**Command:** `npx stryker run`

## Layer 7 — Fuzz Testing

- `scripts/fuzz.ts` feeds random + malformed bytes to the protocol
  decoder for **60 seconds**.
- Asserts: no crash, no hang (> 100ms per message), no invariant violation.
- Short fuzz (**5 sec**) runs in CI on every commit.

**Tool:** custom fuzzer (`scripts/fuzz.ts`)
**Command:** `npx tsx scripts/fuzz.ts --duration 5` (CI) /
`npx tsx scripts/fuzz.ts --duration 60` (nightly)

## Layer 8 — Differential Testing

- `server/tests/differential.spec.ts` runs identical inputs through
  server simulation and client prediction.
- Asserts byte-identical state evolution.
- **1,000 random scenarios in CI.**

**Tool:** Vitest + custom harness
**Command:** `npm run test:differential`

## Layer 9 — Chaos Engineering

- `server/tests/chaos.spec.ts` injects jitter, packet drops, packet
  duplication, DB outages, malformed frames, connection floods.
- Asserts: no desync, no crash, no permanent state corruption.

**Tool:** Vitest + custom chaos harness
**Command:** `npm run test:chaos`

## Layer 10 — Load & Soak Testing

- `scripts/load-test.ts` ramps to **1k connections**.
- **30-minute soak**: assert RSS stable, no memory leak
  (**end RSS / start RSS < 1.1**).
- Bot swarm uses the real protocol; tests the server under realistic load.

**Tool:** custom load harness (`scripts/load-test.ts`)
**Command:** `npx tsx scripts/load-test.ts --connections 1000 --duration 1800`

## Layer 11 — End-to-End (Playwright)

- Two real browsers, real match, real winner. Reconnect. Mobile.
  Anti-cheat. Spectator. Clean-UI. Replay-export. Visual regression.

**Tool:** Playwright
**Command:** `npx playwright test`

## Layer 12 — Visual Regression

- Playwright screenshot tests on critical screens (menu, in-match HUD,
  death recap, victory recap, shop).
- **Diff threshold 0.1%.** Diffs > 0.1% fail CI.

**Tool:** Playwright (`toHaveScreenshot`)
**Command:** `npx playwright test --grep @visual`

## Layer 13 — Accessibility Gate

- lighthouse-ci on every build. Accessibility score **≥ 95**.
- Custom checks: contrast ratios, keyboard nav, ARIA on menus.

**Tool:** lighthouse-ci
**Command:** `npx lhci autorun`

## Layer 14 — Bundle Size Gate

- size-limit on every build. First-paint JS **≤ 50KB gzipped**.

**Tool:** size-limit
**Command:** `npx size-limit`

## Layer 15 — Production Observability

- Invariant violations alerted.
- Crash reports ingested + counted.
- Anti-cheat rejection rate monitored.
- Tick p99 monitored.
- Currency closure live-monitored.

**Tool:** `/metrics` endpoint + alerting pipeline (see `docs/observability.md`)
**Command:** dashboards reviewed continuously; no CI gate — this is the
production-time layer that catches what all 14 prior layers missed.
