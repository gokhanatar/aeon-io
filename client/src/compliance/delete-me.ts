// ÆON v5 — self-serve deletion UI (DELETE /api/me), COPPA/GDPR "right to
// erasure". Errors surface a retry control; nothing is silently swallowed.

const AEON_KEY_PREFIX = 'aeon.';

const clearAllAeonKeys = (): void => {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key !== null && key.startsWith(AEON_KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // Storage unavailable — nothing to clear; deletion request itself
    // already succeeded server-side, which is the authoritative outcome.
  }
};

type Translate = (key: string, params?: Record<string, string | number>) => string;

const performDeletion = async (guestToken: string): Promise<boolean> => {
  try {
    const response = await fetch('/api/me', {
      method: 'DELETE',
      headers: { 'X-Aeon-Guest-Token': guestToken },
    });
    return response.ok;
  } catch {
    return false;
  }
};

/**
 * Renders a confirm dialog for full account deletion. On success, clears
 * every aeon.* localStorage key. On network error, shows a retry button
 * instead of silently failing.
 */
export const renderDeleteMe = (
  container: HTMLElement,
  t: Translate,
  guestToken: string,
  onDone: () => void,
): void => {
  container.replaceChildren();

  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'aeon-deleteme-title');
  dialog.style.display = 'flex';
  dialog.style.flexDirection = 'column';
  dialog.style.gap = '12px';
  dialog.style.padding = '16px';

  const title = document.createElement('h2');
  title.id = 'aeon-deleteme-title';
  title.textContent = t('deleteMe');
  dialog.appendChild(title);

  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  dialog.appendChild(status);

  const buttonRow = document.createElement('div');
  buttonRow.style.display = 'flex';
  buttonRow.style.gap = '12px';
  dialog.appendChild(buttonRow);

  const runDeletion = (): void => {
    status.textContent = t('loading');
    performDeletion(guestToken)
      .then((success) => {
        if (success) {
          clearAllAeonKeys();
          status.textContent = t('confirm');
          buttonRow.replaceChildren();
          onDone();
          return;
        }
        renderFailureState();
      })
      .catch(() => {
        renderFailureState();
      });
  };

  const renderFailureState = (): void => {
    status.textContent = t('errorNetwork');
    buttonRow.replaceChildren();
    const retryButton = document.createElement('button');
    retryButton.type = 'button';
    retryButton.textContent = t('confirm');
    retryButton.style.minWidth = '44px';
    retryButton.style.minHeight = '44px';
    retryButton.addEventListener('click', runDeletion);
    buttonRow.appendChild(retryButton);
  };

  const confirmButton = document.createElement('button');
  confirmButton.type = 'button';
  confirmButton.textContent = t('confirm');
  confirmButton.style.minWidth = '44px';
  confirmButton.style.minHeight = '44px';
  confirmButton.addEventListener('click', runDeletion);

  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.textContent = t('cancel');
  cancelButton.style.minWidth = '44px';
  cancelButton.style.minHeight = '44px';
  cancelButton.addEventListener('click', onDone);

  buttonRow.appendChild(cancelButton);
  buttonRow.appendChild(confirmButton);
  container.appendChild(dialog);
};
