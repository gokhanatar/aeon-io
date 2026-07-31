// ÆON v5 — Playwright E2E configuration. Boots both the authoritative
// server (20Hz tick, ws://localhost:8787) and the client dev server
// (http://localhost:5173) and runs the desktop + mobile device matrix
// against them.

import { defineConfig, devices } from '@playwright/test';

const CLIENT_PORT = 5173;
const SERVER_PORT = 8787;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  workers: process.env['CI'] ? 2 : undefined,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.001 },
  },

  use: {
    baseURL: `http://localhost:${CLIENT_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 14'] },
    },
  ],

  webServer: [
    {
      command: 'pnpm --filter @aeon/server dev',
      port: SERVER_PORT,
      reuseExistingServer: !process.env['CI'],
      timeout: 30_000,
    },
    {
      command: 'pnpm --filter @aeon/client dev',
      port: CLIENT_PORT,
      reuseExistingServer: !process.env['CI'],
      timeout: 30_000,
    },
  ],
});
