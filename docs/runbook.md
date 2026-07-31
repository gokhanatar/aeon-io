# ÆON.IO — Operations Runbook

Solo-dev-friendly ops: single Node.js process on a single VPS ($5–10/month),
Caddy for auto-HTTPS reverse proxy of WebSocket + HTTP, Cloudflare in front
(free tier) for DDoS absorption and GeoIP hints. SQLite (`better-sqlite3`)
for persistence, no external database service, no Redis, no Docker required
locally.

## 1. Boot sequence

1. `systemd` starts the Node.js server process.
2. Process loads configuration (region, port, SQLite path) from environment.
3. SQLite database is opened; pending migrations (linearly versioned, per
   invariant I33) are applied if any are outstanding.
4. On boot, the server checks the `matches` table for any match left in
   `active` state from a prior process life (i.e. the process died
   mid-match). Any such match is marked `interrupted` and
   refund-flagged — currency that would have been earned in that match is
   restored to affected players rather than lost (part of the crash
   recovery doctrine).
5. The in-memory pub/sub, room registry, and matchmaker queue initialize
   empty.
6. HTTP/WS listener binds. `/healthz` begins returning 200 once the listener
   is bound; `/readyz` begins returning 200 only once the above steps are
   fully complete (i.e. `/readyz` is the true "safe to route traffic here"
   signal, `/healthz` is "process is alive").
7. Caddy (already running, independent process) begins proxying traffic to
   the now-ready server; Cloudflare in front continues to absorb
   connection-layer abuse regardless of upstream state.

## 2. Healthy signals

At steady state, the following should all hold simultaneously:

- `/healthz` and `/readyz` both return 200.
- `aeon_tick_duration_seconds` p99 comfortably under the 4ms budget (target
  2ms).
- `aeon_tick_panic_total` rate is 0 (or effectively 0 — any nonzero rate
  warrants investigation, not ignoring).
- `aeon_ws_errors_total` rate is flat/low relative to `aeon_players`.
- `aeon_anticheat_rejections_total` rate is proportional to player count and
  stable over time (a sudden spike after a deploy suggests a validator
  regression, not a wave of cheaters — see `docs/observability.md` §4).
- Memory: baseline (empty) ≤ 60MB RSS; roughly +25MB per active 50-player
  room; a 30-minute soak shows end RSS / start RSS < 1.1 (no leak).
- `aeon_currency_in_total` growth rate stays within the theoretical ceiling
  derived in `docs/economy-proof.md` (≤305 ECHO/match, ≤200/day/player from
  quests) — a growth rate exceeding this is a LAW-3 violation, not a normal
  metrics fluctuation.
- Crash report rate (`aeon_crashes_reported_total`) is low and flat; a
  post-deploy spike is the first signal of a client regression.

## 3. Common failures and remediation

| Symptom | Likely cause | Remediation |
|---|---|---|
| `aeon_tick_duration_seconds` p99 creeping toward budget | A specific subsystem (collision, snapshot gen, etc.) regressed; check trace spans per stage. | Profile the specific sub-system via spans; if a genuine algorithmic regression, redesign — LAW 8 forbids relaxing the budget instead of fixing the subsystem. |
| `aeon_tick_panic_total` > 0 | An uncaught exception inside a room tick, caught at the room boundary. | Pull the paired error log (roomId, tick, players) logged at the boundary catch; the room was drained cleanly and players notified — investigate root cause from the structured context, do not just restart. |
| Sudden `aeon_anticheat_rejections_total` spike after deploy | Validator threshold regression (too strict), not a cheating wave. | Diff the deploy for anti-cheat/validator changes first; loosen the specific threshold that regressed; do not disable anti-cheat wholesale. |
| `aeon_ws_errors_total` rising for one region only | Network path degradation to that region, not a server bug. | Cross-check `aeon_client_rtt_seconds{region=...}`; if RTT is elevated broadly for that region, this is likely transient network weather, not actionable server-side. |
| Memory RSS climbing steadily over a soak | A leak — likely an unbounded buffer (snapshot ring, input buffer, or a forgotten listener/timer). | Bisect via the 30-minute soak test locally (`scripts/load-test.ts`); the ring buffers and input buffers have fixed budgeted sizes (200KB/room, 1.6KB/player) — check for something growing outside those bounds. |
| DB write queue backing up / DB unavailable | SQLite lock contention or disk issue. | Per-table write queue (bounded 1000) retries with exponential backoff automatically; if persistent, alert fires at WARN. On overflow, oldest non-critical writes (logs) are dropped first; match outcomes and currency writes are preserved as critical. |
| Crash-report endpoint flooded | Either a genuine mass-crash event from a bad deploy, or the endpoint itself is an attack target. | Circuit breaker opens automatically after 100 errors/60s, returning 503 for 60s to break the loop. Check whether the flood correlates with a recent deploy (mass client crash) vs. an unfamiliar traffic pattern (attack) before deciding whether to roll back or just let the breaker do its job. |
| Player reports "I got teleported/rubber-banded" | Reconciliation jump exceeded intent, or genuinely high RTT (Tier-3/4). | Check `aeon_client_rtt_seconds` for that player's region/session; confirm reconciliation deltas stayed within the 24px MAX_RECONCILE_JUMP bound (invariant I16) — if the bound was exceeded, this is a netcode bug, not expected high-latency behavior. |

