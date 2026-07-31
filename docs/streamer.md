# Streamer & Creator Features

Six creator features are **shipped in MVP**, not deferred to post-launch.

## 1. Spectator Mode

- Read-only stream attached to a room by code or random.
- Server pushes snapshots to spectators at **half rate (10 Hz)** to save
  bandwidth.
- Spectator inputs are validated as **no-ops**: if a spectator sends
  anything beyond `subscribe`/`unsubscribe`, the connection is dropped.
  This enforcement is the practical guarantee behind the "streamer
  accidentally shows other player's screen" failure mode being
  impossible — spectator mode only ever surfaces public room state (see
  `docs/edge-cases.md`).

## 2. Clean-UI Mode

- Toggle in settings.
- Hides HUD chrome, leaderboard, score display.
- Leaves only the play area and a minimal score in a corner.
- Built for OBS / Twitch / YouTube streamers who overlay their own UI.

## 3. Replay Export

- Button on death/victory recap: **"Export Replay"**.
- Downloads a `.aeon-replay` binary blob.
- Includes seed, input stream, protocol version — and nothing else. No
  IPs, no user agents, no PII (see the replay-metadata-strip failure mode
  in `docs/edge-cases.md`).
- Server hosts a replay viewer at **`/replay/<id>`** for shareable links.

## 4. Friend Codes

- Every player gets a **6-character friend code** (e.g. `BR4V-Q72X`).
- "Join Friend" button in menu: enter code → join their room.
- Codes do not expose any PII; they are **random per account**, not
  derived from any identifying data.
- Codes **can be regenerated** by the account holder at will.

## 5. Auto-Generated Share Assets

- On victory: generates a tweetable image (PNG) with score, time, date,
  and the game's name, composed for visual punch.
- On notable clip detected: generates a 6-second clip preview (post-MVP
  for MP4; MVP exports `.aeon-clip` — see `docs/viral.md`).
- OG image on shared replay links shows the match summary (see
  `docs/marketing-assets.md`).

Concrete asset dimensions (see `docs/marketing-assets.md` for full spec):

- Victory card: **1080×1080** (Instagram-friendly) and **1200×675**
  (Twitter-friendly), both PNG.
- OG image: **1200×630**, ≤ 30 KB, server-rendered SVG.

## 6. Creator-Mode Palette (post-MVP roadmap)

- Documented but not built in MVP.
- A high-contrast palette variation optimized for video compression.
- Roadmap entry lives in `docs/visual.md` as a planned post-launch
  addition; ships alongside the Day-180 creator partnership program (see
  `docs/post-launch-cadence.md`), which formalizes creator codes on top
  of the friend-code substrate already shipped here.
