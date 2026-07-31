// ÆON v5 — Branded type definitions (compile-time-only zero-cost tags).
// LAW 15 — no implicit anything: every ID has a distinct type.

declare const PlayerIdBrand: unique symbol;
export type PlayerId = number & { readonly [PlayerIdBrand]: void };
export const PlayerId = (n: number): PlayerId => n as PlayerId;

declare const RoomIdBrand: unique symbol;
export type RoomId = number & { readonly [RoomIdBrand]: void };
export const RoomId = (n: number): RoomId => n as RoomId;

declare const EntityIdBrand: unique symbol;
export type EntityId = number & { readonly [EntityIdBrand]: void };
export const EntityId = (n: number): EntityId => n as EntityId;

declare const MatchIdBrand: unique symbol;
export type MatchId = string & { readonly [MatchIdBrand]: void }; // UUID
export const MatchId = (s: string): MatchId => s as MatchId;

declare const TickBrand: unique symbol;
export type Tick = number & { readonly [TickBrand]: void };
export const Tick = (n: number): Tick => n as Tick;

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}
export const vec2 = (x: number, y: number): Vec2 => ({ x, y });

export type EntityKind = 'shard' | 'mote' | 'wave' | 'debris' | 'echo';

export type TierNumber = 1 | 2 | 3 | 4 | 5 | 6;

export interface Shard {
  readonly id: EntityId;
  readonly playerId: PlayerId;
  pos: Vec2;
  vel: Vec2;
  rot: number;
  aether: number;
  tier: TierNumber;
  pulseCharge: number; // 0..100
  cosmeticId: number; // 1..30
  alive: boolean;
}

// ÆON v5 — additions below the foundational block. Entity structs for the
// remaining four entity kinds, per THE ÆON GAME — CONCRETE DESIGN
// SPECIFICATION (decision logged in docs/decisions-log.md, D-002).

/** A static ÆTHER particle; despawns after MOTE_DESPAWN_MS if uncollected. */
export interface Mote {
  readonly id: EntityId;
  pos: Vec2;
  value: number; // 1..10 ÆTHER granted on pickup
  readonly spawnTick: Tick;
}

/** An active PULSE ring expanding from a shard's former position. */
export interface Wave {
  readonly id: EntityId;
  readonly center: Vec2; // fixed at emit time
  radius: number; // grows each tick
  readonly growthRate: number; // px/tick, from emitter tier
  lifeTicks: number; // remaining ticks before dissipation
  readonly emitterId: PlayerId; // cannot self-damage
  readonly lethalTier: TierNumber; // kills shards of this tier or smaller
}

/** Scattered ÆTHER from a killed shard; higher value, 30s despawn. */
export interface Debris {
  readonly id: EntityId;
  pos: Vec2;
  value: number;
  readonly spawnTick: Tick;
  scatterVel: Vec2; // decays to zero over 1 second
}

/** Meta-currency floater; identical struct shape to Debris, kind = echo. */
export interface Echo {
  readonly id: EntityId;
  pos: Vec2;
  value: number;
  readonly spawnTick: Tick;
  scatterVel: Vec2;
}
