// ÆON v5 — Structured logging (LAW 9). Pino to stdout; pretty in dev.
// No PII: guest tokens are the only identifier (I40); raw IPs never logged
// (I39). Log retention (30 days) is enforced at the log-shipper/systemd
// journal level — documented in docs/privacy.md.

import { pino } from 'pino';

const IS_PROD = process.env.NODE_ENV === 'production';

export const log = pino({
  name: 'aeon',
  level: process.env.AEON_LOG_LEVEL ?? (IS_PROD ? 'info' : 'debug'),
  ...(IS_PROD
    ? {}
    : {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss' },
        },
      }),
  redact: {
    // Defense-in-depth: any accidental ip/userAgent field is scrubbed (I39).
    paths: ['ip', '*.ip', 'userAgent', '*.userAgent', 'headers', '*.headers'],
    censor: '[redacted]',
  },
});

/** Fire-and-forget promise error logger (no naked promises — LAW 14). */
export const logErr =
  (context: string) =>
  (error: unknown): void => {
    log.error(
      { context, error: error instanceof Error ? error.message : String(error) },
      'async.error',
    );
  };
