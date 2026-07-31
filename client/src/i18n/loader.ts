// ÆON v5 — i18n loader: BCP-47 negotiation, lazy per-locale loading, t().

import type { I18nKey, I18nStrings, Locale } from './keys.js';
import { LOCALES } from './keys.js';
import { en } from './en.js';

/**
 * Negotiates a supported Locale from a list of requested BCP-47 tags
 * (e.g. navigator.languages). Strategy:
 *   1. exact match (case-insensitive) against LOCALES
 *   2. language-only match (e.g. 'pt-PT' -> 'pt-br' base 'pt' -> no match
 *      unless a locale shares the same primary subtag)
 *   3. fallback to 'en'
 */
export const negotiateLocale = (requested: readonly string[]): Locale => {
  const normalized = requested.map((tag) => tag.toLowerCase());

  for (const tag of normalized) {
    const exact = LOCALES.find((locale) => locale === tag);
    if (exact !== undefined) {
      return exact;
    }
  }

  for (const tag of normalized) {
    const primary = tag.split('-')[0];
    if (primary === undefined || primary.length === 0) {
      continue;
    }
    const languageMatch = LOCALES.find((locale) => locale.split('-')[0] === primary);
    if (languageMatch !== undefined) {
      return languageMatch;
    }
  }

  return 'en';
};

type LocaleModuleLoader = () => Promise<I18nStrings>;

const LOCALE_LOADERS: Record<Locale, LocaleModuleLoader> = {
  en: () => Promise.resolve(en),
  es: () => import('./es.js').then((m) => m.es),
  'pt-br': () => import('./pt-br.js').then((m) => m.ptBr),
  fr: () => import('./fr.js').then((m) => m.fr),
  de: () => import('./de.js').then((m) => m.de),
  it: () => import('./it.js').then((m) => m.it),
  ja: () => import('./ja.js').then((m) => m.ja),
  ko: () => import('./ko.js').then((m) => m.ko),
  ru: () => import('./ru.js').then((m) => m.ru),
  pl: () => import('./pl.js').then((m) => m.pl),
  tr: () => import('./tr.js').then((m) => m.tr),
  ar: () => import('./ar.js').then((m) => m.ar),
};

const localeCache = new Map<Locale, I18nStrings>();
localeCache.set('en', en);

export const loadLocale = async (locale: Locale): Promise<I18nStrings> => {
  const cached = localeCache.get(locale);
  if (cached !== undefined) {
    return cached;
  }
  const loaded = await LOCALE_LOADERS[locale]();
  localeCache.set(locale, loaded);
  return loaded;
};

let currentLocale: Locale = 'en';
let currentStrings: I18nStrings = en;
type LocaleChangeListener = (locale: Locale) => void;
const listeners = new Set<LocaleChangeListener>();

export const getLocale = (): Locale => currentLocale;

export const setLocale = async (locale: Locale): Promise<void> => {
  const strings = await loadLocale(locale);
  currentLocale = locale;
  currentStrings = strings;
  for (const listener of listeners) {
    listener(locale);
  }
};

export const onLocaleChange = (cb: LocaleChangeListener): (() => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

const TOKEN_PATTERN = /\{([a-zA-Z0-9_]+)\}/g;

/**
 * Translates a key with optional {token} interpolation. A missing param
 * leaves the literal `{token}` visible in the output (fail-loud in dev,
 * never silently blank in production).
 */
export const t = (key: I18nKey, params?: Record<string, string | number>): string => {
  const template = currentStrings[key];
  if (params === undefined) {
    return template;
  }
  return template.replace(TOKEN_PATTERN, (match, tokenName: string) => {
    const value = params[tokenName];
    return value === undefined ? match : String(value);
  });
};
