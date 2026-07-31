# ÆON.IO — Game Design Document

Status: Phase-0 design lock. This document is the single source of truth for game
identity, mechanics, and progression. Where this document gives exact numbers, code
must match exactly — see `shared/src/constants.ts` for the canonical values.

## 1. Identity

- **Name:** ÆON.IO (fallback rendering for systems that cannot render the Æ
  ligature: `AEON.IO`)
- **Tagline:** "Gather. Pulse. Outlast."
- **Genre:** Real-time multiplayer browser .io arena.
- **Session target:** 8–15 minute round at personal-best play; 30-second
  worst-case round (early death); a 20-minute multi-round session feels
  naturally satisfying.
- **The 5-second test:** a first-time player must understand the entire game —
  move, grow, kill, survive — inside 5 seconds, with zero tutorial screens. See
  §9 for the frame-by-frame onboarding spec.

## 2. The central verb: PULSE

Players are crystalline geometric shards drifting through a 2D arena ("the
Field"). The single distinguishing verb of the game is **PULSE** — an
outward, expanding ring of force that destroys smaller shards in its radius.
This is the moment-to-moment commitment that defines the skill ceiling.

The word PULSE is used consistently across code, documentation, and
player-facing strings. **No synonyms drift.** The words "blast," "burst,"
"explosion," and "boom" never appear as replacements for PULSE, in code,
comments, UI copy, or audio-event names. The verb is always PULSE.

There is no ability outside of PULSE, intentionally. No dash, no shield, no
aim-mode, no second weapon, no upgrade tree, no class system. Mouse moves the
shard. Spacebar (or right-click) fires PULSE. That is the entire control
surface — the simplicity is the integrity of the design.

## 3. The entity vocabulary (exactly five kinds)

The Field contains exactly five entity kinds. No other entities exist — no
bullets, no NPCs, no power-ups, no terrain. This bounded vocabulary keeps the
visual language clean and the wire protocol tight.

### 3.1 SHARD (the player)

A regular polygon (3 to 8 sides, based on accumulated ÆTHER tier). Fields:

| Field | Type | Notes |
|---|---|---|
| position | Vec2 (float32, float32) | world coordinates |
| velocity | Vec2 (float32, float32) | |
| rotation | float32 (radians) | slow spin, visual life only |
| aether | uint16 (0–65535) | current accumulated ÆTHER |
| tier | uint8 (1–6) | visual size class, derived from aether |
| pulseCharge | uint8 (0–100) | % charged toward next pulse |
| cosmeticId | uint16 | equipped cosmetic |
| playerId | PlayerId (branded uint32) | |
| alive | boolean | |

### 3.2 MOTE (ÆTHER resource)

A small floating ÆTHER particle. Static (no velocity), slow rotation, and a
slight bob — the bob is purely visual and simulated client-side only; the
server does not simulate it. Grants ÆTHER on contact.

| Field | Type | Notes |
|---|---|---|
| position | Vec2 | |
| value | uint8 (1–10) | ÆTHER granted on pickup |
| spawnTick | uint32 | despawns 90 seconds after spawn if uncollected |

### 3.3 WAVE (an active PULSE ring)

An expanding-circle hit-test emitted from a shard's former position at the
moment PULSE fires. The visual is a thin outline ring.

| Field | Type | Notes |
|---|---|---|
| center | Vec2 | fixed at emit time |
| radius | float32 | grows every tick |
| growthRate | float32 (px/tick) | derived from emitter's tier |
| lifeTicks | uint16 | remaining ticks before dissipation |
| emitterId | PlayerId | cannot self-damage |
| lethalTier | uint8 | kills shards of this tier or smaller |

### 3.4 DEBRIS (death scatter)

When a shard dies, its ÆTHER scatters as 1–12 DEBRIS pieces (count
proportional to ÆTHER at death), collectible like Motes but with higher value
and a 30-second despawn timer.

| Field | Type | Notes |
|---|---|---|
| position | Vec2 | |
| value | uint8 | ÆTHER granted on pickup |
| scatterVelocity | Vec2 | initial outward velocity, decays to zero over 1s |

### 3.5 ECHO (meta-currency floater)

Spawned on kills and on round-end. Structurally identical to DEBRIS but with
`kind = ECHO`. Grants persistent meta-currency instead of in-match ÆTHER.

That is the entire game object vocabulary.

## 4. The match loop

- 1 to 50 players per match; the matchmaker fills empty slots with bots below
  8 human players.
- **Match length:** 6-minute hard cap, countdown visible from the start.
- **Field size:** 4000×4000 world units.
- **Mote spawn:** 200 initial Motes + 60 spawned per minute thereafter.
- Players spawn around the Field perimeter as tier-1 (smallest) shards.
- Players move toward Motes, collect them, accumulate ÆTHER, and grow through
  six tiers:

| Tier | ÆTHER range | Notes |
|---|---|---|
| 1 | 0–199 | smallest, fastest |
| 2 | 200–599 | |
| 3 | 600–1199 | |
| 4 | 1200–2099 | |
| 5 | 2100–3499 | |
| 6 | 3500+ | largest, slowest, highest pulse range |

- **Movement:** mouse-toward — the shard accelerates toward the cursor
  position. Terminal speed is inversely proportional to tier, ranging from
  **220 px/s at tier 1 down to 100 px/s at tier 6**.
- **PULSE** is the secondary action (spacebar or right-click).
- **PULSE charge time** scales with tier: **3000ms at tier 1, up to 4500ms at
  tier 6** — bigger shards pulse less often but hit harder.
- PULSE recharge is paused while charging (no stacking of charge).
- On fire, a WAVE emits from the shard's current position, growing outward at
  a tier-dependent rate; its lethal radius reaches a maximum, then dissipates.
- **Lethal-tier rule:** a shard is killed if a WAVE of lethal-tier ≥ its own
  tier intersects it. A tier-3 wave kills tier-1, tier-2, and tier-3 shards;
  it does not kill tier-4 and above.
- A killed shard explodes into **1–12 DEBRIS**, count proportional to its
  ÆTHER at death.
- **ECHO awards:** the killer gets **1 ECHO per kill**. The survivor of the
  round gets **5 ECHO**. Top-3 finishers get bonus ECHO: **[3, 2, 1]** for
  ranks 1/2/3 respectively (these are additive with the survive bonus for the
  eventual survivor).
- Match ends at the 6-minute cap, or when only 1 player remains alive.

## 5. Death and respawn

- On death: a 380ms desaturation + ease-in fade cinematic.
- The death recap screen shows: cause of death (whose pulse killed you), your
  final tier, your final ÆTHER, your survival time, and ECHO earned.
- The "Respawn" button is always available immediately after the recap.
- Respawn re-enters the same match if it's still ongoing; otherwise the player
  enters the matchmaking queue.

## 6. Meta-progression

- **ECHO** is the only meta-currency. Per-account, persists across matches.
- ECHO is spent on cosmetics only. LAW 4 (see `docs/monetization.md`): no
  gameplay advantage is ever granted by any paid or earned item.

### Daily quests

Three quests rotate daily, each granting fixed ECHO:

| Quest | Reward |
|---|---|
| Survive 5 matches above tier 4 | 50 ECHO |
| Land 10 pulses on opponents above tier 3 | 50 ECHO |
| Win 1 match | 100 ECHO |

- Quest reset is at **00:00 UTC** (a single global moment; UI displays it in
  the player's local time — see `docs/roadmap.md` / global time handling).
- **Daily cap: 200 ECHO** from quests per player per day (the three quests
  above sum to exactly 200, so the cap is reached by completing all three).

## 7. Skill ceiling (the 30-hour mastery curve)

The depth lives entirely in the timing of PULSE:

- Pulse too early (still small): you don't reach larger opponents.
- Pulse too late (overcommitted to growth): a bigger shard pulses you first.
- Pulse at the wrong angle: the opponent's smaller, faster shard escapes.
- Pulse without positioning: you hit empty space.

Mastery is reading the field — anticipating who is about to pulse, who can be
baited into pulsing early, and who sits at a tier boundary and is therefore
maximally vulnerable. The mechanic has a 30-second floor (anyone can play
immediately) and an approximately 30-hour ceiling (reading opponent behavior
and tier-boundary risk is a skill that keeps deepening).

## 8. Core tension

Every moment poses the same question: "Do I keep gathering, or do I pulse
now?" The answer changes with every nearby shard's behavior. Each round
produces 50–200 of these micro-decisions. The brain remembers the ones it got
wrong. The brain demands another round. This single repeating question is the
entire retention engine of the game — no external dopamine hooks are needed
because the core loop itself is the hook.

## 9. Five-second onboarding (summary)

Full frame-by-frame spec: see the T=0ms through T=5000ms timeline below.
There is no tutorial screen and no text wall. First 10 seconds of gameplay
**is** the tutorial.

| Time | Event |
|---|---|
| T=0ms | Landing: VOID background, CYAN "ÆON.IO" logo, single "PLAY" button. Nothing else. |
| T=0–500ms | First paint: ≤50KB gzipped JS bundle loads; ambient canvas animates behind the menu. |
| T=~800ms | Click PLAY: menu fades (180ms ease-out), WS connection initiates. |
| T=1000–1500ms | Spawn: shard appears with elastic-out spawn animation (overshoot 1.15, settle 280ms); camera zooms in over 300ms; CALM music stem fades in over 1.2s. |
| T=1500–4500ms | Tutorial-by-doing: a faint AMBER arrow (30% opacity, first-spawn-ever only) points at the nearest Mote; first 200ms of movement has 110% acceleration for a "responsive" first impression; first Mote pickup plays a pluck at A4 with an AMBER particle burst and the arrow disappears. |
| T=4500ms | If the player hasn't pulsed yet, a spacebar glyph ("⎵") pulses gently bottom-center for 2 seconds. |
| T=5000ms | Full experience: no more hints. After the first PULSE, both onboarding hints are written to localStorage and never shown again. |

**Onboarding success metrics** (measured as histograms via `/metrics`):
- < 10% of first-time players quit before T=30s.
- > 80% of first-time players land at least one Mote in their first match.
- > 60% of first-time players fire their first PULSE within 60s.
- > 40% of first-time players return for a second match.

## 10. Reward curves

Reward is engineered to be **skill-correlated and variable, never
time-pressured**:

- **Kill reward (1 ECHO)** is small and frequent — the base drip that rewards
  aggression, but capped by the natural ceiling of `N-1` kills possible per
  match.
- **Survive reward (5 ECHO)** is a single large per-match reward for
  patience and positioning — 5x a single kill, rewarding the alternate
  playstyle (turtling/growing) equally to aggression.
- **Top-3 bonus ([3,2,1] ECHO)** rewards relative placement even without a
  win, keeping mid-table finishers engaged instead of walking away with
  nothing.
- **Daily quests (50/50/100, 200/day cap)** create a session off-ramp: once
  the cap is hit, further grinding yields no additional currency, which is a
  deliberate anti-compulsion design (see LAW 23 / ethical dopamine in
  `docs/monetization.md`) — the game does not want you to grind past
  satisfaction.
- The full inflow bound (≤305 ECHO/match, ≤200/day quests) and the sink total
  (2,350 ECHO across the earned catalog) together produce an intended ~7-day
  unlock curve for a skilled, consistent player. See `docs/economy-proof.md`
  for the exact derivation.

There is no randomized reward (no loot boxes), so "variable reward" here
means variable in outcome (kills, placement) but never variable in the
sense of gambling — every ECHO grant traces to a specific, auditable,
skill-gated achievement (invariant I19, see `docs/anticheat.md`).
