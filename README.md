# ÆON.IO

**Gather. Pulse. Outlast.**

A real-time multiplayer browser `.io` arena. You are a crystalline shard
drifting in the void. Gather AMBER ÆTHER motes to grow through six tiers.
Charge and release an expanding CYAN PULSE ring to shatter smaller shards
caught in it. Outlast up to 50 players across a 6-minute match — biggest
shard standing wins.

```
                    .
              .  ,-'-.  .
                /     \           *
        *      | SHARD |     .
                \     /              .
              '-.___.-'
                  |
          (charging pulse...)
                  |
             ,---------.
            /           \
           |   ((())))    |   <- expanding PULSE ring
            \           /        (shatters smaller shards)
             '---------'

   .        *          .    AMBER motes scattered in the VOID
```

No installs, no accounts required to play — open the URL, click PLAY, drift.

## Quickstart

```bash
git clone https://github.com/gokhanatar/aeon-io.git
cd aeon-io
pnpm install
pnpm dev
```

Open `http://localhost:5173`. The client dev server proxies the WebSocket
connection to the authoritative game server on `ws://localhost:8787`.

## Architecture overview

- **Authoritative server, 20Hz tick.** All simulation (movement, collisions,
  pulses, economy) runs server-side on a fixed 50ms timestep
  (`shared/src/constants.ts` `TICK_HZ`). Clients never decide outcomes.
- **Binary WebSocket protocol, version `0x05`.** Every message is
  `[version u8][type u8][...fields]`, little-endian, bounds-checked on
  decode with no throws (`shared/src/protocol.ts`). See
  `docs/netcode.md` for the full byte layout.
- **Client-side prediction + server reconciliation.** The client predicts
  its own shard's motion locally using the same pure, deterministic
  physics step (`shared/src/physics.ts` `stepShard`) the server runs, then
  reconciles against authoritative snapshots — smoothing corrections rather
  than snapping.
- **SQLite (better-sqlite3, WAL mode).** Single-file embedded storage for
  the cosmetic catalog, player records, and match history — no external
  database service.
- **Canvas 2D rendering.** Layered 2D canvas renderer (no WebGL dependency)
  with bloom, chromatic aberration, and particle effects tuned to a strict
  per-frame budget.
- **Tone.js audio.** Procedural three-stem soundtrack (96→144 BPM, A minor)
  plus sound-designed feedback for pickups, pulses, and kills.

ÆON.IO is **built to launch globally on day one** — every architectural
decision (data minimization, no PII by default, region-aware defaults,
conservative-across-jurisdictions privacy posture) is chosen so opening new
markets is a configuration change, not a rewrite. See
[`docs/compliance.md`](docs/compliance.md) for the full jurisdiction matrix.

## Test matrix

| Layer | Command | What it checks |
|---|---|---|
| Unit | `pnpm test` | Vitest unit suite across `shared/`, `server/`, `client/` |
| Property | `pnpm test:property` | fast-check property tests (determinism, protocol round-trips, physics invariants) |
| Mutation | `pnpm test:mutation` | Stryker mutation score on critical paths (target ≥90%) |
| Fuzz | `pnpm test:fuzz` (60s) / `pnpm test:fuzz:short` (5s) | `scripts/fuzz.ts` — adversarial protocol decode fuzzing; asserts zero crashes/hangs |
| E2E | `pnpm test:e2e` | Playwright across desktop + mobile viewports (`e2e/`) |
| Load | `pnpm load-test` | `scripts/load-test.ts` — synthetic WebSocket bot swarm |
| Bench | `pnpm bench` | `scripts/bench.ts` — local tick-performance budget check (p99 < 8ms) |
| Replay | `pnpm replay-verify -- --selftest` | `scripts/replay-verify.ts` — deterministic re-simulation hash verification |

## Deploy

Single VPS, no Docker, Caddy 2 for auto-HTTPS, systemd for process
supervision:

```bash
./deploy.sh <host> [domain]
```

Idempotent — safe to re-run. See [`LAUNCH.md`](LAUNCH.md) for the full
launch sequence and [`docs/runbook.md`](docs/runbook.md) for operational
procedures.

## Docs index

| Doc | Covers |
|---|---|
| [`docs/design.md`](docs/design.md) | Core game design |
| [`docs/netcode.md`](docs/netcode.md) | Wire protocol, prediction, reconciliation |
| [`docs/anticheat.md`](docs/anticheat.md) | Anti-cheat catalog and validators |
| [`docs/economy-proof.md`](docs/economy-proof.md) | Currency closure proof |
| [`docs/compliance.md`](docs/compliance.md) | Global jurisdiction matrix |
| [`docs/privacy.md`](docs/privacy.md) | Data handling and retention |
| [`docs/regions.md`](docs/regions.md) | Multi-region posture |
| [`docs/observability.md`](docs/observability.md) | Logs, metrics, traces |
| [`docs/runbook.md`](docs/runbook.md) | Boot sequence, deploy, incident response |
| [`docs/launch-strategy.md`](docs/launch-strategy.md) | Market tier ordering |
| [`docs/launch-48h.md`](docs/launch-48h.md) | First-48-hour playbook |
| [`docs/marketing-assets.md`](docs/marketing-assets.md) | Auto-generated marketing assets |
| [`docs/invariants.md`](docs/invariants.md) | Runtime invariant catalog |
| [`docs/roadmap.md`](docs/roadmap.md) | Post-MVP roadmap |

Full index: [`docs/`](docs/).

## Roadmap

See [`docs/roadmap.md`](docs/roadmap.md) for everything explicitly out of
MVP scope but architecturally anticipated.

## License

MIT — see [`LICENSE`](LICENSE).

## Author

Built by [Gökhan Alp Atar](https://github.com/gokhanatar) (Denix Studio), with AI-assisted development.
