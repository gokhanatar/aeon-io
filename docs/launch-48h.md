# 48-Hour Launch Playbook

The sprint that precedes the marathon (see `docs/post-launch-cadence.md`).
Every hour below has a named owner action — nothing is left ambiguous.

## Hour 0 — Deploy

- Run `deploy.sh` on the production VPS.
- Verify `/healthz`, `/readyz` return 200.
- Verify a test match completes end-to-end via internal browser.
- Post launch tweet/post with a clip.

## Hour 0–6 — Initial Traffic

- Watch `/metrics`: active rooms, active players, tick p99.
- Watch logs: anti-cheat rejections (are false positives concerning?).
- Watch crash reports rate.
- First-time-player onboarding bounce rate (proxy: matches with 1 player
  only, lasting < 30s).

## Hour 6–24 — Stabilization

- **First content tweak:** if first-match dropout > 30%, tune the
  onboarding multiplier from **1.5×** to **2.0×**.
- **First anti-cheat tune:** if false-positive rate > 1%, loosen the
  threshold; if cheaters reported, tighten.
- **First bug patch** (if any): use the runbook deploy procedure.

## Day 2 (Hour 24–48)

- **First retention check:** how many H0 players returned in H24–48?
- **Daily quest review:** which quests are completed most? Tune.
- **First leaderboard verification:** replay-verify the top 10 to confirm
  no cheating (uses I24 — replay verification: input-stream + seed →
  bit-identical match outcome).
- **First community engagement:** respond to Discord/Reddit feedback
  visibly. Promise nothing; acknowledge everything.

## Day 3+

- Roll into normal cadence (see `docs/post-launch-cadence.md`).
- Document what was learned in `docs/post-launch-lessons.md`.

## Playbook Discipline

Each stage's decisions are data-triggered, not vibes-triggered:

| Trigger | Action |
|---|---|
| First-match dropout > 30% | Tune onboarding multiplier 1.5× → 2.0× |
| Anti-cheat false-positive rate > 1% | Loosen validator threshold |
| Cheaters reported | Tighten validator threshold |
| Any bug found | Deploy via runbook procedure, not ad hoc |
| Leaderboard top 10 | Replay-verify all 10 before Day 2 community post |

This playbook exists so that launch-day operators do not have to invent a
response under pressure — every decision point above has a pre-agreed
threshold and action.
