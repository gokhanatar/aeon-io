# ÆON.IO — Monetization

Cosmetics only. Three tiers: free unlockables (skill-gated), earned
cosmetics (time/skill-gated via ECHO), and premium cosmetics (paid). **No
gameplay advantage is ever sold — ever.** No loot boxes, no randomized
reward contents, no FOMO timers on purchasable items.

## 1. LAW 4 — Fairness

> No paid item provides any gameplay advantage. Cosmetics may change
> appearance, name color, trail effects, death animation — never speed,
> damage, range, health, or visibility of other players.

LAW 4 applies identically to **paid and earned** items — an EARNED cosmetic
bought with grinded ECHO has exactly the same fairness constraint as a
PREMIUM cosmetic bought with money. There is no tier of the shop, free,
earned, or premium, where a purchase or unlock changes: movement speed,
PULSE charge time, PULSE growth rate or lethal radius, hitbox size, ÆTHER
gain rate, or the visibility of any entity to any player. Every cosmetic is
audited against this list before it ships (the "LAW 4 fairness audit," §5).

## 2. The 30-cosmetic catalog

Cosmetics are procedural (no asset files) and shown in the shop UI grouped
by tier, in this order.

### FREE tier (10 items — skill/gameplay-milestone unlock, 0 ECHO)

Unlock notification is a brief CYAN flash + small stinger sound; no FOMO
timer, no expiring unlock window.

| # | Name | Concept | Unlock |
|---|---|---|---|
| 01 | Default | The base CYAN shard | Always equipped at first spawn |
| 02 | Drift | Slow rotating shard, default outline | Play 1 match |
| 03 | Spiral | Particles trail behind in a tight spiral | Reach tier 3 in one match |
| 04 | Quartz | Subtle facet highlights on the shard polygon | Survive 5 matches |
| 05 | Bloom | Outer glow doubled (extra bloom on emissive) | Win 1 match |
| 06 | Trail | A long fading trail behind the shard | Land 25 pulses |
| 07 | Halo | A thin ring orbits the shard 8px out | Reach tier 5 in one match |
| 08 | Whisper | Movement sound is quieter (audio cosmetic) | Survive 100 total minutes |
| 09 | Spark | Small sparkle particles on Mote pickup | Collect 1,000 Motes total |
| 10 | Echo | Brief CYAN afterimage on movement | Win 10 matches |

### EARNED tier (10 items — bought with ECHO, 100–500 each)

| # | Name | Concept | ECHO Cost |
|---|---|---|---|
| 11 | Frost | Pale cyan-white shard with a frosted texture (procedural) | 100 |
| 12 | Ember | Warm amber shard with internal glow flicker | 100 |
| 13 | Rune | Inner geometric pattern slowly rotates in the shard center | 150 |
| 14 | Storm | Crackling micro-particles inside the shard outline | 150 |
| 15 | Tide | The shard outline gently breathes in/out (2% scale) | 200 |
| 16 | Pulse-Wave-Ring | The pulse visual is doubled — only your pulses | 200 |
| 17 | Drift-Trail | Trail is longer and softer | 250 |
| 18 | Bloom-Bright | Pulse fires with a brief extra bloom | 300 |
| 19 | Constellation | 3 small satellite dots orbit your shard | 400 |
| 20 | Phoenix | Death animation includes a 1-second ember-shower | 500 |

Total EARNED-tier catalog cost: **100+100+150+150+200+200+250+300+400+500 =
2,350 ECHO** (see `docs/economy-proof.md` for the closure derivation this
figure feeds into).

### PREMIUM tier (10 items — real money, $0.99–$4.99)

Each has a unique, subtle motion signature recognizable to skilled
observers. None affect gameplay.

