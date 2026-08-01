// ÆON v5 — region-aware age gate (GLOBAL CHILD SAFETY: most-conservative
// age-of-consent for the detected region; missing record = under-age until
// the gate passes, the most conservative possible default).

import { consentAgeForRegion } from '../../../shared/src/compliance.js';

const STORAGE_KEY = 'aeon.age.v1';

export interface AgeGateRecord {
  readonly birthYear: number;
  readonly underAge: boolean;
  readonly region: string;
  readonly decidedAtUtc: number;
}

const isAgeGateRecord = (v: unknown): v is AgeGateRecord =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as Record<string, unknown>)['birthYear'] === 'number' &&
  typeof (v as Record<string, unknown>)['underAge'] === 'boolean' &&
  typeof (v as Record<string, unknown>)['region'] === 'string' &&
  typeof (v as Record<string, unknown>)['decidedAtUtc'] === 'number';

const readRecord = (): AgeGateRecord | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isAgeGateRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const writeRecord = (record: AgeGateRecord): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Storage unavailable — isUnderAgeUser() stays conservative (true)
    // for the rest of this session, which is the safe failure mode.
  }
};

export const needsAgeGate = (): boolean => readRecord() === null;

/** Missing record = treat as under-age until the gate passes (conservative). */
export const isUnderAgeUser = (): boolean => {
  const record = readRecord();
  return record === null ? true : record.underAge;
};

type Translate = (key: string, params?: Record<string, string | number>) => string;

/**
 * Renders a minimal birth-year-only age gate (no day/month — data
 * minimization). Computes under-age status against the region's
 * age-of-consent threshold and persists the decision.
 */
export const renderAgeGate = (
  container: HTMLElement,
  t: Translate,
  region: string,
  onDone: (underAge: boolean) => void,
): void => {
  container.replaceChildren();

  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.dataset['testid'] = 'age-gate-dialog';
  dialog.setAttribute('aria-labelledby', 'aeon-agegate-title');
  dialog.style.display = 'flex';
  dialog.style.flexDirection = 'column';
  dialog.style.gap = '12px';
  dialog.style.padding = '16px';

  const title = document.createElement('h2');
  title.id = 'aeon-agegate-title';
  title.textContent = t('ageGateTitle');
  dialog.appendChild(title);

  const label = document.createElement('label');
  label.setAttribute('for', 'aeon-agegate-year');
  label.textContent = t('ageGatePrompt');
  dialog.appendChild(label);

  const input = document.createElement('input');
  input.id = 'aeon-agegate-year';
  input.type = 'text';
  input.inputMode = 'numeric';
  input.pattern = '[0-9]{4}';
  input.maxLength = 4;
  input.style.minHeight = '44px';
  input.dataset['testid'] = 'age-gate-year';
  input.setAttribute('aria-label', t('ageGatePrompt'));
  dialog.appendChild(input);

  const hint = document.createElement('p');
  hint.setAttribute('role', 'status');
  hint.setAttribute('aria-live', 'polite');
  dialog.appendChild(hint);

  const confirmButton = document.createElement('button');
  confirmButton.dataset['testid'] = 'age-gate-confirm';
  confirmButton.type = 'button';
  confirmButton.textContent = t('confirm');
  confirmButton.style.minWidth = '44px';
  confirmButton.style.minHeight = '44px';

  confirmButton.addEventListener('click', () => {
    const digitsOnly = /^\d{4}$/;
    if (!digitsOnly.test(input.value)) {
      hint.textContent = t('errorGeneric');
      return;
    }
    const birthYear = Number.parseInt(input.value, 10);
    const nowYear = new Date().getUTCFullYear();
    const age = nowYear - birthYear;
    const minimumAge = consentAgeForRegion(region);
    const underAge = age < minimumAge;

    writeRecord({ birthYear, underAge, region, decidedAtUtc: Date.now() });

    if (underAge) {
      hint.textContent = t('ageGateUnder');
    }
    onDone(underAge);
  });

  dialog.appendChild(confirmButton);
  container.appendChild(dialog);
};
