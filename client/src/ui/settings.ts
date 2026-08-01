// ÆON v5 — settings screen: audio volumes, reduced motion, high contrast,
// mono audio, clean UI, input remap, language, region, delete-me, privacy.

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';
import type { Settings, ReducedMotionSetting } from '../persistence/settings.js';
import { updateSettings } from '../persistence/settings.js';
import type { Locale } from '../i18n/keys.js';
import { LOCALES } from '../i18n/keys.js';
import { setMonoAudio } from '../a11y/mono-audio.js';
import { setRegionOverride } from '../region/select.js';
import { setHighContrast } from '../a11y/high-contrast.js';
import { listBindings, remapActions, setBinding } from '../input/remap.js';

export const descriptors = (): readonly ElementDescriptor[] => [
  {
    id: 'clean-ui-toggle',
    labelKey: 'cleanUi',
    testid: 'clean-ui-toggle',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  {
    id: 'reduced-motion',
    labelKey: 'reducedMotion',
    testid: 'settings-reduced-motion',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  {
    id: 'high-contrast',
    labelKey: 'highContrast',
    testid: 'settings-high-contrast',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  {
    id: 'mono-audio',
    labelKey: 'monoAudio',
    testid: 'settings-mono-audio',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  {
    id: 'delete-me',
    labelKey: 'deleteMe',
    testid: 'settings-delete-me',
    minSizePx: MIN_TAP_TARGET_PX,
  },
  {
    id: 'settings-close',
    labelKey: 'close',
    testid: 'settings-close',
    minSizePx: MIN_TAP_TARGET_PX,
  },
];

export interface SettingsDeps {
  readonly t: Translate;
  readonly settings: Settings;
  readonly onChange: (next: Settings) => void;
  readonly onClose: () => void;
  readonly onDeleteMe: () => void;
}

export interface SettingsHandle {
  destroy(): void;
}

const labeledCheckbox = (
  labelText: string,
  testid: string,
  checked: boolean,
  onChange: (v: boolean) => void,
): HTMLLabelElement => {
  const row = document.createElement('label');
  row.style.display = 'flex';
  row.style.alignItems = 'center';
  row.style.gap = '8px';
  row.style.minHeight = `${MIN_TAP_TARGET_PX}px`;

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = checked;
  checkbox.dataset['testid'] = testid;
  checkbox.setAttribute('aria-label', labelText);
  checkbox.style.width = '24px';
  checkbox.style.height = '24px';
  checkbox.addEventListener('change', () => {
    onChange(checkbox.checked);
  });

  const span = document.createElement('span');
  span.textContent = labelText;

  row.appendChild(checkbox);
  row.appendChild(span);
  return row;
};

const labeledSlider = (
  labelText: string,
  testid: string,
  value: number,
  onChange: (v: number) => void,
): HTMLLabelElement => {
  const row = document.createElement('label');
  row.style.display = 'flex';
  row.style.alignItems = 'center';
  row.style.gap = '8px';
  row.style.minHeight = `${MIN_TAP_TARGET_PX}px`;

  const input = document.createElement('input');
  input.type = 'range';
  input.min = '0';
  input.max = '1';
  input.step = '0.01';
  input.value = String(value);
  input.dataset['testid'] = testid;
  input.setAttribute('aria-label', labelText);
  input.addEventListener('input', () => {
    onChange(Number.parseFloat(input.value));
  });

  const span = document.createElement('span');
  span.textContent = labelText;

  row.appendChild(span);
  row.appendChild(input);
  return row;
};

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

export const mount = (container: HTMLElement, deps: SettingsDeps): SettingsHandle => {
  const { t } = deps;
  let settings = deps.settings;

  const root = document.createElement('div');
  root.dataset['testid'] = 'settings';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.gap = '12px';
  root.style.padding = '24px';

  const title = document.createElement('h2');
  title.textContent = t('settings');
  root.appendChild(title);

  const audioTitle = document.createElement('h3');
  audioTitle.textContent = t('audio');
  root.appendChild(audioTitle);

  root.appendChild(
    labeledSlider(t('music'), 'settings-music-vol', settings.musicVol, (v) => {
      settings = updateSettings({ musicVol: v });
      deps.onChange(settings);
    }),
  );
  root.appendChild(
    labeledSlider(t('sfx'), 'settings-sfx-vol', settings.sfxVol, (v) => {
      settings = updateSettings({ sfxVol: v });
      deps.onChange(settings);
    }),
  );

  const reducedMotionSelect = document.createElement('select');
  reducedMotionSelect.dataset['testid'] = 'settings-reduced-motion';
  reducedMotionSelect.setAttribute('aria-label', t('reducedMotion'));
  reducedMotionSelect.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  for (const option of ['auto', 'on', 'off'] as const) {
    const optionEl = document.createElement('option');
    optionEl.value = option;
    optionEl.textContent = option;
    if (option === settings.reducedMotion) {
      optionEl.selected = true;
    }
    reducedMotionSelect.appendChild(optionEl);
  }
  reducedMotionSelect.addEventListener('change', () => {
    settings = updateSettings({
      reducedMotion: reducedMotionSelect.value as ReducedMotionSetting,
    });
    deps.onChange(settings);
  });
  root.appendChild(reducedMotionSelect);

  root.appendChild(
    labeledCheckbox(t('highContrast'), 'settings-high-contrast', settings.highContrast, (v) => {
      settings = updateSettings({ highContrast: v });
      setHighContrast(v);
      deps.onChange(settings);
    }),
  );

  root.appendChild(
    labeledCheckbox(t('monoAudio'), 'settings-mono-audio', settings.monoAudio, (v) => {
      settings = updateSettings({ monoAudio: v });
      setMonoAudio(v);
      deps.onChange(settings);
    }),
  );

  root.appendChild(
    labeledCheckbox(t('cleanUi'), 'clean-ui-toggle', settings.cleanUi, (v) => {
      settings = updateSettings({ cleanUi: v });
      deps.onChange(settings);
    }),
  );

  const remapTitle = document.createElement('h3');
  remapTitle.textContent = t('inputRemap');
  root.appendChild(remapTitle);

  const bindings = listBindings();
  for (const action of remapActions()) {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '8px';
    row.style.alignItems = 'center';
    row.style.minHeight = `${MIN_TAP_TARGET_PX}px`;

    const label = document.createElement('span');
    label.textContent = action;
    row.appendChild(label);

    const keyButton = document.createElement('button');
    keyButton.type = 'button';
    keyButton.textContent = bindings[action];
    keyButton.dataset['testid'] = `settings-remap-${action}`;
    keyButton.style.minWidth = `${MIN_TAP_TARGET_PX}px`;
    keyButton.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
    keyButton.addEventListener('click', () => {
      keyButton.textContent = '...';
      const handler = (ev: KeyboardEvent): void => {
        ev.preventDefault();
        setBinding(action, ev.code);
        keyButton.textContent = ev.code;
        window.removeEventListener('keydown', handler);
      };
      window.addEventListener('keydown', handler, { once: true });
    });
    row.appendChild(keyButton);
    root.appendChild(row);
  }

  const languageSelect = document.createElement('select');
  languageSelect.dataset['testid'] = 'settings-language';
  languageSelect.setAttribute('aria-label', t('language'));
  languageSelect.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  for (const locale of LOCALES) {
    const optionEl = document.createElement('option');
    optionEl.value = locale;
    optionEl.textContent = locale;
    if (locale === settings.locale) {
      optionEl.selected = true;
    }
    languageSelect.appendChild(optionEl);
  }
  languageSelect.addEventListener('change', () => {
    settings = updateSettings({ locale: languageSelect.value as Locale });
    deps.onChange(settings);
  });
  root.appendChild(languageSelect);

  const regionInput = document.createElement('input');
  regionInput.type = 'text';
  regionInput.maxLength = 2;
  regionInput.dataset['testid'] = 'settings-region';
  regionInput.setAttribute('aria-label', t('region'));
  regionInput.value = settings.regionOverride ?? '';
  regionInput.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  regionInput.addEventListener('change', () => {
    const override = regionInput.value.length === 2 ? regionInput.value.toUpperCase() : null;
    settings = updateSettings({ regionOverride: override });
    // The region layer owns its own storage key; writing only the settings
    // blob left the override inert (region/select.ts never saw it).
    setRegionOverride(override);
    deps.onChange(settings);
  });
  root.appendChild(regionInput);

  root.appendChild(minTapButton(t('deleteMe'), 'settings-delete-me', deps.onDeleteMe));

  const privacyLink = document.createElement('a');
  privacyLink.href = '/privacy';
  privacyLink.textContent = t('privacyPolicy');
  privacyLink.dataset['testid'] = 'settings-privacy-link';
  root.appendChild(privacyLink);

  root.appendChild(minTapButton(t('close'), 'settings-close', deps.onClose));

  container.appendChild(root);

  return {
    destroy(): void {
      root.remove();
    },
  };
};
