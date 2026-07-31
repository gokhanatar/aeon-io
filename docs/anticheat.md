# ÆON.IO — Anti-Cheat Design

Anti-cheat is foundation, not feature (design principle 5). The server is
authoritative for every state change (LAW 1). Every client input is
untrusted and validated against physical possibility before it is ever
applied to world state (LAW 11, invariant I22: "no input passes through to
world state without validator approval").

## 1. STRIDE threat model

### S — Spoofing

- **Attack:** forge another player's session token to impersonate them.
- **Defense:** per-session HMAC-signed tokens, monotonic sequence numbers per
  connection, a server-side nonce store to reject replayed handshakes, and
  soft binding of the token to an IP+UA hash (soft — not a hard block, since
  IP/UA can legitimately change mid-session on mobile networks, but a
  mismatch raises anomaly score).

### T — Tampering

- **Attack:** modify the client's physics to teleport, fly, or move at
  superhuman speed.
- **Defense:** server-authoritative simulation. The client's reported
  position is advisory only; the server runs its own physics from the
  client's *inputs* (cursor position + buttons), never trusts a
  client-reported position directly, and constantly reconciles the client's
  predicted view against server truth (see `docs/netcode.md` §5).

### R — Repudiation

- **Attack:** a banned player denies the offending behavior occurred.
- **Defense:** the full match replay (input stream + room seed) is saved
  server-side for every match (LAW 12, reproducibility). An audit replay
  deterministically reproduces the offense byte-for-byte from the recorded
  inputs, because `shared/physics.ts` is pure and deterministic (LAW 2) —
  there is nothing to dispute once the replay is re-run.

### I — Information Disclosure

- **Attack:** the client receives entity data outside its area of interest
  and uses it for a wallhack-equivalent advantage (e.g. seeing enemy shards
  far outside the render viewport to pre-position for a pulse).
- **Defense:** server-side area-of-interest culling. A client only ever
  receives entities within its view-cone plus a small buffer margin in
  `SERVER_SNAPSHOT_DELTA`/`SERVER_SNAPSHOT_FULL` — entities outside that
  region are never serialized into that client's packet, so there is no
  data to extract even from a fully instrumented client.

### D — Denial of Service

- **Attack:** flood the server with connection attempts, oversized packets,
  or expensive per-message operations (up to the PRIME DIRECTIVE's stated
  threat model of 10,000 connection attempts/sec/IP).
- **Defense:** per-IP connection rate limiting via a token bucket at TCP
  accept (SYN-cookie-equivalent behavior at the application layer),
  per-connection message-rate token bucket, maximum packet size enforced at
  the decode boundary (1 KB inbound / 2 KB outbound — oversized messages are
  dropped with the connection closed and the event logged), and Cloudflare
  in front of the single VPS for DDoS absorption at the network edge.

### E — Elevation of Privilege

- **Attack:** a regular account gains admin capability (ban other players,
  grant cosmetics, view PII).
- **Defense:** admin endpoints are isolated under `/admin`, require a
  passkey (not a password), use a separate auth path from player sessions,
  and every admin action is audit-logged with a replay reference. (Post-MVP:
  N-of-M approval required for ban actions — documented, not built in MVP.)

## 2. Module map

| Module | Responsibility |
|---|---|
| **validator** | Kinematic/physical-possibility check on every `CLIENT_INPUT` before it is applied to world state. Rejects inputs implying speed, position, or charge-rate impossible given the shard's tier and elapsed time since the last accepted input. This is the single choke point enforced by invariant I22. |
| **ratelimit** | Per-IP and per-connection token buckets for connection attempts and message rate. Enforces the 1 KB/2 KB message-size ceiling at decode. Enforces the emote rate cap (≤5/30s, invariant I35). |
| **anomaly (KS-test)** | Statistical anomaly detection using a Kolmogorov–Smirnov test comparing a player's input-timing and movement-vector distributions against expected human-play distributions. Flags accounts whose behavior is "inhumanly consistent" (bot-like) or exhibits step-function precision inconsistent with mouse/touch input, without relying on any single hard threshold that a scripted cheat could trivially dodge. |
| **replay (nonce+seq)** | Rejects replayed/duplicated packets via per-connection nonce store and strictly monotonic sequence numbers (invariant I13). Duplicate sequence numbers are dropped silently at the transport layer (counted in metrics), not treated as new input. |
| **audit** | Persists the full input stream + room seed for every match (LAW 12). Supports deterministic re-simulation for any reported or flagged account. Every admin/ban action is itself audit-logged with a replay reference (STRIDE-E). |
| **ban** | Applies account-level and (where appropriate) IP/ASN-reputation-weighted restrictions based on validator rejections, anomaly scores, and audit findings. See escalation policy (§4) and shadow-ban semantics (§5). |

## 3. Evidence format

Every anti-cheat rejection or violation is logged with a structured evidence
record — this is what LAW 11's "every game-affecting server decision is
reconstructible from logs alone" (PRIME DIRECTIVE item l) means in practice:

```
{
  playerId: PlayerId,       // branded uint32, never a display name
  timestamp: number,        // server UTC, ms since epoch
  inputSnapshot: {          // the exact CLIENT_INPUT payload that triggered the check
    seq: number,
    cursorX: number,
    cursorY: number,
    buttons: number,
  },
  violatedInvariant: string,  // e.g. "I2: speed exceeds MAX_PLAYER_SPEED for tier"
}
```

This record is the atomic unit of anti-cheat evidence: it names exactly
*what* invariant was violated, *when*, by *whom*, and with *what exact
input* — sufficient to deterministically replay the moment in isolation
without needing the full match replay for a first-pass review.

## 4. Escalation policy

Anti-cheat response is graduated, not instant-ban, to control false-positive
harm:

1. **First rejection (any tick):** the offending input is dropped; world
   state is unaffected. No player-visible signal. Logged as evidence.
2. **Repeated rejections within a short window:** the connection's anomaly
   score increases. Crossing a threshold triggers **shadow-ban** (§5) rather
   than an immediate hard ban — this avoids punishing false positives (e.g.
   a genuine network hiccup that looks like a burst) with an irreversible
   action.
3. **Sustained anomaly score / confirmed pattern (KS-test flag + repeated
   validator rejections + audit-replay confirmation):** account is
   hard-banned. Ban actions are always audit-logged with the evidence chain
   that justified them (STRIDE-R, STRIDE-E).
4. **Reported accounts** (via `CLIENT_REPORT`, 0x16) are queued for
   audit-replay review; a report alone never triggers automated action — it
   raises priority for replay-based human/automated audit.
5. **False-positive monitoring:** `aeon_anticheat_rejections_total` and
   `aeon_anticheat_actions_by_region` are watched continuously; if any
   region's action rate exceeds 3× the global mean, that is treated as a
   likely false-positive pattern requiring threshold review, not evidence of
   regional cheating prevalence (data-center/VPN ASNs get a scrutiny boost
   in anomaly scoring, never an automatic ban, since many legitimate players
   use VPNs).

## 5. Shadow-ban semantics

A shadow-banned account:

- Continues to connect and play normally from its own point of view — no
  error, no visible restriction, no "you have been banned" messaging that
  would let the operator learn what tripped detection and iterate around it.
- Is routed by the matchmaker into matches populated only by other
  shadow-banned accounts and bots (invariant I23: "every banned account's
  matches contain only banned/bot opponents") — this removes their ability
  to affect legitimate players' matches, currency economy, or leaderboard
  standing while the account continues to *believe* it is playing normally.
- Earns no ECHO that affects the real economy (shadow-banned match outcomes
  are excluded from the closure-proof accounting in `docs/economy-proof.md`)
  — this prevents a bot farm from laundering currency through shadow-banned
  matches.
- Is reviewable and reversible: since matches remain replayable and
  evidence-logged, a shadow-ban can be lifted if audit review determines it
  was a false positive, without any player-facing incident having occurred.

Hard bans (as opposed to shadow-bans) are reserved for confirmed, replay-
verified violations, and are the only case where the player is explicitly
notified (`SERVER_CLOSE_REJECT` rejectCode 4, "banned").
