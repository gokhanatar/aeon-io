// ÆON v5 — shared UI-screen contract. Every screen module in client/src/ui/
// exports `descriptors()` (a pure, DOM-free array describing every
// interactive element: id, i18n key, test id, minimum hit-target size) and
// `mount(container, deps)` (the actual DOM builder). Keeping descriptors
// pure lets client/tests/a11y.spec.ts validate every screen's i18n keys,
// tap-target sizes, and testid uniqueness without touching the DOM.

import type { I18nKey } from '../i18n/keys.js';

export interface ElementDescriptor {
  readonly id: string;
  readonly labelKey: I18nKey;
  readonly testid: string;
  readonly minSizePx: number;
}

export type Translate = (key: I18nKey, params?: Record<string, string | number>) => string;

export const MIN_TAP_TARGET_PX = 44;
