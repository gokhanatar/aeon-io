// ÆON v5 — Vite build config. Injects the build identity constants that
// shared/src/version.ts expects to be replaced at build time, targets
// ES2022 (matches tsconfig.base.json), and proxies /api + /ws to the local
// dev server so `pnpm --filter @aeon/client dev` works against
// `pnpm --filter @aeon/server dev` without CORS friction.

import { execFileSync } from 'node:child_process';
import { defineConfig } from 'vite';

const buildHash = (): string => {
  try {
    return execFileSync('git', ['rev-parse', '--short=8', 'HEAD'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim()
      .padEnd(8, '0')
      .slice(0, 8);
  } catch {
    return 'dev00000';
  }
};

const buildTimeUtc = (): string => new Date().toISOString();

export default defineConfig({
  define: {
    __BUILD_HASH__: JSON.stringify(buildHash()),
    __BUILD_TIME_UTC__: JSON.stringify(buildTimeUtc()),
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          tone: ['tone'],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:8787',
        ws: true,
      },
    },
  },
});
