// ÆON v5 — Area-of-interest culling (STRIDE I): each client receives only
// entities within its AoI radius, capped per kind so every outbound frame
// stays under the 2KB budget (D-004). Farthest entities are trimmed first.

import type { World } from '../world.js';
import type { Shard, Mote, Wave, Debris, Echo, PlayerId } from '../../../shared/src/types.js';
import { vDistSq } from '../../../shared/src/math.js';
import {
  AOI_RADIUS_PX,
  AOI_MAX_SHARDS,
  AOI_MAX_WAVES,
  AOI_MAX_MOTES,
  AOI_MAX_DEBRIS,
  AOI_MAX_ECHOES,
} from '../../../shared/src/constants.js';

export interface InterestSet {
  shards: Shard[];
  motes: Mote[];
  waves: Wave[];
  debris: Debris[];
  echoes: Echo[];
}

const R2 = AOI_RADIUS_PX * AOI_RADIUS_PX;

function nearestN<T extends { pos?: { x: number; y: number }; center?: { x: number; y: number } }>(
  items: readonly T[],
  center: { x: number; y: number },
  cap: number,
): T[] {
  const within = items.filter((it) => {
    const p = it.pos ?? it.center;
    return p !== undefined && vDistSq(p, center) <= R2;
  });
  if (within.length <= cap) return within;
  return within
    .map((it) => ({ it, d: vDistSq((it.pos ?? it.center) as { x: number; y: number }, center) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, cap)
    .map((x) => x.it);
}

/** Computes the entity set a given player may see this tick. The player's
 *  own shard is always included (never culled). */
export function interestFor(world: World, playerId: PlayerId): InterestSet {
  const self = world.shardByPlayer(playerId);
  const center = self ? self.pos : { x: 2000, y: 2000 };

  const shards = nearestN(world.sortedShards(), center, AOI_MAX_SHARDS);
  if (self && !shards.some((s) => s.id === self.id)) shards.push(self);

  return {
    shards,
    motes: nearestN(world.sortedMotes(), center, AOI_MAX_MOTES),
    waves: nearestN(world.sortedWaves(), center, AOI_MAX_WAVES),
    debris: nearestN(world.sortedDebris(), center, AOI_MAX_DEBRIS),
    echoes: nearestN(world.sortedEchoes(), center, AOI_MAX_ECHOES),
  };
}
