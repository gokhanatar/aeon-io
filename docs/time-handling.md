# Global Time Handling

## Principle

UTC is the only clock that affects logic. Local time is a presentation
concern only.

## Internal clocks

- Server uses `performance.now()` (**monotonic**) for simulation timing.
- Server uses `Date.now()` (wall clock, **UTC**) for absolute event
  timestamps (match start, match end, daily reset).
- Match records store **ISO-8601 UTC timestamps**.
- No internal code ever uses local time for any decision.

## Daily quest reset

- Single global reset at **00:00 UTC**.
- UI shows the reset time in the player's locale via `Intl.DateTimeFormat`.
- **Edge case — extreme timezone offset:** a player who plays at 23:55 in
  UTC-12 sees the reset at 12:00 their local time; the UI shows "Daily
  resets in 5 minutes (12:00 your time)".
- **Edge case — travel:** a traveling player crosses timezones — the reset
  time in their UI updates with their device clock. The reward they earned
  today is unaffected, because reward state is keyed to the UTC day
  bucket, not the device's changing local time.
- **Edge case — DST transition:** handled via `Intl.DateTimeFormat`, which
  is DST-aware; the underlying UTC reset moment never shifts.

## Leaderboards

- Leaderboards reset at **00:00 UTC weekly** (Sunday → Monday transition).
- The global leaderboard is server-side, time-bucketed in UTC.
- Per-player views render the bucket boundary in local time via
  `Intl.DateTimeFormat`.

## Match timing (within a match)

- All match-internal time is monotonic (`performance.now()`); no
  wall-clock dependency.
- Replays are deterministic regardless of wall clock, because they replay
  from a fixed input log + seed, not from timestamps.

## Timezone-edge tests (`time-handling.spec.ts`)

- Players in UTC-12 and UTC+14 both get their daily reset at the correct
  UTC moment.
- A player who travels across a DST boundary mid-match has no state
  corruption.
- A leap-second event does not affect simulation (`performance.now()` is
  monotonic and unaffected by leap-second smearing/insertion).

## Design rationale

Keeping all logic UTC-based and monotonic eliminates an entire category of
bugs (DST jumps duplicating or skipping a reset, travel invalidating today's
progress, leap seconds causing a simulation stutter) without requiring any
region-specific time-handling code. The only region-specific code that
exists is the **display** layer (`Intl.DateTimeFormat` calls), which is
inherently safe because it never feeds back into game logic.
