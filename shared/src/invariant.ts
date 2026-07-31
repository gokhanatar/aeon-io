// ÆON v5 — Runtime invariants (LAW 13).
// In dev/test: every assertion runs. In prod: 1% sample via sampler.

import { pino } from 'pino';
const log = pino({ name: 'invariant' });

const IS_PROD = process.env.NODE_ENV === 'production';
const SAMPLE_RATE = 0.01;

export function assert(
  cond: unknown,
  invariantId: string,
  ctx?: Record<string, unknown>,
): asserts cond {
  if (!IS_PROD) {
    if (!cond) throw new Error(`INVARIANT ${invariantId} failed: ${JSON.stringify(ctx ?? {})}`);
    return;
  }
  // eslint-disable-next-line no-restricted-properties -- observability sampling, not simulation (LAW 2 exempt)
  if (Math.random() < SAMPLE_RATE) {
    if (!cond) log.error({ invariantId, ctx }, 'invariant.violation');
  }
}

export function assertEq<T>(
  a: T,
  b: T,
  invariantId: string,
  ctx?: Record<string, unknown>,
): void {
  assert(a === b, invariantId, { a, b, ...ctx });
}

export function invariantSampler<T>(rate: number, fn: () => T): T | undefined {
  // eslint-disable-next-line no-restricted-properties -- observability sampling, not simulation (LAW 2 exempt)
  return Math.random() < rate ? fn() : undefined;
}
