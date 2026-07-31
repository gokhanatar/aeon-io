# Global Device & Browser Landscape

## Principle

ÆON works on the devices people actually use, not just on the developer's
MacBook.

## Device matrix (target the lower-end of each tier)

| Tier | Description | Experience |
|---|---|---|
| **A** | Modern desktop (Chrome / Firefox / Safari / Edge, 2022+) | Full feature set, all post-processing enabled. |
| **B** | Modern mobile (iOS 16+, Android 12+, modern Chrome) | Full gameplay, post-processing optional based on device hint. |
| **C** | Low-end Android (sub-$100 devices, Snapdragon 4xx, MediaTek Helio P22, 2GB RAM, 720p screens) | Reduced post-processing, smaller particle budget, simpler trails. |
| **D** | Opera Mini Extreme mode (popular in parts of Africa) | Documented as "not supported in MVP" with a helpful upgrade message. |

## Browser matrix

| Engine / Browser | Status | Notes |
|---|---|---|
| Chromium: Chrome, Edge, Brave, Opera | ✅ Supported | Full compatibility expected. |
| Chromium: QQ Browser | ✅ Supported, with quirks | Aggressive background-tab throttling; WebSocket may be paused when app is backgrounded on some Android OEM skins — mitigated by reconnect-on-foreground logic. |
| Chromium: 360 Browser | ✅ Supported, with quirks | Ships a "speed mode" that can strip some JS timing APIs; `performance.now()` availability is feature-detected with a `Date.now()` fallback for prediction timing only (never for server-authoritative logic). |
| Chromium: UC Browser | ✅ Supported, with quirks | Data-saving "cloud compression" mode can degrade WebSocket binary frames; the client detects abnormal frame corruption and prompts the user to disable data-saver mode for the game domain. |
| Firefox (Gecko) | ✅ Supported, tested | No known quirks beyond standard Gecko WebSocket/Canvas behavior. |
| WebKit: Safari, all iOS browsers (iOS mandates WebKit) | ✅ Supported, tested | Includes Chrome/Firefox-on-iOS, which are WebKit under the hood. |
| Opera Mini Extreme mode | ❌ NOT SUPPORTED | Uses a server-side proxy that strips JS entirely. A friendly "this browser can't run ÆON; try Chrome or Firefox" message is shown instead of a broken experience. |
| Internet Explorer | ❌ NOT SUPPORTED | Friendly upgrade message shown; IE lacks required WebSocket/Canvas/ES features. |

### Unsupported-browser messaging

Both Opera Mini Extreme and Internet Explorer receive the same treatment:
a static, JS-independent (server-rendered) landing page explaining the
browser is unsupported and suggesting Chrome, Firefox, Safari, or Edge —
never a blank page or a silent failure.

## Feature detection

| Feature | Requirement | Fallback |
|---|---|---|
| WebSocket | Required | Fail-fast message if unavailable. |
| Canvas 2D | Required | Fail-fast message if unavailable. |
| localStorage | Required | Fail-fast message if unavailable. |
| Web Audio | Optional | Game runs silently if unavailable. |
| BLOOM (offscreen canvas + filter) | Optional | Feature-detected at boot; fallback is no bloom. |
| Chromatic Aberration | Optional | Feature-detected; fallback is none. |
| ResizeObserver | Required-ish | Polyfilled if unavailable (5 LoC polyfill). |

## Degradation strategy

- Each post-processing effect has an independent enable flag.
- The client's performance monitor: **if frame time exceeds 20 ms for 5+
  seconds**, it automatically disables effects in this order:
  1. Bloom
  2. Chromatic aberration
  3. Particles
- The user can manually override any of these in Settings, at any time.

## Mobile-specific

- Touch target sizes ≥ **44×44 px** (Apple HIG), ≥ **48×48 px** (Material).
- Virtual controls are positioned for one-handed thumb reach on common
  device sizes (iPhone SE through iPhone Pro Max, Samsung A-series through
  S-series).
- **Orientation:** landscape is preferred; portrait shows a "rotate device"
  prompt while the game remains playable but cramped (never a hard block).

## E2E testing

- Playwright runs the mobile E2E test in **iOS Safari emulation** and
  **Android Chrome emulation**.

## Degrade ladder summary

```
Frame time > 20ms sustained for 5s
        │
        ▼
   disable BLOOM
        │
   still > 20ms for 5s?
        │
        ▼
   disable Chromatic Aberration
        │
   still > 20ms for 5s?
        │
        ▼
   disable Particles
```

At every step, the user can override in Settings, and no step ever disables
core gameplay rendering (Canvas 2D draw of shapes/arena), only optional
post-processing.
