// ÆON v5 — high-contrast accessibility toggle (WCAG AAA variant), swapping
// PALETTE <-> PALETTE_HIGH_CONTRAST via a callback registry so the renderer
// can react without polling.

import { PALETTE, PALETTE_HIGH_CONTRAST } from '../../../shared/src/palette.js';
import type { PaletteName } from '../../../shared/src/palette.js';

const STORAGE_KEY = 'aeon.a11y.highContrast';
const HC_CLASS = 'hc';

export type PaletteShape = Record<PaletteName, string>;

type PaletteChangeListener = (palette: PaletteShape) => void;
const listeners = new Set<PaletteChangeListener>();

const readStored = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

const writeStored = (on: boolean): void => {
  try {
    if (on) {
      localStorage.setItem(STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage unavailable — the toggle still applies for this session via
    // the in-memory `current` flag and DOM class below; non-fatal.
  }
};

let current = readStored();

export const isHighContrast = (): boolean => current;

export const setHighContrast = (on: boolean): void => {
  current = on;
  writeStored(on);
  document.documentElement.classList.toggle(HC_CLASS, on);
  const activePalette = on ? PALETTE_HIGH_CONTRAST : PALETTE;
  for (const listener of listeners) {
    listener(activePalette);
  }
};

/** Registers a callback invoked with the active palette on every toggle. */
export const onPaletteChange = (cb: PaletteChangeListener): (() => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export const activePalette = (): PaletteShape => (current ? PALETTE_HIGH_CONTRAST : PALETTE);
