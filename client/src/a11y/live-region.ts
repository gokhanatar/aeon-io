// ÆON v5 — a visually-hidden aria-live region for screen-reader
// announcements (accessibility deep dive: HUD/state changes announced
// non-visually).

let politeRegion: HTMLElement | null = null;
let assertiveRegion: HTMLElement | null = null;
let lastPoliteText = '';
let lastAssertiveText = '';

const VISUALLY_HIDDEN_STYLE: Partial<CSSStyleDeclaration> = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: '0',
  margin: '-1px',
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: '0',
};

const applyHiddenStyle = (el: HTMLElement): void => {
  Object.assign(el.style, VISUALLY_HIDDEN_STYLE);
};

const ensureRegion = (politeness: 'polite' | 'assertive'): HTMLElement => {
  const existing = politeness === 'polite' ? politeRegion : assertiveRegion;
  if (existing !== null && document.body.contains(existing)) {
    return existing;
  }

  const el = document.createElement('div');
  el.setAttribute('aria-live', politeness);
  el.setAttribute('aria-atomic', 'true');
  applyHiddenStyle(el);
  document.body.appendChild(el);

  if (politeness === 'polite') {
    politeRegion = el;
  } else {
    assertiveRegion = el;
  }
  return el;
};

/** Announces `text` politely (does not interrupt); dedupes consecutive repeats. */
export const announce = (text: string): void => {
  if (text === lastPoliteText) {
    return;
  }
  lastPoliteText = text;
  ensureRegion('polite').textContent = text;
};

/** Announces `text` assertively (interrupts); dedupes consecutive repeats. */
export const announceAssertive = (text: string): void => {
  if (text === lastAssertiveText) {
    return;
  }
  lastAssertiveText = text;
  ensureRegion('assertive').textContent = text;
};
