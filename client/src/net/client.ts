// ÆON v5 — binary WebSocket client. Owns the socket lifecycle (handshake,
// reconnect with backoff), the authoritative entity store (applies
// SERVER_SNAPSHOT_FULL/DELTA), and a typed event emitter for everything
// else the game loop / UI needs to react to.

import type {
  AnyMessage,
  ServerSnapshotFullMessage,
  ServerSnapshotDeltaMessage,
  ShardFull,
  PointFull,
  WaveFull,
} from '../../../shared/src/protocol.js';
import { MessageType, encode, decode } from '../../../shared/src/protocol.js';
import { PROTOCOL_VERSION } from '../../../shared/src/constants.js';
import type { Vec2 } from '../../../shared/src/types.js';

// e2e/global.d.ts (outside this package's tsconfig `include`) declares
// `window.__aeonSocket` for reconnect-flow specs; mirrored here so this
// module type-checks standalone while remaining structurally identical to
// that ambient contract.
declare global {
  interface Window {
    __aeonSocket?: WebSocket;
  }
}

// ---------------------------------------------------------------------------
// Entity store
// ---------------------------------------------------------------------------

export interface ShardEntity {
  entityId: number;
  playerId: number;
  pos: Vec2;
  vel: Vec2;
  rot: number;
  aether: number;
  tier: number;
  pulseCharge: number;
  cosmeticId: number;
  alive: boolean;
}

export interface PointEntity {
  entityId: number;
  pos: Vec2;
  value: number;
}

export interface WaveEntity {
  entityId: number;
  center: Vec2;
  radius: number;
  growthRate: number;
  lifeTicks: number;
  emitterId: number;
  lethalTier: number;
}

export interface EntityStore {
  readonly shards: Map<number, ShardEntity>;
  readonly motes: Map<number, PointEntity>;
  readonly waves: Map<number, WaveEntity>;
  readonly debris: Map<number, PointEntity>;
  readonly echoes: Map<number, PointEntity>;
  snapshotSeq: number;
  tickStartUTC: number;
}

const emptyStore = (): EntityStore => ({
  shards: new Map(),
  motes: new Map(),
  waves: new Map(),
  debris: new Map(),
  echoes: new Map(),
  snapshotSeq: 0,
  tickStartUTC: 0,
});

const applyFullShard = (s: ShardFull): ShardEntity => ({
  entityId: s.entityId,
  playerId: s.playerId,
  pos: s.pos,
  vel: s.vel,
  rot: s.rot,
  aether: s.aether,
  tier: s.tier,
  pulseCharge: s.pulseCharge,
  cosmeticId: s.cosmeticId,
  alive: s.alive,
});

const applyFullPoint = (p: PointFull): PointEntity => ({
  entityId: p.entityId,
  pos: p.pos,
  value: p.value,
});

const applyFullWave = (w: WaveFull): WaveEntity => ({
  entityId: w.entityId,
  center: w.center,
  radius: w.radius,
  growthRate: w.growthRate,
  lifeTicks: w.lifeTicks,
  emitterId: w.emitterId,
  lethalTier: w.lethalTier,
});

/** Replaces the entity store entirely from a SERVER_SNAPSHOT_FULL. The
 *  existing store is intentionally discarded (not mutated) — a full
 *  snapshot is a wholesale replacement, not a patch. */
export const applyFullSnapshot = (
  _existing: EntityStore,
  msg: ServerSnapshotFullMessage,
): EntityStore => {
  const next = emptyStore();
  next.snapshotSeq = msg.snapshotSeq;
  next.tickStartUTC = msg.tickStartUTC;
  for (const s of msg.shards) next.shards.set(s.entityId, applyFullShard(s));
  for (const m of msg.motes) next.motes.set(m.entityId, applyFullPoint(m));
  for (const w of msg.waves) next.waves.set(w.entityId, applyFullWave(w));
  for (const d of msg.debris) next.debris.set(d.entityId, applyFullPoint(d));
  for (const e of msg.echoes) next.echoes.set(e.entityId, applyFullPoint(e));
  return next;
};

