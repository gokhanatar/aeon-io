// ÆON v5 — Reconnection flow: kill the WebSocket mid-match from inside the
// page, assert a RECONNECTING banner appears, then assert the client
// recovers to ALIVE within RECONNECT_GRACE_MS + margin (shared/src
// RECONNECT_GRACE_MS=10_000, RECONNECT_MAX_MS=60_000 — 15s covers the
// grace window comfortably without waiting the full max).

import { test, expect } from '@playwright/test';
import { seedReturningPlayer } from './helpers.js';

test.describe('reconnect', () => {
  test('client shows RECONNECTING then recovers to ALIVE within 15s', async ({ page }) => {
    await seedReturningPlayer(page);

    await page.goto('/');
    await page.getByRole('button', { name: /play/i }).click();

    await expect
      .poll(async () => page.evaluate(() => window.__aeonState?.current), { timeout: 15_000 })
      .toBe('ALIVE');

    // Force-close the live game socket from inside the page. The client's
    // net layer (client/src/net/) is expected to expose the active
    // WebSocket at a stable, documented location for test purposes;
    // closing it simulates a network drop.
    await page.evaluate(() => {
      window.__aeonSocket?.close();
    });

    await expect(page.getByText(/reconnecting/i)).toBeVisible({ timeout: 5000 });

    await expect
      .poll(async () => page.evaluate(() => window.__aeonState?.current), { timeout: 15_000 })
      .toBe('ALIVE');

    await expect(page.getByText(/reconnecting/i)).not.toBeVisible();
  });
});
