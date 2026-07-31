# Trademark & Naming

## Principle

The name "ÆON" must be cleared in major-jurisdiction trademark databases
before launch in those jurisdictions. If a jurisdiction is contested, ÆON
launches under the fallback name "AEON" (with the same logo, since AEON
renders as the same letters).

## Honest disclosure

**Trademark clearance search was NOT performed as part of this build.** This
document records the required methodology and the list of registries that
must be searched before any commercial launch. Every jurisdiction below is
marked **unverified — search required before commercial launch**. Nothing in
this repository should be read as a legal clearance opinion. A qualified
trademark attorney should be engaged before committing to a public,
monetized launch under the "ÆON" mark in any jurisdiction.

## Search methodology (to be executed before commercial launch)

For each registry below, search for the terms: **"ÆON"**, **"AEON"**, **"AEON
IO"**, **"ÆON.IO"**, in the relevant Nice Classification classes:

- **Class 9** — downloadable software, computer game software.
- **Class 41** — entertainment services, providing online games.

Both exact-match and confusingly-similar-mark searches should be run (word
mark, not just exact string), since trademark conflicts often hinge on
phonetic or visual similarity rather than exact string identity.

## Registries to search

| Registry | Jurisdiction | Status |
|---|---|---|
| USPTO (United States Patent & Trademark Office) | United States | unverified — search required before commercial launch |
| EUIPO (European Union Intellectual Property Office) | European Union | unverified — search required before commercial launch |
| WIPO (World Intellectual Property Organization, Madrid System) | International (Madrid Protocol members) | unverified — search required before commercial launch |
| JPO (Japan Patent Office) | Japan | unverified — search required before commercial launch |
| CNIPA (China National Intellectual Property Administration) | China | unverified — out of scope for MVP (China is gated per `docs/launch-strategy.md`); search still required before any future China launch |
| KIPO (Korean Intellectual Property Office) | South Korea | unverified — search required before commercial launch |
| INPI (Instituto Nacional da Propriedade Industrial) | Brazil | unverified — search required before commercial launch |
| IP Australia | Australia | unverified — search required before commercial launch |
| TPI / Türk Patent ve Marka Kurumu | Turkey | unverified — search required before commercial launch |
| IPONZ (Intellectual Property Office of New Zealand) | New Zealand | unverified — search required before commercial launch |
| CIPO (Canadian Intellectual Property Office) | Canada | unverified — search required before commercial launch |
| IP India (Office of the Controller General of Patents, Designs & Trade Marks) | India | unverified — search required before commercial launch |

## Documented outcomes format (to be filled in once searches are run)

`docs/trademark.md` should be updated, per jurisdiction, into one of three
buckets before commercial launch:

- **Cleared jurisdictions** — launch as "ÆON".
- **Conflicted jurisdictions** — launch as fallback "AEON".
- **Pending jurisdictions** — launch and monitor (mark applied for, no
  conflict found yet, decision not final).

At present, every jurisdiction listed above is in none of these buckets —
all are unverified.

## Æ ligature fallback

- The character "Æ" (U+00C6 / U+00E6) is supported by most modern fonts and
  rendering pipelines, but not all (especially on older Android, some
  Chinese browsers, some legacy SMS pipelines).
- All UI code that displays the game name must use the system font stack and
  verify rendering. The HTML `<title>` tag uses "AEON.IO" for maximum
  compatibility (search results, OS task switchers, etc.).
- The logo SVG includes both forms; the renderer chooses based on detected
  font support.
- If a region or platform consistently fails to render "Æ", the build for
  that region uses "AEON" everywhere — a single config flag, not a code
  change.

## Æ → AEON fallback is a constant, not a refactor

The game's name is referenced in exactly one place in code: the title
constant in `shared/src/constants.ts`. It also appears in `README.md` and in
`docs/`, and in environment variables used for branding strings. No name
string is hardcoded in UI components, server responses, or elsewhere — every
surface reads from the single constant. If trademark research surfaces a
conflict that requires switching to the "AEON" fallback (or a full rename),
the change is:

1. Update `shared/src/constants.ts`'s title constant.
2. Update the logo SVG's active variant flag.
3. No other code changes required.

This is a deliberate architectural decision so that a legal/naming outcome
never becomes an engineering blocker.

## Domain strategy

- **Primary:** `aeon.io` (if available; otherwise alternatives like
  `playaeon.io`, `aeongame.io`).
- **Defensive:** register the same name on `.com`, `.net`, `.gg`, `.app`, and
  any region-specific TLDs that are commercially significant (e.g.,
  country-code TLDs for Tier-1 launch markets once trademark clearance is
  confirmed there).
- This is documented as a checklist; actual domain registration is a manual
  step outside this prompt's / this codebase's scope, and is not performed
  as part of this documentation task.

### Domain checklist (manual, pre-launch)

- [ ] `aeon.io` — check availability, register if free.
- [ ] `aeon.com` — defensive registration.
- [ ] `aeon.net` — defensive registration.
- [ ] `aeon.gg` — defensive registration (gaming-relevant TLD).
- [ ] `aeon.app` — defensive registration.
- [ ] Country-code TLDs for confirmed-cleared Tier-1 markets (e.g., `.de`,
      `.co.uk`, `.com.br`, `.com.tr`) — register only after trademark
      clearance confirms the name is safe to use in that market.
- [ ] Fallback domains under "aeongame" / "playaeon" if `aeon.io` is
      unavailable.

## Change-of-name protocol

If trademark research surfaces a conflict that requires a name change in one
or more jurisdictions, the codebase supports it with a single config flag
because the game's name is referenced only in: `README.md`, `docs/`, env
vars, and the title constant in `shared/src/constants.ts`. No name appears
hardcoded in 100 places, so a rename is a documentation-and-constant change,
not a refactor.
