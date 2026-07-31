// ÆON v5 — weekly global leaderboard, sourced from GET /api/leaderboard.

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';

export const descriptors = (): readonly ElementDescriptor[] => [
  {
    id: 'leaderboard-root',
    labelKey: 'leaderboard',
    testid: 'leaderboard',
    minSizePx: MIN_TAP_TARGET_PX,
  },
];

export interface LeaderboardEntry {
  readonly guestToken: string;
  readonly displayName: string | null;
  readonly wins: number;
  readonly totalKills: number;
}

export interface LeaderboardDeps {
  readonly t: Translate;
  readonly onClose: () => void;
}

export interface LeaderboardHandle {
  destroy(): void;
}

const fetchLeaderboard = async (): Promise<readonly LeaderboardEntry[]> => {
  try {
    const res = await fetch('/api/leaderboard');
    if (!res.ok) {
      return [];
    }
    return (await res.json()) as LeaderboardEntry[];
  } catch {
    return [];
  }
};

export const mount = (container: HTMLElement, deps: LeaderboardDeps): LeaderboardHandle => {
  const { t } = deps;
  const root = document.createElement('div');
  root.dataset['testid'] = 'leaderboard';
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.gap = '12px';
  root.style.padding = '24px';

  const title = document.createElement('h2');
  title.textContent = t('leaderboard');
  root.appendChild(title);

  const list = document.createElement('ol');
  list.dataset['testid'] = 'leaderboard-list';
  root.appendChild(list);

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.textContent = t('close');
  closeButton.dataset['testid'] = 'leaderboard-close';
  closeButton.style.minWidth = `${MIN_TAP_TARGET_PX}px`;
  closeButton.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  closeButton.addEventListener('click', deps.onClose);
  root.appendChild(closeButton);

  container.appendChild(root);

  void fetchLeaderboard().then((entries) => {
    for (const entry of entries) {
      const li = document.createElement('li');
      const name = entry.displayName ?? entry.guestToken.slice(0, 8);
      li.textContent = `${name} — ${entry.wins}W / ${entry.totalKills}K`;
      list.appendChild(li);
    }
  });

  return {
    destroy(): void {
      root.remove();
    },
  };
};
