// ÆON v5 — Collision system. Spatial-hash broad phase for pickups
// (mote/debris/echo vs shard). Budget ≤1.2ms/tick at 50 CCU.

import { World, SpatialHash } from '../world.js';
import { EntityId } from '../../../shared/src/types.js';
import { radiusForTier, tierForAether } from '../../../shared/src/physics.js';
import { circlesOverlap } from '../../../shared/src/math.js';

const MOTE_PICKUP_RADIUS = 6;

/** Resolves pickups: shards absorb motes/debris (ÆTHER) and their own
 *  echo floaters (meta-currency). Tier is re-derived after gains. */
export function collisionSystem(world: World): void {
  const hash = new SpatialHash(128);
  const moteIds = new Set<EntityId>();
  const debrisIds = new Set<EntityId>();
  const echoIds = new Set<EntityId>();

  for (const m of world.sortedMotes()) {
    hash.insert(m.id, m.pos.x, m.pos.y);
    moteIds.add(m.id);
  }
  for (const d of world.sortedDebris()) {
    hash.insert(d.id, d.pos.x, d.pos.y);
    debrisIds.add(d.id);
  }
  for (const e of world.sortedEchoes()) {
    hash.insert(e.id, e.pos.x, e.pos.y);
    echoIds.add(e.id);
  }

  for (const shard of world.sortedShards()) {
    if (!shard.alive) continue;
    const r = radiusForTier(shard.tier);
    for (const id of hash.queryNear(shard.pos.x, shard.pos.y)) {
      if (moteIds.has(id)) {
        const mote = world.motes.get(id);
        if (mote && circlesOverlap(shard.pos, r, mote.pos, MOTE_PICKUP_RADIUS)) {
          shard.aether = Math.min(65535, shard.aether + mote.value);
          shard.tier = tierForAether(shard.aether);
          world.pickups.push({
            player: shard.playerId,
            kind: 'mote',
            value: mote.value,
            tick: world.tick,
          });
          world.despawn(id);
          moteIds.delete(id);
        }
      } else if (debrisIds.has(id)) {
        const d = world.debris.get(id);
        if (d && circlesOverlap(shard.pos, r, d.pos, MOTE_PICKUP_RADIUS)) {
          shard.aether = Math.min(65535, shard.aether + d.value);
          shard.tier = tierForAether(shard.aether);
          world.pickups.push({
            player: shard.playerId,
            kind: 'debris',
            value: d.value,
            tick: world.tick,
          });
          world.despawn(id);
          debrisIds.delete(id);
        }
      } else if (echoIds.has(id)) {
        const e = world.echoes.get(id);
        const owner = world.echoOwners.get(id);
        // Echo floaters credit only their owner (economy closure, D-007).
        if (
          e &&
          owner === shard.playerId &&
          circlesOverlap(shard.pos, r, e.pos, MOTE_PICKUP_RADIUS)
        ) {
          world.pickups.push({
            player: shard.playerId,
            kind: 'echo',
            value: e.value,
            tick: world.tick,
          });
          world.despawn(id);
          echoIds.delete(id);
        }
      }
    }
  }
}
