// ÆON v5 — invariant runtime behavior (LAW 13).
import { describe, it, expect } from 'vitest';
import { assert, assertEq, invariantSampler } from '../src/invariant.js';

describe('assert (dev mode — NODE_ENV is not production under vitest)', () => {
  it('passes silently on truthy conditions', () => {
    expect(() => assert(true, 'I-test')).not.toThrow();
    expect(() => assert(1, 'I-test')).not.toThrow();
  });

  it('throws with the invariant id and context on falsy conditions', () => {
    expect(() => assert(false, 'I-42', { a: 1 })).toThrowError(/INVARIANT I-42/);
    expect(() => assert(false, 'I-42', { a: 1 })).toThrowError(/"a":1/);
  });

  it('assertEq compares with strict equality', () => {
    expect(() => assertEq(3, 3, 'I-eq')).not.toThrow();
    expect(() => assertEq(3, 4, 'I-eq')).toThrowError(/INVARIANT I-eq/);
  });
});

describe('invariantSampler', () => {
  it('rate 1 always runs, rate 0 never runs', () => {
    let ran = 0;
    for (let i = 0; i < 100; i++) invariantSampler(1, () => ran++);
    expect(ran).toBe(100);
    ran = 0;
    for (let i = 0; i < 100; i++) invariantSampler(0, () => ran++);
    expect(ran).toBe(0);
  });

  it('returns the callback value when sampled', () => {
    expect(invariantSampler(1, () => 'v')).toBe('v');
    expect(invariantSampler(0, () => 'v')).toBeUndefined();
  });
});
