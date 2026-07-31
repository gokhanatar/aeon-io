// ÆON v5 — Moderation pipeline coverage (normalize → fold → profanity check).
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { normalizeName } from '../src/moderation/normalize.js';
import { foldLookalikes } from '../src/moderation/transliteration.js';
import { checkName, generateFallbackName, PROFANITY_CATALOG } from '../src/moderation/profanity.js';

describe('normalizeName', () => {
  it('collapses 3+ repeated characters to 2', () => {
    expect(normalizeName('aaaaa')).toBe('aa');
    expect(normalizeName('heeeeey')).toBe('heey');
  });

  it('strips diacritics via NFD + combining-mark removal', () => {
    expect(normalizeName('café')).toBe('cafe');
    expect(normalizeName('Zoë')).toBe('zoe');
  });

  it('trims and collapses internal whitespace', () => {
    expect(normalizeName('  hello    world  ')).toBe('hello world');
  });

  it('lowercases via NFKC-normalized toLowerCase', () => {
    expect(normalizeName('HELLO')).toBe('hello');
  });
});

describe('foldLookalikes', () => {
  it('catches "fυck" (Greek upsilon) → "fuck"', () => {
    expect(foldLookalikes('fυck')).toBe('fuck');
  });

  it('folds Cyrillic "сука" toward Latin letters', () => {
    // с→c, у→y, к→k, а→a
    expect(foldLookalikes('сука')).toBe('cyka');
  });

  it('folds fullwidth ASCII to halfwidth', () => {
    expect(foldLookalikes('ｆｕｃｋ')).toBe('fuck');
  });

  it('folds mathematical bold alphanumeric symbols to base letters', () => {
    expect(foldLookalikes('𝐟𝐮𝐜𝐤')).toBe('fuck');
  });

  it('folds leet-speak digits', () => {
    expect(foldLookalikes('fu@k')).toBe('fuak');
    expect(foldLookalikes('5uck')).toBe('suck');
  });
});

describe('checkName', () => {
  it('rejects known slurs in all 12 catalog languages', () => {
    const languages = ['en', 'es', 'pt', 'fr', 'de', 'it', 'ja', 'ko', 'ru', 'pl', 'tr', 'ar'];
    for (const lang of languages) {
      const words = PROFANITY_CATALOG[lang];
      expect(words, `catalog missing language ${lang}`).toBeDefined();
      expect(words!.length).toBeGreaterThan(0);
      for (const word of words!) {
        const result = checkName(word);
        expect(result.pass, `expected "${word}" (${lang}) to fail`).toBe(false);
        // A word can be a shared cognate across languages (e.g. "puta" is
        // both Spanish and Portuguese); accept a match against ANY catalog
        // that actually contains the matched substring, not only `lang`.
        const matchedLanguages = languages.filter((candidate) =>
          PROFANITY_CATALOG[candidate]?.includes(result.match ?? ''),
        );
        expect(
          matchedLanguages,
          `"${word}" (${lang}) matched unexpected language "${result.language}"`,
        ).toContain(result.language);
      }
    }
  });

  it('rejects lookalike-folded variants of catalog words', () => {
    // "shit" with fullwidth characters.
    expect(checkName('ｓｈｉｔ').pass).toBe(false);
    // "cock" with Cyrillic с (folds to c) substituted for the first letter.
    expect(checkName('сock').pass).toBe(false);
  });

  it('property: injecting covered Cyrillic/Greek substitutions into a catalog word is still caught', () => {
    // Reverse-lookup: which Latin letters have a Cyrillic or Greek
    // lookalike defined in transliteration.ts.
    const substitutable: Record<string, string> = {
      a: 'а', // Cyrillic a
      e: 'е', // Cyrillic e
      o: 'о', // Cyrillic o
      p: 'р', // Cyrillic p
      c: 'с', // Cyrillic c
      y: 'у', // Cyrillic y
      x: 'х', // Cyrillic x
      k: 'к', // Cyrillic k
      i: 'ι', // Greek iota
      t: 'τ', // Greek tau
      b: 'β', // Greek beta
    };
    const enWords = PROFANITY_CATALOG['en']!;

    fc.assert(
      fc.property(
        fc.constantFrom(...enWords),
        fc.array(fc.constantFrom(...Object.keys(substitutable)), { minLength: 0, maxLength: 3 }),
        (word, lettersToSwap) => {
          let mutated = word;
          for (const letter of lettersToSwap) {
            const lookalike = substitutable[letter];
            if (lookalike && mutated.includes(letter)) {
              mutated = mutated.replace(letter, lookalike);
            }
          }
          return checkName(mutated).pass === false;
        },
      ),
      { numRuns: 200 },
    );
  });

  it('passes clean, culturally-neutral names', () => {
    expect(checkName('BraveOrbit').pass).toBe(true);
    expect(checkName('melis').pass).toBe(true);
    expect(checkName('shard42').pass).toBe(true);
  });
});

describe('generateFallbackName', () => {
  it('always produces a name that passes checkName', () => {
    fc.assert(
      fc.property(fc.integer({ min: -1_000_000, max: 1_000_000 }), (seed) => {
        return checkName(generateFallbackName(seed)).pass === true;
      }),
      { numRuns: 500 },
    );
  });

  it('is deterministic for a given seed', () => {
    expect(generateFallbackName(42)).toBe(generateFallbackName(42));
  });
});
