// ÆON v5 — Snapshot encoder: full snapshots + per-client delta compression
// against the client's last-acked snapshot (Glossary: delta compression).
// Sequence numbers strictly monotonic per room (I14); unacked deltas fall
// back to full snapshots after SNAPSHOT_FULL_RESEND_MS.

import type { World } from '../world.js';
import type { PlayerId } from '../../../shared/src/types.js';
import type {
  ServerSnapshotDeltaMessage,
  ServerSnapshotFullMessage,
  ShardDelta,
  PointDelta,
  WaveDelta,
  ShardFull,
  PointFull,
  WaveFull,
} from '../../../shared/src/protocol.js';
import { MessageType } from '../../../shared/src/protocol.js';
import { interestFor, type InterestSet } from './interest.js';
import { SNAPSHOT_FULL_RESEND_MS } from '../../../shared/src/constants.js';
import { assert } from '../../../shared/src/invariant.js';

interface EntitySnapshot {
  shards: Map<number, ShardFull>;
  points: Map<number, PointFull & { kind: 'mote' | 'debris' | 'echo' }>;
  waves: Map<number, WaveFull>;
}

/** Per-client snapshot state: what the client last acknowledged seeing. */
export class ClientSnapshotState {
  ackedSeq = 0;
  lastAckAtUtc: number;
  private ackedView: EntitySnapshot | null = null;
  private readonly pendingViews = new Map<number, EntitySnapshot>();

  constructor(nowUtc: number) {
    this.lastAckAtUtc = nowUtc;
  }

  /** Registers a client CLIENT_ACK (I15: ack must not exceed sent seq). */
  onAck(seq: number, latestSentSeq: number, nowUtc: number): boolean {
    if (seq > latestSentSeq) return false; // impossible ack — caller logs
    if (seq <= this.ackedSeq) return true; // stale but harmless
    const view = this.pendingViews.get(seq);
    if (view) {
      this.ackedView = view;
      this.ackedSeq = seq;
      this.lastAckAtUtc = nowUtc;
      for (const k of this.pendingViews.keys()) if (k <= seq) this.pendingViews.delete(k);
    }
    return true;
  }

  needsFull(nowUtc: number): boolean {
    return this.ackedView === null || nowUtc - this.lastAckAtUtc > SNAPSHOT_FULL_RESEND_MS;
  }

  /** Forces the next send to be a full snapshot. Used when the client's
   *  world view is known to be incomplete — notably right after JOIN, where
   *  the player's own shard must arrive with its playerId (only SNAPSHOT_FULL
   *  carries that field on the wire) or the client can never identify itself
   *  (decision D-049). */
  invalidateBaseline(): void {
    this.ackedView = null;
    this.ackedSeq = 0;
  }

  /** Records the view sent under `seq` so a future ack can adopt it. */
  remember(seq: number, view: EntitySnapshot): void {
    this.pendingViews.set(seq, view);
    // Ring bound: keep at most 60 pending views (SNAPSHOT_HISTORY_TICKS).
    while (this.pendingViews.size > 60) {
      const first = this.pendingViews.keys().next();
      if (first.done) break;
      this.pendingViews.delete(first.value);
    }
  }

  get baseline(): EntitySnapshot | null {
    return this.ackedView;
  }
}

function captureView(interest: InterestSet): EntitySnapshot {
  const shards = new Map<number, ShardFull>();
  for (const s of interest.shards) {
    shards.set(s.id, {
      entityId: s.id,
      playerId: s.playerId,
      pos: { x: Math.fround(s.pos.x), y: Math.fround(s.pos.y) },
      vel: { x: Math.fround(s.vel.x), y: Math.fround(s.vel.y) },
      rot: Math.fround(s.rot),
      aether: s.aether,
      tier: s.tier,
      pulseCharge: Math.round(s.pulseCharge),
      cosmeticId: s.cosmeticId,
      alive: s.alive,
    });
  }
  const points = new Map<number, PointFull & { kind: 'mote' | 'debris' | 'echo' }>();
  for (const m of interest.motes) {
    points.set(m.id, {
      entityId: m.id,
      pos: { x: Math.fround(m.pos.x), y: Math.fround(m.pos.y) },
      value: m.value,
      kind: 'mote',
    });
  }
  for (const d of interest.debris) {
    points.set(d.id, {
      entityId: d.id,
      pos: { x: Math.fround(d.pos.x), y: Math.fround(d.pos.y) },
      value: d.value,
      kind: 'debris',
    });
  }
  for (const e of interest.echoes) {
    points.set(e.id, {
      entityId: e.id,
      pos: { x: Math.fround(e.pos.x), y: Math.fround(e.pos.y) },
      value: e.value,
      kind: 'echo',
    });
  }
  const waves = new Map<number, WaveFull>();
  for (const w of interest.waves) {
    waves.set(w.id, {
      entityId: w.id,
      center: { x: Math.fround(w.center.x), y: Math.fround(w.center.y) },
      radius: Math.fround(w.radius),
      growthRate: Math.fround(w.growthRate),
      lifeTicks: w.lifeTicks,
      emitterId: w.emitterId,
      lethalTier: w.lethalTier,
    });
  }
  return { shards, points, waves };
}

