// ÆON v5 — Spectator mode: `/?spectate=1` joins a room as a read-only
// observer. Asserts the client reaches the SPECTATING state and that no
// input the test sends has any effect (no cursor/pulse state changes),
// matching the "spectator mode shows only public room state, no possible
// action" posture documented in the streamer-safety failure catalog
// (MASTER_PROMPT_v5.md §4591).

import { test, expect } from '@playwright/test';
import { seedReturningPlayer } from './helpers.js';

test.describe('spectator', () => {
  test('spectate flow has no input effect', async ({ page }) => {
    await seedReturningPlayer(page);

    await page.goto('/?spectate=1');

    await expect
      .poll(async () => page.evaluate(() => window.__aeonState?.current), { timeout: 15_000 })
      .toBe('SPECTATING');

    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    if (box === null) throw new Error('game canvas not found');

    const cursorBefore = await page.evaluate(
      () => (window.__aeonState as unknown as { cursor?: { x: number; y: number } })?.cursor,
    );

    // Attempt movement input and a click (pulse attempt) — neither should
    // register as a game action while spectating.
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.25);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(300);

    const cursorAfter = await page.evaluate(
      () => (window.__aeonState as unknown as { cursor?: { x: number; y: number } })?.cursor,
    );

    // Spectators have no controllable shard, so the state hook should
    // report no cursor at all (undefined) both before and after — proving
    // input was never wired to a game action.
    expect(cursorBefore).toBeUndefined();
    expect(cursorAfter).toBeUndefined();

    // The state must remain SPECTATING — no input can transition it to
    // ALIVE (which would imply the spectator gained control).
    const state = await page.evaluate(() => window.__aeonState?.current);
    expect(state).toBe('SPECTATING');
  });
});
