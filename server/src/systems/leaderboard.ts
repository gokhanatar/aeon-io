// ÆON v5 — Leaderboard system: per-room ranking. Ties break by earlier
// spawn time, then deterministic player-ID hash (edge-case catalog).

import type { World } from '../world.js';
import type { PlayerId } from '../../../shared/src/types.js';
import { Tick } from '../../../shared/src/types.js';

export interface LeaderboardRow {
  playerId: PlayerId;
  aether: number;
  tier: number;
  alive: boolean;
}

/** Deterministic 32-bit hash of a player id (tiebreak of last resort). */
function idHash(id: number): number {
  let h = id >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Ranks players: alive first, then by ÆTHER desc, then earlier spawn,
 *  then ID hash. Stable and deterministic (I8). */
export function computeLeaderboard(
  world: World,
  spawnTicks: ReadonlyMap<PlayerId, Tick>,
): LeaderboardRow[] {
  const rows: LeaderboardRow[] = world
    .sortedShards()
    .map((s) => ({ playerId: s.playerId, aether: s.aether, tier: s.tier, alive: s.alive }));
  rows.sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (b.aether !== a.aether) return b.aether - a.aether;
    const sa = spawnTicks.get(a.playerId) ?? Tick(0);
    const sb = spawnTicks.get(b.playerId) ?? Tick(0);
    if (sa !== sb) return sa - sb;
    return idHash(a.playerId) - idHash(b.playerId);
  });
  return rows;
}
