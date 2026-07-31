// ÆON v5 — fast-check properties for the RNG.
import { describe, it } from 'vitest';
import fc from 'fast-check';
import { PCG32 } from '../src/rng.js';

describe('PCG32 properties (property)', () => {
  it('nextIntRange(min,max) is always within [min, max]', () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: 0n, max: 2n ** 63n }),
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: 0, max: 1000 }),
        (seed, min, span) => {
          const rng = new PCG32(seed);
          const max = min + span;
          for (let i = 0; i < 50; i++) {
            const v = rng.nextIntRange(min, max);
            if (v < min || v > max || !Number.isInteger(v)) return false;
          }
          return true;
        },
      ),
      { numRuns: 1000 },
    );
  });

  it('determinism holds for arbitrary seeds and streams', () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: 0n, max: 2n ** 63n }),
        fc.bigInt({ min: 0n, max: 2n ** 31n }),
        (seed, stream) => {
          const a = new PCG32(seed, stream);
          const b = new PCG32(seed, stream);
          for (let i = 0; i < 20; i++) if (a.nextUint32() !== b.nextUint32()) return false;
          return true;
        },
      ),
      { numRuns: 1000 },
    );
  });

  it('nextUint32 output is always an unsigned 32-bit integer', () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 0n, max: 2n ** 63n }), (seed) => {
        const rng = new PCG32(seed);
        for (let i = 0; i < 50; i++) {
          const v = rng.nextUint32();
          if (!Number.isInteger(v) || v < 0 || v > 0xffffffff) return false;
        }
        return true;
      }),
      { numRuns: 1000 },
    );
  });
});
