// ÆON v5 — granular consent state (GDPR/CCPA/LGPD/PIPL/APPI/KVKK/POPIA/
// PDPA/DSA/COPPA/GDPR-K — defaults satisfy all simultaneously). Necessary
// processing is always on; every optional category defaults OFF until the
// user makes an explicit choice.

const STORAGE_KEY = 'aeon.consent.v1';

export interface ConsentState {
  readonly necessary: true;
  readonly analytics: boolean;
  readonly purchaseTracking: boolean;
}

interface StoredConsent extends ConsentState {
  readonly decidedAtUtc: number;
}

const DEFAULT_CONSENT: ConsentState = {
  necessary: true,
  analytics: false,
  purchaseTracking: false,
};

const isStoredConsent = (v: unknown): v is StoredConsent =>
  typeof v === 'object' &&
  v !== null &&
  (v as Record<string, unknown>)['necessary'] === true &&
  typeof (v as Record<string, unknown>)['analytics'] === 'boolean' &&
  typeof (v as Record<string, unknown>)['purchaseTracking'] === 'boolean' &&
  typeof (v as Record<string, unknown>)['decidedAtUtc'] === 'number';

const readStored = (): StoredConsent | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isStoredConsent(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const writeStored = (state: ConsentState): void => {
  try {
    const stored: StoredConsent = { ...state, decidedAtUtc: Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Storage unavailable — the in-memory default (all optional OFF) still
    // governs behavior for this session; non-fatal.
  }
};

export const getConsent = (): ConsentState => {
  const stored = readStored();
  if (stored === null) {
    return DEFAULT_CONSENT;
  }
  return {
    necessary: true,
    analytics: stored.analytics,
    purchaseTracking: stored.purchaseTracking,
  };
};

export const setConsent = (
  partial: Partial<Pick<ConsentState, 'analytics' | 'purchaseTracking'>>,
): void => {
  const current = getConsent();
  writeStored({ ...current, ...partial });
};

/** Whether the user has made an explicit consent choice (vs. never asked). */
export const consentGiven = (): boolean => readStored() !== null;

type Translate = (key: string, params?: Record<string, string | number>) => string;

/**
 * Builds a small, accessible consent banner into `container`. No dark
 * patterns: Accept and Decline are equal size/weight/order-adjacent.
 * Decline here means "necessary only" (optional categories stay OFF).
 */
export const renderConsentBanner = (
  container: HTMLElement,
  t: Translate,
  onDone: () => void,
): void => {
  container.replaceChildren();

  const banner = document.createElement('div');
  banner.dataset['testid'] = 'consent-banner';
  banner.setAttribute('role', 'dialog');
  banner.setAttribute('aria-modal', 'false');
  banner.setAttribute('aria-labelledby', 'aeon-consent-title');
  banner.style.display = 'flex';
  banner.style.flexDirection = 'column';
  banner.style.gap = '12px';
  banner.style.padding = '16px';

  const title = document.createElement('h2');
  title.id = 'aeon-consent-title';
  title.textContent = t('consentTitle');
  banner.appendChild(title);

  const necessaryRow = document.createElement('p');
  necessaryRow.textContent = t('consentNecessary');
  banner.appendChild(necessaryRow);

  let analyticsValue = false;
  let purchaseValue = false;

  const buildToggle = (labelText: string, onChange: (checked: boolean) => void): HTMLElement => {
    const row = document.createElement('label');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.gap = '8px';
    row.style.minHeight = '44px';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.style.width = '24px';
    checkbox.style.height = '24px';
    checkbox.setAttribute('aria-label', labelText);
    checkbox.addEventListener('change', () => {
      onChange(checkbox.checked);
    });

    const span = document.createElement('span');
    span.textContent = labelText;

    row.appendChild(checkbox);
    row.appendChild(span);
    return row;
  };

  banner.appendChild(
    buildToggle(t('consentAnalytics'), (checked) => {
      analyticsValue = checked;
    }),
  );
  banner.appendChild(
    buildToggle(t('consentPurchase'), (checked) => {
      purchaseValue = checked;
    }),
  );

  const buttonRow = document.createElement('div');
  buttonRow.style.display = 'flex';
  buttonRow.style.gap = '12px';

  const makeButton = (labelText: string, onClick: () => void): HTMLButtonElement => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = labelText;
    button.style.minWidth = '44px';
    button.style.minHeight = '44px';
    button.style.flex = '1';
    button.addEventListener('click', onClick);
    return button;
  };

  const acceptButton = makeButton(t('accept'), () => {
    setConsent({ analytics: analyticsValue, purchaseTracking: purchaseValue });
    onDone();
  });

  const declineButton = makeButton(t('decline'), () => {
    setConsent({ analytics: false, purchaseTracking: false });
    onDone();
  });

  declineButton.dataset['testid'] = 'consent-decline';
  acceptButton.dataset['testid'] = 'consent-accept';
  buttonRow.appendChild(declineButton);
  buttonRow.appendChild(acceptButton);
  banner.appendChild(buttonRow);

  container.appendChild(banner);
};
