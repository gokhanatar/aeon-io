// ÆON v5 — render-layer view-model types. These mirror the subset of world
// state the client needs to draw a frame; they are intentionally decoupled
// from the network/simulation entity shapes so the renderer never depends
// on protocol details.

export interface RenderShard {
  id: number;
  playerId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  tier: number;
  aether: number;
  pulseCharge: number;
  cosmeticId: number;
  alive: boolean;
  isSelf: boolean;
}

export type RenderPointKind = 'mote' | 'debris' | 'echo';

export interface RenderPoint {
  id: number;
  x: number;
  y: number;
  value: number;
  kind: RenderPointKind;
}

export interface RenderWave {
  id: number;
  cx: number;
  cy: number;
  radius: number;
  lethalTier: number;
}

export interface WorldView {
  selfId: number;
  shards: RenderShard[];
  motes: RenderPoint[];
  waves: RenderWave[];
  debris: RenderPoint[];
  echoes: RenderPoint[];
  matchRemainingMs: number;
}
