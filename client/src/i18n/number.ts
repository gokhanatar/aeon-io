// ÆON v5 — number/currency formatting via Intl, with safe fallbacks
// (MASTER_PROMPT i18n plan: all numbers go through Intl.NumberFormat).

import type { Locale } from './keys.js';

export const formatNumber = (locale: Locale, n: number): string => {
  try {
    return new Intl.NumberFormat(locale).format(n);
  } catch {
    return String(n);
  }
};

/**
 * Formats a USD-cents integer amount as localized currency.
 * amountUsdCents: whole cents (e.g. 199 = $1.99).
 */
export const formatCurrency = (
  locale: Locale,
  amountUsdCents: number,
  currency = 'USD',
): string => {
  const amount = amountUsdCents / 100;
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};
