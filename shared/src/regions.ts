// ÆON v5 — Regional latency tiers (docs §4 "Regional Latency Targets").
// Single-region MVP server (EU); tiers drive lag-compensation window and
// snapshot cadence hints so far-RTT players stay playable, not broken.

import {
  LAG_COMP_WINDOW_MS,
  LAG_COMP_WINDOW_HIGH_LATENCY_MS,
  HIGH_LATENCY_THRESHOLD_MS,
} from './constants.js';

export type RegionTier = 1 | 2 | 3 | 4;

export interface RegionInfo {
  readonly code: string;
  readonly tier: RegionTier;
  readonly lagCompMs: number;
}

// Tier-1 (≤80ms one-way, smooth): EU west/east, UK, North Africa, Middle East.
const TIER_1_CODES = [
  // EU member states
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
  // UK
  'GB',
  // North Africa
  'EG',
  'LY',
  'TN',
  'DZ',
  'MA',
  'SD',
  // Middle East
  'AE',
  'SA',
  'QA',
  'KW',
  'BH',
  'OM',
  'IL',
  'JO',
  'LB',
  'IQ',
  'IR',
  'YE',
] as const;

// Tier-2 (80-150ms, mild prediction artifacts): US, CA, Central Africa,
// India, Southeast Asia, Brazil.
const TIER_2_CODES = [
  'US',
  'CA',
  // Central Africa
  'CD',
  'CG',
  'CM',
  'CF',
  'GA',
  'GQ',
  'TD',
  'AO',
  'IN',
  // Southeast Asia
  'ID',
  'MY',
  'PH',
  'SG',
  'TH',
  'VN',
  'MM',
  'KH',
  'LA',
  'BN',
  'TL',
  'BR',
] as const;

// Tier-3 (150-250ms, noticeable but core loop intact): East Asia, AU/NZ,
// Argentina, South Africa.
const TIER_3_CODES = ['JP', 'KR', 'CN', 'AU', 'NZ', 'AR', 'ZA'] as const;

const TIER_MAP: ReadonlyMap<string, RegionTier> = new Map([
  ...TIER_1_CODES.map((c): [string, RegionTier] => [c, 1]),
  ...TIER_2_CODES.map((c): [string, RegionTier] => [c, 2]),
  ...TIER_3_CODES.map((c): [string, RegionTier] => [c, 3]),
]);

/** Full region table for every code we classify; unknown codes default to Tier 4 at lookup time. */
export const REGION_TIERS: readonly RegionInfo[] = Array.from(TIER_MAP.entries()).map(
  ([code, tier]) => ({
    code,
    tier,
    lagCompMs: tier === 3 ? LAG_COMP_WINDOW_HIGH_LATENCY_MS : LAG_COMP_WINDOW_MS,
  }),
);

/** Resolves an ISO-3166 alpha-2 country code to its RTT tier; unknown/pacific-island codes are Tier 4. */
export function tierForCountry(code: string): RegionTier {
  return TIER_MAP.get(code.toUpperCase()) ?? 4;
}

/** Picks the lag-compensation window (ms) for a measured round-trip time, per the netcode budget. */
export function lagCompForRtt(rttMs: number): number {
  return rttMs > HIGH_LATENCY_THRESHOLD_MS ? LAG_COMP_WINDOW_HIGH_LATENCY_MS : LAG_COMP_WINDOW_MS;
}

/** Snapshot cadence and client interpolation delay recommended for a region tier. */
export function matchmakingHint(tier: RegionTier): { snapshotHz: number; interpDelayMs: number } {
  if (tier === 4) return { snapshotHz: 10, interpDelayMs: 200 };
  if (tier === 3) return { snapshotHz: 20, interpDelayMs: 150 };
  return { snapshotHz: 20, interpDelayMs: 100 };
}
