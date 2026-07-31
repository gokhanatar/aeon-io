// ÆON v5 — main menu (LANDING screen). Wordmark, PLAY, join-by-friend-code,
// shop/settings/leaderboard/spectate entry points, locale select. Consent
// banner + age gate are mounted first by main.ts before this screen is
// shown, per the compliance flow.

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';
import type { Locale } from '../i18n/keys.js';
import { LOCALES } from '../i18n/keys.js';

export const descriptors = (): readonly ElementDescriptor[] => [
  { id: 'play', labelKey: 'play', testid: 'play', minSizePx: MIN_TAP_TARGET_PX },
  {
    id: 'friend-code-input',
    labelKey: 'joinFriend',
    testid: 'friend-code-input',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  { id: 'shop', labelKey: 'shop', testid: 'menu-shop', minSizePx: MIN_TAP_TARGET_PX },
  {
    id: 'settings',
    labelKey: 'settings',
    testid: 'menu-settings',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  {
    id: 'leaderboard',
    labelKey: 'leaderboard',
    testid: 'menu-leaderboard',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  {
    id: 'spectate',
    labelKey: 'spectate',
    testid: 'menu-spectate',
    minSizePx: MIN_TAP_TARGET_PX,
  },
];

export interface MenuDeps {
  readonly t: Translate;
  readonly locale: Locale;
  readonly onPlay: () => void;
  readonly onJoinFriend: (code: string) => void;
  readonly onShop: () => void;
  readonly onSettings: () => void;
  readonly onLeaderboard: () => void;
  readonly onSpectate: () => void;
  readonly onLocaleChange: (locale: Locale) => void;
}

export interface MenuHandle {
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

export const mount = (container: HTMLElement, deps: MenuDeps): MenuHandle => {
  const { t } = deps;
  const root = document.createElement('div');
  root.dataset['testid'] = 'menu';
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.alignItems = 'center';
  root.style.gap = '16px';
  root.style.padding = '24px';

  const wordmark = document.createElement('h1');
  wordmark.textContent = 'ÆON.IO';
  wordmark.dataset['testid'] = 'wordmark';
  root.appendChild(wordmark);

  root.appendChild(minTapButton(t('play'), 'play', deps.onPlay));

  const joinRow = document.createElement('div');
  joinRow.style.display = 'flex';
  joinRow.style.gap = '8px';

  const friendInput = document.createElement('input');
  friendInput.type = 'text';
  friendInput.maxLength = 6;
  friendInput.dataset['testid'] = 'friend-code-input';
  friendInput.setAttribute('aria-label', t('joinFriend'));
  friendInput.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  joinRow.appendChild(friendInput);

  const joinButton = minTapButton(t('joinFriend'), 'join-friend-button', () => {
    if (friendInput.value.length > 0) {
      deps.onJoinFriend(friendInput.value);
    }
  });
  joinRow.appendChild(joinButton);
  root.appendChild(joinRow);

  root.appendChild(minTapButton(t('shop'), 'menu-shop', deps.onShop));
  root.appendChild(minTapButton(t('settings'), 'menu-settings', deps.onSettings));
  root.appendChild(minTapButton(t('leaderboard'), 'menu-leaderboard', deps.onLeaderboard));
  root.appendChild(minTapButton(t('spectate'), 'menu-spectate', deps.onSpectate));

  const localeSelect = document.createElement('select');
  localeSelect.dataset['testid'] = 'menu-locale-select';
  localeSelect.setAttribute('aria-label', t('language'));
  localeSelect.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  for (const locale of LOCALES) {
    const option = document.createElement('option');
    option.value = locale;
    option.textContent = locale;
    if (locale === deps.locale) {
      option.selected = true;
    }
    localeSelect.appendChild(option);
  }
  localeSelect.addEventListener('change', () => {
    deps.onLocaleChange(localeSelect.value as Locale);
  });
  root.appendChild(localeSelect);

  container.appendChild(root);

  return {
    destroy(): void {
      root.remove();
    },
  };
};
