import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'shared/tests/**/*.spec.ts',
      'server/tests/**/*.spec.ts',
      'client/tests/**/*.spec.ts',
    ],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 30_000,
    pool: 'threads',
  },
});
