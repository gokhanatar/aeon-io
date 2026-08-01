// ÆON v5 — Two independent browser contexts both join and reach the
// in-match ALIVE state, proving the authoritative server can host and
// progress a real multiplayer match end-to-end. Uses the client state
// machine's test hook `window.__aeonState` (exposed by client/src/state.ts,
// FSM states include 'MENU' | 'CONNECTING' | 'COUNTDOWN' | 'ALIVE' | ...).

import { test, expect, type Page } from '@playwright/test';
import { seedReturningPlayer } from './helpers.js';

async function joinMatch(page: Page): Promise<void> {
  await seedReturningPlayer(page);

  await page.goto('/');
  await page.getByTestId('play').click();
  await expect
    // WebKit under parallel load needs more headroom than Chromium to
    // finish the handshake + first snapshot round-trip.
    .poll(async () => page.evaluate(() => window.__aeonState?.current), { timeout: 40_000 })
    .toBe('ALIVE');
}

test.describe('multiplayer', () => {
  test('two players both reach ALIVE and the match progresses', async ({ browser }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      await Promise.all([joinMatch(pageA), joinMatch(pageB)]);

      const stateA = await pageA.evaluate(() => window.__aeonState?.current);
      const stateB = await pageB.evaluate(() => window.__aeonState?.current);
      expect(stateA).toBe('ALIVE');
      expect(stateB).toBe('ALIVE');

      // Assert the match actually progresses: the server tick clock (read
      // via the same state hook's matchElapsedMs) must advance across a
      // 2-second window for both clients, proving both are receiving live
      // snapshots from the same authoritative room rather than being stuck.
      const elapsedBefore = await pageA.evaluate(() => window.__aeonState?.matchElapsedMs ?? 0);
      await pageA.waitForTimeout(2000);
      const elapsedAfter = await pageA.evaluate(() => window.__aeonState?.matchElapsedMs ?? 0);
      expect(elapsedAfter).toBeGreaterThan(elapsedBefore);

      const elapsedBeforeB = await pageB.evaluate(() => window.__aeonState?.matchElapsedMs ?? 0);
      await pageB.waitForTimeout(2000);
      const elapsedAfterB = await pageB.evaluate(() => window.__aeonState?.matchElapsedMs ?? 0);
      expect(elapsedAfterB).toBeGreaterThan(elapsedBeforeB);
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});
