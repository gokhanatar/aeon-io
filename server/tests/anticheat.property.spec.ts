// ÆON v5 — fast-check anti-cheat properties (DoD #40): arbitrary VALID
// inputs are never rejected; arbitrary INVALID inputs are always rejected.
import { describe, it } from 'vitest';
import fc from 'fast-check';
import { validateInput, freshValidatorState } from '../src/anticheat/validator.js';
import { MessageType } from '../../shared/src/protocol.js';
import { PlayerId } from '../../shared/src/types.js';
import { ARENA_WIDTH, ARENA_HEIGHT } from '../../shared/src/constants.js';

const P = PlayerId(9);

describe('validator properties (property)', () => {
  it('never rejects any physically-possible input stream', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            x: fc.double({ min: 0, max: ARENA_WIDTH, noNaN: true, noDefaultInfinity: true }),
            y: fc.double({ min: 0, max: ARENA_HEIGHT, noNaN: true, noDefaultInfinity: true }),
            buttons: fc.integer({ min: 0, max: 3 }), // bits 0-1 only
          }),
          { minLength: 1, maxLength: 60 },
        ),
        (inputs) => {
          const state = freshValidatorState(0);
          return inputs.every((inp, i) => {
            const r = validateInput(
              P,
              { type: MessageType.CLIENT_INPUT, seq: i + 1, cursor: { x: inp.x, y: inp.y }, buttons: inp.buttons },
              state,
              i * 16,
            );
            return r.ok;
          });
        },
      ),
      { numRuns: 500 },
    );
  });

  it('always rejects non-monotonic sequence numbers', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1000 }),
        (seq, regression) => {
          const state = freshValidatorState(0);
          const first = validateInput(
            P,
            { type: MessageType.CLIENT_INPUT, seq, cursor: { x: 1, y: 1 }, buttons: 0 },
            state,
            0,
          );
          if (!first.ok) return false;
          const replay = validateInput(
            P,
            { type: MessageType.CLIENT_INPUT, seq: seq - regression, cursor: { x: 1, y: 1 }, buttons: 0 },
            state,
            16,
          );
          return !replay.ok;
        },
      ),
      { numRuns: 500 },
    );
  });

  it('always rejects out-of-bounds or non-finite cursors', () => {
    const badCoord = fc.oneof(
      fc.constant(Number.NaN),
      fc.constant(Number.POSITIVE_INFINITY),
      fc.constant(Number.NEGATIVE_INFINITY),
      fc.double({ min: ARENA_WIDTH + 65, max: 1e9, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: -1e9, max: -65, noNaN: true, noDefaultInfinity: true }),
    );
    fc.assert(
      fc.property(badCoord, fc.boolean(), (bad, onX) => {
        const state = freshValidatorState(0);
        const r = validateInput(
          P,
          {
            type: MessageType.CLIENT_INPUT,
            seq: 1,
            cursor: { x: onX ? bad : 100, y: onX ? 100 : bad },
            buttons: 0,
          },
          state,
          0,
        );
        return !r.ok;
      }),
      { numRuns: 500 },
    );
  });

  it('always rejects reserved button bits', () => {
    fc.assert(
      fc.property(fc.integer({ min: 4, max: 255 }), (buttons) => {
        if ((buttons & 0b11111100) === 0) return true; // only bits 0-1 set — skip
        const state = freshValidatorState(0);
        const r = validateInput(
          P,
          { type: MessageType.CLIENT_INPUT, seq: 1, cursor: { x: 1, y: 1 }, buttons },
          state,
          0,
        );
        return !r.ok;
      }),
      { numRuns: 300 },
    );
  });
});
