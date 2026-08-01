import { defineConfig } from 'vitest/config';

// Mutation-testing runner config: covers exactly the suites that exercise the
// mutated critical paths (physics, protocol, anticheat, economy) and excludes
// persistence tests, whose native better-sqlite3 addon segfaults inside
// Stryker's forked child runners.
export default defineConfig({
  test: {
    include: [
      'shared/tests/physics.spec.ts',
      'shared/tests/physics.branches.spec.ts',
      'shared/tests/protocol.branches.spec.ts',
      'shared/tests/protocol.edges.spec.ts',
      'server/tests/economy.branches.spec.ts',
      'server/tests/anticheat.branches.spec.ts',
      'server/tests/anticheat.edges.spec.ts',
      'server/tests/ratelimit.internals.spec.ts',
      'shared/tests/physics.property.spec.ts',
      'shared/tests/protocol.spec.ts',
      'shared/tests/protocol.property.spec.ts',
      'server/tests/anticheat.spec.ts',
      'server/tests/anticheat.property.spec.ts',
      'server/tests/economy.spec.ts',
      'server/tests/economy.property.spec.ts',
    ],
    environment: 'node',
    testTimeout: 120_000,
    pool: 'forks',
  },
});
