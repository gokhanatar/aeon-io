# Global Content Moderation

## Principle

Names and emotes are filtered against a multi-language catalog, with
normalization to defeat transliteration attacks.

## The pipeline (`shared/src/moderation/`)

1. **INPUT** — raw user-supplied string (proposed username, friend code
   label, etc.).
2. **NORMALIZE** (`normalize.ts`):
   - Unicode NFKC normalization (compose canonical forms).
   - Lowercase folding via locale-aware `toLowerCase` (CLDR rules).
   - Diacritic stripping (NFD then strip combining marks).
   - Repeated-character collapse ("aaaaa" → "aa").
3. **TRANSLITERATION FOLDING** (`transliteration.ts`):
   - Cyrillic-to-Latin lookalike folding: "а" → "a", "е" → "e", "о" → "o",
     "р" → "p", "с" → "c", "у" → "y", etc.
   - Greek-to-Latin lookalike folding: similar treatment.
   - Mathematical-alphanumeric symbol folding (Unicode block U+1D400+).
   - Full-width to half-width folding.
   - This step lets us catch "fυck", "fаck", etc.
4. **PROFANITY CHECK** (`profanity.ts`):
   - Multi-language catalog (en, es, pt, fr, de, it, ja, ko, ru, pl, tr, ar
     at MVP — 12 languages).
   - Catalog is plain JSON; each entry has a language tag.
   - Match is substring-based on the normalized form.
   - Match returns the language of detection (for logging).
5. **RESULT** — pass / fail. On fail, the system generates a
   procedurally-generated noun-adjective name and shows it to the user as
   "this name was unavailable; we suggest ___".

## Pipeline diagram

```
raw input
   │
   ▼
NFKC normalize
   │
   ▼
locale-aware lowercase (CLDR)
   │
   ▼
diacritic strip (NFD → strip combining marks)
   │
   ▼
repeat-collapse ("aaaaa" → "aa")
   │
   ▼
Cyrillic → Latin lookalike folding
   │
   ▼
Greek → Latin lookalike folding
   │
   ▼
math-alphanumeric folding (U+1D400+)
   │
   ▼
full-width → half-width folding
   │
   ▼
substring match against 12-language profanity catalog
   │
   ├── pass → name accepted
   └── fail → procedurally-generated noun-adjective name suggested
```

## Catalog hygiene

- Catalogs are reviewed by native speakers (post-MVP).
- MVP ships with a curated baseline that errs on the side of
  false-positives.
- False positives are appealable (rare in MVP because the system just
  generates a different name; the user can manually retry).
- Catalog language coverage at MVP: English, Spanish, Portuguese, French,
  German, Italian, Japanese, Korean, Russian, Polish, Turkish, Arabic (12
  languages).
- Each catalog entry is a JSON object with `{ term, language }`; the catalog
  file is diffable and reviewable in normal pull requests.

## Emote policy

- The 12 fixed emotes are pre-authored and reviewed against the cultural
  audit (`docs/cultural-audit.md`).
- No free-form text in MVP — emotes are the only non-name expressive
  channel, and they are a closed, curated set.

## Report flow (works across languages)

- In-match report button → server log with reporter ID, reported ID, match
  ID, and a **±15-second replay window** centered on the reported moment.
- Admin queue (server-rendered HTML) sortable by report density.
- Admin actions are audit-logged.

## Admin panel i18n

- MVP admin panel is **English-only** (operator language) — this is a
  deliberate MVP scope reduction, not a player-facing limitation.
- Reports surface the player names in their original form; the admin can see
  the normalized form alongside it, so English-only tooling can still
  correctly interpret reports about non-Latin-script names.

## Build-time enforcement

`cultural-audit.spec.ts` (cross-referenced from `docs/cultural-audit.md`)
asserts the procedurally-generated name word lists contain no flagged
tokens, in addition to the palette and cosmetic-catalog checks.
