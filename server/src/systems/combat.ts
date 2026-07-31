// ÆON v5 — Combat system: pulse firing, wave growth, lethal hit-tests,
// death → debris scatter + echo drop. Budget ≤0.4ms/tick.
// A shard is killed if a WAVE of lethal-tier ≥ its tier intersects it;
// the wave cannot damage its own emitter (DoD #209).

import type { World } from '../world.js';
import type { PlayerId, TierNumber, Shard } from '../../../shared/src/types.js';
import { stepWave, waveHitsShard, radiusForTier } from '../../../shared/src/physics.js';
import { vNorm } from '../../../shared/src/math.js';
import {
  PULSE_GROWTH_PX_PER_TICK_BY_TIER,
  PULSE_MAX_RADIUS_BY_TIER,
  PULSE_LETHAL_TIER_BY_EMITTER_TIER,
  DEBRIS_MIN_PIECES,
  DEBRIS_MAX_PIECES,
  DEBRIS_SCATTER_SPEED_PX_S,
  ECHO_ON_KILL,
  TICK_MS,
  SPAWN_PROTECTION_MS,
} from '../../../shared/src/constants.js';
import { Tick } from '../../../shared/src/types.js';

const SPAWN_PROTECTION_TICKS = SPAWN_PROTECTION_MS / TICK_MS;

export interface CombatInput {
  /** True on the tick the pulse button transitioned from up to down. */
  pulsePressed: boolean;
}

/** Ticks in which each player spawned — used for spawn protection (DoD #81). */
export type SpawnTicks = ReadonlyMap<PlayerId, Tick>;

/** Fires charged pulses, grows waves, resolves lethal intersections. */
export function combatSystem(
  world: World,
  inputs: ReadonlyMap<PlayerId, CombatInput>,
  spawnTicks: SpawnTicks,
): void {
  // 1. Fire pulses (rising edge + full charge → WAVE from current position).
  for (const shard of world.sortedShards()) {
    if (!shard.alive) continue;
    const input = inputs.get(shard.playerId);
    if (input?.pulsePressed && shard.pulseCharge >= 100) {
      const tier = shard.tier as TierNumber;
      const growth = PULSE_GROWTH_PX_PER_TICK_BY_TIER[tier];
      const maxRadius = PULSE_MAX_RADIUS_BY_TIER[tier];
      const lifeTicks = Math.ceil(maxRadius / growth) + 4; // brief dissipation tail
      world.spawnWave(shard, growth, lifeTicks, PULSE_LETHAL_TIER_BY_EMITTER_TIER[tier] as TierNumber);
      shard.pulseCharge = 0;
    }
  }

  // 2. Grow waves; collect expirations after iteration (no mutation mid-query).
  const expired: Shard['id'][] = [];
  for (const wave of world.sortedWaves()) {
    const tierIdx = wave.lethalTier as TierNumber;
    const next = stepWave(
      { radius: wave.radius, lifeTicks: wave.lifeTicks },
      wave.growthRate,
      PULSE_MAX_RADIUS_BY_TIER[tierIdx],
    );
    wave.radius = next.radius;
    wave.lifeTicks = next.lifeTicks;
    if (wave.lifeTicks <= 0) expired.push(wave.id);
  }
  for (const id of expired) world.despawn(id);

  // 3. Lethal hit-tests (wave annulus vs shard circle).
  for (const wave of world.sortedWaves()) {
    for (const shard of world.sortedShards()) {
      if (!shard.alive) continue;
      if (shard.playerId === wave.emitterId) continue; // no self-damage (I-spec)
      if (shard.tier > wave.lethalTier) continue; // tier rule
      const spawnTick = spawnTicks.get(shard.playerId);
      if (spawnTick !== undefined && world.tick - spawnTick < SPAWN_PROTECTION_TICKS) continue;
      if (waveHitsShard(wave.center, wave.radius, shard.pos, radiusForTier(shard.tier as TierNumber))) {
        killShard(world, shard, wave.emitterId);
      }
    }
  }
}

/** Kills a shard: emits the kill event, scatters DEBRIS (1-12 pieces
 *  proportional to ÆTHER, DoD #210) and the killer's ECHO floater. */
function killShard(world: World, victim: Shard, killer: PlayerId): void {
  victim.alive = false;
  world.kills.push({
    killer,
    victim: victim.playerId,
    victimTier: victim.tier as TierNumber,
    victimAether: victim.aether,
    pos: { x: victim.pos.x, y: victim.pos.y },
    tick: world.tick,
  });

  const pieces = Math.max(
    DEBRIS_MIN_PIECES,
    Math.min(DEBRIS_MAX_PIECES, Math.floor(victim.aether / 300) + 1),
  );
  const perPiece = Math.min(255, Math.max(1, Math.floor((victim.aether * 0.6) / pieces)));
  for (let i = 0; i < pieces; i++) {
    // Deterministic scatter direction from the room RNG (LAW 2).
    const dir = vNorm({ x: world.rng.nextFloat() * 2 - 1, y: world.rng.nextFloat() * 2 - 1 });
    world.spawnDebris(victim.pos, perPiece, {
      x: dir.x * DEBRIS_SCATTER_SPEED_PX_S,
      y: dir.y * DEBRIS_SCATTER_SPEED_PX_S,
    });
  }
  const echoDir = vNorm({ x: world.rng.nextFloat() * 2 - 1, y: world.rng.nextFloat() * 2 - 1 });
  world.spawnEcho(victim.pos, ECHO_ON_KILL, killer, {
    x: echoDir.x * DEBRIS_SCATTER_SPEED_PX_S * 0.5,
    y: echoDir.y * DEBRIS_SCATTER_SPEED_PX_S * 0.5,
  });
}
