// ÆON v5 — client render palette. Re-exports the shared source of truth and
// exposes a module-level high-contrast switch so renderer code can read the
// active palette without threading a flag through every draw call.

import { PALETTE, PALETTE_HIGH_CONTRAST } from '../../../shared/src/palette.js';
import type { PaletteName } from '../../../shared/src/palette.js';

export { PALETTE, PALETTE_HIGH_CONTRAST };
export type { PaletteName };

let highContrastMode = false;

/** Sets the module-level palette mode; called by the a11y high-contrast toggle. */
export const setPaletteMode = (hc: boolean): void => {
  highContrastMode = hc;
};

/** The union of both palettes: same keys, hex string values per mode. */
export type ActivePalette = Record<PaletteName, string>;

/** Returns the currently active palette object (PALETTE or PALETTE_HIGH_CONTRAST). */
export const activePalette = (): ActivePalette =>
  highContrastMode ? PALETTE_HIGH_CONTRAST : PALETTE;
