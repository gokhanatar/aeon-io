# Community Features

## Principle

Community-facing features should build affection for the game without
creating monetization pressure or requiring any third-party platform
dependency. Every feature here works entirely within ÆON's own systems.

## Player-suggested cosmetic names

- Players may suggest a name for a new cosmetic item.
- Suggestions are **opt-in**: submitting a suggestion requires explicit
  consent to have the name considered and, if used, publicly credited.
- If a suggested name is used, the suggesting player is **credited** — their
  chosen display name is attached to the cosmetic's in-game description
  (e.g., "named by ___").
- Suggested names go through the same cultural-appropriateness review as
  every other cosmetic name (see `docs/cultural-audit.md` naming audit) —
  no exception is made for community-submitted names.
- No monetary reward is attached to a used suggestion — credit only. This
  keeps the feature a goodwill/community-recognition mechanic, not a
  quasi-contest with financial stakes that would need its own compliance
  review (sweepstakes law varies significantly by jurisdiction).

## Replay-of-the-day

- Each day, one standout match replay is selected and featured as a
  **≤12-second landing-page loop**.
- The clip auto-plays muted and loops on the game's landing page, giving new
  visitors an immediate sense of gameplay without requiring them to start a
  match.
- Selection criteria favor visually clear, skillful, and inoffensive
  moments — clips are reviewed against the same content-neutrality standard
  as everything else in the game (no exploiting a moment that could be
  read as mocking a specific player in a way that discourages return play).
- The replay is generated from the same deterministic replay system used
  for match records (see `docs/time-handling.md` — replays are
  input+seed-deterministic, not video recordings), so this feature adds no
  new video-storage infrastructure.

## Quarterly seasonal color rotations

- Every quarter, a rotation of accent colors is introduced across
  cosmetics and UI highlight moments.
- This is **content, not purchase pressure**: the rotation changes what is
  visually fresh and discoverable in the existing free cosmetic pool and in
  the shop's rotating showcase, but it does not create urgency-based
  monetization mechanics (no "buy before it's gone forever" framing, no
  fear-of-missing-out countdown timers).
- Rotated colors are drawn from and checked against the same cultural-color
  audit as the base palette (see `docs/cultural-audit.md`) — a seasonal
  rotation can never introduce a color combination that fails the
  tri-band/flag check or that carries a negative connotation in a major
  reviewed culture.
- Rotations are purely aesthetic refreshes of existing systems (cosmetic
  tinting, UI accent) — no new gameplay mechanic, no pay-to-progress
  element, and no exclusive-forever removal of a previously available
  color from a paying player's existing purchases.

## Why these three features together

All three features reinforce the same design stance found throughout this
documentation set: community engagement is built from ÆON's own
deterministic, privacy-minimal systems (replays, cosmetic naming, palette
rotation) rather than from third-party platform integrations, monetized
urgency mechanics, or any new data collection. None of the three features
requires a new consent flow, a new data field, or a new compliance
obligation beyond what is already documented in `docs/compliance.md`.
