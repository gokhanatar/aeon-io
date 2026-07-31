// ÆON v5 — Decay system: expired motes/debris/echoes despawn; scatter
// velocities integrate and decay; periodic mote replenishment.

import type { World } from '../world.js';
import type { EntityId } from '../../../shared/src/types.js';
import { stepScatter } from '../../../shared/src/physics.js';
import {
  MOTE_DESPAWN_MS,
  DEBRIS_DESPAWN_MS,
  ECHO_DESPAWN_MS,
  TICK_MS,
  MOTES_PER_MINUTE,
} from '../../../shared/src/constants.js';

const MOTE_DESPAWN_TICKS = MOTE_DESPAWN_MS / TICK_MS;
const DEBRIS_DESPAWN_TICKS = DEBRIS_DESPAWN_MS / TICK_MS;
const ECHO_DESPAWN_TICKS = ECHO_DESPAWN_MS / TICK_MS;
const TICKS_PER_MOTE_SPAWN = Math.round((60_000 / MOTES_PER_MINUTE) / TICK_MS); // 20

/** Advances scatter physics, expires stale entities, replenishes motes. */
export function decaySystem(world: World): void {
  const toRemove: EntityId[] = [];

  for (const m of world.sortedMotes()) {
    if (world.tick - m.spawnTick >= MOTE_DESPAWN_TICKS) toRemove.push(m.id);
  }
  for (const d of world.sortedDebris()) {
    const next = stepScatter({ pos: d.pos, scatterVel: d.scatterVel });
    d.pos = next.pos;
    d.scatterVel = next.scatterVel;
    if (world.tick - d.spawnTick >= DEBRIS_DESPAWN_TICKS) toRemove.push(d.id);
  }
  for (const e of world.sortedEchoes()) {
    const next = stepScatter({ pos: e.pos, scatterVel: e.scatterVel });
    e.pos = next.pos;
    e.scatterVel = next.scatterVel;
    if (world.tick - e.spawnTick >= ECHO_DESPAWN_TICKS) toRemove.push(e.id);
  }
  for (const id of toRemove) world.despawn(id);

  // 60 motes per minute → one every 20 ticks (spec: THE LOOP).
  if (world.tick % TICKS_PER_MOTE_SPAWN === 0 && world.tick > 0) {
    world.spawnMote();
  }
}