/** Builds a full snapshot message for one client from its interest set. */
export function buildFull(
  world: World,
  playerId: PlayerId,
  seq: number,
  tickStartUTC: number,
): { msg: ServerSnapshotFullMessage; view: EntitySnapshot } {
  const interest = interestFor(world, playerId);
  const view = captureView(interest);
  const motes: PointFull[] = [];
  const debris: PointFull[] = [];
  const echoes: PointFull[] = [];
  for (const p of view.points.values()) {
    const { kind, ...full } = p;
    if (kind === 'mote') motes.push(full);
    else if (kind === 'debris') debris.push(full);
    else echoes.push(full);
  }
  return {
    msg: {
      type: MessageType.SERVER_SNAPSHOT_FULL,
      snapshotSeq: seq,
      tickStartUTC,
      shards: [...view.shards.values()],
      motes,
      waves: [...view.waves.values()],
      debris,
      echoes,
    },
    view,
  };
}

/** Builds a delta snapshot against the client's acked baseline. Entities
 *  that left the AoI or died are signaled: shards via alive=false delta;
 *  points/waves by omission plus the client's own expiry (values only
 *  change via full refresh — deltas carry pos/value changes and removals
 *  are inferred when a full snapshot arrives; leaving-AoI churn is bounded
 *  by the periodic full resend). */
export function buildDelta(
  world: World,
  playerId: PlayerId,
  seq: number,
  baseSeqAck: number,
  tickStartUTC: number,
  baseline: EntitySnapshot,
): { msg: ServerSnapshotDeltaMessage; view: EntitySnapshot } {
  // Stryker disable next-line all: runtime invariant — mutating an assertion changes detection, not behaviour.
  assert(seq > baseSeqAck, 'I14', { seq, baseSeqAck });
  const interest = interestFor(world, playerId);
  const view = captureView(interest);

  const shards: ShardDelta[] = [];
  for (const cur of view.shards.values()) {
    const prev = baseline.shards.get(cur.entityId);
    if (!prev) {
      // New to this client: send the whole shard as a delta with all fields.
      shards.push({ ...cur });
      continue;
    }
    const d: ShardDelta = { entityId: cur.entityId };
    let changed = false;
    if (cur.pos.x !== prev.pos.x || cur.pos.y !== prev.pos.y) {
      d.pos = cur.pos;
      changed = true;
    }
    if (cur.vel.x !== prev.vel.x || cur.vel.y !== prev.vel.y) {
      d.vel = cur.vel;
      changed = true;
    }
    if (cur.rot !== prev.rot) {
      d.rot = cur.rot;
      changed = true;
    }
    if (cur.aether !== prev.aether) {
      d.aether = cur.aether;
      changed = true;
    }
    if (cur.tier !== prev.tier) {
      d.tier = cur.tier;
      changed = true;
    }
    if (cur.pulseCharge !== prev.pulseCharge) {
      d.pulseCharge = cur.pulseCharge;
      changed = true;
    }
    if (cur.cosmeticId !== prev.cosmeticId) {
      d.cosmeticId = cur.cosmeticId;
      changed = true;
    }
    if (cur.alive !== prev.alive) {
      d.alive = cur.alive;
      changed = true;
    }
    if (changed) shards.push(d);
  }
  // Shards in baseline but gone from view (died out of view): alive=false.
  for (const prev of baseline.shards.values()) {
    if (!view.shards.has(prev.entityId) && prev.alive) {
      shards.push({ entityId: prev.entityId, alive: false });
    }
  }

  const motes: PointDelta[] = [];
  const debris: PointDelta[] = [];
  const echoes: PointDelta[] = [];
  for (const cur of view.points.values()) {
    const prev = baseline.points.get(cur.entityId);
    const target = cur.kind === 'mote' ? motes : cur.kind === 'debris' ? debris : echoes;
    if (!prev) {
      target.push({ entityId: cur.entityId, pos: cur.pos, value: cur.value });
    } else if (prev.pos.x !== cur.pos.x || prev.pos.y !== cur.pos.y || prev.value !== cur.value) {
      const d: PointDelta = { entityId: cur.entityId };
      if (prev.pos.x !== cur.pos.x || prev.pos.y !== cur.pos.y) d.pos = cur.pos;
      if (prev.value !== cur.value) d.value = cur.value;
      target.push(d);
    }
  }
  // Collected/expired points: value=0 delta signals removal to the client.
  for (const prev of baseline.points.values()) {
    if (!view.points.has(prev.entityId)) {
      const target = prev.kind === 'mote' ? motes : prev.kind === 'debris' ? debris : echoes;
      target.push({ entityId: prev.entityId, value: 0 });
    }
  }

  const waves: WaveDelta[] = [];
  for (const cur of view.waves.values()) {
    const prev = baseline.waves.get(cur.entityId);
    if (!prev) {
      waves.push({
        entityId: cur.entityId,
        center: cur.center,
        radius: cur.radius,
        lethalTier: cur.lethalTier,
      });
    } else if (prev.radius !== cur.radius) {
      waves.push({ entityId: cur.entityId, radius: cur.radius });
    }
  }
  // Dissipated waves: radius=0 delta signals removal.
  for (const prev of baseline.waves.values()) {
    if (!view.waves.has(prev.entityId)) waves.push({ entityId: prev.entityId, radius: 0 });
  }

  return {
    msg: {
      type: MessageType.SERVER_SNAPSHOT_DELTA,
      snapshotSeq: seq,
      baseSeqAck,
      tickStartUTC,
      shards,
      motes,
      waves,
      debris,
      echoes,
    },
    view,
  };
}
