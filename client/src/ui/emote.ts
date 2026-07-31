// ÆON v5 — 12-slot emote wheel. Sends CLIENT_EMOTE, shows incoming emotes
// from other players as floating text, and enforces a local client-side
// guard (EMOTE_RATE_LIMIT_PER_30S = 5) as an early UX signal — the server
// remains the authority on the real limit.

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';
import { MessageType } from '../../../shared/src/protocol.js';
import { EMOTE_COUNT, EMOTE_RATE_LIMIT_PER_30S } from '../../../shared/src/constants.js';
import type { I18nKey } from '../i18n/keys.js';

const EMOTE_KEYS: readonly I18nKey[] = [
  'emoteGg',
  'emoteNice',
  'emoteClose',
  'emoteWow',
  'emoteOops',
  'emoteThanks',
  'emoteLetsGo',
  'emoteWellPlayed',
  'emoteAgain',
  'emoteLuck',
  'emotePulse',
  'emoteBye',
];

export const descriptors = (): readonly ElementDescriptor[] =>
  EMOTE_KEYS.map((key, i) => ({
    id: `emote-slot-${i}`,
    labelKey: key,
    testid: `emote-slot-${i}`,
    minSizePx: MIN_TAP_TARGET_PX,
  }));

const RATE_WINDOW_MS = 30_000;
const SLOT_ANGLE_STEP = (2 * Math.PI) / EMOTE_COUNT;

/** The angle (radians, 0 = up, clockwise) a wheel slot index sits at. Pure —
 *  used both by the renderer and by ui.spec.ts to verify wheel geometry. */
export const slotAngle = (slotIndex: number): number => slotIndex * SLOT_ANGLE_STEP - Math.PI / 2;

export class EmoteRateGuard {
  private sentAtMs: number[] = [];

  canSend(nowMs: number): boolean {
    this.sentAtMs = this.sentAtMs.filter((t) => nowMs - t < RATE_WINDOW_MS);
    return this.sentAtMs.length < EMOTE_RATE_LIMIT_PER_30S;
  }

  record(nowMs: number): void {
    this.sentAtMs.push(nowMs);
  }
}

export interface EmoteDeps {
  readonly t: Translate;
  readonly send: (msg: { type: typeof MessageType.CLIENT_EMOTE; emoteId: number }) => void;
  readonly nowMs: () => number;
}

export interface EmoteHandle {
  showIncoming(playerName: string, emoteId: number): void;
  destroy(): void;
}

export const mount = (container: HTMLElement, deps: EmoteDeps): EmoteHandle => {
  const { t } = deps;
  const guard = new EmoteRateGuard();

  const root = document.createElement('div');
  root.dataset['testid'] = 'emote-wheel';
  root.setAttribute('role', 'group');
  root.style.position = 'fixed';
  root.style.inset = '0';
  root.style.pointerEvents = 'none';
  root.style.display = 'none';

  const floaters = document.createElement('div');
  floaters.dataset['testid'] = 'emote-floaters';
  floaters.style.position = 'fixed';

  EMOTE_KEYS.forEach((key, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = t(key);
    button.dataset['testid'] = `emote-slot-${i}`;
    button.style.position = 'absolute';
    button.style.minWidth = `${MIN_TAP_TARGET_PX}px`;
    button.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
    button.style.pointerEvents = 'auto';
    const angle = slotAngle(i);
    const radius = 100;
    button.style.left = `calc(50% + ${Math.cos(angle) * radius}px)`;
    button.style.top = `calc(50% + ${Math.sin(angle) * radius}px)`;
    button.addEventListener('click', () => {
      const now = deps.nowMs();
      if (!guard.canSend(now)) {
        return;
      }
      guard.record(now);
      deps.send({ type: MessageType.CLIENT_EMOTE, emoteId: i });
      root.style.display = 'none';
    });
    root.appendChild(button);
  });

  container.appendChild(root);
  container.appendChild(floaters);

  const open = (): void => {
    root.style.display = '';
  };
  const close = (): void => {
    root.style.display = 'none';
  };

  const wheelToggleHandler = (ev: KeyboardEvent): void => {
    if (ev.code === 'KeyE') {
      root.style.display === 'none' ? open() : close();
    }
  };
  window.addEventListener('keydown', wheelToggleHandler);

  return {
    showIncoming(playerName: string, emoteId: number): void {
      const key = EMOTE_KEYS[emoteId];
      if (key === undefined) {
        return;
      }
      const bubble = document.createElement('div');
      bubble.textContent = `${playerName}: ${t(key)}`;
      bubble.style.position = 'absolute';
      floaters.appendChild(bubble);
      setTimeout(() => {
        bubble.remove();
      }, 2000);
    },
    destroy(): void {
      window.removeEventListener('keydown', wheelToggleHandler);
      root.remove();
      floaters.remove();
    },
  };
};
