# ÆON.IO — Netcode & Wire Protocol

Authoritative Node.js server; the client is a dumb renderer + input sender.
Transport is WebSocket, binary frames via `DataView` and the custom protocol
below. Server tick rate is **20 Hz (50ms per tick)**; client renders at 60 FPS
via interpolation, with client-side prediction and server reconciliation.

Protocol implementation lives in `shared/src/protocol.ts` — it encodes and
decodes every message form below and is shared verbatim between client and
server (LAW 2, determinism).

## 1. Wire format conventions

- Protocol version byte: **`0x05`** (v5). Every message begins with
  `[VERSION 1 byte][TYPE 1 byte]`.
- All multi-byte numeric fields are **little-endian**.
- All `Vec2` fields are two `float32`s (8 bytes total: x, then y).
- All entity/session IDs are `uint32` unless otherwise noted.
- A message whose `VERSION` byte is not `0x05` is rejected (invariant I12).
- A message whose `TYPE` byte is outside the documented set is rejected
  (invariant I10).
- Every encoded message decodes to a structurally equal value (invariant I9)
  — enforced by property-based round-trip tests (1,000 cases/CI run, 10,000
  nightly).

## 2. Client → Server messages

### 0x10 — CLIENT_HELLO (sent immediately after WS open)

```
[VERSION 1][TYPE 0x10 1][protocolVersion 1][clientBuildHash 8]
[guestTokenUUIDv7 16][localeBCP47Length 1][localeBytes <len>]
```

Server replies with `SERVER_HELLO` (0x20) or `SERVER_CLOSE_REJECT` (0x29).

### 0x11 — CLIENT_JOIN (request to enter matchmaker)

```
[VERSION 1][TYPE 0x11 1][cosmeticId 2][preferredRegionLength 1]
[preferredRegionBytes <len>]
```

### 0x12 — CLIENT_INPUT (sent at ~60 Hz; one packet per logical client frame)

```
[VERSION 1][TYPE 0x12 1][seq 4][cursorX float32 4][cursorY float32 4]
[buttons 1]
```

**Fixed size: exactly 15 bytes** (1+1+4+4+4+1). `buttons` bitmask:

- bit 0: pulse held (charging if rising edge)
- bit 1: emote slot 1
- bits 2–7: reserved, must be 0

At 60Hz client send rate this is 900 B/s upstream per player — well inside
the ≤1.5 KB/s average / ≤1 KB inbound message-size budget.

### 0x13 — CLIENT_ACK (acknowledges a server snapshot)

```
[VERSION 1][TYPE 0x13 1][lastSnapshotSeq 4]
```

### 0x14 — CLIENT_EMOTE (one of 12 fixed emotes)

```
[VERSION 1][TYPE 0x14 1][emoteId 1]
```

Rate-limited to ≤5 per 30 seconds per player (invariant I35).

### 0x15 — CLIENT_PING (latency probe)

```
[VERSION 1][TYPE 0x15 1][clientTimestamp 8]
```

### 0x16 — CLIENT_REPORT (in-match report submission)

```
[VERSION 1][TYPE 0x16 1][reportedPlayerId 4][reasonCode 1]
```

### 0x17 — CLIENT_LEAVE (graceful disconnect notice)

```
[VERSION 1][TYPE 0x17 1]
```

## 3. Server → Client messages

### 0x20 — SERVER_HELLO (welcome; includes the assigned PlayerId)

```
[VERSION 1][TYPE 0x20 1][assignedPlayerId 4][serverTimeUTC 8]
[matchmakingRegion 2 byte ISO][configFlags 4]
```

### 0x21 — SERVER_SNAPSHOT_DELTA (the main game-state stream)

```
[VERSION 1][TYPE 0x21 1][snapshotSeq 4][baseSeqAck 4][tickStartUTC 8]
[changedFlags 4]  // bitmask: shards | motes | waves | debris | echoes
[<varlen sections per bit set>]
```

