# Edge Cases, Failure Modes & Chaos Scenarios

This document catalogs the v3-new edge cases, failure modes, and chaos
scenarios added on top of the v2 baseline. (v2 entries are unchanged and
live in the earlier catalog; only the v3 additions are reproduced here in
full, per spec.)

## Edge Case Catalog (v3 additions)

| Edge Case | Resolution |
|---|---|
| Player joins exactly at match-end | Queued for next match; sees "next round in N seconds" instead of an error. |
| Player redeems a friend code that points to a closed room | Friendly fallback: "room ended, joining random match" with a 2-sec banner. |
| Client clock jumps backward (NTP correction mid-session) | Server-authoritative clock continues; client smooths visual time. |
| Server clock leap-second adjustment | Simulation uses monotonic clock (`performance.now()` server-side), not wall clock. |
| Player exports a replay with a now-banned account | Replay still works for offline viewing; cannot be re-uploaded as "their" content. |
| Two players have identical scores at match end | Tiebreak by earlier-spawn time, then by deterministic player-ID hash. |
| Bloom shader unavailable (low-end device) | Graceful degradation to no-bloom mode; detected by a canvas feature test on boot. |

## Failure Mode Catalog (v3 additions)

| Failure Mode | Mitigation |
|---|---|
| "Streamer accidentally shows other player's screen" | Not possible: spectator mode shows only public room state (enforced by the no-op input validator — see `docs/streamer.md`). |
| "Replay export leaks sensitive metadata" | Strip everything from the replay except seed + input stream + protocol version; no IPs, no UAs, no PII. |
| "Crash report ingest becomes attack vector" | Rate limited per IP (**10/min**), max payload **4KB**, requires a valid protocol version, sanitized before storage. |
| "Bloom blows up GPU on integrated graphics" | Feature-detected at boot, fallback to no-bloom; documented in `docs/observability.md`. |

## Chaos Engineering Scenarios (v3 additions)

1. **Kill the bloom shader mid-frame** → assert fallback to no-bloom.
2. **Server invariant violation during a tick** → assert the tick
   continues, an alert is raised, and the room is not corrupted.
3. **Mutation testing weak spot** → assert Stryker fails CI if the
   mutation score drops below **90%** on critical paths (see
   `docs/bugs-by-construction.md` Layer 6).
4. **Crash report endpoint receives an attack stream** → assert the
   circuit breaker opens and the server is unaffected (ties directly to
   the crash-report failure mode above: 10/min per-IP rate limit, 4KB
   payload cap).

## Cross-References

- Spectator privacy enforcement: `docs/streamer.md` (Spectator Mode,
  no-op input validation).
- Replay metadata stripping: `docs/streamer.md` (Replay Export) and
  `docs/viral.md` (`.aeon-clip` format — seed + inputs + version only).
- Bloom feature detection and fallback: `docs/visual.md` (Post-Processing
  — BLOOM).
- Mutation score gate: `docs/bugs-by-construction.md` (Layer 6 — Mutation
  Testing).
- Replay verification bit-identity guarantee: `docs/invariants.md` (I24).
