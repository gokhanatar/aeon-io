// ÆON v5 — Per-jurisdiction compliance rule coverage (GLOBAL COMPLIANCE
// MATRIX + GLOBAL CHILD SAFETY).
import { describe, it, expect } from 'vitest';
import {
  consentAgeForRegion,
  isUnderAge,
  isGatedRegion,
  DEFAULT_CONSENT,
} from '../src/compliance.js';

describe('consentAgeForRegion', () => {
  it('DE → 16', () => {
    expect(consentAgeForRegion('DE')).toBe(16);
  });

  it('US → 13', () => {
    expect(consentAgeForRegion('US')).toBe(13);
  });

  it('BE → 13', () => {
    expect(consentAgeForRegion('BE')).toBe(13);
  });

  it('TR → 13', () => {
    expect(consentAgeForRegion('TR')).toBe(13);
  });

  it('unknown region "XX" → 16 (most conservative default)', () => {
    expect(consentAgeForRegion('XX')).toBe(16);
  });

  it('is case-insensitive', () => {
    expect(consentAgeForRegion('de')).toBe(16);
    expect(consentAgeForRegion('us')).toBe(13);
  });
});

describe('isUnderAge', () => {
  const NOW_2026 = Date.UTC(2026, 0, 1);

  it('someone born exactly consentAge years ago is NOT under-age', () => {
    // US consent age is 13; born 2013 → turns 13 in 2026.
    expect(isUnderAge(2013, NOW_2026, 'US')).toBe(false);
  });

  it('someone born fewer than consentAge years ago IS under-age', () => {
    // US consent age is 13; born 2014 → only 12 years elapsed.
    expect(isUnderAge(2014, NOW_2026, 'US')).toBe(true);
  });

  it('someone born well before consentAge years ago is NOT under-age', () => {
    expect(isUnderAge(1990, NOW_2026, 'DE')).toBe(false);
  });

  it('boundary respects region-specific consent age (DE=16 vs US=13)', () => {
    // Born 2012: 14 years old in 2026 → under-age in DE (16) but not US (13).
    expect(isUnderAge(2012, NOW_2026, 'DE')).toBe(true);
    expect(isUnderAge(2012, NOW_2026, 'US')).toBe(false);
  });
});

describe('DEFAULT_CONSENT', () => {
  it('is minimum-necessary-only', () => {
    expect(DEFAULT_CONSENT).toEqual({
      necessary: true,
      analytics: false,
      purchaseTracking: false,
    });
  });
});

describe('isGatedRegion', () => {
  it('CN is gated', () => {
    expect(isGatedRegion('CN')).toBe(true);
  });

  it('US is not gated', () => {
    expect(isGatedRegion('US')).toBe(false);
  });

  it('unknown region is not gated by default', () => {
    expect(isGatedRegion('XX')).toBe(false);
  });
});