/** Patches the entity store in place from a SERVER_SNAPSHOT_DELTA.
 *  Point entities (mote/debris/echo) with value=0 are removed; waves with
 *  radius=0 are removed; unseen shard/point/wave deltas that carry a
 *  position are treated as a create. Mutates `store` and returns it. */
export const applyDeltaSnapshot = (
  store: EntityStore,
  msg: ServerSnapshotDeltaMessage,
): EntityStore => {
  store.snapshotSeq = msg.snapshotSeq;
  store.tickStartUTC = msg.tickStartUTC;

  for (const d of msg.shards) {
    const existing = store.shards.get(d.entityId);
    if (d.alive === false && existing === undefined) {
      continue;
    }
    // A shard first seen in a DELTA has no playerId on the wire (the byte
    // layout carries it only in SNAPSHOT_FULL). Marking it -1 keeps it
    // distinguishable from every real player id until the next full
    // snapshot supplies the true owner — assigning entityId here made
    // self-identification silently impossible (bug fix, decision D-049).
    const base: ShardEntity = existing ?? {
      entityId: d.entityId,
      playerId: -1,
      pos: d.pos ?? { x: 0, y: 0 },
      vel: { x: 0, y: 0 },
      rot: 0,
      aether: 0,
      tier: 1,
      pulseCharge: 0,
      cosmeticId: 1,
      alive: true,
    };
    const merged: ShardEntity = {
      ...base,
      ...(d.pos !== undefined ? { pos: d.pos } : {}),
      ...(d.vel !== undefined ? { vel: d.vel } : {}),
      ...(d.rot !== undefined ? { rot: d.rot } : {}),
      ...(d.aether !== undefined ? { aether: d.aether } : {}),
      ...(d.tier !== undefined ? { tier: d.tier } : {}),
      ...(d.pulseCharge !== undefined ? { pulseCharge: d.pulseCharge } : {}),
      ...(d.cosmeticId !== undefined ? { cosmeticId: d.cosmeticId } : {}),
      ...(d.alive !== undefined ? { alive: d.alive } : {}),
    };
    if (merged.alive === false) {
      store.shards.delete(d.entityId);
    } else {
      store.shards.set(d.entityId, merged);
    }
  }

  const applyPointDelta = (
    map: Map<number, PointEntity>,
    d: { entityId: number; pos?: Vec2; value?: number },
  ): void => {
    if (d.value === 0) {
      map.delete(d.entityId);
      return;
    }
    const existing = map.get(d.entityId);
    const pos = d.pos ?? existing?.pos;
    const value = d.value ?? existing?.value;
    if (pos === undefined || value === undefined) {
      // Cannot materialize a full point without both fields — drop update.
      return;
    }
    map.set(d.entityId, { entityId: d.entityId, pos, value });
  };

  for (const d of msg.motes) applyPointDelta(store.motes, d);
  for (const d of msg.debris) applyPointDelta(store.debris, d);
  for (const d of msg.echoes) applyPointDelta(store.echoes, d);

  for (const d of msg.waves) {
    if (d.radius === 0) {
      store.waves.delete(d.entityId);
      continue;
    }
    const existing = store.waves.get(d.entityId);
    const center = d.center ?? existing?.center;
    const radius = d.radius ?? existing?.radius;
    const lethalTier = d.lethalTier ?? existing?.lethalTier;
    if (center === undefined || radius === undefined || lethalTier === undefined) {
      continue;
    }
    store.waves.set(d.entityId, {
      entityId: d.entityId,
      center,
      radius,
      lethalTier,
      growthRate: existing?.growthRate ?? 0,
      lifeTicks: existing?.lifeTicks ?? 0,
      emitterId: existing?.emitterId ?? 0,
    });
  }

  return store;
};

// ---------------------------------------------------------------------------
// Typed event emitter
// ---------------------------------------------------------------------------

export interface KillFeedEvent {
  readonly killerPlayerId: number;
  readonly victimPlayerId: number;
  readonly victimTier: number;
  readonly timestampMs: number;
}

export interface ClipEvent {
  readonly kindCode: number;
  readonly startTickOffset: number;
}

export interface ServerErrorEvent {
  readonly errorCode: number;
  readonly message: string;
}

export interface MatchStartEvent {
  readonly matchId: string;
  readonly roomSeed: bigint;
  readonly playerCount: number;
  readonly matchEndUTC: number;
}

