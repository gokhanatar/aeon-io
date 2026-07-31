# ÆON.IO — Incident Post-Mortem Template

Copy this template for every incident (per `docs/runbook.md` §5, step 7 —
every incident gets a post-mortem, including caught-but-non-obvious
near-misses). Blameless: the goal is a corrected system, not an assigned
fault. Fill in every section; do not delete a section because it feels
inapplicable — write "N/A: <reason>" instead, so the omission is visible and
deliberate rather than silent.

---

## Incident summary

- **Title:**
- **Date/time (UTC) — start:**
- **Date/time (UTC) — detected:**
- **Date/time (UTC) — resolved:**
- **Duration of player-visible impact:**
- **Severity:** (choose one — Critical / High / Medium / Low; define per the
  scale used in `docs/runbook.md`)
- **Author(s):**
- **Status:** Draft / Under review / Final

## Impact

- **Who was affected:** (all players / one region / a specific player
  segment / internal only)
- **What broke, from the player's point of view:**
- **Quantified impact:** (e.g. rooms drained, matches marked interrupted,
  ECHO refund-flagged, players disconnected, duration of degraded netcode
  tier)
- **Was any LAW or invariant violated?** (list the specific LAW number or
  invariant ID, e.g. "invariant I18: C(t) ≤ THEORETICAL_CEILING was
  violated for 4 minutes")

## Detection

- **How was this detected?** (alert name / metric that fired / player
  report / manual observation)
- **Time from start to detection:**
- **Was detection fast enough?** If not, what signal should have fired
  earlier, and is that gap now closed (link the follow-up item)?

## Timeline (all times UTC)

| Time | Event |
|---|---|
| | |
| | |
| | |

## Root cause

- **Proximate cause:** (the immediate technical trigger)
- **Root cause:** (the underlying reason the proximate cause was possible —
  a design gap, a missing test, a budget that was quietly relaxed, a
  missing invariant, etc.)
- **Why existing defenses didn't catch this earlier:** (which layer of the
  bug-prevention stack — types, static analysis, invariants, unit,
  property-based, mutation, fuzz, differential, chaos, load/soak, e2e,
  visual regression, accessibility gate, bundle-size gate, production
  observability — should have caught this, and why it didn't)

## Resolution

- **Immediate mitigation applied:**
- **Permanent fix:** (link to the commit/PR)
- **Was the standard deploy procedure followed?** (`docs/runbook.md` §4) If
  not, why not, and what was the risk taken?

## What went well

-
-

## What went poorly

-
-

## Follow-up actions

| Action | Owner | Due | Status |
|---|---|---|---|
| | | | |
| | | | |

Every follow-up action must map to one of: a new test (unit / property-based
/ fuzz / chaos / load), a new or tightened invariant, a new metric or alert
threshold, a runbook update, or a design/docs update. "Be more careful" is
not an acceptable follow-up action on its own.

## Related documents

- Linked metrics/dashboard views:
- Linked logs (event names, time range):
- Linked replay/audit references (if a specific match or player session is
  relevant):
- Linked prior post-mortems (if this is a recurrence):
