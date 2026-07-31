import { describe, expect, it } from 'vitest';
import type { I18nKey, I18nStrings } from '../src/i18n/keys.js';
import { LOCALES } from '../src/i18n/keys.js';
import { en } from '../src/i18n/en.js';
import { es } from '../src/i18n/es.js';
import { ptBr } from '../src/i18n/pt-br.js';
import { fr } from '../src/i18n/fr.js';
import { de } from '../src/i18n/de.js';
import { it as itLocale } from '../src/i18n/it.js';
import { ja } from '../src/i18n/ja.js';
import { ko } from '../src/i18n/ko.js';
import { ru } from '../src/i18n/ru.js';
import { pl } from '../src/i18n/pl.js';
import { tr } from '../src/i18n/tr.js';
import { ar } from '../src/i18n/ar.js';
import { negotiateLocale, loadLocale, setLocale, getLocale, t } from '../src/i18n/loader.js';
import { isRtl } from '../src/i18n/rtl.js';
import { isolate, stripBidiControls } from '../src/i18n/bidi.js';

const ALL_LOCALE_MODULES: Record<(typeof LOCALES)[number], I18nStrings> = {
  en,
  es,
  'pt-br': ptBr,
  fr,
  de,
  it: itLocale,
  ja,
  ko,
  ru,
  pl,
  tr,
  ar,
};

const ALL_KEYS = Object.keys(en) as I18nKey[];

describe('i18n locale completeness', () => {
  it('every locale exports all keys of I18nStrings with non-empty values', () => {
    for (const locale of LOCALES) {
      const strings = ALL_LOCALE_MODULES[locale];
      for (const key of ALL_KEYS) {
        expect(strings[key], `${locale}.${key}`).toBeTypeOf('string');
        expect(strings[key].length, `${locale}.${key} should be non-empty`).toBeGreaterThan(0);
      }
    }
  });

  it('no locale value contains string-concatenation or undefined artifacts', () => {
    for (const locale of LOCALES) {
      const strings = ALL_LOCALE_MODULES[locale];
      for (const key of ALL_KEYS) {
        const value = strings[key];
        expect(value, `${locale}.${key}`).not.toMatch(/undefined/i);
        expect(value, `${locale}.${key}`).not.toMatch(/\[object Object\]/);
      }
    }
  });

  it('long-language stress: de interpolation still returns the substituted param', async () => {
    await setLocale('de');
    const result = t('killedBy', { name: 'Zeitgeistmeisterschaftsspieler' });
    expect(result).toContain('Zeitgeistmeisterschaftsspieler');
    expect(result).not.toContain('{name}');
    await setLocale('en');
  });

  it('t() interpolation leaves an unmatched token visible when param is missing', async () => {
    await setLocale('en');
    const result = t('killedBy');
    expect(result).toBe('Pulsed by {name}');
  });
});

describe('negotiateLocale', () => {
  it('exact match: pt-BR (case-insensitive) resolves to pt-br', () => {
    expect(negotiateLocale(['pt-BR'])).toBe('pt-br');
  });

  it('unknown tag falls back to en', () => {
    expect(negotiateLocale(['xx'])).toBe('en');
  });

  it('language-only match: de-CH resolves to de', () => {
    expect(negotiateLocale(['de-CH'])).toBe('de');
  });
});

describe('loadLocale', () => {
  it('lazily loads every declared locale without throwing', async () => {
    for (const locale of LOCALES) {
      const strings = await loadLocale(locale);
      expect(strings.play.length).toBeGreaterThan(0);
    }
  });

  it('getLocale reflects the most recent setLocale call', async () => {
    await setLocale('fr');
    expect(getLocale()).toBe('fr');
    await setLocale('en');
    expect(getLocale()).toBe('en');
  });
});

describe('rtl', () => {
  it('ar is RTL; en is not', () => {
    expect(isRtl('ar')).toBe(true);
    expect(isRtl('en')).toBe(false);
  });
});

describe('bidi', () => {
  it('isolate wraps a string with FSI/PDI', () => {
    const wrapped = isolate('Player1');
    expect(wrapped.startsWith('⁦')).toBe(true);
    expect(wrapped.endsWith('⁩')).toBe(true);
  });

  it('stripBidiControls removes U+202E (RLO) from untrusted names', () => {
    const malicious = 'A‮evil';
    const cleaned = stripBidiControls(malicious);
    expect(cleaned).not.toContain('‮');
    expect(cleaned).toBe('Aevil');
  });
});
