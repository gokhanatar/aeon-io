// ÆON v5 — Moderation pipeline steps 3-5: profanity catalog, check, and
// fallback-name generation (GLOBAL CONTENT MODERATION). Catalog errs on
// the side of false positives per MVP policy; native-speaker review is a
// post-MVP catalog-hygiene task.

import { normalizeName } from './normalize.js';
import { foldLookalikes } from './transliteration.js';

/** Multi-language profanity catalog; each entry is already in normalized lowercase form. */
export const PROFANITY_CATALOG: Record<string, readonly string[]> = {
  en: [
    'fuck',
    'shit',
    'bitch',
    'asshole',
    'cunt',
    'nigger',
    'faggot',
    'retard',
    'whore',
    'slut',
    'bastard',
    'dick',
    'piss',
    'cock',
  ],
  es: [
    'puta',
    'mierda',
    'gilipollas',
    'cabron',
    'joder',
    'coño',
    'pendejo',
    'maricon',
    'zorra',
    'chinga',
    'verga',
    'culero',
  ],
  pt: [
    'puta',
    'merda',
    'caralho',
    'foda',
    'buceta',
    'viado',
    'corno',
    'desgraca',
    'porra',
    'cacete',
    'piranha',
  ],
  fr: [
    'merde',
    'putain',
    'connard',
    'salope',
    'enculé',
    'batard',
    'pute',
    'con',
    'foutre',
    'nique',
    'niquer',
  ],
  de: [
    'scheisse',
    'arschloch',
    'hurensohn',
    'fotze',
    'wichser',
    'schlampe',
    'fick',
    'hure',
    'missgeburt',
    'spast',
  ],
  it: [
    'cazzo',
    'stronzo',
    'puttana',
    'vaffanculo',
    'merda',
    'troia',
    'coglione',
    'bastardo',
    'fanculo',
    'testadicazzo',
  ],
  ja: [
    'baka',
    'ばか',
    'kuso',
    'くそ',
    'shine',
    'しね',
    'chikusho',
    'ちくしょう',
    'busu',
    'ぶす',
    'yarichin',
    'やりちん',
    'kutabare',
    'くたばれ',
  ],
  ko: [
    'ssibal',
    '씨발',
    'gaesaekki',
    '개새끼',
    'byeongsin',
    '병신',
    'jotgatda',
    '좆같다',
    'mishin',
    '미친',
    'jashik',
    '자식',
  ],
  ru: [
    'blyat',
    'блять',
    'suka',
    'сука',
    'khuy',
    'хуй',
    'pizdec',
    'пиздец',
    'yebat',
    'ебать',
    'muda',
    'мудак',
    'gandon',
    'гандон',
  ],
  pl: ['kurwa', 'chuj', 'pierdole', 'jebac', 'skurwysyn', 'dupek', 'gnida', 'suka', 'pierdolony'],
  tr: ['siktir', 'orospu', 'yarrak', 'amk', 'gotveren', 'piç', 'pezevenk', 'sikeyim', 'ibne'],
  ar: [
    'kalb',
    'كلب',
    'kharra',
    'خرا',
    'sharmuta',
    'شرموطة',
    'zib',
    'زب',
    'manyak',
    'منياك',
    'ahbal',
    'أهبل',
    'khara',
    'خرا',
  ],
  universal: ['nazi', 'hitler', 'isis', 'kike', 'chink', 'spic'],
};

// Curated culturally-neutral word lists for fallback name generation.
// Exported (not just internal) so cultural-audit.spec.ts can assert the
// full catalog passes auditNames without duplicating the list.
export const ADJECTIVES: readonly string[] = [
  'Brave',
  'Quiet',
  'Swift',
  'Lucid',
  'Calm',
  'Bold',
  'Keen',
  'Vivid',
  'Deft',
  'Sharp',
  'Bright',
  'Steady',
  'Silent',
  'Rapid',
  'Gentle',
  'Fierce',
  'Clever',
  'Nimble',
  'Wise',
  'Loyal',
  'Daring',
  'Serene',
  'Vast',
  'Subtle',
];

export const NOUNS: readonly string[] = [
  'Orbit',
  'Shard',
  'Vector',
  'Prism',
  'Comet',
  'Nebula',
  'Quasar',
  'Drift',
  'Beacon',
  'Pulse',
  'Current',
  'Signal',
  'Echo',
  'Horizon',
  'Spiral',
  'Filament',
  'Aurora',
  'Tide',
  'Ember',
  'Frost',
  'Ripple',
  'Halo',
  'Rune',
  'Cascade',
];

/** Runs the full normalize → fold → substring-match pipeline against every catalog. */
export function checkName(raw: string): { pass: boolean; language?: string; match?: string } {
  const normalized = normalizeName(raw);
  const folded = foldLookalikes(normalized);

  for (const [language, words] of Object.entries(PROFANITY_CATALOG)) {
    for (const word of words) {
      const foldedWord = foldLookalikes(normalizeName(word));
      if (folded.includes(foldedWord)) {
        return { pass: false, language, match: word };
      }
    }
  }

  return { pass: true };
}

const FALLBACK_SUFFIX_MODULUS = 100;
// Bounds the deterministic retry walk below; ADJECTIVES.length * NOUNS.length
// * FALLBACK_SUFFIX_MODULUS covers every combination this function can ever
// produce, so this loop always terminates without needing a random fallback.
const FALLBACK_MAX_ATTEMPTS = ADJECTIVES.length * NOUNS.length * FALLBACK_SUFFIX_MODULUS;

/** Deterministically generates a culturally-neutral adjective-noun fallback name from a numeric seed. */
export function generateFallbackName(seed: number): string {
  const positiveSeed = Math.abs(Math.trunc(seed));

  for (let attempt = 0; attempt < FALLBACK_MAX_ATTEMPTS; attempt += 1) {
    // Walk deterministically from the seed so a fold-collision (e.g. a
    // numeric suffix leet-folding into a letter run that happens to embed a
    // catalog substring) is skipped in favor of the next candidate, without
    // ever introducing non-determinism.
    const candidateSeed = positiveSeed + attempt;
    const adjIndex = candidateSeed % ADJECTIVES.length;
    const nounIndex = Math.trunc(candidateSeed / ADJECTIVES.length) % NOUNS.length;
    const suffix = candidateSeed % FALLBACK_SUFFIX_MODULUS;
    const adjective = ADJECTIVES[adjIndex] ?? 'Brave';
    const noun = NOUNS[nounIndex] ?? 'Orbit';
    const suffixStr = suffix.toString().padStart(2, '0');
    const candidate = `${adjective}${noun}${suffixStr}`;

    if (checkName(candidate).pass) return candidate;
  }

  // Unreachable in practice: the curated word lists contain no catalog
  // substrings on their own (verified by cultural-audit.spec.ts), so the
  // loop above always finds a passing candidate well before exhausting.
  return `${ADJECTIVES[0] ?? 'Brave'}${NOUNS[0] ?? 'Orbit'}00`;
}
