// shared/src/palette.ts — the only color source of truth
export const PALETTE = {
  VOID: '#0A0B14', // background, deep blue-black, near-black with subtle blue cast
  CYAN: '#00D4D8', // player shard primary, cool luminous
  AMBER: '#FF8830', // ÆTHER motes, warm contrast against cyan
  CRIMSON: '#FF3858', // damage / hostile pulse warning
  VIOLET: '#9460F7', // premium cosmetic accent, rare events
  BLACK: '#000000', // vignette, deepest shadow
  WHITE: '#F8FAFC', // text and UI, warm-near-white (not pure white)
} as const;

// High-contrast accessibility variant (WCAG AAA — toggled in settings):
export const PALETTE_HIGH_CONTRAST = {
  VOID: '#000000',
  CYAN: '#00FFFF',
  AMBER: '#FFFFFF', // collapses Amber/Mote into white in HC mode
  CRIMSON: '#FF0000',
  VIOLET: '#FF00FF',
  BLACK: '#000000',
  WHITE: '#FFFFFF',
} as const;

export type PaletteName = keyof typeof PALETTE;