## 4. Deploy procedure

1. Confirm CI is green: `pnpm typecheck && pnpm lint && pnpm test` clean, no
   `// TODO` in source (CI gate per LAW 19), mutation score ≥90% on
   critical paths, short fuzz pass, bundle size ≤50KB gzipped first-paint.
2. Confirm SBOM (SPDX format) generated for this build and `npm audit`
   shows no unresolved high-severity findings.
3. `git push` to the deploy target; `deploy.sh` runs on the production VPS.
4. Server receives `SIGTERM` for graceful drain (not a hard kill):
   - Active rooms get a 10-second countdown banner.
   - In-progress matches are recorded as draws.
   - Players are refunded for in-progress earnings (currency they would
     have earned had the match completed normally, per the crash-resilience
     doctrine).
5. New process boots per the boot sequence (§1) — including the
   interrupted-match recovery/refund check, which also covers matches that
   were mid-flight at the exact moment of the old process's exit.
6. Verify `/healthz` and `/readyz` return 200 on the new process.
7. Verify a test match completes end-to-end via an internal browser check
   (this is the same check used in the 48-hour launch playbook's Hour-0
   step).
8. Watch `/metrics` for the first several minutes post-deploy: tick p99,
   anti-cheat rejection rate, crash report rate — these are the three
   fastest-firing regression signals (see §2, §3).

## 5. Incident response playbook

1. **Detect.** An alert fires from one of: `aeon_tick_panic_total` > 0,
   invariant violation rate > 0, anti-cheat action rate >3× regional mean,
   crash report rate spike, currency inflow exceeding the theoretical
   ceiling, or a manual report.
2. **Triage.** Use the "what to look at when things feel off" order in
   `docs/observability.md` §4 to localize the failing subsystem before
   making any change.
3. **Contain.** If the issue is isolated to anti-cheat false positives,
   validator thresholds can be adjusted without a full deploy cycle if the
   threshold is externalized as config; if the issue is a currency-closure
   violation, treat it as a production incident per LAW 18's compliance
   framing and LAW 3's closure guarantee — this is never "let it run and
   see."
4. **Mitigate.** Apply the narrowest fix that restores the violated
   budget/invariant/law. Do not relax a budget to make an alert go away
   (LAW 8); redesign the subsystem instead if a genuine budget miss is
   found.
5. **Communicate.** For anything player-visible, acknowledge on the
   community channel promptly and honestly; promise nothing that isn't
   confirmed yet, per the "acknowledge everything, promise nothing
   prematurely" posture used in the 48-hour launch playbook.
6. **Recover.** Deploy the fix via the standard deploy procedure (§4); do
   not skip CI gates under incident pressure — a rushed deploy with a
   second regression compounds the incident.
7. **Document.** Write up the incident using
   `docs/post-mortem-template.md`. Every incident gets a post-mortem,
   including near-misses caught by the boundary catch (`aeon_tick_panic_total`
   firing without a full outage still merits a lightweight write-up if the
   root cause is non-obvious).
