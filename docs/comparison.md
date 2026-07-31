# ÆON.IO — Comparative Analysis

How ÆON.IO positions against the five games that defined and popularized the
.io genre, followed by an honest accounting of what this project does and
does not claim to guarantee.

## Agar.io (2015, Matheus Valadares)

**What it got right:** instant onboarding (the original 5-second rule this
genre is built on), a fluid and visceral core mechanic (eat-or-be-eaten),
genuine social tension (alliance and betrayal between players in the same
arena), and spectacle that scales with the player's own progress (you
literally watch yourself grow on screen).

**What it got wrong, over time:** no meaningful anti-cheat (the game was
overrun by mass-bot farming), gameplay inflation through pay-to-win (paid
larger starting cells directly bought a competitive edge), and aging
technology that never modernized.

**ÆON improvements:** LAW 4 makes pay-to-win structurally impossible (no
paid item ever affects gameplay, audited item-by-item). Anti-cheat is
foundational from Phase 6 of the build, not a retrofit — server-authoritative
simulation plus statistical anomaly detection close the mass-bot vector Agar
never solved. A modern binary protocol with delta compression replaces the
aging tech stack entirely.

## Slither.io (2016, Steve Howse)

**What it got right:** an even simpler mechanic than Agar, addictive
risk/reward tension (cut your own tail short or play cautiously), and tight
moment-to-moment visual feedback.

**What it got wrong:** gameplay became repetitive after roughly 30 minutes
of play with no deepening mechanic; cosmetics felt flat and disconnected
from any sense of earned progress; there was no spectator value for anyone
watching rather than playing.

**ÆON improvements:** meta-progression (30-cosmetic catalog across
free/earned/premium tiers, tied to skill-gated unlocks) gives cosmetics
earned meaning rather than flat decoration. Skill brackets in matchmaking
keep matches meaningful past the first session. Daily quests give a natural
session off-ramp instead of pure repetition. Spectator mode and an
engineered ≥1 clip-worthy moment per match give the game spectator value
Slither never built.

## Diep.io (2016, Matheus Valadares again)

**What it got right:** meaningful choice through tank classes, real build
variety, a genuinely deep skill ceiling, and a progression curve that felt
satisfying at every level.

**What it got wrong:** onboarding was complex — the class tree confused new
players before they understood the base mechanic; the late game became
grindy; mobile UX was clearly an afterthought rather than a first-class
target.

**ÆON improvements:** deliberately no class tree — a single elegant
mechanic (PULSE) carries the entire skill ceiling instead of requiring
players to learn a branching system before they can compete. Touch-first
mobile design is a day-one requirement (design constraint 2), not a
retrofit. The reward curve (ECHO inflow/outflow bounds, see
`docs/economy-proof.md`) is tuned to stay smooth rather than flattening into
grind at any point in the ~7-day unlock curve.

## Surviv.io (2017, sold to Kongregate)

**What it got right:** successfully brought battle-royale structure into
the .io space; weapons and gear created real depth; map design and zone
shrinking created sustained tension.

**What it got wrong:** heavy asset loading slowed first paint; the game
eventually ran into server-consolidation issues; anti-cheat struggled to
keep pace.

**ÆON improvements:** sub-50KB gzipped first-paint JS (design constraint
15) — there is no asset pipeline at all, since every visual is procedural/
SDF-based (design constraint 5), which structurally prevents the
heavy-asset problem from recurring. Single-VPS deployability ($5–10/month,
one `deploy.sh`) avoids the server-consolidation trap by design. Procedural
audio (Tone.js/Web Audio, no audio files) removes another asset-loading
category entirely.

## Krunker.io (2018, Sidney de Vries)

**What it got right:** genuine 3D rendering in-browser at 60FPS, fast pace
of play, and a mod-friendly culture that built community engagement.

**What it got wrong:** cosmetic monetization drifted toward
gameplay-adjacent territory over time (persistent rumors of paid skins with
smaller-hitbox visual bias); cheaters proliferated as the 3D rendering
surface made client-side validation harder to fully trust.

**ÆON improvements:** 2D vector rendering, chosen specifically for
unimpeachable rendering speed and to remove any hitbox-asymmetry attack
surface a 3D model's silhouette could introduce — cosmetics in ÆON cannot
alter hitbox, only appearance, and this is audited per-item (LAW 4 fairness
audit, `docs/monetization.md` §5), closing exactly the gap that generated
Krunker's persistent rumor problem.

## The pattern

Every successful .io game in this lineage succeeded on the same three
things — instant clarity, a fluid core mechanic, and engineered
spectacle — and every one of them failed, over time, on the same three
things: anti-cheat, monetization integrity, and accessibility. ÆON.IO
treats those three as foundational architecture decided at design time
(LAW 1, LAW 4, LAW 5), not as afterthoughts to patch in once the failure
becomes visible to players.

## Honest limitations

What this design and build process cannot guarantee, stated plainly rather
than glossed over:

- **Genre-defining originality.** The design locks the genre itself (.io,
  authoritative-server, gather-grow-fight). A true creative leap into a new
  genre requires human creative judgment beyond what a specified build can
  produce; what this process produces is a polished, complete, faithfully
  executed instance of an existing genre — not a new one.
- **Player-base acquisition.** A great game is not the same thing as
  marketing reach. `docs/roadmap.md` and the 48-hour launch playbook
  document the first 48 hours of operational readiness, but actual
  virality depends on creator pickup and organic spread that are outside
  this project's control.
- **Scale beyond 1,000 CCU.** The MVP architecture — a single Node.js
  process with in-memory pub/sub — scales comfortably to roughly 1,000
  concurrent users. Beyond that requires room sharding across multiple
  processes, which is explicitly out of MVP scope (see `docs/roadmap.md`
  for the documented, not-yet-built path).
- **Perfectly fair matchmaking with fewer than 50 players online.** With
  small populations, skill brackets necessarily fold into wider bands; bots
  fill empty slots to keep matches viable, but a genuinely skilled player
  will still out-pace the bot baseline in a thin population. This is
  documented as an expected, not a hidden, limitation.
- **Cross-region low latency.** The MVP is single-region by design (see
  `docs/netcode.md` §6 and `docs/regions.md`). Multi-region requires an
  actual server fleet and region-aware matchmaking; the migration path is
  documented but explicitly not built in MVP.
- **Mobile-app-store presence.** The MVP is browser-first. A Capacitor (or
  equivalent) native wrap is feasible post-MVP but is not in this project's
  MVP scope — see `docs/roadmap.md`.

These limitations are documented here deliberately, so that expectations
set by the rest of this documentation set match what actually ships in the
MVP, rather than what the broader design envelope makes theoretically
possible.
