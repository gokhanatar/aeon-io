import { describe, expect, it } from 'vitest';
import { fsm, IllegalTransitionError } from '../src/state.js';
import type { AeonState } from '../src/state.js';
import { slotAngle } from '../src/ui/emote.js';
import { cardLayout, ellipsizeName } from '../src/ui/victory.js';
import { EMOTE_COUNT } from '../../shared/src/constants.js';

const ALL_STATES: readonly AeonState[] = [
  'MENU',
  'SETTINGS',
  'CONNECTING',
  'RECONNECTING',
  'COUNTDOWN',
  'ALIVE',
  'DEAD',
  'SPECTATING',
  'MATCH_END',
];

describe('FSM transitions', () => {
  it('MENU -> SETTINGS -> MENU is legal', () => {
    expect(fsm.state).toBe('MENU');
    fsm.transitionTo('SETTINGS');
    expect(fsm.state).toBe('SETTINGS');
    fsm.transitionTo('MENU');
    expect(fsm.state).toBe('MENU');
  });

  it('MENU -> CONNECTING -> ALIVE -> DEAD -> MENU is legal', () => {
    fsm.transitionTo('CONNECTING');
    fsm.transitionTo('ALIVE');
    fsm.transitionTo('DEAD');
    fsm.transitionTo('MENU');
    expect(fsm.state).toBe('MENU');
  });

  it('an illegal transition throws IllegalTransitionError and does not change state', () => {
    expect(fsm.state).toBe('MENU');
    expect(() => fsm.transitionTo('ALIVE')).toThrow(IllegalTransitionError);
    expect(fsm.state).toBe('MENU');
  });

  it('canTransitionTo reports legality without mutating state', () => {
    expect(fsm.state).toBe('MENU');
    expect(fsm.canTransitionTo('SETTINGS')).toBe(true);
    expect(fsm.canTransitionTo('DEAD')).toBe(false);
    expect(fsm.state).toBe('MENU');
  });

  it('every state has at least one legal outgoing transition (no dead ends)', () => {
    // A representative walk that visits every state at least once via real
    // transitions, asserting at each stop that at least one outgoing edge
    // exists (canTransitionTo is state-relative, so it must be checked
    // while `fsm` is actually in that state).
    // Starts from fsm's current state (MENU, left over from the previous
    // test in this file) rather than re-asserting 'MENU' as the first hop,
    // since MENU -> MENU is not itself a legal edge.
    expect(fsm.state).toBe('MENU');
    const walk: readonly AeonState[] = [
      'CONNECTING',
      'ALIVE',
      'DEAD',
      'CONNECTING',
      'COUNTDOWN',
      'ALIVE',
      'MATCH_END',
      'CONNECTING',
      'ALIVE',
      'RECONNECTING',
      'ALIVE',
      'MENU',
      'SPECTATING',
      'RECONNECTING',
      'MENU',
      'SETTINGS',
      'MENU',
    ];
    for (const state of walk) {
      fsm.transitionTo(state);
      expect(ALL_STATES.some((s) => fsm.canTransitionTo(s))).toBe(true);
    }
    expect(new Set(walk)).toEqual(new Set(ALL_STATES));
  });

  it('subscribers are notified with (state, previous) on every legal transition', () => {
    const seen: Array<[AeonState, AeonState]> = [];
    const unsubscribe = fsm.subscribe((state, previous) => {
      seen.push([state, previous]);
    });
    fsm.transitionTo('SETTINGS');
    fsm.transitionTo('MENU');
    unsubscribe();
    expect(seen).toEqual([
      ['SETTINGS', 'MENU'],
      ['MENU', 'SETTINGS'],
    ]);
  });
});

describe('emote wheel slot angles', () => {
  it('slot 0 sits at the top (-PI/2)', () => {
    expect(slotAngle(0)).toBeCloseTo(-Math.PI / 2, 5);
  });

  it('12 slots evenly divide the circle (2*PI / 12 spacing)', () => {
    const step = (2 * Math.PI) / EMOTE_COUNT;
    for (let i = 1; i < EMOTE_COUNT; i++) {
      expect(slotAngle(i) - slotAngle(i - 1)).toBeCloseTo(step, 5);
    }
  });

  it('slot angles wrap consistently back near the start after a full circle', () => {
    const full = slotAngle(EMOTE_COUNT) - slotAngle(0);
    expect(full).toBeCloseTo(2 * Math.PI, 5);
  });
});

describe('victory card layout', () => {
  it('ellipsizes names longer than the max width, preserving a trailing ellipsis', () => {
    const longName = 'A'.repeat(50);
    const ellipsized = ellipsizeName(longName);
    expect(ellipsized.length).toBeLessThan(longName.length);
    expect(ellipsized.endsWith('…')).toBe(true);
  });

  it('does not alter short names', () => {
    expect(ellipsizeName('Player1')).toBe('Player1');
  });

  it('cardLayout uses the ellipsized name in its displayName and name line', () => {
    const longName = 'B'.repeat(60);
    const layout = cardLayout({
      name: longName,
      score: 1234,
      dateLabel: '2026-01-01',
      thirdVictoryGlint: false,
    });
    expect(layout.displayName).toBe(ellipsizeName(longName));
    expect(layout.displayName.length).toBeLessThan(longName.length);
    const nameLine = layout.lines.find((l) => l.text === layout.displayName);
    expect(nameLine).toBeDefined();
  });

  it('is a fixed 1080x1080 card', () => {
    const layout = cardLayout({
      name: 'X',
      score: 0,
      dateLabel: '2026-01-01',
      thirdVictoryGlint: false,
    });
    expect(layout.widthPx).toBe(1080);
    expect(layout.heightPx).toBe(1080);
  });

  it('uses an amber-tinted gradient on the 3rd-victory glint, violet otherwise', () => {
    const normal = cardLayout({ name: 'X', score: 0, dateLabel: '', thirdVictoryGlint: false });
    const glint = cardLayout({ name: 'X', score: 0, dateLabel: '', thirdVictoryGlint: true });
    expect(normal.gradientColors[1]).toBe('#9460F7');
    expect(glint.gradientColors[1]).toBe('#FF8830');
  });
});
