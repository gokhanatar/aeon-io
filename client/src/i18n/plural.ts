// ÆON v5 — pluralization via Intl.PluralRules (MASTER_PROMPT i18n plan:
// account for languages with 6 plural forms, e.g. Arabic).

import type { Locale } from './keys.js';
import { formatNumber } from './number.js';

export const pluralCategory = (locale: Locale, n: number): Intl.LDMLPluralRule => {
  try {
    return new Intl.PluralRules(locale).select(n);
  } catch {
    return 'other';
  }
};

/**
 * Substitutes {n} (formatted via formatNumber) into the plural form
 * selected for `n` in `locale`. `forms.other` is the mandatory fallback
 * when the selected category has no explicit entry.
 */
export const formatCount = (
  locale: Locale,
  n: number,
  forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string },
): string => {
  const category = pluralCategory(locale, n);
  const template = forms[category] ?? forms.other;
  return template.replace('{n}', formatNumber(locale, n));
};
