// ÆON v5 — bidi isolation for mixed-script player names (untrusted input).
// LAW 8/11-style hardening: player names may contain any script; wrapping
// with Unicode isolates prevents them from corrupting surrounding UI text
// direction, and stripping control chars prevents spoofing/reordering
// attacks (e.g. RLO-based filename/name spoofing). All bidi characters are
// written as \u escapes so the source itself contains none (trojan-source
// lint stays clean).

const FSI = '\u2066'; // FIRST STRONG ISOLATE
const PDI = '\u2069'; // POP DIRECTIONAL ISOLATE

/** Wraps `s` in FSI/PDI so its directionality can't bleed into surrounding UI. */
export const isolate = (s: string): string => `${FSI}${s}${PDI}`;

// U+202A-U+202E (LRE, RLE, PDF, LRO, RLO) + U+2066-U+2069 (FSI, LRI, RLI, PDI)
const BIDI_CONTROL_PATTERN = /[\u202A-\u202E\u2066-\u2069]/g;

/** Removes bidi control characters from untrusted names before display. */
export const stripBidiControls = (s: string): string => s.replace(BIDI_CONTROL_PATTERN, '');
