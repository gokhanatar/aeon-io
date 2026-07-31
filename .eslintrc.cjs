/** ÆON v5 — ESLint: @typescript-eslint strict, security plugin, no warnings allowed (LAW 15). */
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: ['./shared/tsconfig.json', './server/tsconfig.json', './client/tsconfig.json'],
    tsconfigRootDir: __dirname,
  },
  plugins: ['@typescript-eslint', 'security'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended-type-checked',
    'plugin:security/recommended-legacy',
  ],
  rules: {
    // Numeric-index access on typed arrays/records trips this rule constantly;
    // real injection surfaces are covered by prepared statements (I31/I32)
    // and the no-dynamic-property-write review (decision D-045).
    'security/detect-object-injection': 'off',
    '@typescript-eslint/no-floating-promises': 'error',
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/switch-exhaustiveness-check': 'error',
    'no-console': 'error',
    'no-restricted-properties': [
      'error',
      {
        object: 'Math',
        property: 'random',
        message: 'Simulation code must use the seeded PCG32 RNG (LAW 2). UI-only use requires an eslint-disable with justification.',
      },
    ],
  },
  ignorePatterns: ['dist', 'node_modules', '*.cjs', 'e2e', '**/tests/**', 'scripts'],
};
