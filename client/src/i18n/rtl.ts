// ÆON v5 — RTL direction handling (MASTER_PROMPT i18n plan: RTL layout
// must flip cleanly with no asymmetric icons that lose meaning).

import type { Locale } from './keys.js';

export const RTL_LOCALES = ['ar'] as const;

export const isRtl = (locale: Locale): boolean =>
  (RTL_LOCALES as readonly string[]).includes(locale);

/** Sets document.documentElement.dir + lang to match the active locale. */
export const applyDirection = (locale: Locale): void => {
  document.documentElement.dir = isRtl(locale) ? 'rtl' : 'ltr';
  document.documentElement.lang = locale;
};
