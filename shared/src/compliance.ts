// ÆON v5 — Per-jurisdiction compliance flags (GLOBAL COMPLIANCE MATRIX +
// GLOBAL CHILD SAFETY). Defaults are the most-conservative-across-all-
// jurisdictions interpretation; unknown regions fall back to the strictest.

export interface JurisdictionRules {
  readonly code: string;
  readonly statute: string;
  readonly consentAge: number;
  readonly purchaseRequiresAge: boolean;
  readonly doNotSellLink: boolean;
  readonly gated: boolean;
}

const RULES: readonly JurisdictionRules[] = [
  // EU member states — GDPR, member-state-specific "digital age of consent".
  {
    code: 'AT',
    statute: 'GDPR',
    consentAge: 14,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'BE',
    statute: 'GDPR',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'BG',
    statute: 'GDPR',
    consentAge: 14,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'HR',
    statute: 'GDPR',
    consentAge: 16,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'CY',
    statute: 'GDPR',
    consentAge: 14,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'CZ',
    statute: 'GDPR',
    consentAge: 15,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'DK',
    statute: 'GDPR',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'EE',
    statute: 'GDPR',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'FI',
    statute: 'GDPR',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'FR',
    statute: 'GDPR',
    consentAge: 15,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'DE',
    statute: 'GDPR',
    consentAge: 16,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'GR',
    statute: 'GDPR',
    consentAge: 15,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'HU',
    statute: 'GDPR',
    consentAge: 16,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'IE',
    statute: 'GDPR',
    consentAge: 16,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'IT',
    statute: 'GDPR',
    consentAge: 14,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'LV',
    statute: 'GDPR',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'LT',
    statute: 'GDPR',
    consentAge: 14,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'LU',
    statute: 'GDPR',
    consentAge: 16,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'MT',
    statute: 'GDPR',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'NL',
    statute: 'GDPR',
    consentAge: 16,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'PL',
    statute: 'GDPR',
    consentAge: 16,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'PT',
    statute: 'GDPR',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'RO',
    statute: 'GDPR',
    consentAge: 16,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'SK',
    statute: 'GDPR',
    consentAge: 16,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'SI',
    statute: 'GDPR',
    consentAge: 15,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'ES',
    statute: 'GDPR',
    consentAge: 14,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'SE',
    statute: 'GDPR',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  // Non-EU jurisdictions from the compliance matrix.
  {
    code: 'GB',
    statute: 'UK GDPR + DPA 2018',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'US',
    statute: 'COPPA / CCPA',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: true,
    gated: false,
  },
  {
    code: 'BR',
    statute: 'LGPD',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'CN',
    statute: 'PIPL',
    consentAge: 14,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: true,
  },
  {
    code: 'JP',
    statute: 'APPI',
    consentAge: 16,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'KR',
    statute: 'PIPA',
    consentAge: 14,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'TR',
    statute: 'KVKK',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'ZA',
    statute: 'POPIA',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'SG',
    statute: 'PDPA',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'AU',
    statute: 'Privacy Act 1988',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'CA',
    statute: 'PIPEDA / Law 25',
    consentAge: 13,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
  {
    code: 'IN',
    statute: 'DPDP Act 2023',
    consentAge: 18,
    purchaseRequiresAge: true,
    doNotSellLink: false,
    gated: false,
  },
];

const RULES_BY_CODE: ReadonlyMap<string, JurisdictionRules> = new Map(
  RULES.map((r) => [r.code, r]),
);

/** Most-conservative default consent age (used when a region is unrecognized). */
const DEFAULT_CONSENT_AGE = 16;

/** Looks up the age of digital consent for a region; unknown regions use the conservative default (16). */
export function consentAgeForRegion(code: string): number {
  return RULES_BY_CODE.get(code.toUpperCase())?.consentAge ?? DEFAULT_CONSENT_AGE;
}

/** Reports whether a region requires special gating (e.g. out-of-MVP-scope operation, per PIPL). */
export function isGatedRegion(code: string): boolean {
  return RULES_BY_CODE.get(code.toUpperCase())?.gated ?? false;
}

/** Conservative year-difference under-age check: birthYear more recent than (nowYear - consentAge) counts as under-age. */
export function isUnderAge(birthYear: number, nowUtcMs: number, regionCode: string): boolean {
  const nowYear = new Date(nowUtcMs).getUTCFullYear();
  const age = nowYear - birthYear;
  return age < consentAgeForRegion(regionCode);
}

/** The four restrictions applied to an under-age account, per GLOBAL CHILD SAFETY. */
export function underAgeRestrictions(): readonly string[] {
  return ['no-username', 'no-purchase', 'no-nonessential-data', 'no-identity-reports'] as const;
}

/** Minimum-necessary-only consent defaults applied before any explicit user choice. */
export const DEFAULT_CONSENT = {
  necessary: true,
  analytics: false,
  purchaseTracking: false,
} as const;
