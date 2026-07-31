# Global Accessibility Standards

## Principle

ÆON's accessibility defaults satisfy multiple international accessibility
standards simultaneously, because all of the standards below converge on
WCAG 2.1 AA as their reference baseline.

## Standards alignment table

| Standard | Jurisdiction / Scope | How ÆON meets it |
|---|---|---|
| WCAG 2.1 AA | International | Met directly by contrast ratios, keyboard nav, screen reader support, motion preferences. |
| WCAG 2.2 AA | International (newer) | Met by additional target-size and focus-visibility requirements layered on top of the 2.1 baseline. |
| Section 508 | US federal | Met by WCAG 2.1 AA equivalence (the current Section 508 refresh references WCAG 2.0/2.1 AA). |
| EN 301 549 | EU | Met by WCAG 2.1 AA equivalence (EN 301 549 incorporates WCAG 2.1 AA as its core web-content requirement). |
| JIS X 8341-3 | Japan | Met by WCAG 2.1 AA equivalence (JIS X 8341-3 explicitly references WCAG). |

## Assertion matrix — WCAG success criterion → code location / test

| WCAG Success Criterion | ÆON feature | Code location / test |
|---|---|---|
| 1.4.3 Contrast (Minimum) | Palette contrast ratios meet AA on all text/UI elements | Lighthouse-CI `color-contrast` rule; palette definitions |
| 1.4.13 Content on Hover/Focus | Tooltips dismissible, hoverable, persistent | UI component layer |
| 2.1.1 Keyboard | Full keyboard navigation for menus, settings, shop | Client input-handling layer; keyboard-nav E2E test |
| 2.2.2 Pause, Stop, Hide | Motion/animation preference respected (reduced-motion) | `prefers-reduced-motion` media query handling |
| 2.4.6 Headings and Labels | Semantic heading order, labeled controls | Lighthouse-CI `heading-order`, `button-name`, `link-name` rules |
| 2.5.5 Target Size (AAA, applied as best practice) / 2.5.8 Target Size Minimum (2.2 AA) | Touch targets ≥ 44×44px (Apple HIG) / ≥ 48×48px (Material) | `docs/devices-browsers.md` touch-target section |
| 2.4.7 Focus Visible / 2.4.11 Focus Not Obscured (2.2 AA) | Visible focus ring on all interactive elements | Global CSS focus-visible styling |
| 4.1.2 Name, Role, Value | Semantic HTML + ARIA roles on custom controls | Lighthouse-CI `button-name`, `image-alt` rules |
| 1.1.1 Non-text Content | `alt` text on all meaningful images | Lighthouse-CI `image-alt` rule |
| 1.3.1 Info and Relationships | `landmark-one-main` present, structured document outline | Lighthouse-CI `landmark-one-main` rule |
| 2.3.1 Three Flashes or Below Threshold | No flashing effects exceed the threshold (bloom/CA are subtle, not strobing) | Visual effects design constraints |

## Lighthouse-CI gate

- **Accessibility score ≥ 95 required to merge.**
- Specific enforced rules: `color-contrast` ≥ AA, `button-name` set,
  `image-alt` set, `link-name` set, `landmark-one-main` present,
  `heading-order` semantic.

## Manual audit

Pre-launch, a screen-reader run-through is performed on:

- **NVDA** on Windows.
- **VoiceOver** on Mac.
- **TalkBack** on Android.
- **VoiceOver** on iOS.

Findings are documented in this file with screenshots / recordings once the
manual audit is executed (not yet performed as of this documentation pass —
this section records the required process, not completed results).

## Why the standards converge

WCAG 2.1 AA is the shared technical reference underneath Section 508 (US),
EN 301 549 (EU), and JIS X 8341-3 (Japan). By building to WCAG 2.1 AA (and
layering the additional WCAG 2.2 AA target-size/focus criteria on top),
ÆON satisfies all five listed standards with a single implementation effort
rather than five separate compliance tracks.
