# Easter Eggs

Tasteful surprises that do not affect competitive integrity. Exactly
three easter eggs are engineered into ÆON.IO.

## 1. The Third-Victory Glint

- On a player's **3rd consecutive victory** in a session, the victory
  screen has a tiny golden glint particle that disappears in **800ms**.
- Visible **only to the player**.
- Gives observant returning players a "you saw it too?" moment.

## 2. The Countdown Flourish

- Every **100th match** a player plays (in their personal counter), the
  pre-match countdown plays a slightly different stinger — **1 semitone
  higher**.
- Subtle. Players notice on Discord and form theories.

## 3. The Quiet Room

- If a player joins a room at exactly **03:33 server time (UTC)**, a
  brief **3-note motif** plays at spawn instead of the usual spawn cue.
- **Once per night, globally** — this is a shared, rate-limited event,
  not a per-player trigger.
- The motif is in a different key — **D minor** — than the rest of the
  soundtrack (which is centered on A minor / A Phrygian; see
  `docs/audio.md`).

## No-Competitive-Impact Rule

**None of these three eggs affect gameplay.** Each is purely cosmetic or
auditory:

- No stat, timer, hitbox, damage value, or matchmaking outcome is altered
  by any egg's trigger condition or its firing.
- Each egg is either player-local (glint, visible only to that player) or
  globally rate-limited (quiet room, once per night) so it cannot be
  farmed or weaponized competitively.
- All three are seen-by-some, missed-by-most, and form the kind of myth
  that grows a community — not a mechanical advantage.
