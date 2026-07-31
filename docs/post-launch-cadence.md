# Post-Launch Operational Cadence

The 48-hour launch playbook (`docs/launch-48h.md`) is the sprint. This is
the marathon: four inflection points — Day 30, Day 90, Day 180, Day 365 —
each with specific decisions to make based on specific data.

## Day 30 — The First Inflection

By Day 30, the game has either retained players or hasn't. The data will
speak.

### Metrics to interpret

- Day-30 retention curve: what % of Day-0 players returned in days 1, 7,
  14, 30?
- Per-region retention: any region underperforming the global average?
- Per-tier-of-play retention: do players who reach tier 4+ retain better?
  (Hint: they will. The mechanic to investigate is what stops players
  from reaching tier 4+.)
- Average session length: shorter than **8 minutes** is a problem.
- Matchmaker wait times by region.
- Compliance incidents: target **0**.

### Decisions to make at Day 30

- Should onboarding be tweaked? (Look at first-PULSE timing distribution.)
- Should bot difficulty be tuned? (Look at win rates by tier.)
- Are any cosmetics dominating purchase volume? (Not a problem — but it
  informs the next 30 cosmetics.)
- Has any region hit the Tier-2 threshold for a dedicated server? Plan
  the next region.

### Action items

- Write `docs/day-30-retrospective.md`.
- Publish a community post: "30 days of ÆON — what we've learned."
- Push one targeted tuning patch (**NOT** a feature; tuning only).

## Day 90 — The Second Room

By Day 90, if retention is healthy, expand the game's bounds.

### Content additions (the first post-launch content patch)

- **10 new cosmetics** added (5 earned, 5 premium). Following the v5
  catalog naming conventions and cultural audit.
- **One new daily quest type** added (e.g., "Win without taking damage").
- **Map variants:** 3 visual themes for the arena (palette-shifted),
  rotating weekly. NO gameplay change between them.

### Technical additions

- If retention warrants, deploy a **second server region** (e.g.,
  US-East or AP-Southeast based on player distribution).
- Replay-of-the-day system goes live on the landing page.
- Auto-generated GIF clips (MP4 → GIF conversion if technically feasible
  at this scale, otherwise stay with `.aeon-clip` exports).

### Compliance / Operations

- First DSA transparency report drafted (EU requirement — even small
  platforms benefit from the practice).
- First SBOM published publicly.
- First security disclosures responded to (if any received).

## Day 180 — The Third Axis

By Day 180, the game is either a healthy community or it isn't. Decide
whether to invest deeper or harvest. Branch on DAU:

### If thriving (≥ 1,000 DAU sustained)

- Add competitive ranked mode (separate matchmaker bracket).
- Add seasonal events (4 per year, 2 weeks each, cosmetic rewards).
- Open the creator partnership program properly (creator codes — the
  friend-code substrate already exists, see `docs/streamer.md`).
- Hire first community manager (or first contributor outside the founder).

### If stable (~100–1000 DAU)

- Continue cadence: 10 new cosmetics per quarter.
- Add 1 new mechanic experiment (separate game mode) — measure retention
  impact carefully.
- Do not over-invest in unmeasured features.

### If declining

- Run a player survey (Discord + in-game).
- Identify the top 3 friction points by mention.
- Patch those, exclusively, for the next 30 days.
- Re-evaluate at Day 210.

## Day 365 — The First Year

A year in is the moment to write the public retrospective.

### `docs/year-one.md` template

- What worked.
- What didn't.
- What we learned that we'd do differently.
- What's planned for year two.

### Health check

- Are all 200 (now 250) DoD boxes still ticked? (Has anything drifted?)
- Is the codebase still passing every test it shipped with?
- Is the compliance matrix still current? (Laws change; check every entry.)
- Is the cultural audit still valid? (Symbols shift in meaning; check the
  symbol catalog.)
- Are dependencies still pinned? Has the SBOM been regenerated?

### Decisions for year two

- **Architecture:** does the single-Node-process MVP still serve, or is
  room-sharding needed?
- **Monetization:** is the cosmetic-only model holding up financially? If
  not, what's the next ethical move?
- **Community:** have player-named cosmetics shipped? Are players invested
  in the next iteration?

## The Principle Behind the Cadence

Most games either over-invest post-launch (adding features that dilute
the core) or under-invest (vanishing under the weight of their own
success). The ÆON cadence is **measured patience**: 30/90/180/365
inflection points, each with specific decisions to make based on specific
data — not vibes.
