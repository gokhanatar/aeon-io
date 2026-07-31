// ÆON v5 — Movement system. Applies each player's latest validated input
// cursor via shared deterministic physics (LAW 1, LAW 2). Budget ≤0.3ms/tick.

import type { World } from '../world.js';
import type { PlayerId, Vec2, TierNumber } from '../../../shared/src/types.js';
import { stepShard, stepPulseCharge } from '../../../shared/src/physics.js';
import { PULSE_CHARGE_MS_BY_TIER } from '../../../shared/src/constants.js';

export interface MovementInput {
  cursor: Vec2;
  accelMultiplier: number; // 1.1 during the 200ms onboarding window, else 1
}

/** Advances every alive shard toward its player's cursor; charges pulses.
 *  Charge is paused while the player's previous wave is still active (D-006). */
export function movementSystem(world: World, inputs: ReadonlyMap<PlayerId, MovementInput>): void {
  const activeWaveEmitters = new Set<PlayerId>();
  for (const w of world.waves.values()) activeWaveEmitters.add(w.emitterId);

  for (const shard of world.sortedShards()) {
    if (!shard.alive) continue;
    const input = inputs.get(shard.playerId);
    const cursor = input?.cursor ?? shard.pos;
    const next = stepShard(
      { pos: shard.pos, vel: shard.vel },
      cursor,
      shard.tier as TierNumber,
      input?.accelMultiplier ?? 1,
    );
    shard.pos = next.pos;
    shard.vel = next.vel;
    if (!activeWaveEmitters.has(shard.playerId)) {
      shard.pulseCharge = stepPulseCharge(
        shard.pulseCharge,
        PULSE_CHARGE_MS_BY_TIER[shard.tier as TierNumber],
      );
    }
  }
}
