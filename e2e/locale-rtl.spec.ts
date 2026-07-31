// ÆON v5 — RTL locale rendering: setting locale to Arabic ('ar') must flip
// document.dir to 'rtl' (client/src/i18n/rtl.ts + client/src/i18n/ar.ts)
// and the menu must render without layout breakage under RTL.

import { test, expect } from '@playwright/test';
import { seedReturningPlayer } from './helpers.js';

test.describe('locale-rtl', () => {
  test('ar locale sets document.dir=rtl and renders the menu', async ({ page }) => {
    await seedReturningPlayer(page, { locale: 'ar' });

    await page.goto('/');

    await expect
      .poll(async () => page.evaluate(() => document.documentElement.dir), { timeout: 10_000 })
      .toBe('rtl');

    const playButton = page.getByRole('button', { name: /العب|play/i });
    await expect(playButton).toBeVisible();

    const reportedLocale = await page.evaluate(() => window.__aeonState?.locale);
    expect(reportedLocale).toBe('ar');

    // The menu must actually be usable under RTL, not just flagged as
    // such — clicking PLAY should still transition state normally.
    await playButton.click();
    await expect
      .poll(async () => page.evaluate(() => window.__aeonState?.current), { timeout: 15_000 })
      .toBe('ALIVE');
  });
});
