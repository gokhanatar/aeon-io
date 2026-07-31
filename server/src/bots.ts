// ÆON v5 — Bot players: fill rooms below BOT_FILL_THRESHOLD humans.
// Bot skill is bracket-calibrated, never region-dependent (GLOBAL FAIRNESS).
// Bot behavior is driven by the room RNG → deterministic per seed (LAW 2).

import type { World } from './world.js';
import type { PlayerId, Vec2, TierNumber } from '../../shared/src/types.js';
import { vDistSq } from '../../shared/src/math.js';
import { PULSE_MAX_RADIUS_BY_TIER } from '../../shared/src/constants.js';
import { generateFallbackName } from '../../shared/src/moderation/profanity.js';

export interface BotBrain {
  playerId: PlayerId;
  name: string;
  /** 0..1 — reaction quality; calibrated to the room's skill bracket. */
  skill: number;
  wanderTarget: Vec2 | null;
  retargetAtTick: number;
}

export function createBot(playerId: PlayerId, skill: number): BotBrain {
  return {
    playerId,
    name: generateFallbackName(playerId),
    skill,
    wanderTarget: null,
    retargetAtTick: 0,
  };
}

export interface BotDecision {
  cursor: Vec2;
  pulsePressed: boolean;
}

/** One tick of bot decision-making: seek the nearest mote (or debris),
 *  fire a fully-charged pulse when a killable shard is inside range. */
export function decideBot(world: World, bot: BotBrain): BotDecision {
  const self = world.shardByPlayer(bot.playerId);
  if (!self || !self.alive) return { cursor: { x: 2000, y: 2000 }, pulsePressed: false };

  // Target: nearest mote/debris, with occasional RNG wander (humanizing).
  let best: Vec2 | null = null;
  let bestD = Infinity;
  for (const m of world.sortedMotes()) {
    const d = vDistSq(self.pos, m.pos);
    if (d < bestD) {
      bestD = d;
      best = m.pos;
    }
  }
  for (const d of world.sortedDebris()) {
    const dist = vDistSq(self.pos, d.pos);
    if (dist < bestD) {
      bestD = dist;
      best = d.pos;
    }
  }
  if (best === null || world.tick >= bot.retargetAtTick) {
    if (bot.wanderTarget === null || world.tick >= bot.retargetAtTick) {
      bot.wanderTarget = {
        x: world.rng.nextFloat() * 4000,
        y: world.rng.nextFloat() * 4000,
      };
      bot.retargetAtTick = world.tick + world.rng.nextIntRange(40, 120);
    }
    if (best === null) best = bot.wanderTarget;
  }

  // Aim error inversely proportional to skill (bracket-fair challenge).
  const err = (1 - bot.skill) * 80;
  const cursor = {
    x: (best as Vec2).x + (world.rng.nextFloat() * 2 - 1) * err,
    y: (best as Vec2).y + (world.rng.nextFloat() * 2 - 1) * err,
  };

  // Pulse: fire when charged and a lethal-tier target sits inside 70% of
  // max pulse radius; low-skill bots hesitate (skill-scaled chance).
  let pulsePressed = false;
  if (self.pulseCharge >= 100) {
    const range = PULSE_MAX_RADIUS_BY_TIER[self.tier as TierNumber] * 0.7;
    for (const other of world.sortedShards()) {
      if (other.playerId === self.playerId || !other.alive) continue;
      if (other.tier > self.tier) continue;
      if (vDistSq(self.pos, other.pos) <= range * range) {
        pulsePressed = world.rng.nextFloat() < 0.3 + 0.7 * bot.skill;
        break;
      }
    }
  }
  return { cursor, pulsePressed };
}
