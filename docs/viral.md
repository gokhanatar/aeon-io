# Viral Design — The Clip Moment

## Thesis

A game shared organically is a game with engineered shareable moments. We
do not leave virality to chance.

**Target: ≥ 1 clip-worthy moment per average match.**

## Clip Moment Definition

A **6-second segment** that, played in isolation, demonstrates one of:

(a) **High spectacle** — lots happening visually + audibly.
(b) **High tension** — last-second outcome, comeback, near-miss.
(c) **Signature visual** — the moment that says "this is ÆON.IO".

## Clip Detector (Server)

Implemented in `server/src/systems/clip-detector.ts`. Watches for:

- **Multi-kill**
- **Comeback** (HP < 25% → win)
- **Last-second win** (< 5s before match end)
- **Highest-streak achievement**
- **Perfect round** (no damage taken)

On detection: tags the replay segment with the event kind and sends a
notification to the affected player's client.

## Client Clip Buffer

Implemented in `client/src/render/recorder.ts`.

- Rolling **6-second** buffer of `(input + state)` snapshots.
- On notable event: save the buffer + serialize to a `.aeon-clip` blob.
- "Save clip" button appears on the death recap / victory recap whenever
  the server tagged a notable event for that match.

## Clip Export & Format

- `.aeon-clip` is a **binary format** containing the **seed**, the
  **input stream**, and the **protocol version**. It is deterministic
  replay data, not video.
- Re-played by the client renderer, deterministically reproducing the
  original 6-second visual.
- **Export to MP4 is post-MVP.** In MVP, the export is the `.aeon-clip`
  file plus a shareable link to a server-side replay viewer
  (`/replay/<id>`).

## Shareable Moment Catalog (10 Moments)

Ten specific moments are engineered into the game. Each has a visual
signature, an audio signature, server-side detection, and an optional
auto-clip-save.

| # | Moment | Description |
|---|---|---|
| 1 | **The First Kill** | Bigger sound, bigger particle burst, "+10" floater. |
| 2 | **The Multi-Kill** | Chained stinger; pitch rises with each kill. |
| 3 | **The Comeback** | When HP < 25% and the player kills, the world saturates briefly. |
| 4 | **The Streak** | At a 5-kill streak, the player's name is briefly haloed in accent palette. |
| 5 | **The Last-Second Win** | < 5 sec before round end, distinct stinger. |
| 6 | **The Perfect Round** | No damage taken; victory screen has a gold accent. |
| 7 | **The Near-Death Survival** | HP dropped below 10% then recovered. |
| 8 | **The Giant-Slayer** | Beating the previous round's #1. |
| 9 | **The Ascension** | Level-up moment within a single match. |
| 10 | **The Farewell** | Death recap shows the moment in slow-mo with the killer named and the opponent's stats; respectful, not punishing. |

Each moment's audio/visual pairing must be traceable to `docs/visual.md`
and `docs/audio.md` (per the Tetris Effect synesthesia lesson: every
visual flourish has an audio twin).
