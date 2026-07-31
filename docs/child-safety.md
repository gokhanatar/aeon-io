# Global Child Safety

## Principle

Children deserve protection by default. Adults can unlock features they
want. Defaults are always conservative.

## Age gate (`client/src/compliance/age-gate.ts`)

- On first launch (no localStorage record), an age gate is shown.
- The user enters their **birth year only** (no day / month — minimal data,
  see `docs/compliance-decisions.md` #20).
- The gate uses the most-conservative age-of-consent for the detected
  region:

| Region | Minimum age | Basis |
|---|---|---|
| EU member states | 13–16 depending on state (Belgium = 13, Germany = 16, etc.) | GDPR Art. 8 per-state digital consent age |
| United States | 13 | COPPA |
| Brazil | 13 | LGPD (online services) |
| China | 14 | PIPL (full implementation out of MVP) |
| Japan | 16 | APPI |
| South Korea | 14 | PIPA |
| Turkey | 13 | KVKK (contextual) |
| Region unknown | 16 | Most conservative default across all reviewed jurisdictions |

## Under-age behavior

An under-age user **is permitted to play** — the game is age-appropriate by
design (see `docs/cultural-audit.md` and the global character neutrality
principle).

An under-age user **CANNOT**:

1. Create a passkey-protected username (stays as a guest token).
2. Initiate any purchase (the shop hides the premium tier entirely).
3. Have any non-essential data collected.
4. Send reports that require identity continuity.

Under-age users get the **same gameplay experience** minus those four
restrictions. There is no separate "kid mode" with different cosmetics or
different content — see "no targeted content" below.

## China minor regulations (out-of-MVP note)

China has specific rules for minors: max 90 minutes/day play time, no play
after 22:00, weekday vs weekend caps for under-18. These are **out of MVP
scope**, because China itself is out of MVP scope (see
`docs/launch-strategy.md` — China is a Gated Market requiring ICP filing,
real-name verification, NPPA content review, and a game license). The
compliance-flag system is architected so these China-specific rules could be
added later as another regional flag set, without a redesign — but no
China-specific playtime logic exists in this codebase today.

## Parental deletion

A parent can email a stated contact address to request deletion of a
minor's account. The admin panel has a **"minor-deletion" workflow** that
processes the request within **24 hours** — this is the COPPA-required
prompt-deletion expectation in the US, and is used as the global SLA for all
regions per the most-conservative-default principle (see
`docs/compliance-decisions.md` #6 and #14).

## No targeted content

- Under-age users receive identical gameplay; no kid-specific monetization,
  no "kid mode" with different cosmetics.
- This is intentional: kid-targeted monetization is the abuse pattern that
  child-safety regulation exists to prevent. Treating everyone equally
  avoids ever building that pattern in the first place.

## Age-gate tests (`age-gate.spec.ts`)

- Region detected as DE → minimum age 16.
- Region detected as US → minimum age 13.
- Region unknown → minimum age 16.
- Under-age user cannot reach the purchase UI.
- Under-age user cannot create a username.

## Relationship to the compliance matrix

This document is the child-safety-specific view of the broader jurisdiction
matrix in `docs/compliance.md`. The numbered rationale for each specific age
threshold and restriction is recorded in `docs/compliance-decisions.md`
(decisions #7, #8, #9, #14, #20).
