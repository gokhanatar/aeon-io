// ÆON v5 — shared e2e helpers.
//
// Every first load runs the compliance gates (consent banner, then the
// region-aware age gate) BEFORE the menu mounts — that is the product's
// real boot order (client/src/main.ts:runComplianceGatesThenShowMenu).
// Specs that are not themselves testing those gates pre-seed an
// already-decided state so they start where a returning player starts.

import type { Page } from '@playwright/test';

/** Storage keys owned by client/src/compliance/*. */
export const CONSENT_KEY = 'aeon.consent.v1';
export const AGE_KEY = 'aeon.age.v1';
/** Locale lives inside the settings blob (client/src/persistence/settings.ts). */
export const SETTINGS_KEY = 'aeon.settings.v1';

export interface SeedOptions {
  /** BCP-47 locale to force (writes 'aeon.locale'). */
  locale?: string;
  /** Birth year written into the age record; defaults to a clear adult. */
  birthYear?: number;
  /** Region stamped on the age record. */
  region?: string;
  /** Whether the seeded player is under age (drives premium-shop gating). */
  underAge?: boolean;
}

/**
 * Seeds a returning-player storage state so the app boots straight to the
 * menu. Must be called before `page.goto`.
 */
export async function seedReturningPlayer(page: Page, opts: SeedOptions = {}): Promise<void> {
  const birthYear = opts.birthYear ?? 1990;
  const region = opts.region ?? 'US';
  const underAge = opts.underAge ?? false;
  const locale = opts.locale;

  await page.addInitScript(
    ({
      consentKey,
      ageKey,
      birthYearValue,
      regionValue,
      underAgeValue,
      localeValue,
    }: {
      consentKey: string;
      ageKey: string;
      birthYearValue: number;
      regionValue: string;
      underAgeValue: boolean;
      localeValue: string | undefined;
    }) => {
      const now = Date.now();
      window.localStorage.setItem(
        consentKey,
        JSON.stringify({
          necessary: true,
          analytics: false,
          purchaseTracking: false,
          decidedAtUtc: now,
        }),
      );
      window.localStorage.setItem(
        ageKey,
        JSON.stringify({
          birthYear: birthYearValue,
          underAge: underAgeValue,
          region: regionValue,
          decidedAtUtc: now,
        }),
      );
      if (localeValue !== undefined) {
        window.localStorage.setItem(
          'aeon.settings.v1',
          JSON.stringify({
            musicVol: 0.7,
            sfxVol: 0.8,
            reducedMotion: 'auto',
            highContrast: false,
            monoAudio: false,
            cleanUi: false,
            locale: localeValue,
            regionOverride: null,
            keyBinds: {},
          }),
        );
      }
    },
    {
      consentKey: CONSENT_KEY,
      ageKey: AGE_KEY,
      birthYearValue: birthYear,
      regionValue: region,
      underAgeValue: underAge,
      localeValue: locale,
    },
  );
}

/** Waits for the landing menu to be interactive (PLAY button present). */
export async function waitForMenu(page: Page, timeoutMs = 15_000): Promise<void> {
  await page.getByTestId('play').waitFor({ state: 'visible', timeout: timeoutMs });
}

/** Clicks PLAY and waits for the client FSM to report an in-match state. */
export async function playUntilAlive(page: Page, timeoutMs = 30_000): Promise<void> {
  await page.getByTestId('play').click();
  await page.waitForFunction(() => window.__aeonState?.current === 'ALIVE', undefined, {
    timeout: timeoutMs,
  });
}
