# Global Streaming Platform Compatibility

## Principle

Streamers and viewers in every region should be able to watch and share
ÆON without friction. The game's assets are format-agnostic by design.

## Platform table

| Platform | Region focus | ÆON Compatibility |
|---|---|---|
| Twitch | Global, Western-leaning | ✅ Clean-UI mode works; OBS integration trivial |
| YouTube Live | Global | ✅ Works |
| Bilibili | China | ✅ Renders fine; clean-UI mode works |
| Douyu | China | ✅ Renders fine |
| Huya | China | ✅ Renders fine |
| AfreecaTV | South Korea | ✅ Renders fine |
| Niconico | Japan | ✅ Renders fine; chat overlay accommodated |
| Trovo | Global (growing) | ✅ Works |
| Kick | Global (Western, growing) | ✅ Works |

## Asset compatibility

- **Replay export format (`.aeon-replay`)** is server-rendered on the replay
  viewer page; works in any browser, so any streaming platform's embedded
  browser view or a simple screen-share both work without a native client.
- **Auto-generated tweetable victory cards** are PNG; work on any social
  platform.
- **OG image** is SVG → PNG at request time; renders on any link preview,
  including platforms with strict image-size/format requirements.

## Streamer outreach (post-launch, documented)

- A small list of streamers per region/platform who play `.io` games is
  planned for post-launch outreach.
- A simple "creator code" partnership program is documented but **not built
  in MVP** — it uses friend codes as the technical substrate, meaning no new
  identity or tracking system is required when this is eventually built.

## Why compatibility is broad by construction

ÆON's rendering is 2D Canvas-based with a "clean UI" mode (hides HUD chrome)
specifically so screen-capture — the lowest common denominator every
streaming platform supports — always works, regardless of whether a
platform has bespoke game-integration APIs. No platform-specific SDK
integration is required for basic compatibility; only the optional
creator-code program (post-MVP) would add anything platform-specific, and
even that reuses the existing friend-code system rather than adding new
platform dependencies.
