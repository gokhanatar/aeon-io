// ÆON v5 — death recap screen: killedBy interpolation, final stats,
// Respawn, export replay, save clip, share.

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';

export const descriptors = (): readonly ElementDescriptor[] => [
  { id: 'respawn', labelKey: 'respawn', testid: 'respawn', minSizePx: MIN_TAP_TARGET_PX },
  {
    id: 'export-replay',
    labelKey: 'exportReplay',
    testid: 'death-export-replay',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  {
    id: 'save-clip',
    labelKey: 'saveClip',
    testid: 'death-save-clip',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  { id: 'share', labelKey: 'share', testid: 'death-share', minSizePx: MIN_TAP_TARGET_PX },
];

export interface DeathStats {
  readonly killerName: string;
  readonly finalTier: number;
  readonly finalAether: number;
  readonly survivalTimeLabel: string;
  readonly echoEarned: number;
}

export interface DeathDeps {
  readonly t: Translate;
  readonly stats: DeathStats;
  readonly onRespawn: () => void;
  readonly onExportReplay: () => void;
  readonly onSaveClip: () => void;
  readonly onShare: () => void;
}

export interface DeathHandle {
  destroy(): void;
}

const minTapButton = (label: string, testid: string, onClick: () => void): HTMLButtonElement => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.dataset['testid'] = testid;
  button.style.minWidth = `${MIN_TAP_TARGET_PX}px`;
  button.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  button.addEventListener('click', onClick);
  return button;
};

export const mount = (container: HTMLElement, deps: DeathDeps): DeathHandle => {
  const { t, stats } = deps;
  const root = document.createElement('div');
  root.dataset['testid'] = 'death-recap';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.gap = '12px';
  root.style.padding = '24px';

  const title = document.createElement('h2');
  title.textContent = t('youDied');
  root.appendChild(title);

  const killedBy = document.createElement('p');
  killedBy.dataset['testid'] = 'death-killed-by';
  killedBy.textContent = t('killedBy', { name: stats.killerName });
  root.appendChild(killedBy);

  const statsList = document.createElement('ul');
  const addStat = (text: string): void => {
    const li = document.createElement('li');
    li.textContent = text;
    statsList.appendChild(li);
  };
  addStat(t('finalTier', { tier: stats.finalTier }));
  addStat(t('finalAether', { amount: stats.finalAether }));
  addStat(t('survivalTime', { time: stats.survivalTimeLabel }));
  addStat(t('echoEarned', { amount: stats.echoEarned }));
  root.appendChild(statsList);

  root.appendChild(minTapButton(t('respawn'), 'respawn', deps.onRespawn));
  root.appendChild(minTapButton(t('exportReplay'), 'death-export-replay', deps.onExportReplay));
  root.appendChild(minTapButton(t('saveClip'), 'death-save-clip', deps.onSaveClip));
  root.appendChild(minTapButton(t('share'), 'death-share', deps.onShare));

  container.appendChild(root);

  return {
    destroy(): void {
      root.remove();
    },
  };
};
