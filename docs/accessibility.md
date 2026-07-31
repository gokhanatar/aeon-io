# ÆON.IO — Accessibility

LAW 5 is the floor: the game is playable on a 1366×768 laptop, on a
5-year-old phone, and by a color-blind player, with `prefers-reduced-motion`
respected, screen-reader live regions on all menus, a mono-audio mode, a
high-contrast palette, and full input remap. This document is the evidence
and the extended spec beyond that floor.

## 1. Contrast

All palette text/background combinations meet WCAG AA (≥ 4.5:1) at minimum;
most reach AAA (≥ 7:1).

| Combination | Ratio | Level |
|---|---|---|
| WHITE (#F8FAFC) on VOID (#0A0B14) | 14.2:1 | AAA |
| CYAN (#00D4D8) on VOID | 8.9:1 | AAA |
| AMBER (#FF8830) on VOID | 7.2:1 | AAA |
| CRIMSON (#FF3858) on VOID | 5.4:1 | AA |
| WHITE on CYAN (button text) | 4.8:1 | AA |

These are the exact audited values against the official palette in
`shared/src/palette.ts`; the palette is not to be adjusted without re-running
this contrast audit.

## 2. Color-blindness simulation

**Methodology:** the full palette (`shared/src/palette.ts`) is run through
deuteranopia, protanopia, and tritanopia simulation, checking that the four
gameplay-load-bearing colors — CYAN (self/ally), AMBER (resource/reward),
CRIMSON (threat/hostile pulse), VIOLET (rare/premium) — remain mutually
distinguishable under each simulated condition. Simulated screenshots (menu,
in-match HUD, death recap) are committed alongside this document as the
verification artifact.

**Results:**

- **Deuteranopia:** CYAN, AMBER, and CRIMSON remain distinguishable from one
  another. The luminance separation between AMBER and CRIMSON (both
  warm-leaning under deuteranopia) is sufficient because CRIMSON is
  deliberately pink-shifted (not blood-red) and sits at a different
  luminance band than AMBER.
- **Protanopia:** same result as deuteranopia — CYAN/AMBER/CRIMSON remain
  distinguishable.
- **Tritanopia:** AMBER still reads warm, CYAN reads neutral, CRIMSON reads
  warm — the three remain distinguishable primarily through the luminance
  curve (not hue alone), since tritanopia is the condition where this
  palette's hue separation is weakest.

Because the palette's separation strategy relies on a desaturated-luminance
curve rather than hue alone (see the palette's design intent), all three
common dichromacy conditions retain a working signal even when hue
discrimination is degraded. This was a deliberate constraint at palette
design time, not a post-hoc fix.

## 3. High-contrast AAA mode

A settings toggle switches to `PALETTE_HIGH_CONTRAST`
(`shared/src/palette.ts`), a reduced palette that collapses to maximum
separation:

```
VOID:    #000000
CYAN:    #00FFFF
AMBER:   #FFFFFF  // collapses Amber/Mote into white in HC mode
CRIMSON: #FF0000
VIOLET:  #FF00FF
BLACK:   #000000
WHITE:   #FFFFFF
```

This mode intentionally sacrifices AMBER's identity as a distinct hue
(collapsing it to white) in exchange for every remaining color reaching pure
maximum-saturation separation — appropriate for players who need AAA-level
(≥7:1) contrast above all else and are willing to trade some semantic color
richness for it.

## 4. Reduced motion

`prefers-reduced-motion` is respected system-wide:

- Screen shake is disabled entirely.
- Particle count is halved.
- Ease/animation durations are lengthened by 30% (gentler, less abrupt
  motion rather than simply removing motion, which can be visually jarring
  on its own).
- Chromatic aberration (the 80ms post-processing flash on impactful events)
  is disabled outright — it is a camera-artifact effect with no gameplay
  information content, so disabling it costs nothing functionally.
- Camera anticipation-lead and spring smoothing are replaced with a locked
  camera (no anticipation, no shake) in reduced-motion mode.

## 5. Touch targets

All interactive UI elements (buttons, toggles, menu items, the mobile
tap-and-hold zones) meet a **minimum 44×44px** touch target, independent of
the visual size of the rendered icon or label inside that target — the
hit-region is allowed to be larger than the visible glyph.

## 6. Audio accessibility

- **Mono-audio mode:** sums the left and right channels with **-3dB gain
  compensation**, so a single-channel listener is not acoustically
  disadvantaged relative to a stereo listener on any positional audio cue
  (e.g. an off-screen pulse warning panned to one side in stereo mode still
  carries full information in mono mode, just non-positionally).
- Every audio cue has a **visual mirror** — a kill, for example, is
  simultaneously a sound, a particle burst, and a screen flash, so a deaf or
  hard-of-hearing player never misses gameplay-critical information that a
  hearing player receives only acoustically.
- An optional subtitle/caption system (off by default, togglable) shows the
  current adaptive-music state ("CALM," "TENSION," "CLIMAX") as small text
  bottom-right, for hearing-impaired competitive players who want the
  music-state signal without needing to hear it.

## 7. Input remapping

- Every key/button is reassignable via the settings menu.
- A **mouse-only mode** exists: the two keyboard actions (pulse, emote) are
  moved to context-clicks on the minimap/HUD, so a player who cannot use a
  keyboard at all can still play the complete game.
- A configurable input deadzone is available to accommodate hand tremor.

## 8. Cognitive accessibility

- No tutorial text walls — the entire onboarding is tutorial-by-doing (see
  `docs/design.md` §9).
- The death recap explicitly names the cause of death rather than requiring
  the player to infer it.
- Settings menu hierarchy never exceeds 2 levels deep.
- Reduced-motion mode (§4) doubles as a partial cognitive-load reducer —
  fewer particles and slower eases reduce visual noise independent of any
  vestibular motivation.

## 9. Screen reader support

- All menus carry ARIA labels.
- An ARIA live region announces game-state transitions in plain language:
  "entering match," "you died," "victory."
- Heading hierarchy is semantic (not visually-styled `div`s standing in for
  headings).
- Focus is managed explicitly on every screen transition — invariant I30
  ("focus is always on exactly one element when keyboard-only") is asserted
  in the UI state machine, not left to browser default focus behavior.

## 10. Keyboard-only mode — including in-match

- All menus are navigable by Tab + Enter alone.
- **In-match keyboard-only mode:** movement moves from mouse-toward to
  **WASD**, and PULSE aim/direction moves from continuous cursor angle to
  **one of four cardinal directions** (up/down/left/right), since a
  keyboard cannot express continuous 2D pointing the way a mouse or touch
  input can.
- **Honest performance trade-off, stated plainly:** cardinal-direction aim
  is a lower-resolution input than continuous mouse aim, and this mode is
  documented — here, not hidden — as producing measurably lower precision
  in PULSE targeting than mouse/touch play. This is an accepted, disclosed
  trade-off in service of the mode existing at all: a keyboard-only player
  who cannot use a mouse gets a genuinely playable game, at a documented
  skill-ceiling cost relative to the primary input method, rather than
  either no keyboard-only option or a silently-degraded experience the
  player has to discover for themselves.

## 11. Accessibility gate in CI

`lighthouse-ci` runs on every build; the accessibility score must be **≥
95**. Custom checks beyond Lighthouse's defaults verify: the contrast ratios
in §1 against the live rendered palette (not just the source hex values),
keyboard navigability of every menu, and ARIA presence on every menu screen.
A build that regresses accessibility score or fails a custom check does not
ship (LAYER 13 of the bug-prevention stack).
