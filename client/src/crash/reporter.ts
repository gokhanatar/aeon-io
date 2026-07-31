// ÆON v5 — crash reporting: window.onerror + unhandledrejection, sanitized,
// batched, own circuit breaker (anti-pattern #29: a reporter that crashes
// while reporting a crash must not spiral). Crash reporting is
// necessary-category consent, but strips everything identifying anyway.

import { BUILD_HASH } from '../../../shared/src/version.js';
import { PROTOCOL_VERSION } from '../../../shared/src/constants.js';

const MAX_STACK_BYTES = 4096;
const MAX_BATCH_IN_FLIGHT = 5;
const BREAKER_ERROR_THRESHOLD = 3;
const BREAKER_OPEN_MS = 60_000;

interface CrashReport {
  readonly message: string;
  readonly stack: string;
  readonly buildHash: string;
  readonly protocolVersion: number;
  readonly tsUtc: number;
}

let inFlightCount = 0;
let breakerErrorCount = 0;
let breakerOpenUntil = 0;

const stripBeforeAeon = (path: string): string => {
  const marker = '/aeon';
  const index = path.indexOf(marker);
  return index === -1 ? path : path.slice(index);
};

const stripQueryString = (line: string): string => line.replace(/\?[^\s:)]*/g, '');

const sanitizeStack = (rawStack: string): string => {
  const lines = rawStack.split('\n').map((line) => stripQueryString(stripBeforeAeon(line)));
  const joined = lines.join('\n');
  if (joined.length <= MAX_STACK_BYTES) {
    return joined;
  }
  return joined.slice(0, MAX_STACK_BYTES);
};

const isBreakerOpen = (): boolean => Date.now() < breakerOpenUntil;

const recordReporterFailure = (): void => {
  breakerErrorCount += 1;
  if (breakerErrorCount >= BREAKER_ERROR_THRESHOLD) {
    breakerOpenUntil = Date.now() + BREAKER_OPEN_MS;
    breakerErrorCount = 0;
  }
};

const sendReport = (report: CrashReport): void => {
  if (isBreakerOpen() || inFlightCount >= MAX_BATCH_IN_FLIGHT) {
    return;
  }
  inFlightCount += 1;
  fetch('/api/crash', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
  })
    .catch(() => {
      recordReporterFailure();
    })
    .finally(() => {
      inFlightCount = Math.max(0, inFlightCount - 1);
    });
};

const buildReport = (message: string, stack: string): CrashReport => ({
  message: message.slice(0, 500),
  stack: sanitizeStack(stack),
  buildHash: BUILD_HASH,
  protocolVersion: PROTOCOL_VERSION,
  tsUtc: Date.now(),
});

const handleError = (event: ErrorEvent): void => {
  try {
    const stack = event.error instanceof Error ? (event.error.stack ?? '') : '';
    sendReport(buildReport(event.message, stack));
  } catch {
    recordReporterFailure();
  }
};

const handleRejection = (event: PromiseRejectionEvent): void => {
  try {
    const reason: unknown = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason);
    const stack = reason instanceof Error ? (reason.stack ?? '') : '';
    sendReport(buildReport(message, stack));
  } catch {
    recordReporterFailure();
  }
};

let installed = false;

export const installCrashReporter = (): void => {
  if (installed) {
    return;
  }
  installed = true;
  window.addEventListener('error', handleError);
  window.addEventListener('unhandledrejection', handleRejection);
};
