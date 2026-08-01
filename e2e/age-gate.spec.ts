// ÆON v5 — Age gate: clearing storage and mocking region=DE (a GDPR
// jurisdiction requiring an age gate per docs/compliance.md) must show the
// age gate on first load. Entering a birth year implying under-13 (COPPA
// threshold — docs/compliance.md "under-13 plays guest-only, no purchase")
// must hide the premium shop tier for the session.

import { test, expect } from '@playwright/test';

const CURRENT_YEAR = new Date().getUTCFullYear();
const UNDER_AGE_BIRTH_YEAR = CURRENT_YEAR - 10; // 10 years old — under COPPA's 13 threshold

test.describe('age-gate', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((region: string) => {
      window.localStorage.clear();
      window.localStorage.setItem('aeon.region.override', region);
    }, 'DE');
  });

  test('age gate appears for a DE region on first load', async ({ page }) => {
    await page.goto('/');
    // Consent is the first gate; the age gate follows it (client/src/main.ts
    // runComplianceGatesThenShowMenu).
    await page.getByTestId('consent-accept').click();
    await expect(page.getByTestId('age-gate')).toBeVisible({ timeout: 10_000 });
  });

  test('entering an under-age birth year hides premium shop items', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('consent-accept').click();

    const ageGate = page.getByTestId('age-gate');
    await expect(ageGate).toBeVisible({ timeout: 10_000 });

    const yearInput = page.getByTestId('age-gate-year');
    await yearInput.fill(String(UNDER_AGE_BIRTH_YEAR));
    await page.getByTestId('age-gate-confirm').click();

    await expect(ageGate).toBeHidden();

    await page.getByTestId('menu-shop').click();
    await expect(page.getByTestId('shop')).toBeVisible();

    // Premium-tier cosmetics (echo_cost null, price_usd_cents set — ids
    // 21-30 per scripts/seed.ts) must not be purchasable/visible for a
    // confirmed under-13 guest session.
    await expect(page.getByTestId('shop-premium-section')).toBeHidden();

    // Free and earned tiers remain available — the gate hides purchase
    // surfaces, not the whole game.
    await expect(page.getByTestId('shop-free-section')).toBeVisible();
  });
});
