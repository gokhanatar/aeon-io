// ÆON v5 — Result<T,E> helper coverage (LAW 14).
import { describe, it, expect } from 'vitest';
import { ok, err, isOk, isErr, map, mapErr, chain, unwrapOr } from '../src/result.js';

describe('Result', () => {
  it('ok/err discriminate correctly', () => {
    expect(isOk(ok(1))).toBe(true);
    expect(isErr(ok(1))).toBe(false);
    expect(isOk(err('e'))).toBe(false);
    expect(isErr(err('e'))).toBe(true);
  });

  it('map transforms only ok values', () => {
    expect(map(ok(2), (n) => n * 3)).toEqual(ok(6));
    const e = err('boom');
    expect(map(e, (n: number) => n * 3)).toBe(e);
  });

  it('mapErr transforms only errors', () => {
    expect(mapErr(err('a'), (s) => s + '!')).toEqual(err('a!'));
    const o = ok(5);
    expect(mapErr(o, (s: string) => s + '!')).toBe(o);
  });

  it('chain sequences fallible operations', () => {
    const half = (n: number) => (n % 2 === 0 ? ok(n / 2) : err('odd'));
    expect(chain(ok(8), half)).toEqual(ok(4));
    expect(chain(ok(3), half)).toEqual(err('odd'));
    expect(chain(err('early'), half)).toEqual(err('early'));
  });

  it('unwrapOr falls back only on error', () => {
    expect(unwrapOr(ok(9), 0)).toBe(9);
    expect(unwrapOr(err('x'), 0)).toBe(0);
  });
});
