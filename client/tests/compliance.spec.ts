import { beforeEach, describe, expect, it } from 'vitest';

class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

beforeEach(() => {
  (globalThis as { localStorage: Storage }).localStorage = new MemoryStorage();
});

describe('consent defaults', () => {
  it('default consent has analytics=false and purchaseTracking=false', async () => {
    const { getConsent } = await import('../src/compliance/consent.js');
    const consent = getConsent();
    expect(consent.necessary).toBe(true);
    expect(consent.analytics).toBe(false);
    expect(consent.purchaseTracking).toBe(false);
  });

  it('consentGiven is false until an explicit choice is stored', async () => {
    const { consentGiven, setConsent } = await import('../src/compliance/consent.js');
    expect(consentGiven()).toBe(false);
    setConsent({ analytics: true });
    expect(consentGiven()).toBe(true);
  });
});

describe('age gate', () => {
  it('needsAgeGate is true with empty storage', async () => {
    const { needsAgeGate } = await import('../src/compliance/age-gate.js');
    expect(needsAgeGate()).toBe(true);
  });

  it('isUnderAgeUser defaults to true (most conservative) with empty storage', async () => {
    const { isUnderAgeUser } = await import('../src/compliance/age-gate.js');
    expect(isUnderAgeUser()).toBe(true);
  });

  it('DE age 15 is under-age (consent age 16); DE age 17 is not', async () => {
    const { consentAgeForRegion, isUnderAge } = await import('../../shared/src/compliance.js');
    const nowUtcMs = Date.UTC(2026, 0, 1);
    const nowYear = new Date(nowUtcMs).getUTCFullYear();

    expect(consentAgeForRegion('DE')).toBe(16);
    expect(isUnderAge(nowYear - 15, nowUtcMs, 'DE')).toBe(true);
    expect(isUnderAge(nowYear - 17, nowUtcMs, 'DE')).toBe(false);
  });

  it('US 13 boundary: exactly 13 is not under-age, 12 is', async () => {
    const { isUnderAge } = await import('../../shared/src/compliance.js');
    const nowUtcMs = Date.UTC(2026, 0, 1);
    const nowYear = new Date(nowUtcMs).getUTCFullYear();

    expect(isUnderAge(nowYear - 13, nowUtcMs, 'US')).toBe(false);
    expect(isUnderAge(nowYear - 12, nowUtcMs, 'US')).toBe(true);
  });

  it('unknown region uses the conservative default age of 16', async () => {
    const { consentAgeForRegion } = await import('../../shared/src/compliance.js');
    expect(consentAgeForRegion('ZZ')).toBe(16);
  });
});
