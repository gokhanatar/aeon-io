// ÆON v5 — friend-code panel: GET /api/friend-code (own code + copy),
// regenerate (POST ?regenerate=1), and join-by-code (delegates to the
// caller, which passes the code through as the WS `?code=` query flag).

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';

export const descriptors = (): readonly ElementDescriptor[] => [
  {
    id: 'friend-code-copy',
    labelKey: 'joinFriend',
    testid: 'friend-code-copy',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  {
    id: 'friend-code-regenerate',
    labelKey: 'joinFriend',
    testid: 'friend-code-regenerate',
    minSizePx: MIN_TAP_TARGET_PX,
  },
];

export interface FriendCodeDeps {
  readonly t: Translate;
  readonly guestToken: string;
}

export interface FriendCodeHandle {
  destroy(): void;
}

interface FriendCodeResponse {
  readonly code: string;
}

const authHeaders = (guestToken: string): HeadersInit => ({ 'x-aeon-token': guestToken });

const fetchCode = async (guestToken: string): Promise<string | null> => {
  try {
    const res = await fetch('/api/friend-code', { headers: authHeaders(guestToken) });
    if (!res.ok) {
      return null;
    }
    const body = (await res.json()) as FriendCodeResponse;
    return body.code;
  } catch {
    return null;
  }
};

const regenerateCode = async (guestToken: string): Promise<string | null> => {
  try {
    const res = await fetch('/api/friend-code?regenerate=1', {
      method: 'POST',
      headers: authHeaders(guestToken),
    });
    if (!res.ok) {
      return null;
    }
    const body = (await res.json()) as FriendCodeResponse;
    return body.code;
  } catch {
    return null;
  }
};

export const mount = (container: HTMLElement, deps: FriendCodeDeps): FriendCodeHandle => {
  const { t } = deps;
  const root = document.createElement('div');
  root.dataset['testid'] = 'friend-code-panel';
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.gap = '8px';

  const codeDisplay = document.createElement('span');
  codeDisplay.dataset['testid'] = 'friend-code-value';
  root.appendChild(codeDisplay);

  const copyButton = document.createElement('button');
  copyButton.type = 'button';
  copyButton.textContent = t('joinFriend');
  copyButton.dataset['testid'] = 'friend-code-copy';
  copyButton.style.minWidth = `${MIN_TAP_TARGET_PX}px`;
  copyButton.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  copyButton.addEventListener('click', () => {
    void navigator.clipboard?.writeText(codeDisplay.textContent ?? '').catch(() => {
      // Clipboard unavailable — non-fatal; the code is still visible on screen.
    });
  });
  root.appendChild(copyButton);

  const regenerateButton = document.createElement('button');
  regenerateButton.type = 'button';
  regenerateButton.textContent = t('joinFriend');
  regenerateButton.dataset['testid'] = 'friend-code-regenerate';
  regenerateButton.style.minWidth = `${MIN_TAP_TARGET_PX}px`;
  regenerateButton.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  regenerateButton.addEventListener('click', () => {
    void regenerateCode(deps.guestToken).then((code) => {
      if (code !== null) {
        codeDisplay.textContent = code;
      }
    });
  });
  root.appendChild(regenerateButton);

  container.appendChild(root);

  void fetchCode(deps.guestToken).then((code) => {
    if (code !== null) {
      codeDisplay.textContent = code;
    }
  });

  return {
    destroy(): void {
      root.remove();
    },
  };
};
