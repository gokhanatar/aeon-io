# ÆON.IO — Pre-Mortem

Exercise: "It is now 6 months after launch. ÆON.IO has zero players. Why?"
Ten imagined failure narratives, each with its pre-built mitigation and the
code location that mitigation lives in. Writing this before launch (rather
than diagnosing after) is the point — every mitigation below already exists
in the design and build plan, not as a retrospective idea.

## 1. The netcode felt bad

**The failure story:** players describe rubber-banding, teleporting
opponents, or inputs that feel delayed — the game feels like it's fighting
the network instead of hiding it.

**Mitigation:** client-side prediction + server reconciliation + lag
compensation, built as foundational (not bolted on) work. Differential
testing (`server/tests/differential.spec.ts`) asserts the client's predicted
state matches the server's authoritative simulation bit-for-bit across 1,000
random scenarios, so reconciliation only ever corrects genuine divergence,
never fights a mismatched physics implementation.

**Mitigation code location:** `shared/physics.ts` (the pure, deterministic
core both sides run), `client/src/net/prediction.ts` (predicted-state
application), `client/src/net/reconciliation.ts` (rewind-and-replay bounded
to 24px, invariant I16), `server/src/systems/lagcomp.ts` (200ms/400ms
rewind window). See `docs/netcode.md`.

## 2. The game was pay-to-win

**The failure story:** a paid cosmetic turns out to grant a speed or damage
edge, word spreads, the competitive community abandons the game overnight.

**Mitigation:** LAW 4 — no paid item provides any gameplay advantage, ever,
audited item-by-item against a fixed checklist (movement speed, PULSE
charge time, PULSE radius, hitbox size, aether gain rate, opponent
visibility) before any cosmetic ships.

**Mitigation code location:** the audit itself, `docs/monetization.md` §5;
enforced structurally because cosmetic fields (`cosmeticId`) never
participate in any physics or combat calculation in `shared/physics.ts` —
there is no code path by which a cosmetic ID could influence simulation
outcome even by accident.

## 3. Cheaters took over

**The failure story:** aimbots, speed hacks, and bot farms dominate the
leaderboard; legitimate players stop trusting any match result.

**Mitigation:** anti-cheat is foundation, not feature — server-authoritative
simulation, STRIDE threat model applied to every subsystem, every match
replay-verifiable from its recorded input stream and seed.

**Mitigation code location:** `server/src/anticheat/validator.ts` (kinematic
input validation), `server/src/anticheat/anomaly.ts` (KS-test statistical
detection), `server/src/anticheat/audit.ts` (replay-based verification). See
`docs/anticheat.md` for the full STRIDE model and escalation policy.

## 4. The economy inflated into meaninglessness

**The failure story:** ECHO becomes worthless because it can be farmed
without bound; every cosmetic is trivially affordable within a day, and the
progression curve collapses.

**Mitigation:** the closure proof (published *before* the economy code was
written, per design principle 6) derives a hard ≤305 ECHO/match ceiling and
a 200 ECHO/day quest cap; a 1,000,000-trade Monte Carlo test asserts
cumulative issuance grows linearly, never exponentially, and that no
player's balance can go negative.

**Mitigation code location:** `server/src/systems/economy.ts` (the
implementation of the bounded formulas), `server/tests/economy.spec.ts` (the
Monte Carlo assertions), live-monitored via `aeon_currency_in_total` /
`aeon_currency_out_total`. See `docs/economy-proof.md`.

## 5. The game was boring after 1 hour

**The failure story:** the core loop is fun for a session or two, then
reveals itself as shallow — there's nothing left to master, so players
churn.

**Mitigation:** the 30-second skill ceiling / 30-hour mastery curve is a
deliberate design property, not a hope — depth lives entirely in PULSE
timing (early vs. late vs. angle vs. positioning), which scales with reading
opponent behavior rather than unlocking new mechanics, so the skill curve
doesn't have an artificial ceiling imposed by content exhaustion.

