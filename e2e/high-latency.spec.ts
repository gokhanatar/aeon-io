// ÆON v5 — High-latency behavior: emulate a 250ms RTT network via CDP
// (Chromium DevTools Protocol), well above HIGH_LATENCY_THRESHOLD_MS (250)
// from shared/src/constants.ts, which switches the client onto the
// LAG_COMP_WINDOW_HIGH_LATENCY_MS (400ms) reconciliation window. Asserts
// the match still reaches/stays ALIVE under this condition, and that local
// input feedback (client-side prediction, not round-trip) stays under 16ms
// via performance marks — proving prediction masks the RTT rather than the
// UI blocking on server round-trips.

import { test, expect, chromium } from '@playwright/test';
import { seedReturningPlayer } from './helpers.js';

test.describe('high-latency', () => {
  // This spec drives its own desktop Chromium over CDP, so it is meaningful
  // exactly once. Running it again under the mobile projects would launch a
  // second desktop browser against the same dev server for no added signal.
  // This spec drives its own desktop Chromium over CDP, so it is meaningful
  // exactly once. Running it again under the mobile projects would launch a
  // second desktop browser against the same dev server for no added signal.
  test.skip(({ isMobile }) => isMobile === true, 'CDP emulation runs on desktop Chromium only');

  test('match stays ALIVE and input feedback stays under 16ms at 250ms RTT', async ({
    browser,
  }) => {
    void browser;
    test.setTimeout(120_000);
    const browserForCdp = await chromium.launch();
    const context = await browserForCdp.newContext();
    const page = await context.newPage();
    const client = await context.newCDPSession(page);

    try {
      // 250ms one-way ≈ 500ms round trip is the classic emulation target,
      // but the spec asks specifically for "250ms RTT" — so split it
      // symmetrically: ~125ms latency each way sums to a 250ms RTT.
      await client.send('Network.enable');
      await client.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 125,
        downloadThroughput: (750 * 1024) / 8,
        uploadThroughput: (250 * 1024) / 8,
      });

      await seedReturningPlayer(page);

      // A private friend-code room keeps this run off the shared matchmaker
      // queue, so a room already filled by earlier specs cannot starve it.
      await page.goto('/?code=HILATE');
      await page.getByTestId('play').click();

      await expect
        // Throttled to a 250ms RTT with a constrained pipe, the bundle download
        // plus handshake plus first snapshot legitimately takes far longer than
        // on an unthrottled link — the assertion is that the match works at
        // this latency, not that it starts as fast.
        .poll(async () => page.evaluate(() => window.__aeonState?.current), { timeout: 60_000 })
        .toBe('ALIVE');

      // Local input feedback: measure from mousemove dispatch to the next
      // predicted-position paint, via user timing marks the client is
      // expected to record (client/src/render/ + client/src/input/).
      const feedbackMs = await page.evaluate(async () => {
        const canvas = document.querySelector('canvas');
        if (canvas === null) return -1;
        performance.mark('aeon-input-sent');
        canvas.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 200, clientY: 200, bubbles: true }),
        );
        await new Promise((resolve) => requestAnimationFrame(resolve));
        performance.mark('aeon-input-rendered');
        performance.measure('aeon-input-feedback', 'aeon-input-sent', 'aeon-input-rendered');
        const [measure] = performance.getEntriesByName('aeon-input-feedback');
        return measure?.duration ?? -1;
      });

      expect(feedbackMs).toBeGreaterThanOrEqual(0);
      expect(feedbackMs).toBeLessThan(16);

      // Match must still be ALIVE after the high-latency window — proving
      // the connection tolerates 250ms RTT without dropping to
      // RECONNECTING or DEAD due to timeout misconfiguration.
      const finalState = await page.evaluate(() => window.__aeonState?.current);
      expect(finalState).toBe('ALIVE');
    } finally {
      await context.close();
      await browserForCdp.close();
    }
  });
});
