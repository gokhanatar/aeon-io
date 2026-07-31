// ÆON v5 — Statistical anomaly detection: two-sample Kolmogorov–Smirnov
// test on inter-input timing. Bots/macros produce unnaturally uniform
// timing; humans produce a broad distribution. Behavior-based only —
// never region-based (GLOBAL ANTI-CHEAT).

export interface AnomalyState {
  interArrivalsMs: number[];
  lastInputAtMs: number | null;
  flagged: boolean;
}

export function freshAnomalyState(): AnomalyState {
  return { interArrivalsMs: [], lastInputAtMs: null, flagged: false };
}

const SAMPLE_SIZE = 240; // ~4 seconds at 60Hz
/** Human baseline: inter-arrival times of real 60Hz input under jitter —
 *  modeled as 16.7ms ± spread. Empirical CDF reference. */
const HUMAN_BASELINE_MS: readonly number[] = buildBaseline();

function buildBaseline(): number[] {
  // Deterministic triangular-jitter baseline around 16.7ms (8..40ms).
  const out: number[] = [];
  for (let i = 0; i < SAMPLE_SIZE; i++) {
    const t = i / (SAMPLE_SIZE - 1);
    out.push(8 + 32 * (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)));
  }
  return out.sort((a, b) => a - b);
}

/** KS statistic between a sample and the human baseline. */
export function ksStatistic(sample: readonly number[]): number {
  const sorted = [...sample].sort((a, b) => a - b);
  const n = sorted.length;
  const m = HUMAN_BASELINE_MS.length;
  let d = 0;
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const a = sorted[i] as number;
    const b = HUMAN_BASELINE_MS[j] as number;
    if (a <= b) i++;
    else j++;
    d = Math.max(d, Math.abs(i / n - j / m));
  }
  return d;
}

/** KS threshold at α≈0.001 for these sample sizes (c(α)·sqrt((n+m)/nm)). */
export function ksThreshold(n: number, m: number): number {
  return 1.95 * Math.sqrt((n + m) / (n * m));
}

/** Records one input arrival; returns true when the timing distribution
 *  deviates beyond the KS threshold (flag, not auto-ban — see ban.ts). */
export function observeInput(state: AnomalyState, nowMs: number): boolean {
  if (state.lastInputAtMs !== null) {
    const delta = nowMs - state.lastInputAtMs;
    if (delta > 0 && delta < 1000) {
      state.interArrivalsMs.push(delta);
      if (state.interArrivalsMs.length > SAMPLE_SIZE) state.interArrivalsMs.shift();
    }
  }
  state.lastInputAtMs = nowMs;
  if (state.interArrivalsMs.length >= SAMPLE_SIZE) {
    // Perfectly-uniform timing (variance ≈ 0) is the strongest bot signal;
    // the KS test catches subtler distribution mismatches.
    const d = ksStatistic(state.interArrivalsMs);
    if (d > ksThreshold(state.interArrivalsMs.length, SAMPLE_SIZE)) {
      state.flagged = true;
    }
  }
  return state.flagged;
}