Each section, if present:

- SHARDS: `[count 2][SHARD_DELTA * count]`
- MOTES: `[count 2][MOTE_DELTA * count]`
- WAVES: `[count 2][WAVE_DELTA * count]`
- DEBRIS: `[count 2][DEBRIS_DELTA * count]`
- ECHOES: `[count 2][ECHO_DELTA * count]`

Where:

- **SHARD_DELTA:** `[entityId 4][deltaFlags 1][...optional fields per flag...]`
  — `deltaFlags` bits: `bit0=pos, bit1=vel, bit2=rot, bit3=aether, bit4=tier,
  bit5=pulseCharge, bit6=cosmetic, bit7=aliveFlag`. Fields appear in flag
  order (e.g. if only pos+vel changed: 16 bytes of payload after the header).
- **MOTE_DELTA:** `[entityId 4][flags 1][...pos/value optionally...]`
- **WAVE_DELTA:** `[entityId 4][flags 1][...center/radius/lethalTier...]`
- **DEBRIS_DELTA / ECHO_DELTA:** same shape as MOTE_DELTA.

This is the workhorse message — it is delta-compressed against the client's
last-acked snapshot (`baseSeqAck`) so only changed fields for changed
entities are sent.

### 0x22 — SERVER_SNAPSHOT_FULL (sent when a client falls too far behind)

```
[VERSION 1][TYPE 0x22 1][snapshotSeq 4][tickStartUTC 8]
[shardCount 2][SHARD_FULL * count]
[moteCount 2][MOTE_FULL * count]
[waveCount 2][WAVE_FULL * count]
[debrisCount 2][DEBRIS_FULL * count]
[echoCount 2][ECHO_FULL * count]
```

`SHARD_FULL` is the entire shard struct (variable size due to `cosmeticId`,
bounded to ~28 bytes).

### 0x23 — SERVER_PONG (reply to CLIENT_PING)

```
[VERSION 1][TYPE 0x23 1][clientTimestamp 8][serverTimestamp 8]
```

### 0x24 — SERVER_MATCH_START

```
[VERSION 1][TYPE 0x24 1][matchId 16][roomSeed 8][playerCount 2]
[matchEndUTC 8]
```

### 0x25 — SERVER_MATCH_END

```
[VERSION 1][TYPE 0x25 1][matchId 16][placementRank 2][echoesEarned 4]
[durationMs 4]
```

### 0x26 — SERVER_KILL_FEED

```
[VERSION 1][TYPE 0x26 1][killerPlayerId 4][victimPlayerId 4]
[victimTier 1][timestampMs 8]
```

### 0x27 — SERVER_CLIP_DETECTED

```
[VERSION 1][TYPE 0x27 1][kindCode 1][startTickOffset 2]
```

`kindCode`: `1=multikill, 2=comeback, 3=lastsecond, 4=streak, 5=perfectround,
6=neardeath, 7=giantslayer`

### 0x28 — SERVER_ERROR (transient error, client continues)

```
[VERSION 1][TYPE 0x28 1][errorCode 2][messageLength 2][messageBytes <len>]
```

### 0x29 — SERVER_CLOSE_REJECT (handshake failed, WS will close)

```
[VERSION 1][TYPE 0x29 1][rejectCode 1]
```

`rejectCode`: `1=version mismatch, 2=region not available, 3=rate limited,
4=banned, 5=age gate failed`

## 4. Size budgets (enforced, LAW 8)

| Budget | Value |
|---|---|
| CLIENT_INPUT | exactly 15 bytes → 900 B/s upstream at 60Hz |
| SERVER_SNAPSHOT_DELTA (p50) | ≤ 250 bytes |
| SERVER_SNAPSHOT_DELTA (p99) | ≤ 800 bytes |
| Combined downstream per player | ≤ 12 KB/s sustained (≤ 24 KB/s peak during combat-dense moments) |
| Upstream per player | ≤ 1.5 KB/s average |
| Protocol message max — inbound | 1 KB (server rejects/drops oversized, logs error) |
| Protocol message max — outbound | 2 KB |

