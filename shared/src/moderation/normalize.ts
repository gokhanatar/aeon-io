// ÆON v5 — Moderation pipeline step 1: normalization (GLOBAL CONTENT
// MODERATION). Prepares a raw user string for lookalike folding + profanity
// matching. Only literal regexes are used — user input never becomes a
// regex pattern (anti-pattern #24).

// Matches three-or-more repeats of any single character, e.g. "aaaaa".
const REPEATED_CHAR_RE = /(.)\1{2,}/gu;
// Matches any Unicode combining mark (diacritics) once a string is in NFD form.
const COMBINING_MARK_RE = /\p{M}/gu;
// Matches runs of whitespace to collapse to a single space.
const WHITESPACE_RUN_RE = /\s+/gu;

/** Normalizes a raw user-supplied string: NFKC, lowercase, diacritic-strip, repeat-collapse, whitespace-collapse. */
export function normalizeName(raw: string): string {
  const nfkc = raw.normalize('NFKC');
  const lower = nfkc.toLowerCase();
  const nfd = lower.normalize('NFD');
  const stripped = nfd.replace(COMBINING_MARK_RE, '');
  const collapsedRepeats = stripped.replace(REPEATED_CHAR_RE, '$1$1');
  const trimmed = collapsedRepeats.trim();
  const collapsedWhitespace = trimmed.replace(WHITESPACE_RUN_RE, ' ');
  return collapsedWhitespace;
}