| # | Name | Concept | Price | Unique motion |
|---|---|---|---|---|
| 21 | Prism | Shard refracts inner light into a faint rainbow | $0.99 | Subtle hue shift on movement |
| 22 | Eclipse | Shard is dark with a thin glowing outline | $0.99 | Outline brightens on motion |
| 23 | Aurora | VIOLET + CYAN gradient inside the shard | $1.49 | Gradient slowly rotates |
| 24 | Filament | Trail is a glowing thin filament with subtle wave | $1.49 | Filament has gentle physics |
| 25 | Nebula | Shard interior contains soft VIOLET cloud | $1.99 | Cloud drifts slowly |
| 26 | Comet | Long bright trail with sparkling particles | $1.99 | Particles persist longer |
| 27 | Quasar | Bright pulsing center, intermittent flares | $2.99 | Flare timed to pulse charge |
| 28 | Singularity | Shard appears to bend light around it (visual only) | $2.99 | Light-bend rotates |
| 29 | Origin | Shard outline appears to draw itself each second | $3.99 | Outline animation loops |
| 30 | ÆON (Founder's edition) | First 1,000 owners get a unique badge | $4.99 | Unique shimmer signature |

The ÆON/Founder's badge is a permanent, one-time cosmetic marker (not a
recurring or seasonal item) awarded to the first 1,000 purchasers of item
#30 — after the 1,000th purchase, item #30 remains purchasable at the same
price but without the badge; this is disclosed in the shop UI, not a hidden
countdown or artificial scarcity mechanic.

All cosmetic visuals are procedural (no asset files, no textures). The shop
preview renders the cosmetic live in a 200×200 inset. Equip is instant and
persists in both localStorage and the server-side account record (server is
still authoritative for what is actually equipped in a match — a client
cannot spoof an unowned cosmetic into a match, per LAW 1).

## 3. Pricing display and the MVP no-charge notice

Premium-tier prices are shown via `Intl.NumberFormat` using the player's
detected region for a local-currency-equivalent display.

**MVP behavior:** the "Buy" button initiates the `PaymentProvider` interface
flow. In MVP this resolves to a Stripe-stub adapter that **never makes an
external call** and simulates checkout success after a 500ms delay. Every
premium-tier screen in the MVP displays the explicit notice:

> **"MVP — no charge applied"**

This notice is not fine print — it is a first-class, always-visible UI
element on any screen where a real-money purchase button appears, so no
player can be confused into believing a live charge occurred. Cosmetics
granted through the stub are real (persist to the account) even though no
money moved; this lets the full economy and shop flow be validated
end-to-end before a live payment adapter is switched in post-MVP (see
`docs/roadmap.md`).

## 4. No loot boxes, no FOMO

- Every cosmetic has a fixed, disclosed price or unlock condition, visible
  in the shop before any commitment — never a randomized contents reveal.
- No purchase-only "limited time" cosmetics ship in MVP; nothing in the
  catalog above is sold with an artificial countdown.
- No "log in daily or lose your streak" punishment mechanic exists anywhere
  in the game.
- Daily quests (see `docs/design.md` §6) reward play without penalizing a
  missed day — there is no streak to lose, only ECHO to optionally earn.
- Variable reward (ECHO from kills/placement) is always skill-correlated,
  never chance-based — see the "ethical dopamine" doctrine referenced from
  the design principles; this is a structural choice, not a marketing claim.

## 5. LAW 4 fairness audit

Every one of the 30 cosmetics above was reviewed against a single fixed
checklist before being added to the catalog. The audit record for each item
confirms it does **not** modify: movement speed or acceleration, PULSE
charge duration, PULSE growth rate or maximum lethal radius, shard hitbox
size, ÆTHER value of Motes/Debris collected, aether gain rate, tier
thresholds, or any other player's ability to see this player's true
position/state (i.e. no cosmetic can function as camouflage that degrades
opponent information below what the base game provides).

Every cosmetic that *does* touch a gameplay-adjacent surface (e.g. #16
Pulse-Wave-Ring visually doubles the pulse's *ring rendering*, not its
lethal radius or timing; #08 Whisper reduces the *player's own* movement
sound volume, not any information available to opponents, who still receive
the same audio cue regardless of the wearer's cosmetic) has an explicit
one-line justification recorded confirming the change is presentation-only.
This audit is a standing gate: no future cosmetic (post-MVP additions, see
`docs/roadmap.md`) ships without passing the same checklist.
