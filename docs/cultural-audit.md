# Cross-Cultural Design Audit

## Principle

The game must offend no major culture on its visual, audio, or naming
choices. The 2D geometric vector aesthetic helps enormously, but explicit
audits close the remaining gaps.

## Color symbolism audit

### WHITE

- Western: purity, peace.
- East Asia (especially China, Korea, Japan): death, mourning.
- Some Hindu / South Asian: mourning.

→ **ÆON use:** only as text-on-dark background, never as a primary gameplay
element, never as a celebration color.

### RED

- Western: danger, alert, but also love.
- China: luck, prosperity.
- South Africa: mourning.
- Many cultures: blood, danger.

→ **ÆON use:** danger / damage indicator (cross-cultural agreement on alert
context). Brief use in victory celebration is acceptable.

### GREEN

- Western: nature, success, "go".
- Islam / MENA: sacred, associated with the Prophet.
- Some contexts: jealousy, sickness, poison.

→ **ÆON use:** positive / earn indicator (universally readable). Not used in
religious-iconic shapes (no crescents, no star-and-crescent combinations).

### BLACK

- Western: elegance, but also mourning.
- East Asia: respect / formality.
- Many cultures: night, void.

→ **ÆON use:** background. Universally safe in this context.

### YELLOW

- China: imperial / sacred historically; gold variant for luck.
- Western: caution, sometimes cowardice.
- Latin America: mourning in some contexts.

→ **ÆON use:** avoid as a primary palette color; use sparingly for highlight
only. (Our palette favors warm-amber-orange over pure yellow.)

### PURPLE

- Western: royalty, sometimes mourning.
- Thailand: widowhood.
- Brazil: mourning.
- Catholic: mourning (Lent, Advent).

→ **ÆON use:** avoid as a primary palette color.

## Number symbolism audit

### 4

- East Asia (China, Japan, Korea, Vietnam): unlucky; sounds like "death" in
  several languages.
- Western: neutral.

→ **ÆON use:** avoid as a primary count in UI labels for East Asian locales.
Never name a feature "Set of 4" or "4-Player Mode." (Our matchmaker fills 50
per room, so this doesn't arise naturally.)

### 13

- Western: unlucky (Friday the 13th).
- Italy: 17 is unlucky instead.

→ **ÆON use:** avoid as a tier number, version number for a public release,
or other prominent label.

### 17

- Italy: unlucky (in place of 13).

→ **ÆON use:** avoid alongside 13 in the same set of prominent labeling
decisions — covered by the same "avoid unlucky numbers in prominent labels"
rule.

### 7

- Western, Indian, many: lucky.
- Some Asian contexts: neutral / mixed.

→ **ÆON use:** safe; we use 7 as a default streak threshold.

### 666

- Christian (Western): evil / antichrist.
- Chinese: lucky (sounds like "smooth").

→ **ÆON use:** avoid in any user-facing label.

## Symbol / gesture / icon audit

- NO swastika variants (even ancient symmetric versions; the cost of
  confusion is too high in a global product).
- NO crosses (Christian iconography; risks religious connotation).
- NO crescent + star (Islamic iconography).
- NO Star of David (Jewish iconography).
- NO V-sign / peace sign with hand emoji (in UK/AU/NZ, palm-in V-sign is
  offensive).
- NO thumbs-up (in MENA contexts, can be offensive).
- NO OK-sign (recently appropriated; risks misreading).
- NO flag colors as palette combinations (no red-white-blue tri-band, no
  red-white-green tri-band, no green-white-red tri-band, no
  yellow-red-green tri-band).
- NO national-association iconography.

## Naming audit

- "ÆON" / "AEON" — see `docs/trademark.md`.
- All cosmetic names that ship with MVP go through a cultural-appropriateness
  review (e.g., no item named "Crusader", no item named "Samurai" without due
  care, no item named after a specific national heritage that could be
  appropriating).
- Procedurally-generated player names use a curated noun-adjective catalog
  whose every entry has been reviewed for:
  (a) no slur potential in any major language,
  (b) no religious / political reference,
  (c) no nationality reference.

## Build-time enforcement

`cultural-audit.spec.ts` asserts:

- The palette passes the tri-band check (no three adjacent palette colors
  reproduce a national flag combination).
- The cosmetic catalog passes the naming review (no flagged tokens).
- The procedurally-generated name word lists contain no flagged tokens.

## Palette verdict

ÆON's shipped palette is **CYAN + AMBER + CRIMSON**, deliberately chosen so
no three-color combination reads as a national flag tri-band:

- **CYAN** — primary UI / player-neutral accent. Not a national-flag-coded
  color at this specific hue/saturation combination.
- **AMBER** — positive/earn and highlight accent, replacing pure yellow (see
  yellow audit above) specifically to dodge the imperial/luck/caution
  triple-read of true yellow.
- **CRIMSON** — danger/damage indicator, chosen over pure red to visually
  differentiate from flag-red and from the "luck" connotation of pure
  Chinese red, while preserving the cross-cultural danger/alert reading.
- **VIOLET** — used only as a rare accent (e.g., a single rare-tier cosmetic
  highlight), never as a primary or frequently-seen color, in deference to
  its mourning associations in Thailand, Brazil, and Catholic liturgical
  contexts.

This four-color system was checked against the "no flag colors as palette
combinations" rule: CYAN+AMBER+CRIMSON is not a recognized national tri-band
in any reviewed flag set, and no ordering of these three (plus the rare
VIOLET accent) produces one either.
