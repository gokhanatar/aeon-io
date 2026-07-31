// ÆON v5 — Clip detector (LAW 16): flags clip-worthy moments so the client
// can offer "save clip" and replays can be tagged. Kinds match the wire
// codes of SERVER_CLIP_DETECTED (0x27).

import type { World } from '../world.js';
import type { PlayerId } from '../../../shared/src/types.js';
import { TICK_MS, MATCH_DURATION_MS } from '../../../shared/src/constants.js';

export const CLIP_KIND = {
  multikill: 1,
  comeback: 2,
  lastsecond: 3,
  streak: 4,
  perfectround: 5,
  neardeath: 6,
  giantslayer: 7,
} as const;

export type ClipKind = keyof typeof CLIP_KIND;

export interface ClipEvent {
  player: PlayerId;
  kind: ClipKind;
  kindCode: number;
  tick: number;
}

const MULTIKILL_WINDOW_TICKS = 4000 / TICK_MS; // 2 kills within 4s
const STREAK_THRESHOLD = 5;
const LAST_SECOND_WINDOW_MS = 5000;

/** Per-room rolling state for clip detection. */
export class ClipDetector {
  private readonly recentKills = new Map<PlayerId, number[]>(); // kill ticks
  private readonly streaks = new Map<PlayerId, number>();
  private previousTopPlayer: PlayerId | null = null;

  /** Records the previous round's #1 for giant-slayer detection. */
  setPreviousTop(player: PlayerId | null): void {
    this.previousTopPlayer = player;
  }

  /** Consumes this tick's kill events; returns any detected clip moments. */
  onTick(world: World, matchElapsedMs: number): ClipEvent[] {
    const out: ClipEvent[] = [];
    for (const kill of world.kills) {
      const ticks = this.recentKills.get(kill.killer) ?? [];
      ticks.push(world.tick);
      while (ticks.length > 0 && world.tick - (ticks[0] as number) > MULTIKILL_WINDOW_TICKS) {
        ticks.shift();
      }
      this.recentKills.set(kill.killer, ticks);
      const streak = (this.streaks.get(kill.killer) ?? 0) + 1;
      this.streaks.set(kill.killer, streak);
      this.streaks.set(kill.victim, 0);

      if (ticks.length >= 2) {
        out.push({
          player: kill.killer,
          kind: 'multikill',
          kindCode: CLIP_KIND.multikill,
          tick: world.tick,
        });
      }
      if (streak === STREAK_THRESHOLD) {
        out.push({
          player: kill.killer,
          kind: 'streak',
          kindCode: CLIP_KIND.streak,
          tick: world.tick,
        });
      }
      if (MATCH_DURATION_MS - matchElapsedMs <= LAST_SECOND_WINDOW_MS) {
        out.push({
          player: kill.killer,
          kind: 'lastsecond',
          kindCode: CLIP_KIND.lastsecond,
          tick: world.tick,
        });
      }
      // Giant-slayer: beating the previous round's #1 (shareable moment #8).
      if (this.previousTopPlayer !== null && kill.victim === this.previousTopPlayer) {
        out.push({
          player: kill.killer,
          kind: 'giantslayer',
          kindCode: CLIP_KIND.giantslayer,
          tick: world.tick,
        });
      }
      // Comeback: killer is the smallest alive tier and killed a larger tier
      // (HP-less design: "tier disadvantage kill" is ÆON's comeback form).
      const killerShard = world.shardByPlayer(kill.killer);
      if (killerShard && killerShard.tier < kill.victimTier) {
        out.push({
          player: kill.killer,
          kind: 'comeback',
          kindCode: CLIP_KIND.comeback,
          tick: world.tick,
        });
      }
    }
    return out;
  }

  /** End-of-match detections: perfect round (winner never died this match). */
  onMatchEnd(winner: PlayerId | null, winnerDied: boolean, finalTick: number): ClipEvent[] {
    if (winner !== null && !winnerDied) {
      return [
        { player: winner, kind: 'perfectround', kindCode: CLIP_KIND.perfectround, tick: finalTick },
      ];
    }
    return [];
  }

  /** Near-death survival: victim-to-be escaped a lethal wave by a margin —
   *  detected when a wave dissipates having been within 12px of a smaller-
   *  tier shard at its maximum radius. Called by the room each tick with
   *  precomputed near-miss players. */
  onNearMiss(players: readonly PlayerId[], tick: number): ClipEvent[] {
    return players.map((p) => ({
      player: p,
      kind: 'neardeath' as ClipKind,
      kindCode: CLIP_KIND.neardeath,
      tick,
    }));
  }
}
