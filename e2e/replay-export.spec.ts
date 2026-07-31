// ÆON v5 — Replay export: finish a short match against bots via the test
// hook `window.__aeonTest.fastMatch()` (fast-forwards to match-end without
// waiting the full 6-minute duration — see e2e/global.d.ts), then click
// the export button and assert a real browser download event fires for a
// `.aeon-clip`/`.aeon-replay`-suffixed file (format documented in
// scripts/replay-verify.ts: seed + input stream + protocol version only,
// no PII per the replay-privacy failure-mode entry).

import { test, expect } from '@playwright/test';
import { seedReturningPlayer } from './helpers.js';

test.describe('replay-export', () => {
  test('exporting a finished match triggers a download', async ({ page }) => {
    await seedReturningPlayer(page);

    await page.goto('/');
    await page.getByRole('button', { name: /play/i }).click();

    await expect
      .poll(async () => page.evaluate(() => window.__aeonState?.current), { timeout: 15_000 })
      .toBe('ALIVE');

    await page.evaluate(async () => {
      if (window.__aeonTest?.fastMatch === undefined) {
        throw new Error('window.__aeonTest.fastMatch test hook is not available');
      }
      await window.__aeonTest.fastMatch();
    });

    await expect
      .poll(async () => page.evaluate(() => window.__aeonState?.current), { timeout: 20_000 })
      .toBe('MATCH_END');

    const exportButton = page.getByRole('button', { name: /export|download replay/i });
    await expect(exportButton).toBeVisible();

    const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()]);

    const filename = download.suggestedFilename();
    expect(filename).toMatch(/\.aeon-(clip|replay)$/);

    const path = await download.path();
    expect(path).not.toBeNull();
  });
});
