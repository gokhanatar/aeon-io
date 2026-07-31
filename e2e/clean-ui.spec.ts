// ÆON v5 — Clean-UI setting: when enabled, HUD chrome (score, leaderboard,
// minimap, quest tracker) is hidden for an unobstructed capture-friendly
// view, while the core game canvas remains visible and playable.

import { test, expect } from '@playwright/test';
import { seedReturningPlayer } from './helpers.js';

test.describe('clean-ui', () => {
  test('enabling clean-UI hides HUD elements', async ({ page }) => {
    await seedReturningPlayer(page);

    await page.goto('/');
    await page.getByRole('button', { name: /play/i }).click();

    await expect
      .poll(async () => page.evaluate(() => window.__aeonState?.current), { timeout: 15_000 })
      .toBe('ALIVE');

    const hud = page.getByTestId('hud');
    await expect(hud).toBeVisible();

    await page.getByRole('button', { name: /settings/i }).click();
    const cleanUiToggle = page.getByRole('checkbox', { name: /clean.?ui/i });
    await expect(cleanUiToggle).toBeVisible();
    await cleanUiToggle.check();
    await page.getByRole('button', { name: /close|done|back/i }).click();

    await expect
      .poll(async () => page.evaluate(() => window.__aeonState?.settings.cleanUi), {
        timeout: 5000,
      })
      .toBe(true);

    await expect(hud).toBeHidden();
    await expect(page.getByTestId('leaderboard')).toBeHidden();
    await expect(page.getByTestId('quest-tracker')).toBeHidden();

    // The game canvas itself must remain visible — clean-UI hides chrome,
    // not the game.
    await expect(page.locator('canvas').first()).toBeVisible();
  });
});
