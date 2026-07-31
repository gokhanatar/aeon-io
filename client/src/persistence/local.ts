// ÆON v5 — schema-versioned localStorage wrapper. All reads validate
// their payload shape before trusting it (anti-pattern #22: never trust
// what a previous, possibly-older build wrote).

export type QuotaErrorCallback = (key: string, error: unknown) => void;

export const readLocal = <T>(key: string, validate: (v: unknown) => v is T): T | null => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return validate(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const writeLocal = <T>(key: string, value: T, onQuotaError?: QuotaErrorCallback): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    if (onQuotaError !== undefined) {
      onQuotaError(key, error);
    }
  }
};

export const removeLocal = (key: string): void => {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage unavailable — nothing to remove; non-fatal.
  }
};

const AEON_KEY_PREFIX = 'aeon.';

export const allAeonKeys = (): string[] => {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key !== null && key.startsWith(AEON_KEY_PREFIX)) {
        keys.push(key);
      }
    }
  } catch {
    return [];
  }
  return keys;
};

// ---------------------------------------------------------------------------
// UUIDv7 (RFC 9562): 48-bit big-endian unix-ms timestamp, then version/variant
// bits, then 74 bits of random data.
// ---------------------------------------------------------------------------

export const uuidv7 = (): string => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);

  const unixMs = Date.now();
  bytes[0] = (unixMs / 2 ** 40) & 0xff;
  bytes[1] = (unixMs / 2 ** 32) & 0xff;
  bytes[2] = (unixMs / 2 ** 24) & 0xff;
  bytes[3] = (unixMs / 2 ** 16) & 0xff;
  bytes[4] = (unixMs / 2 ** 8) & 0xff;
  bytes[5] = unixMs & 0xff;

  // Version 7 in the high nibble of byte 6.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  // Variant 10xxxxxx in byte 8.
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

// ---------------------------------------------------------------------------
// Typed helpers
// ---------------------------------------------------------------------------

const GUEST_TOKEN_KEY = 'aeon.guestToken';
const isString = (v: unknown): v is string => typeof v === 'string';

export const getOrCreateGuestToken = (): string => {
  const existing = readLocal(GUEST_TOKEN_KEY, isString);
  if (existing !== null) {
    return existing;
  }
  const created = uuidv7();
  writeLocal(GUEST_TOKEN_KEY, created);
  return created;
};

export interface OnboardingFlags {
  readonly seenArrow: boolean;
  readonly seenSpacebar: boolean;
  readonly firstPulseDone: boolean;
}

const ONBOARDING_KEY = 'aeon.onboarding.v1';
const DEFAULT_ONBOARDING: OnboardingFlags = {
  seenArrow: false,
  seenSpacebar: false,
  firstPulseDone: false,
};

const isOnboardingFlags = (v: unknown): v is OnboardingFlags =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as Record<string, unknown>)['seenArrow'] === 'boolean' &&
  typeof (v as Record<string, unknown>)['seenSpacebar'] === 'boolean' &&
  typeof (v as Record<string, unknown>)['firstPulseDone'] === 'boolean';

export const getOnboardingFlags = (): OnboardingFlags =>
  readLocal(ONBOARDING_KEY, isOnboardingFlags) ?? DEFAULT_ONBOARDING;

export const setOnboardingFlags = (partial: Partial<OnboardingFlags>): void => {
  writeLocal(ONBOARDING_KEY, { ...getOnboardingFlags(), ...partial });
};

const EQUIPPED_COSMETIC_KEY = 'aeon.cosmetic.equipped';
const isNumber = (v: unknown): v is number => typeof v === 'number';

export const getEquippedCosmetic = (): number | null =>
  readLocal(EQUIPPED_COSMETIC_KEY, isNumber);

export const setEquippedCosmetic = (cosmeticId: number): void => {
  writeLocal(EQUIPPED_COSMETIC_KEY, cosmeticId);
};

const UNLOCKED_COSMETICS_KEY = 'aeon.cosmetic.unlocked';
const isNumberArray = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((item) => typeof item === 'number');

export const getUnlockedCosmetics = (): number[] =>
  readLocal(UNLOCKED_COSMETICS_KEY, isNumberArray) ?? [];

export const addUnlockedCosmetic = (cosmeticId: number): void => {
  const current = getUnlockedCosmetics();
  if (!current.includes(cosmeticId)) {
    writeLocal(UNLOCKED_COSMETICS_KEY, [...current, cosmeticId]);
  }
};

const MATCH_COUNTER_KEY = 'aeon.stats.matchCount';

export const getMatchCounter = (): number => readLocal(MATCH_COUNTER_KEY, isNumber) ?? 0;

export const incrementMatchCounter = (): number => {
  const next = getMatchCounter() + 1;
  writeLocal(MATCH_COUNTER_KEY, next);
  return next;
};

const VICTORY_STREAK_KEY = 'aeon.stats.victoryStreak';

export const getVictoryStreak = (): number => readLocal(VICTORY_STREAK_KEY, isNumber) ?? 0;

export const setVictoryStreak = (streak: number): void => {
  writeLocal(VICTORY_STREAK_KEY, streak);
};
