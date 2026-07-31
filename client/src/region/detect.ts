// ÆON v5 — region detection: CF-IPCountry echo endpoint, then
// navigator.languages region subtag, then a documented fallback.

export type RegionSource = 'cf-header' | 'accept-language' | 'fallback';

export interface DetectedRegion {
  readonly country: string;
  readonly source: RegionSource;
}

const STORAGE_KEY = 'aeon.region.detected';
const FETCH_TIMEOUT_MS = 1000;

const isValidCountryCode = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Z]{2}$/.test(v);

const readCache = (): DetectedRegion | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'country' in parsed &&
      'source' in parsed &&
      isValidCountryCode((parsed as { country: unknown }).country) &&
      ['cf-header', 'accept-language', 'fallback'].includes(
        (parsed as { source: unknown }).source as string,
      )
    ) {
      return parsed as DetectedRegion;
    }
    return null;
  } catch {
    return null;
  }
};

const writeCache = (region: DetectedRegion): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(region));
  } catch {
    // Storage unavailable (private mode / quota) — non-fatal.
  }
};

interface RegionApiResponse {
  readonly country?: string;
}

const fetchServerRegion = async (): Promise<string | null> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, FETCH_TIMEOUT_MS);
  try {
    const response = await fetch('/api/region', { signal: controller.signal });
    if (!response.ok) {
      return null;
    }
    const body: unknown = await response.json();
    if (
      typeof body === 'object' &&
      body !== null &&
      'country' in body &&
      isValidCountryCode((body as RegionApiResponse).country)
    ) {
      return (body as { country: string }).country;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
};

const regionFromAcceptLanguage = (): string | null => {
  const languages = navigator.languages ?? [navigator.language];
  for (const tag of languages) {
    const parts = tag.split('-');
    for (const part of parts.slice(1)) {
      if (/^[A-Za-z]{2}$/.test(part)) {
        return part.toUpperCase();
      }
    }
  }
  return null;
};

export const detectRegion = async (): Promise<DetectedRegion> => {
  const cached = readCache();
  if (cached !== null) {
    return cached;
  }

  const serverCountry = await fetchServerRegion();
  if (serverCountry !== null) {
    const result: DetectedRegion = { country: serverCountry, source: 'cf-header' };
    writeCache(result);
    return result;
  }

  const languageCountry = regionFromAcceptLanguage();
  if (languageCountry !== null) {
    const result: DetectedRegion = { country: languageCountry, source: 'accept-language' };
    writeCache(result);
    return result;
  }

  const fallback: DetectedRegion = { country: 'ZZ', source: 'fallback' };
  writeCache(fallback);
  return fallback;
};
