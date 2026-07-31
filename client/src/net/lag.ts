// ÆON v5 — lag/network-health tracking: RTT EMA smoothing, adaptive
// interpolation delay, and a network-instability signal derived from
// snapshot gap frequency.

import {
  HIGH_LATENCY_THRESHOLD_MS,
  CLIENT_INTERP_DELAY_MS,
} from '../../../shared/src/constants.js';

const RTT_EMA_ALPHA = 0.2;
const HIGH_LATENCY_INTERP_DELAY_MS = 200;
const SUSTAIN_SAMPLES_REQUIRED = 5;
const SNAPSHOT_GAP_RATIO_THRESHOLD = 0.05;
const SNAPSHOT_GAP_WINDOW = 40;

export class RttTracker {
  private emaMs = 100;
  private aboveThresholdStreak = 0;

  /** Feeds a fresh RTT sample (ms) into the EMA. */
  sample(rttMs: number): void {
    this.emaMs = this.emaMs * (1 - RTT_EMA_ALPHA) + rttMs * RTT_EMA_ALPHA;
    if (this.emaMs > HIGH_LATENCY_THRESHOLD_MS) {
      this.aboveThresholdStreak += 1;
    } else {
      this.aboveThresholdStreak = 0;
    }
  }

  get rttMs(): number {
    return this.emaMs;
  }

  /** Interpolation delay: escalates from 100ms to 200ms once RTT has stayed
   *  above HIGH_LATENCY_THRESHOLD_MS (250ms) for several consecutive
   *  samples in a row ("sustained"), rather than flapping on single spikes. */
  currentInterpDelayMs(): number {
    return this.aboveThresholdStreak >= SUSTAIN_SAMPLES_REQUIRED
      ? HIGH_LATENCY_INTERP_DELAY_MS
      : CLIENT_INTERP_DELAY_MS;
  }
}

/** Tracks recent snapshot sequence numbers to detect gaps (dropped/late
 *  snapshots) and reports whether the recent gap ratio exceeds 5% — the
 *  "network unstable" signal surfaced in the HUD. */
export class SnapshotGapTracker {
  private lastSeq: number | null = null;
  private samples: boolean[] = []; // true = gap detected at this observation

  observe(seq: number): void {
    if (this.lastSeq !== null) {
      const gap = seq > this.lastSeq + 1;
      this.samples.push(gap);
      if (this.samples.length > SNAPSHOT_GAP_WINDOW) {
        this.samples.shift();
      }
    }
    this.lastSeq = seq;
  }

  networkUnstable(): boolean {
    if (this.samples.length === 0) {
      return false;
    }
    const gapCount = this.samples.filter(Boolean).length;
    return gapCount / this.samples.length > SNAPSHOT_GAP_RATIO_THRESHOLD;
  }

  reset(): void {
    this.lastSeq = null;
    this.samples = [];
  }
}
