// ÆON v5 — Cross-cultural design audit (CROSS-CULTURAL DESIGN AUDIT).
// Build-time checks: no national tri-band flag color combos, no unlucky
// numbers surfaced prominently, no religious/national/slur-adjacent naming.

import type { Result } from './result.js';
import { ok, err } from './result.js';
import { PALETTE } from './palette.js';

export type HueBucket =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'cyan'
  | 'blue'
  | 'violet'
  | 'white'
  | 'black';

/** Forbidden national tri-band flag color combinations, as generic hue-bucket triples. */
export const FORBIDDEN_TRIBANDS: readonly [HueBucket, HueBucket, HueBucket][] = [
  ['red', 'white', 'blue'],
  ['red', 'white', 'green'],
  ['green', 'white', 'red'],
  ['yellow', 'red', 'green'],
];

export const UNLUCKY_NUMBERS = {
  eastAsia: [4],
  west: [13, 666],
  italy: [17],
} as const;

export const FORBIDDEN_SYMBOL_KEYWORDS: readonly string[] = [
  'swastika',
  'cross',
  'crescent',
  'star-of-david',
  'flag',
  'thumbs-up',
  'ok-sign',
  'v-sign',
];

const FORBIDDEN_NAME_TERMS: readonly string[] = [
  'crusader',
  'samurai',
  'viking',
  'jihad',
  'reich',
  'soviet',
  'nazi',
  'confederate',
  'crescent',
  'swastika',
];

/** Converts a #rrggbb hex color to [hue(0-360), saturation(0-100), lightness(0-100)]. */
function hexToHsl(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const rInt = Number.parseInt(clean.slice(0, 2), 16);
  const gInt = Number.parseInt(clean.slice(2, 4), 16);
  const bInt = Number.parseInt(clean.slice(4, 6), 16);
  const r = rInt / 255;
  const g = gInt / 255;
  const b = bInt / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) return [0, 0, l * 100];

  const s = delta / (1 - Math.abs(2 * l - 1));

  let h: number;
  if (max === r) {
    h = ((g - b) / delta) % 6;
  } else if (max === g) {
    h = (b - r) / delta + 2;
  } else {
    h = (r - g) / delta + 4;
  }
  h *= 60;
  if (h < 0) h += 360;

  return [h, s * 100, l * 100];
}

// Lightness/saturation thresholds separating achromatic (black/white) from
// chromatic hue buckets. Chosen so VOID (#0A0B14, l≈5.9%) buckets as black
// and WHITE (#F8FAFC, l≈98%) buckets as white despite their slight tints.
const NEAR_BLACK_LIGHTNESS = 15;
const NEAR_WHITE_LIGHTNESS = 90;
const NEAR_GRAY_SATURATION = 12;

/** Maps a hex color to one of nine cross-culturally-relevant hue buckets. */
function hueBucket(hex: string): HueBucket {
  const [h, s, l] = hexToHsl(hex);

  if (l <= NEAR_BLACK_LIGHTNESS) return 'black';
  if (l >= NEAR_WHITE_LIGHTNESS) return 'white';
  if (s <= NEAR_GRAY_SATURATION) return l < 50 ? 'black' : 'white';

  if (h < 15) return 'red';
  if (h < 45) return 'orange';
  if (h < 70) return 'yellow';
  if (h < 165) return 'green';
  if (h < 200) return 'cyan';
  if (h < 255) return 'blue';
  if (h < 330) return 'violet';
  return 'red';
}

/** Checks a palette (hex colors) for forbidden national tri-band combinations across three distinct primaries. */
export function auditPalette(hexes: readonly string[]): Result<true, string> {
  const buckets = new Set(hexes.map(hueBucket));

  for (const [a, b, c] of FORBIDDEN_TRIBANDS) {
    if (buckets.has(a) && buckets.has(b) && buckets.has(c)) {
      return err(`palette contains forbidden tri-band combination: ${a}-${b}-${c}`);
    }
  }

  return ok(true);
}

/** Checks a list of user-facing names for forbidden symbol keywords or national/religious terms. */
export function auditNames(names: readonly string[]): Result<true, string> {
  const flagged = [...FORBIDDEN_SYMBOL_KEYWORDS, ...FORBIDDEN_NAME_TERMS];

  for (const name of names) {
    const lower = name.toLowerCase();
    for (const term of flagged) {
      if (lower.includes(term)) {
        return err(`name "${name}" contains forbidden term "${term}"`);
      }
    }
  }

  return ok(true);
}

// Self-check (executed at module load, not just in tests): the real ÆON
// palette must always pass its own audit. A failure here is a build-time
// bug in the palette or the bucket logic, not a runtime user error.
{
  const selfCheck = auditPalette(Object.values(PALETTE));
  if (!selfCheck.ok) {
    throw new Error(`cultural-audit self-check failed: ${selfCheck.error}`);
  }
}
