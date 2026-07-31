# Regions & Latency Strategy

## MVP thesis

One server, in one region, that plays well for the whole world. Multi-region is a
future migration with a documented path, not an MVP concern.

## Chosen MVP region: Frankfurt or Amsterdam (EU central)

Why:

- Reaches Tier-1 RTT (≤ 80 ms) for: all of EU, UK, North Africa, Middle East,
  Western Russia.
- Reaches Tier-2 RTT (≤ 150 ms) for: Eastern US, Western US, India, Central
  Africa, Brazil.
- Reaches Tier-3 RTT (150–250 ms) for: East Asia, Australia, Argentina, South
  Africa — degraded but playable thanks to client-side prediction.
- Frankfurt and Amsterdam are major peering hubs with excellent network paths
  to almost every populated region.
- A US-based MVP region would optimize for one market and degrade for the
  rest. EU-central is the global compromise.

## MVP network stack

- Single Node.js process on a single VPS ($5–10/month).
- Caddy auto-HTTPS reverse-proxying WebSocket and HTTP.
- Cloudflare in front (free tier) for: DDoS absorption, `CF-IPCountry` header
  (free GeoIP hint), anycast TCP for connection setup, basic WAF rules.
- No CDN required in MVP (static assets are tiny). Cloudflare's edge caching
  is good enough.

## RTT tier definitions

| Tier | RTT (one-way, ms) | Player experience |
|---|---|---|
| Tier-1 | ≤ 80 | Perceived smooth. EU west, EU east, UK, North Africa, Middle East. |
| Tier-2 | 80–150 | Mild prediction artifacts, playable. Eastern US, Western US, Central Africa, India, Southeast Asia, Brazil. |
| Tier-3 | 150–250 | Noticeable artifacts but core loop intact. East Asia (Japan, Korea, China), Australia, Argentina, South Africa. |
| Tier-4 | > 250 | Degraded but not broken. Small Pacific island nations, parts of sub-Saharan Africa. |

## Per-tier acceptance criteria (every tier must satisfy all four)

1. The game starts within 2 seconds of click.
2. The game accepts input (visible local feedback) within 16 ms regardless of
   RTT.
3. Server reconciliation jumps are bounded (≤ `MAX_RECONCILE_JUMP`, typically
   24 pixels).
4. A player can win a match against equally-skilled opponents regardless of
   tier.

These criteria are what make degrade-not-break true: a Tier-4 player never
gets a broken game, only a less crisp one.

## Multi-region migration path (documented, not built in MVP)

The architecture is designed so this migration is a **configuration change,
not a refactor** — no client or protocol changes are required.

1. Add a second VPS in a Tier-1 region for the opposite hemisphere (e.g.,
   Singapore or Tokyo).
2. Add a simple region-router service: when a client connects, route them to
   the lowest-latency server (measured via initial handshake RTT).
3. Each region's server is independent — no cross-region sync. Leaderboards
   are per-region, with a separate "global" leaderboard computed nightly from
   match-end records.
4. Add more regions as RPS (Region Player Score) data warrants.
5. Long-term: matchmaker considers RTT brackets to keep matches fair (no
   Frankfurt vs Tokyo cross-matching unless explicitly opted-in).

Planned future regions: **US-East, US-West, AP-Southeast, AP-Northeast,
SA-East.**

### Why the architecture permits config-only migration

- Each room is independent — no cross-room state.
- Each match is replayable from inputs + seed — region-independent.
- Player accounts are stored in SQLite — easy to migrate or shard.
- Friend codes don't reference region — work across regions.
- Cosmetic economy is account-scoped, not server-scoped.

## What is explicitly NOT permitted in MVP

- No cross-region matchmaking (matches stay in one region; players can
  manually pick the region via the region-select UI).
- No cross-region leaderboards in real-time (global leaderboard is computed
  nightly from a flat-file aggregate).
- No cross-region currency (each region's currency totals can be audited
  independently).

## Observability of region choice

- Server logs the player's chosen region at `player.connect`.
- `/metrics` exports `aeon_players_by_region{region=...}` gauge.
- Admin panel shows the per-region distribution.
- Post-multi-region: `/metrics` exports
  `aeon_matchmaker_fill_seconds_by_region{region=...}` and
  `aeon_match_outcome_by_rtt_tier{tier=...}` to confirm no RTT tier is
  statistically losing.

## Region selection UX

- Players auto-default to the lowest-RTT MVP region (trivial in MVP since
  there is only one region).
- Players can manually override the region via Settings → Region.
- Post-multi-region, the matchmaker still fills locally to the chosen region;
  cross-region matchmaking is opt-in only.
