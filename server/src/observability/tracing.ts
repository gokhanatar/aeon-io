// ÆON v5 — OTel-style trace spans for the critical path, sampled at 1% in
// production (LAW 9). Self-contained (no OTel SDK — locked stack): spans
// log structured start/end events consumable by any tracing pipeline.

import { randomBytes } from 'node:crypto';
import { log } from './logging.js';

const IS_PROD = process.env.NODE_ENV === 'production';
const SAMPLE_RATE = IS_PROD ? 0.01 : 1;

export interface Span {
  readonly traceId: string;
  readonly name: string;
  end(attrs?: Record<string, unknown>): void;
}

const NOOP_SPAN: Span = {
  traceId: '',
  name: '',
  end: () => undefined,
};

/** Starts a sampled span. Critical-path span names: tick, input.decode,
 *  input.validate, snapshot.build, snapshot.send, db.write, match.end. */
export function startSpan(name: string, attrs?: Record<string, unknown>): Span {
  // eslint-disable-next-line no-restricted-properties -- trace sampling, not simulation (LAW 2 exempt)
  if (Math.random() >= SAMPLE_RATE) return NOOP_SPAN;
  const traceId = randomBytes(8).toString('hex');
  const startedAt = performance.now();
  log.debug({ traceId, span: name, ...attrs }, 'span.start');
  return {
    traceId,
    name,
    end(endAttrs?: Record<string, unknown>): void {
      log.info(
        { traceId, span: name, durationMs: performance.now() - startedAt, ...endAttrs },
        'span.end',
      );
    },
  };
}
