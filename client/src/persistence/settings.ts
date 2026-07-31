// ÆON v5 — typed settings blob, persisted via persistence/local.ts.

import type { Locale } from '../i18n/keys.js';
import { LOCALES } from '../i18n/keys.js';
import { readLocal, writeLocal } from './local.js';

export type ReducedMotionSetting = 'auto' | 'on' | 'off';

export interface Settings {
  readonly musicVol: number;
  readonly sfxVol: number;
  readonly reducedMotion: ReducedMotionSetting;
  readonly highContrast: boolean;
  readonly monoAudio: boolean;
  readonly cleanUi: boolean;
  readonly locale: Locale | null;
  readonly regionOverride: string | null;
  readonly keyBinds: Record<string, string>;
}

export const DEFAULT_SETTINGS: Settings = {
  musicVol: 0.7,
  sfxVol: 0.8,
  reducedMotion: 'auto',
  highContrast: false,
  monoAudio: false,
  cleanUi: false,
  locale: null,
  regionOverride: null,
  keyBinds: {},
};

const SETTINGS_KEY = 'aeon.settings.v1';

const isReducedMotionSetting = (v: unknown): v is ReducedMotionSetting =>
  v === 'auto' || v === 'on' || v === 'off';

const isLocaleOrNull = (v: unknown): v is Locale | null =>
  v === null || (typeof v === 'string' && (LOCALES as readonly string[]).includes(v));

const isKeyBinds = (v: unknown): v is Record<string, string> =>
  typeof v === 'object' &&
  v !== null &&
  !Array.isArray(v) &&
  Object.values(v as Record<string, unknown>).every((value) => typeof value === 'string');

const isSettings = (v: unknown): v is Settings => {
  if (typeof v !== 'object' || v === null) {
    return false;
  }
  const candidate = v as Record<string, unknown>;
  return (
    typeof candidate['musicVol'] === 'number' &&
    typeof candidate['sfxVol'] === 'number' &&
    isReducedMotionSetting(candidate['reducedMotion']) &&
    typeof candidate['highContrast'] === 'boolean' &&
    typeof candidate['monoAudio'] === 'boolean' &&
    typeof candidate['cleanUi'] === 'boolean' &&
    isLocaleOrNull(candidate['locale']) &&
    (candidate['regionOverride'] === null || typeof candidate['regionOverride'] === 'string') &&
    isKeyBinds(candidate['keyBinds'])
  );
};

export const loadSettings = (): Settings => readLocal(SETTINGS_KEY, isSettings) ?? DEFAULT_SETTINGS;

export const saveSettings = (settings: Settings): void => {
  writeLocal(SETTINGS_KEY, settings);
};

export const updateSettings = (partial: Partial<Settings>): Settings => {
  const next: Settings = { ...loadSettings(), ...partial };
  saveSettings(next);
  return next;
};

/** Honors prefers-reduced-motion when the setting is 'auto'. */
export const effectiveReducedMotion = (): boolean => {
  const { reducedMotion } = loadSettings();
  if (reducedMotion === 'on') {
    return true;
  }
  if (reducedMotion === 'off') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};