**Mitigation code location:** the mechanic itself
(`server/src/systems/pulse.ts`, `shared/physics.ts` tier/lethal-tier logic);
documented explicitly in `docs/design.md` §7–8 (skill ceiling, core
tension).

## 6. The game was too hard for new players

**The failure story:** new players get eliminated in seconds repeatedly by
established players who out-tier them immediately, and quit before
understanding the loop.

**Mitigation:** first-5-matches coin multiplier softens the early-loss
sting, matchmaker groups by skill bracket where population allows, and the
no-tutorial-but-visual-affordance onboarding (arrow, spacebar hint) teaches
the mechanic without requiring the player to survive long enough to learn
by trial and error alone.

**Mitigation code location:** `server/src/systems/matchmaker.ts` (skill
bracketing), `client/src/onboarding/` (the arrow/spacebar-hint sequence
spec'd frame-by-frame in `docs/design.md` §9).

## 7. The servers couldn't handle the traffic

**The failure story:** a launch-day traffic spike causes tick times to
balloon, rooms to desync, or the process to crash under load.

**Mitigation:** load testing ramps to 1,000 connections with a 30-minute
soak asserting RSS stability (end/start < 1.1) and tick p99 under budget,
run before launch, not discovered during it.

**Mitigation code location:** `scripts/load-test.ts`; budgets enforced
throughout `server/src/systems/` per the CPU-ms-per-subsystem budget table
in the budget bible. See `docs/runbook.md` §2–3 for the live signals watched
in production.

## 8. Accessibility kept 10% of players out

**The failure story:** color-blind players can't distinguish threats from
resources, motion-sensitive players get sick, keyboard-only or
screen-reader-dependent players simply cannot play at all.

**Mitigation:** LAW 5 plus the full accessibility deep dive — deuteranopia/
protanopia/tritanopia-verified palette, screen-reader live regions on every
menu, mono-audio mode, high-contrast AAA palette, full input remap,
keyboard-only in-match mode (with its trade-off honestly documented rather
than hidden).

**Mitigation code location:** `client/src/render/palette.ts` (both palette
variants), `client/src/a11y/` (live regions, focus management, input remap).
See `docs/accessibility.md` for the full verification record.

## 9. No one could make a good clip

**The failure story:** the game is fun to play but produces nothing worth
sharing — no highlight reel, no organic social spread, because nothing
visually or narratively distinct ever happens on camera.

**Mitigation:** viral design is engineered, not hoped for — the
clip-detector watches for multi-kill, comeback, last-second win, streak,
and perfect-round patterns server-side, tags the replay segment, and
notifies the player; the client keeps a rolling 6-second clip buffer so the
moment is always capturable the instant it's flagged. Target: ≥1
clip-worthy moment per average match, and this is a measured metric, not an
assumption.

**Mitigation code location:** `server/src/systems/clip-detector.ts`,
`client/src/render/recorder.ts` (the rolling buffer), `aeon_clips_detected_total{kind}`
metric. See `docs/design.md` §10 and the viral-design section of the master
spec.

## 10. Streamers couldn't broadcast cleanly

**The failure story:** the game's UI clutters any stream overlay, there's no
way to spectate cleanly, and no way to share a specific standout moment —
so creators never adopt it, and the organic-growth channel never opens.

**Mitigation:** spectator mode, clean-UI toggle for OBS, replay export, and
friend codes are MVP features (not post-launch additions) — a creator can
adopt the game on day one without filing a feature request.

**Mitigation code location:** `server/src/systems/spectator.ts` (half-rate
10Hz snapshot stream, no-op-validated spectator input), `client/src/ui/clean-mode.ts`,
`client/src/net/replay-export.ts`. See the "Streamer & Creator Features"
section of the master spec and `docs/roadmap.md` for the post-MVP creator
features (MP4 export, creator-mode palette) that extend this further.
