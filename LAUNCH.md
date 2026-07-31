# ÆON.IO — Launch Guide

Operational companion to [`docs/launch-strategy.md`](docs/launch-strategy.md)
(market tiering and gating) and [`docs/launch-48h.md`](docs/launch-48h.md)
(hour-by-hour first-48h playbook). This file is the single-page checklist
used on launch day; the two docs above are the detailed rationale.

## Announcing

Per-region announcement posts (copy, timing, platform selection per market)
follow [`docs/launch-strategy.md`](docs/launch-strategy.md) — Tier-1 markets
(EU/EEA, UK, US, Canada, Australia, New Zealand, Japan, South Korea, Brazil,
Turkey, South Africa, most of MENA, India) open simultaneously on day one;
Tier-2 markets follow after the first monitoring window. Do not post to a
gated market (China, Saudi Arabia, UAE) without the documented local
partner path in place.

## Expected first-48h load

Single VPS deploy targets a **~1,000 concurrent-connection envelope**
(`docs/observability.md`, `docs/netcode.md` sizing). Two signals gate
whether that envelope is holding:

- **Tick p99** (`aeon_tick_duration_seconds` on `/metrics`) — must stay
  comfortably under the LAW 8 budget. Sustained approach toward the ceiling
  means either an unexpectedly large single room or a per-tick regression
  slipped through — check `docs/observability.md` §2 for the full metric
  catalog before reacting.
- **Process RSS** — watch for steady growth (leak) vs. a stable plateau
  proportional to active room count. `systemctl status aeon` and
  `journalctl -u aeon -f` are the first two commands to run if either
  signal looks wrong.

If either signal breaches its threshold, the fastest lever is *not* scaling
the VPS — it's checking whether the matchmaker is over-filling rooms past
`ROOM_MAX_PLAYERS`, per the anti-cheat and matchmaker invariants in
`docs/invariants.md`.

## Launch sequence checklist

1. **Deploy.** `./deploy.sh <host> <domain>` — idempotent, safe to re-run
   if any step fails partway.
2. **Healthz.** Confirm `https://<domain>/healthz` and `/readyz` both
   return 200 (deploy.sh's own health check covers `/healthz`; verify
   `/readyz` manually — it's the "safe to route traffic" signal per
   `docs/runbook.md` §2).
3. **Test match.** Play one full match end-to-end (join → survive/die →
   match-end recap) against the live deploy before any public announcement.
   This is the same check used in the 48-hour playbook's Hour-0 step.
4. **Post Tier-1.** Publish the launch post/tweet with a clip
   simultaneously across all Tier-1 markets per `docs/launch-strategy.md`.
5. **Monitor.** Follow `docs/launch-48h.md` hour-by-hour: Hour 0–6 initial
   traffic watch, Hour 6–24 stabilization (first content/anti-cheat tune),
   Day 2 retention + leaderboard integrity check
   (`pnpm replay-verify` against the top-10 leaderboard entries), Day 3+
   normal cadence per `docs/post-launch-cadence.md`.

## Rollback procedure

If a deploy introduces a regression that the monitoring above catches:

```bash
ssh <host> "sudo systemctl stop aeon"
ssh <host> "cd /opt/aeon && git checkout <previous-tag>"
./deploy.sh <host> <domain>
```

1. `systemctl stop aeon` — stops accepting new connections immediately;
   existing WebSocket connections drop, which is preferable to serving a
   known-bad build.
2. `git checkout <previous-tag>` on the remote `/opt/aeon` checkout, to the
   last known-good release tag.
3. Re-run `./deploy.sh <host> <domain>` — it rebuilds and reinstalls the
   service/Caddy config from the checked-out tag (idempotent, so this is
   safe even mid-incident).
4. Verify `/healthz` + `/readyz` again, then resume monitoring per the
   checklist above.
5. Write up what happened in `docs/post-mortem-template.md` before the
   incident leaves working memory — see `docs/runbook.md` §5 for the full
   incident response playbook this rollback slots into.
