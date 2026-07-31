# Visual Design Language

ÆON.IO's visual identity is built from five borrowed lessons, a ruthlessly
disciplined palette, and a post-processing pipeline tuned for punch without
realism. This document is the source of truth for `client/src/render/`.

## Visual References

Each reference below names the *specific* quality ÆON borrows — not a vague
mood board entry.

| Reference | Quality Borrowed | Lesson |
|---|---|---|
| **Geometry Wars** | Bloom on emissive vector art, particle density, high-contrast against deep black | Emissive layer + bloom + dark background = punchy without realism |
| **Devil Daggers** | Palette discipline (literally 6 colors), atmosphere via subtle vignette and grain | Limit the palette ruthlessly |
| **Tetris Effect** | Synesthesia — sound and visual move together | Every visual flourish has an audio twin, and vice versa |
| **Sayonara Wild Hearts** | UI as part of the world | UI motion language matches game motion language; no jarring transitions |
| **Patapon** | Graphic-design composition (every frame screenshots) | Compose for the screenshot; players will share screenshots |

## Palette (5 + 2)

Defined in `shared/src/palette.ts` (the color source of truth) and consumed
by `client/src/render/palette.ts`. These are the exact hex values — do not
adjust.

```typescript
export const PALETTE = {
  VOID:    '#0A0B14', // background, deep blue-black, near-black with subtle blue cast
  CYAN:    '#00D4D8', // player shard primary, cool luminous
  AMBER:   '#FF8830', // ÆTHER motes, warm contrast against cyan
  CRIMSON: '#FF3858', // damage / hostile pulse warning
  VIOLET:  '#9460F7', // premium cosmetic accent, rare events
  BLACK:   '#000000', // vignette, deepest shadow
  WHITE:   '#F8FAFC', // text and UI, warm-near-white (not pure white)
} as const;
```

High-contrast accessibility variant (WCAG AAA, toggled in settings):

```typescript
export const PALETTE_HIGH_CONTRAST = {
  VOID:    '#000000',
  CYAN:    '#00FFFF',
  AMBER:   '#FFFFFF', // collapses Amber/Mote into white in HC mode
  CRIMSON: '#FF0000',
  VIOLET:  '#FF00FF',
  BLACK:   '#000000',
  WHITE:   '#FFFFFF',
} as const;
```

### Palette Intent (psychological purpose per color)

- **VOID** (`#0A0B14`) — the Field's emptiness; reads as "space" within
  150ms to the visual cortex. Slightly blue (not pure black) to signal
  life, possibility — not death.
- **CYAN** (`#00D4D8`) — the player's identity color; cool but luminous;
  reads as "self" or "ally" universally (no nation-coded blue).
- **AMBER** (`#FF8830`) — the resource color; warm; reads as "reward" and
  "approachable" cross-culturally (no political red).
- **CRIMSON** (`#FF3858`) — the threat color; saturated red but slightly
  pink-shifted so it reads as "warning" rather than "blood-bright";
  universal threat cue.
- **VIOLET** (`#9460F7`) — the rare/premium signifier; psychologically
  reads as "luxury" + "uncommon" without religious connotation (pure
  purple avoided — mourning associations in some cultures; this is a
  clear blue-violet).
- **BLACK** (`#000000`) and **WHITE** (`#F8FAFC`) — UI and depth.

Cultural audit passed: no tri-band combination matches a national flag,
VIOLET is used only as a rare accent (mourning associations in Thailand and
Brazil avoided as a primary), no yellow as primary. All colors chosen on a
desaturated-luminance curve, not a national-symbolism axis.

## Typography

- System font stack first (no webfont loading cost).
- Three sizes only: **12px, 18px, 32px**. No other sizes are permitted
  anywhere in the client.
- Letter-spacing and line-height are specified per size in
  `client/src/render/typography.ts`.

## Post-Processing

- **BLOOM**: 5×5 separable Gaussian on a per-frame emissive composite
  layer. **3 passes**. Threshold at **0.5** normalized brightness.
- **CHROMATIC ABERRATION**: brief (**80ms**), triggered on impactful
  events (player damage, kill, victory). Subtle (offset **≤ 2px**).
  Disabled in `prefers-reduced-motion`.
- **VIGNETTE**: subtle base vignette (**0.15** opacity at corners),
  intensifies to **0.4** on low HP (**< 25%**). Intensifies on low HP —
  never fades to red (the most common colorblind-failure pattern).
- **GRAIN**: **1%** opacity grain texture, procedurally generated (not an
  asset). Static grain (not animated) to keep it cheap on the GPU.

## Composition

- Every UI screen uses a **12-column grid** with golden-ratio focal lines.
- Critical text (score, name, action prompts) lives on a focal line.
- Negative space is **≥ 40%** of frame.
- No clipped text, ever — `text-overflow: ellipsis` where overflow is
  physically possible, but layouts are budgeted for the longest expected
  string so ellipsis is a safety net, not a default.

## Camera

- Smoothed follow with anticipation: camera leads the player by **80ms**
  on movement direction (the player feels "in the camera's intent").
- Smoothing curve: **critically-damped spring** (no overshoot).
- Screen shake: bounded amplitude (**4px max**), bounded duration
  (**180ms**), high-frequency only (no slow camera drift, which causes
  motion sickness).
- Reduced-motion mode: camera lock with no anticipation, no shake.

## Trails

- Vector trail per moving entity, opacity curve (1.0 at head → 0.0 at
  tail), **8-segment** polyline updated each tick.
- Trail color matches entity owner color.
- Particle count budget: **≤ 200** total active particles per frame,
  object-pooled (no per-frame allocation).

## Icons & Glyphs

- All icons SVG, **≤ 40 bytes uncompressed** each, designed on a
  **16×16 grid**.
- Stroke-based, single-color (palette-driven, no icon-specific colors).

## Motion Language

Movement uses bezier-tweened easing curves, specified in
`client/src/render/motion.ts`:

- Default ease: **cubic ease-out `(0.33, 1.0, 0.68, 1.0)`**.
- Death-and-respawn: **cubic ease-in**.
- Spawning: **elastic-out** — overshoot **1.15**, settle in **280ms**.
- **No linear motion** is permitted on any UI or entity except projectiles
  in flight.

## Creator-Mode Palette (post-MVP)

A high-contrast palette variation optimized for video compression is
planned as a post-launch addition. Not built in MVP. See
`docs/streamer.md`.
