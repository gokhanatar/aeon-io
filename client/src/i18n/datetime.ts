// ÆON v5 — date/time formatting via Intl, with safe fallbacks.
// GLOBAL TIME HANDLING: UTC is the only internal clock; local time is
// presentation only (MASTER_PROMPT).

import type { Locale } from './keys.js';

export const formatTime = (locale: Locale, utcMs: number): string => {
  try {
    return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(
      new Date(utcMs),
    );
  } catch {
    return new Date(utcMs).toISOString().slice(11, 16);
  }
};

export const formatDate = (locale: Locale, utcMs: number): string => {
  try {
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(utcMs));
  } catch {
    return new Date(utcMs).toISOString().slice(0, 10);
  }
};

/**
 * Formats a relative time delta (deltaMs = target - now; negative = past)
 * using Intl.RelativeTimeFormat, auto-selecting the coarsest sensible unit.
 */
export const formatRelative = (locale: Locale, deltaMs: number): string => {
  const UNITS: ReadonlyArray<{ unit: Intl.RelativeTimeFormatUnit; ms: number }> = [
    { unit: 'year', ms: 365 * 24 * 60 * 60 * 1000 },
    { unit: 'month', ms: 30 * 24 * 60 * 60 * 1000 },
    { unit: 'day', ms: 24 * 60 * 60 * 1000 },
    { unit: 'hour', ms: 60 * 60 * 1000 },
    { unit: 'minute', ms: 60 * 1000 },
    { unit: 'second', ms: 1000 },
  ];

  try {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    const absMs = Math.abs(deltaMs);
    for (const { unit, ms } of UNITS) {
      if (absMs >= ms || unit === 'second') {
        const value = Math.round(deltaMs / ms);
        return rtf.format(value, unit);
      }
    }
    return rtf.format(0, 'second');
  } catch {
    const totalSeconds = Math.round(deltaMs / 1000);
    return `${totalSeconds}s`;
  }
};

/** Milliseconds until the next UTC midnight strictly after `nowMs`. */
export const nextUtcMidnightMs = (nowMs: number): number => {
  const date = new Date(nowMs);
  const nextMidnight = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  return nextMidnight - nowMs;
};