export interface MatchEndEvent {
  readonly matchId: string;
  readonly placementRank: number;
  readonly echoesEarned: number;
  readonly durationMs: number;
}

export interface RejectedEvent {
  readonly rejectCode: number;
}

export interface ClientEvents {
  matchStart: MatchStartEvent;
  matchEnd: MatchEndEvent;
  killFeed: KillFeedEvent;
  clip: ClipEvent;
  emote: never; // reserved: emotes arrive as part of future protocol growth
  serverError: ServerErrorEvent;
  rejected: RejectedEvent;
  snapshot: EntityStore;
}

type EventName = keyof ClientEvents;
type Listener<K extends EventName> = (payload: ClientEvents[K]) => void;

class Emitter {
  private readonly listeners = new Map<EventName, Set<Listener<EventName>>>();

  on<K extends EventName>(event: K, listener: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (set === undefined) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<EventName>);
    return () => {
      set?.delete(listener as Listener<EventName>);
    };
  }

  emit<K extends EventName>(event: K, payload: ClientEvents[K]): void {
    const set = this.listeners.get(event);
    if (set === undefined) {
      return;
    }
    for (const listener of set) {
      listener(payload);
    }
  }
}

// ---------------------------------------------------------------------------
// RTT EMA
// ---------------------------------------------------------------------------

const RTT_EMA_ALPHA = 0.2;

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

export interface ClientOptions {
  readonly url: string;
  readonly buildHash: string;
  readonly guestToken: string;
  readonly locale: string;
  readonly cosmeticId: number;
  readonly preferredRegion: string;
  readonly pingIntervalMs?: number;
  /** Called with true when the socket drops and a retry is scheduled, and
   *  with false once a connection is re-established. Drives the visible
   *  "reconnecting…" banner (CRASH RESILIENCE). */
  readonly onReconnecting?: (active: boolean) => void;
}

const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000] as const;
const RECONNECT_TOTAL_CAP_MS = 60_000;
const DEFAULT_PING_INTERVAL_MS = 2000;

export class NetClient {
  readonly events = new Emitter();
  // Not readonly: a SERVER_SNAPSHOT_FULL replaces the store wholesale (D-049).
  store: EntityStore = emptyStore();

  private ws: WebSocket | null = null;
  private readonly opts: ClientOptions;
  private assignedPlayerId = 0;
  private rttEmaMs = 100;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private reconnectElapsedMs = 0;
  private manuallyClosed = false;
  private joined = false;

  constructor(opts: ClientOptions) {
    this.opts = opts;
  }

  get playerId(): number {
    return this.assignedPlayerId;
  }

  get rttMs(): number {
    return this.rttEmaMs;
  }

  connect(): void {
    this.manuallyClosed = false;
    this.openSocket();
  }

  close(): void {
    this.manuallyClosed = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPing();
    this.ws?.close();
    this.ws = null;
  }

  send(msg: AnyMessage): void {
    this.sendRaw(encode(msg));
  }

  sendRaw(bytes: Uint8Array): void {
    if (this.ws !== null && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(bytes);
    }
  }

