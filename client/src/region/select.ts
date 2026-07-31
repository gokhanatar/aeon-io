// ÆON v5 — manual region override, layered above auto-detection.

import { detectRegion } from './detect.js';

const OVERRIDE_KEY = 'aeon.region.override';

export const getRegionOverride = (): string | null => {
  try {
    const raw = localStorage.getItem(OVERRIDE_KEY);
    if (raw === null) {
      return null;
    }
    return /^[A-Z]{2}$/.test(raw) ? raw : null;
  } catch {
    return null;
  }
};

export const setRegionOverride = (code: string | null): void => {
  try {
    if (code === null) {
      localStorage.removeItem(OVERRIDE_KEY);
      return;
    }
    if (!/^[A-Z]{2}$/.test(code)) {
      return;
    }
    localStorage.setItem(OVERRIDE_KEY, code);
  } catch {
    // Storage unavailable — non-fatal; override simply won't persist.
  }
};

/** Override wins when present; otherwise falls back to auto-detection. */
export const effectiveRegion = async (): Promise<string> => {
  const override = getRegionOverride();
  if (override !== null) {
    return override;
  }
  const detected = await detectRegion();
  return detected.country;
};
