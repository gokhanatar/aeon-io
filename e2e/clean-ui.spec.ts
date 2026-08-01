// ÆON v5 — Clean-UI setting: when enabled, HUD chrome (score, leaderboard,
// minimap, quest tracker) is hidden for an unobstructed capture-friendly
// view, while the core game canvas remains visible and playable.

import { test, expect } from '@playwright/test';
import { seedReturningPlayer } from './helpers.js';

test.describe('clean-ui', () => {
  test('enabling clean-UI hides HUD elements', async ({ page }) => {
    await seedReturningPlayer(page);

    await page.goto('/');

    // Clean-UI is a menu-level setting: the in-match HUD has no settings
    // entry point (chrome is deliberately minimal during play), so the
    // toggle is set from the landing menu before the match starts.
    await page.getByTestId('menu-settings').click();
    const cleanUiToggle = page.getByTestId('clean-ui-toggle');
    await expect(cleanUiToggle).toBeVisible();
    await cleanUiToggle.check();
    await page.getByTestId('settings-close').click();

    await page.getByTestId('play').click();
    await expect
      .poll(async () => page.evaluate(() => window.__aeonState?.current), { timeout: 20_000 })
      .toBe('ALIVE');

    const hud = page.getByTestId('hud');

    await expect
      .poll(async () => page.evaluate(() => window.__aeonState?.settings.cleanUi), {
        timeout: 5000,
      })
      .toBe(true);

    // Clean-UI hides the HUD *chrome* (clock, pulse arc, kill feed, ping)
    // while keeping the minimal corner score — that is the spec's
    // "leaves only the play area and a minimal score in a corner".
    await expect(page.getByTestId('hud-chrome')).toBeHidden();
    await expect(page.getByTestId('hud-score')).toBeVisible();

    // The game canvas itself must remain visible — clean-UI hides chrome,
    // not the game.
    await expect(page.locator('canvas').first()).toBeVisible();
  });
});
