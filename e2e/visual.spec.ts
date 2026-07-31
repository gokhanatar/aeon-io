// ÆON v5 — Visual regression: screenshot the menu and settings screens
// against committed baselines. Playwright's toHaveScreenshot() compares
// against `e2e/visual.spec.ts-snapshots/<name>-<project>-<platform>.png`,
// generated (and re-generated after intentional visual changes) via:
//
//   pnpm test:e2e --update-snapshots e2e/visual.spec.ts
//
// maxDiffPixelRatio is set globally in playwright.config.ts (0.001) so
// individual assertions here don't need to repeat it, but do so explicitly
// for clarity and to survive config drift.

import { test, expect } from '@playwright/test';
import { seedReturningPlayer } from './helpers.js';

test.describe('visual', () => {
  test('menu screen matches baseline', async ({ page }) => {
    await seedReturningPlayer(page);

    await page.goto('/');
    await expect(page.getByRole('button', { name: /play/i })).toBeVisible();
    // Let any intro animation/particle field settle before capturing.
    await page.waitForTimeout(500);
    await expect(page).toHaveScreenshot('menu.png', { maxDiffPixelRatio: 0.001 });
  });

  test('settings screen matches baseline', async ({ page }) => {
    await seedReturningPlayer(page);

    await page.goto('/');
    await page.getByRole('button', { name: /settings/i }).click();
    await expect(page.getByRole('checkbox', { name: /clean.?ui/i })).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page).toHaveScreenshot('settings.png', { maxDiffPixelRatio: 0.001 });
  });
});