Oversized messages are rejected at the decoder boundary — the connection is
dropped and the event is logged (never silently truncated).

## 5. Tick loop, prediction, and reconciliation

- **Server tick: 20 Hz (50ms fixed timestep)**, semi-implicit Euler
  integration, PCG-XSH-RR 64/32 per-room RNG seed, stable ID-sorted iteration
  order (LAW 2 determinism, invariant I8).
- **Client renders at 60 FPS** via interpolation between the two most recent
  received snapshots.
- **Client-side prediction:** the client immediately applies its own input
  locally on every input frame so movement feels instantaneous, before the
  server's authoritative response arrives.
- **Server reconciliation:** when the server's authoritative snapshot
  contradicts the client's predicted state, the client rewinds to the
  acknowledged state and replays its buffered unacknowledged inputs.
  Reconciliation position deltas are bounded: **≤ 24 pixels
  (MAX_RECONCILE_JUMP)** — a jump larger than this is a bug, not a
  legitimate correction (invariant I16), and reconciliation snaps smoothly
  rather than teleporting the visible shard.
- **Lag compensation:** the server rewinds world state to the moment a
  client perceived an event (e.g. a pulse hit) using a **200ms rewind
  window** under normal conditions, validates the interaction against that
  historical state, then fast-forwards. Above **250ms measured RTT**, the
  rewind window widens to **400ms** to keep the game fair for high-latency
  players without over-extending compensation for low-latency ones.
- **Snapshot history:** the server retains a **60-tick ring buffer** of past
  snapshots per room (≤ 200 KB per room, per the memory budget) to support
  lag-compensated rewind and delta-base selection.
- **Out-of-order packets:** buffered and reordered within a **100ms window**;
  packets arriving later than that window are dropped and counted in
  metrics, never silently reordered indefinitely.
- **Degraded-network fallback:** above **400ms measured RTT**, the server
  drops the client to a **10 Hz snapshot rate** (half the normal 20 Hz) to
  preserve bandwidth headroom and give the connection more slack per tick,
  rather than continuing to push snapshots the client can't usefully act on
  in time.
- **Sequence numbers** are strictly monotonic per direction (invariants I13
  input, I14 snapshot); a client ack can never reference a snapshot sequence
  higher than the latest one actually sent (invariant I15).

## 6. Regional RTT tiers and acceptance criteria

The MVP server is single-region (Frankfurt/Amsterdam — see
`docs/regions.md`). Per-tier RTT bands (one-way):

| Tier | RTT | Experience |
|---|---|---|
| Tier 1 | ≤ 80ms | perceived smooth |
| Tier 2 | 80–150ms | mild prediction artifacts, fully playable |
| Tier 3 | 150–250ms | noticeable artifacts, core loop intact |
| Tier 4 | > 250ms | degraded but not broken |

Every tier must satisfy: game starts within 2s of click; input shows visible
local feedback within 16ms regardless of RTT (this is what client-side
prediction buys); reconciliation jumps stay ≤ 24px; and a player can win a
match against equally-skilled opponents regardless of tier.

## 7. Determinism guarantee (why this all holds together)

`shared/physics.ts` is pure: given identical input sequences in the same
order with the same RNG seed, it produces byte-identical output on server and
client (LAW 2). This is what makes client-side prediction trustworthy —
predicted state and the eventual authoritative state are computed by the
*same code*, so reconciliation deltas are genuinely just "what changed since
you predicted," not compensation for two different physics implementations.
Enforced by a 10,000-scenario hash-comparison test plus fast-check
property-based tests, and cross-checked in CI by
`server/tests/differential.spec.ts` (1,000 random scenarios, server
simulation vs. client prediction, asserting byte-identical state evolution).
