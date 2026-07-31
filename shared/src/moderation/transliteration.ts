// ÆON v5 — Moderation pipeline step 2: transliteration folding (GLOBAL
// CONTENT MODERATION). Catches lookalike-substitution evasion of the
// profanity filter: "fυck", "fаck", mathematical-bold "𝐟𝐮𝐜𝐤", etc.
// Codepoint-safe: iterates via Array.from so surrogate pairs stay intact.

// Cyrillic → Latin lookalikes (visually near-identical glyphs).
const CYRILLIC_LOOKALIKES: ReadonlyMap<string, string> = new Map([
  ['а', 'a'],
  ['е', 'e'],
  ['о', 'o'],
  ['р', 'p'],
  ['с', 'c'],
  ['у', 'y'],
  ['х', 'x'],
  ['к', 'k'],
  ['в', 'b'],
  ['м', 'm'],
  ['н', 'h'],
  ['т', 't'],
  ['и', 'u'],
  ['ѕ', 's'],
  ['і', 'i'],
  ['ј', 'j'],
  ['ԁ', 'd'],
  ['ɡ', 'g'],
]);

// Greek → Latin lookalikes.
const GREEK_LOOKALIKES: ReadonlyMap<string, string> = new Map([
  ['α', 'a'],
  ['β', 'b'],
  ['ε', 'e'],
  ['η', 'n'],
  ['ι', 'i'],
  ['κ', 'k'],
  ['ν', 'v'],
  ['ο', 'o'],
  ['ρ', 'p'],
  ['τ', 't'],
  ['υ', 'u'],
  ['χ', 'x'],
  ['ω', 'w'],
  ['σ', 'o'],
  ['ς', 's'],
]);

// Leet-speak digit/symbol substitutions.
const LEET_LOOKALIKES: ReadonlyMap<string, string> = new Map([
  ['0', 'o'],
  ['1', 'i'],
  ['3', 'e'],
  ['4', 'a'],
  ['5', 's'],
  ['7', 't'],
  ['8', 'b'],
  ['@', 'a'],
  ['$', 's'],
]);

const LOOKALIKE_MAP: ReadonlyMap<string, string> = new Map([
  ...CYRILLIC_LOOKALIKES,
  ...GREEK_LOOKALIKES,
  ...LEET_LOOKALIKES,
]);

// Fullwidth ASCII variants (U+FF01-FF5E) map to standard ASCII (U+0021-007E)
// by a fixed offset of 0xFEE0.
const FULLWIDTH_START = 0xff01;
const FULLWIDTH_END = 0xff5e;
const FULLWIDTH_TO_ASCII_OFFSET = 0xfee0;

// Mathematical Alphanumeric Symbols (U+1D400-1D7FF): each style is a
// contiguous run of 26 uppercase + 26 lowercase letters (52 codepoints),
// except italic styles which omit codepoints already assigned elsewhere in
// Letterlike Symbols (plain italic h, and the "mathematical italic" set
// skips h at U+1D455 — reserved), and the digit styles (10 codepoints each)
// starting at U+1D7CE. We model each alphabetic run explicitly by base
// offset, and digits by their own bases.
interface MathAlphaRun {
  readonly start: number; // first codepoint of the A-Z run
  readonly length: number; // number of codepoints present (52 normally)
}

const MATH_ALPHA_RUNS: readonly MathAlphaRun[] = [
  { start: 0x1d400, length: 52 }, // bold
  { start: 0x1d434, length: 52 }, // italic (has a gap at 'h' handled below)
  { start: 0x1d468, length: 52 }, // bold italic
  { start: 0x1d49c, length: 52 }, // script (has gaps handled below)
  { start: 0x1d4d0, length: 52 }, // bold script
  { start: 0x1d504, length: 52 }, // fraktur (has gaps handled below)
  { start: 0x1d538, length: 52 }, // double-struck (has gaps handled below)
  { start: 0x1d56c, length: 52 }, // bold fraktur
  { start: 0x1d5a0, length: 52 }, // sans-serif
  { start: 0x1d5d4, length: 52 }, // sans-serif bold
  { start: 0x1d608, length: 52 }, // sans-serif italic
  { start: 0x1d63c, length: 52 }, // sans-serif bold italic
  { start: 0x1d670, length: 52 }, // monospace
];

// Codepoints within the alphabetic block that are reserved/unassigned
// (fall back to pre-existing Letterlike Symbols characters) and must be
// skipped when folding by arithmetic offset — since they never appear as
// literal input in this block, they are simply excluded from folding.
const MATH_ALPHA_GAPS: ReadonlySet<number> = new Set([
  0x1d455, 0x1d49d, 0x1d4a0, 0x1d4a1, 0x1d4a3, 0x1d4a4, 0x1d4a7, 0x1d4a8,
  0x1d4ad, 0x1d4ba, 0x1d4bc, 0x1d4c4, 0x1d506, 0x1d50b, 0x1d50c, 0x1d515,
  0x1d51d, 0x1d53a, 0x1d53f, 0x1d545, 0x1d547, 0x1d548, 0x1d549, 0x1d551,
]);

const MATH_DIGIT_BASES: readonly number[] = [
  0x1d7ce, // bold
  0x1d7d8, // double-struck
  0x1d7e2, // sans-serif
  0x1d7ec, // sans-serif bold
  0x1d7f6, // monospace
];

const LATIN_UPPER_A = 0x41;
const LATIN_LOWER_A = 0x61;

/** Folds a single mathematical-alphanumeric-symbols codepoint to its base ASCII letter/digit, or returns undefined. */
function foldMathAlphanumeric(codePoint: number): string | undefined {
  if (MATH_ALPHA_GAPS.has(codePoint)) return undefined;

  for (const run of MATH_ALPHA_RUNS) {
    const offset = codePoint - run.start;
    if (offset >= 0 && offset < run.length) {
      const base = offset < 26 ? LATIN_UPPER_A : LATIN_LOWER_A;
      const letterOffset = offset < 26 ? offset : offset - 26;
      return String.fromCodePoint(base + letterOffset).toLowerCase();
    }
  }

  for (const digitBase of MATH_DIGIT_BASES) {
    const offset = codePoint - digitBase;
    if (offset >= 0 && offset < 10) {
      return String.fromCodePoint(0x30 + offset);
    }
  }

  return undefined;
}

/** Folds Cyrillic/Greek/fullwidth/mathematical-alphanumeric/leet-speak lookalikes to their base Latin form. */
export function foldLookalikes(s: string): string {
  const chars = Array.from(s);
  const folded = chars.map((ch) => {
    const codePoint = ch.codePointAt(0);
    if (codePoint === undefined) return ch;

    if (codePoint >= FULLWIDTH_START && codePoint <= FULLWIDTH_END) {
      return String.fromCodePoint(codePoint - FULLWIDTH_TO_ASCII_OFFSET);
    }

    if (codePoint >= 0x1d400 && codePoint <= 0x1d7ff) {
      const mathFolded = foldMathAlphanumeric(codePoint);
      if (mathFolded !== undefined) return mathFolded;
    }

    return LOOKALIKE_MAP.get(ch) ?? ch;
  });

  return folded.join('');
}
