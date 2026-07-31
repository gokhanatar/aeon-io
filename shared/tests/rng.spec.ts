// ÆON v5 — RNG determinism + chi-square uniformity (DoD #23).
import { describe, it, expect } from 'vitest';
import { PCG32 } from '../src/rng.js';

describe('PCG32 determinism', () => {
  it('same seed and stream produce an identical sequence', () => {
    const a = new PCG32(42n, 7n);
    const b = new PCG32(42n, 7n);
    for (let i = 0; i < 1000; i++) expect(a.nextUint32()).toBe(b.nextUint32());
  });

  it('different seeds diverge', () => {
    const a = new PCG32(1n);
    const b = new PCG32(2n);
    const seqA = Array.from({ length: 16 }, () => a.nextUint32());
    const seqB = Array.from({ length: 16 }, () => b.nextUint32());
    expect(seqA).not.toEqual(seqB);
  });

  it('different streams diverge for the same seed', () => {
    const a = new PCG32(42n, 1n);
    const b = new PCG32(42n, 2n);
    const seqA = Array.from({ length: 16 }, () => a.nextUint32());
    const seqB = Array.from({ length: 16 }, () => b.nextUint32());
    expect(seqA).not.toEqual(seqB);
  });
});

describe('PCG32 distribution', () => {
  it('chi-square over 256 buckets is within tolerance (uniformity)', () => {
    const rng = new PCG32(20260730n);
    const buckets = new Array<number>(256).fill(0);
    const n = 100_000;
    for (let i = 0; i < n; i++) {
      const idx = rng.nextUint32() & 0xff;
      buckets[idx] = (buckets[idx] ?? 0) + 1;
    }
    const expected = n / 256;
    let chi2 = 0;
    for (const observed of buckets) {
      const d = observed - expected;
      chi2 += (d * d) / expected;
    }
    // 255 degrees of freedom; p=0.001 critical value ≈ 330.5.
    expect(chi2).toBeLessThan(330.5);
  });

  it('nextFloat stays in [0, 1)', () => {
    const rng = new PCG32(7n);
    for (let i = 0; i < 10_000; i++) {
      const f = rng.nextFloat();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
    }
  });
});
