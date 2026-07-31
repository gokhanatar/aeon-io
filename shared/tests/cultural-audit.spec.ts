// ÆON v5 — Cross-cultural design audit coverage.
import { describe, it, expect } from 'vitest';
import { auditPalette, auditNames } from '../src/cultural-audit.js';
import { PALETTE } from '../src/palette.js';
import { ADJECTIVES, NOUNS } from '../src/moderation/profanity.js';

const COSMETIC_NAMES = [
  'Default',
  'Drift',
  'Spiral',
  'Quartz',
  'Bloom',
  'Trail',
  'Halo',
  'Whisper',
  'Spark',
  'Echo',
  'Frost',
  'Ember',
  'Rune',
  'Storm',
  'Tide',
  'Pulse-Wave-Ring',
  'Drift-Trail',
  'Bloom-Bright',
  'Constellation',
  'Phoenix',
  'Prism',
  'Eclipse',
  'Aurora',
  'Filament',
  'Nebula',
  'Comet',
  'Quasar',
  'Singularity',
  'Origin',
  'ÆON',
];

describe('auditPalette', () => {
  it('the real ÆON palette passes', () => {
    const result = auditPalette(Object.values(PALETTE));
    expect(result.ok).toBe(true);
  });

  it('a red-white-blue triple fails', () => {
    const result = auditPalette(['#FF0000', '#FFFFFF', '#0000FF']);
    expect(result.ok).toBe(false);
  });

  it('a red-white-green triple fails', () => {
    const result = auditPalette(['#FF0000', '#FFFFFF', '#00A651']);
    expect(result.ok).toBe(false);
  });
});

describe('auditNames', () => {
  it('rejects "Crusader"', () => {
    expect(auditNames(['Crusader']).ok).toBe(false);
  });

  it('rejects "flagbearer"', () => {
    expect(auditNames(['flagbearer']).ok).toBe(false);
  });

  it('all 30 cosmetic names pass', () => {
    expect(COSMETIC_NAMES.length).toBe(30);
    const result = auditNames(COSMETIC_NAMES);
    expect(result.ok).toBe(true);
  });

  it('generateFallbackName word lists pass', () => {
    const result = auditNames([...ADJECTIVES, ...NOUNS]);
    expect(result.ok).toBe(true);
  });
});