  private openSocket(): void {
    const ws = new WebSocket(this.opts.url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    if (typeof window !== 'undefined') {
      window.__aeonSocket = ws;
    }

    ws.addEventListener('open', () => {
      this.reconnectAttempt = 0;
      this.reconnectElapsedMs = 0;
      this.joined = false;
      // The socket is live again — clear the "reconnecting…" banner.
      this.opts.onReconnecting?.(false);
      this.send({
        type: MessageType.CLIENT_HELLO,
        protocolVersion: PROTOCOL_VERSION,
        clientBuildHash: this.opts.buildHash,
        guestToken: this.opts.guestToken,
        locale: this.opts.locale,
      });
      this.startPing();
    });

    ws.addEventListener('message', (ev: MessageEvent<ArrayBuffer>) => {
      this.handleMessage(new Uint8Array(ev.data));
    });

    ws.addEventListener('close', () => {
      this.stopPing();
      if (!this.manuallyClosed) {
        this.opts.onReconnecting?.(true);
        this.scheduleReconnect();
      }
    });

    ws.addEventListener('error', () => {
      // The subsequent 'close' event drives reconnect scheduling.
    });
  }

  private handleMessage(bytes: Uint8Array): void {
    const result = decode(bytes);
    if (!result.ok) {
      return;
    }
    const msg = result.value;
    switch (msg.type) {
      case MessageType.SERVER_HELLO: {
        this.assignedPlayerId = msg.assignedPlayerId;
        if (!this.joined) {
          this.joined = true;
          this.send({
            type: MessageType.CLIENT_JOIN,
            cosmeticId: this.opts.cosmeticId,
            preferredRegion: this.opts.preferredRegion,
          });
        }
        break;
      }
      case MessageType.SERVER_SNAPSHOT_FULL: {
        // applyFullSnapshot RETURNS a fresh store (a full snapshot replaces
        // rather than patches); discarding the return value silently dropped
        // every full snapshot, including the one carrying our own playerId
        // (bug fix, D-049).
        this.store = applyFullSnapshot(this.store, msg);
        this.ackSnapshot(msg.snapshotSeq);
        this.events.emit('snapshot', this.store);
        break;
      }
      case MessageType.SERVER_SNAPSHOT_DELTA: {
        applyDeltaSnapshot(this.store, msg);
        this.ackSnapshot(msg.snapshotSeq);
        this.events.emit('snapshot', this.store);
        break;
      }
      case MessageType.SERVER_PONG: {
        const rtt = performance.now() - msg.clientTimestamp;
        if (Number.isFinite(rtt) && rtt >= 0) {
          this.rttEmaMs = this.rttEmaMs * (1 - RTT_EMA_ALPHA) + rtt * RTT_EMA_ALPHA;
        }
        break;
      }
      case MessageType.SERVER_MATCH_START: {
        this.events.emit('matchStart', {
          matchId: msg.matchId,
          roomSeed: msg.roomSeed,
          playerCount: msg.playerCount,
          matchEndUTC: msg.matchEndUTC,
        });
        break;
      }
      case MessageType.SERVER_MATCH_END: {
        this.events.emit('matchEnd', {
          matchId: msg.matchId,
          placementRank: msg.placementRank,
          echoesEarned: msg.echoesEarned,
          durationMs: msg.durationMs,
        });
        break;
      }
      case MessageType.SERVER_KILL_FEED: {
        this.events.emit('killFeed', {
          killerPlayerId: msg.killerPlayerId,
          victimPlayerId: msg.victimPlayerId,
          victimTier: msg.victimTier,
          timestampMs: msg.timestampMs,
        });
        break;
      }
      case MessageType.SERVER_CLIP_DETECTED: {
        this.events.emit('clip', {
          kindCode: msg.kindCode,
          startTickOffset: msg.startTickOffset,
        });
        break;
      }
      case MessageType.SERVER_ERROR: {
        this.events.emit('serverError', { errorCode: msg.errorCode, message: msg.message });
        break;
      }
      case MessageType.SERVER_CLOSE_REJECT: {
        this.events.emit('rejected', { rejectCode: msg.rejectCode });
        break;
      }
      default:
        break;
    }
  }

  private ackSnapshot(seq: number): void {
    this.send({ type: MessageType.CLIENT_ACK, lastSnapshotSeq: seq });
  }

  private startPing(): void {
    this.stopPing();
    const interval = this.opts.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS;
    this.pingTimer = setInterval(() => {
      this.send({ type: MessageType.CLIENT_PING, clientTimestamp: performance.now() });
    }, interval);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  /** Exponential backoff (1/2/4/8s, capped at 60s total elapsed), preserving
   *  the original URL's query flags (spectate/friend-code) so a reconnect
   *  rejoins the same kind of session. Re-sends HELLO+JOIN via the normal
   *  'open' handler once the new socket connects. */
  private scheduleReconnect(): void {
    if (this.reconnectElapsedMs >= RECONNECT_TOTAL_CAP_MS) {
      return;
    }
    const idx = Math.min(this.reconnectAttempt, RECONNECT_DELAYS_MS.length - 1);
    const delay = RECONNECT_DELAYS_MS[idx] as number;
    this.reconnectAttempt += 1;
    this.reconnectElapsedMs += delay;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }
}
