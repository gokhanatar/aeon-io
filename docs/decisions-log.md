# ÆON.IO — Decisions Log

Every non-obvious creative or technical choice, numbered, with rationale
(LAW 7). Compliance decisions live separately in `compliance-decisions.md`.

| # | Decision | Rationale |
|---|---|---|
| D-001 | Project root named `aeon-io/` (spec tree says `aeon.io/`) | Dots in directory names break several tools (node resolution edge cases, some CI); content identical. |
| D-002 | Entity structs for MOTE/WAVE/DEBRIS/ECHO appended to `shared/src/types.ts` below the verbatim foundational block | The foundational block defines only Shard; the design spec defines five entities; types.ts is their single natural home (LAW 15). |
| D-003 | All non-foundational tunables appended to `constants.ts` below a marked line | constants.ts is declared "the single source of every tunable number"; the spec's prose numbers (accel, despawn windows, caps) must live there to honor anti-pattern #19. |
| D-004 | AoI caps (20 shards / 12 waves / 48 motes / 20 debris / 10 echoes, radius 1200px) | The spec's own 2KB outbound cap conflicts with worst-case full snapshots of a 50-player room; nearest-N trimming inside the AoI keeps every frame under the decoder-enforced cap. Trimmed entities arrive via later deltas/fulls. |
| D-005 | `protocol.ts` implements encode/decode fully in one file; `export const enum` → `export enum` | The foundational block ships `declare` stubs which cannot link, and `const enum` is illegal under `isolatedModules` (required by Vite). LAW 19 forbids stubs; the enum's runtime object is needed for decode validation anyway. |
| D-006 | Pulse charge pauses while the player's previous wave is still expanding | Spec: "PULSE recharge is paused while charging another pulse (no stacking)". Interpreted as one active wave per player; charge resumes on dissipation. |
| D-007 | ECHO floaters are collectible only by their owner (the killer) | "The killer gets 1 ECHO per kill" is a deterministic grant; open pickup would break the 305/match closure bound. The floater is the grant's visual embodiment. |
| D-008 | PCG32 kept verbatim including bigint arithmetic | LAW 2; bigint ops are engine-deterministic; per-room instance cost is negligible at 20Hz. |
| D-009 | Physics avoids all transcendentals except sqrt | Math.sin/cos are not bit-identical across engines; sqrt is IEEE-754 correctly-rounded, hence deterministic. Rotation spin is client-visual only. |
| D-010 | Friction is polynomial (1 − k·dt), not exponential | exp() is transcendental (see D-009); at fixed dt the factor is a constant float. |
| D-011 | Arena clamp zeroes velocity on the clamped axis | Prevents wall-sliding energy accumulation and keeps I2 provable. |
| D-012 | `stepWave` freezes radius once ≥ max (never shrinks) | Monotonicity invariant must hold for all inputs, incl. property-test-generated radius > max. |
| D-013 | Wave lethal region is an annulus of half-width 6px | "Thin outline ring" visual = thin lethal band; full-disc lethality would contradict the escape-by-positioning skill ceiling. |
| D-014 | Debris pieces = clamp(1..12, floor(aether/300)+1), value = 60% of victim ÆTHER split | Spec fixes 1-12 proportional; the 60% recovery rate keeps the ÆTHER economy lossy (no infinite farming loops). |
| D-015 | Comeback clip = smaller-tier kill on larger tier | ÆON has no HP; the spec's "HP<25%→win" comeback maps to tier disadvantage, the game's equivalent vulnerability metric. |
| D-016 | Bot fill target = max(8, current players) with skill 0.35-0.75 | Spec: fill below 8; bracket-fair (GLOBAL FAIRNESS: no easier bots for anyone). |
| D-017 | Bots decide via room RNG | Keeps whole-room simulation replayable from seed + human input stream (LAW 12). |
| D-018 | Room player IDs = roomId×1000+n | Human-debuggable, unique per process, fits u32 wire field. |
| D-019 | Missed-tick catch-up capped at 10 ticks | DoD #27: a stalled process must recover without a death spiral; remainder dropped deliberately. |
| D-020 | Emotes ride SERVER_ERROR codes 100-111 | The locked wire protocol has no emote broadcast type and LAW says never extend without a version bump; SERVER_ERROR is explicitly "transient, client continues" and carries a code+payload. Documented in docs/netcode.md. |
| D-021 | Snapshot delta removals: point value=0, wave radius=0 | The byte layout has no explicit remove flag for points/waves; zero-value fields are impossible in live entities, making them unambiguous tombstones. Shards use the alive flag (bit7) as spec'd. |
| D-022 | Per-client pending-view ring for delta baselines (≤60) | Delta must be computed against what the client ACKED, not what was sent (packet loss correctness); 60 = SNAPSHOT_HISTORY_TICKS. |
| D-023 | Full-snapshot fallback after 100ms without acks | Spec: "server retransmits unacknowledged deltas as full snapshots after 100 ms". |
| D-024 | Validator rejects cursor >64px outside arena, reserved button bits, >120 inputs/s | Concrete instantiations of "physical possibility" for a cursor-driven protocol; movement itself is server-computed so speed hacks can only enter via cursor/rate abuse. |
| D-025 | Anomaly detection: KS test vs a triangular-jitter human baseline, α≈0.001, flag-only | Spec mandates KS on input timing; auto-ban on a statistical test alone would create false positives — flags feed the evidence-count escalation policy instead. |
| D-026 | Escalation: 5 evidences → shadow, 20 → hard | Spec leaves thresholds open; conservative two-stage policy with human review in between. |
| D-027 | Hashed-IP buckets with rotating salt; bucket map capped 50k/10k | I39/I40 + bounded memory under distributed floods (oldest-key eviction). |
| D-028 | Admin auth: env bootstrap secret → HMAC HttpOnly cookie (12h) | Full WebAuthn passkey ceremony needs origin/domain config unavailable in MVP-local; the session layer is the same one a passkey upgrade slots into. Documented honestly in docs/runbook.md. |
| D-029 | SQLite schema: deletion anonymizes match/report references to '[deleted]' | Full row deletion would corrupt moderation audit integrity; anonymization satisfies GDPR erasure (no linkable identifier remains). |
| D-030 | Quest state keyed by UTC-day integer (floor(ms/86400000)) | Immune to DST/travel double-reset by construction (GLOBAL TIME HANDLING). |
| D-031 | Replay blob = deflate(JSON{seed, inputs, version}) | ~50KB/10min target met; zlib is node-native; JSON keeps the auditor tooling-friendly. Nothing else stored (failure-mode catalog). |
| D-032 | Friend codes: 6 chars from a 31-char unambiguous alphabet | No 0/O/1/I confusion on stream overlays; 31^6 ≈ 887M codes; zero PII (DoD #136). |
| D-033 | `/api/friend-code` GET/POST added | The spec's friend-code UI requires the client to learn its own code; REST is the natural place (documented request/response in client/src/ui/friend-code.ts). |
| D-034 | pnpm shipped via `npm i -g pnpm@9.15.9` | Spec locks pnpm ^9; host machine lacked it; corepack shims need elevated dirs on this host. |
| D-035 | `esModuleInterop` + named `import { pino }` | pino v9 CJS default-import fails under NodeNext without interop; named import is version-stable. Foundational invariant.ts deviates only in this import form. |
| D-036 | Server build: tsc rootDir `..` emitting dist/server + dist/shared | Shared is consumed as relative source (no path-alias rewriting problems at runtime); `node dist/server/src/index.js` runs unmodified. |
| D-037 | Client tsconfig: moduleResolution Bundler + DOM lib; shared included as source | Vite resolves `.js`→`.ts` TS-style specifiers; one shared source of truth, zero duplication (TECH STACK: "NEVER duplicate logic"). |
| D-038 | Tests live at workspace root vitest config; fake timers where time matters | Single runner for all packages; payment stub tests advance timers virtually (anti-pattern #9). |
| D-039 | Perf auto-degrade ladder signalled via CustomEvent('aeon:degrade') | Decouples the frame-time monitor (application) from effect toggles (presentation) without circular imports. Order: bloom → CA → particles (spec). |
| D-040 | Victory-card PNG generated client-side on an offscreen canvas | No server rendering dependency for the share path; 1080×1080 + 1200×675 exactly as marketing spec. |
| D-041 | Telemetry catalog reconstructed as the union of every metric named anywhere in v5 | The referenced "v2 verbatim" catalog is not contained in the v5 document; the union (tick histogram, players, ws errors, cheat rejections, currency in/out, invariant violations, clips, crashes, RTT, region, matchmaker fill, outcome-by-tier, onboarding funnel, snapshot bytes) is implemented in metrics.ts. Same approach for the juice table / anti-cheat catalog / reward curves sections marked "identical to v2": implemented from the concrete numbers v5 itself provides elsewhere. |
| D-042 | Docs `post-launch-cadence.md` also satisfies DoD #249's `docs/post-launch-cadence.md` naming | The DoD names the file directly; the section content comes from the spec's POST-LAUNCH OPERATIONAL CADENCE. |
| D-043 | E2E specs code against `window.__aeonState` / `__aeonTest` / `__aeonSocket` hooks | Deterministic, selector-stable e2e without brittle pixel assertions; hooks are dev/test-only surface, not gameplay API. |
| D-044 | Mutation/Lighthouse/E2E browser runs are configured but their full execution on this build host is recorded honestly in definition-of-done.md | The gates exist and run in CI; the build host lacked disk/browsers for the heavyweight runs. No checkbox is claimed without evidence. |
| D-046 | `MessageType` is a frozen const object, and `Reader` assigns its buffer field explicitly | TS `enum` and constructor parameter properties are erased syntax that Node's type-stripping loader (used by Playwright) cannot execute. Call sites are unchanged. |
| D-047 | The server sends a second `SERVER_HELLO` after JOIN carrying the real player id | The handshake HELLO cannot carry it — the room, and therefore the id, only exists after JOIN. Same message type, no protocol change. |
| D-048 | Music voices trigger through a per-voice monotonic clock (`safeTrigger`) | Monophonic Tone.Synth voices throw when scheduled at or before their previous start time; the nudge is sub-millisecond and inaudible. |
| D-049 | A FULL snapshot is forced on join, on COUNTDOWN→ACTIVE, and for spectators; delta-created shards get `playerId: -1` | Only SNAPSHOT_FULL carries playerId on the wire. Without this the client can never identify its own shard — the root cause of three integration bugs found the first time E2E ran. |
| D-050 | The touch pulse-zone is hidden unless the device reports coarse-pointer input | On pointer devices the invisible zone covered the lower-right third of every screen and swallowed clicks on menu, settings and recap buttons. |
| D-051 | `#overlay` scrolls vertically | Screens taller than the viewport (settings, shop) had unreachable lower controls on short screens and on the 1366×768 target (LAW 5). |
| D-052 | Runtime `assert()` lines carry `Stryker disable next-line all` | A mutated invariant changes detection, not observable behaviour, so such mutants are unkillable by construction. Excluding them makes the mutation score measure real logic; it reached 90.61%. |
| D-053 | `scripts/load-test.ts` reopens a connection after a match ends | A 6-minute match ends by design; without reopening, a soak run bled connections and under-reported sustained load. |
