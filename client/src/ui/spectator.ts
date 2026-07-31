// ÆON v5 — spectator overlay: a minimal read-only chrome shown while
// SPECTATING. No input the player sends has any game effect — the state
// hook intentionally omits `cursor`/`pulseCharge` in this mode (see
// state.ts's AeonStateHookData, only populated while ALIVE) per
// e2e/spectator.spec.ts's "no possible action" assertion.

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';

export const descriptors = (): readonly ElementDescriptor[] => [
  {
    id: 'spectator-exit',
    labelKey: 'back',
    testid: 'spectator-exit',
    minSizePx: MIN_TAP_TARGET_PX,
  },
];

export interface SpectatorDeps {
  readonly t: Translate;
  readonly onExit: () => void;
}

export interface SpectatorHandle {
  destroy(): void;
}

export const mount = (container: HTMLElement, deps: SpectatorDeps): SpectatorHandle => {
  const { t } = deps;
  const root = document.createElement('div');
  root.dataset['testid'] = 'spectator-overlay';
  root.style.position = 'fixed';
  root.style.top = '8px';
  root.style.left = '8px';

  const label = document.createElement('span');
  label.textContent = t('spectate');
  root.appendChild(label);

  const exitButton = document.createElement('button');
  exitButton.type = 'button';
  exitButton.textContent = t('back');
  exitButton.dataset['testid'] = 'spectator-exit';
  exitButton.style.minWidth = `${MIN_TAP_TARGET_PX}px`;
  exitButton.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  exitButton.addEventListener('click', deps.onExit);
  root.appendChild(exitButton);

  container.appendChild(root);

  return {
    destroy(): void {
      root.remove();
    },
  };
};
