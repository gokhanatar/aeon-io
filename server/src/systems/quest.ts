// ÆON v5 — Daily quest system. Three rotating quests, reset at 00:00 UTC
// (GLOBAL TIME HANDLING); rewards flow through capQuestGrant (200/day cap).

import type { PlayerId } from '../../../shared/src/types.js';
import {
  QUEST_SURVIVE_T4_MATCHES,
  QUEST_SURVIVE_T4_REWARD,
  QUEST_PULSE_HITS_T3,
  QUEST_PULSE_HITS_REWARD,
  QUEST_WIN_REWARD,
} from '../../../shared/src/constants.js';

export type QuestId = 'survive-t4' | 'pulse-t3' | 'win';

export interface QuestDef {
  id: QuestId;
  target: number;
  rewardEcho: number;
}

export const DAILY_QUESTS: readonly QuestDef[] = [
  { id: 'survive-t4', target: QUEST_SURVIVE_T4_MATCHES, rewardEcho: QUEST_SURVIVE_T4_REWARD },
  { id: 'pulse-t3', target: QUEST_PULSE_HITS_T3, rewardEcho: QUEST_PULSE_HITS_REWARD },
  { id: 'win', target: 1, rewardEcho: QUEST_WIN_REWARD },
];

export interface QuestProgress {
  utcDay: number; // floor(utcMs / 86_400_000) — the reset bucket
  progress: Record<QuestId, number>;
  claimed: Record<QuestId, boolean>;
  echoGrantedToday: number;
}

/** The UTC day bucket for a timestamp — quests reset when this changes. */
export function utcDayOf(utcMs: number): number {
  return Math.floor(utcMs / 86_400_000);
}

export function freshProgress(utcMs: number): QuestProgress {
  return {
    utcDay: utcDayOf(utcMs),
    progress: { 'survive-t4': 0, 'pulse-t3': 0, win: 0 },
    claimed: { 'survive-t4': false, 'pulse-t3': false, win: false },
    echoGrantedToday: 0,
  };
}

/** Rolls progress to a new UTC day if needed (no double-reset on DST/travel:
 *  the bucket is pure UTC arithmetic). */
export function rollover(p: QuestProgress, nowUtcMs: number): QuestProgress {
  return p.utcDay === utcDayOf(nowUtcMs) ? p : freshProgress(nowUtcMs);
}

export interface MatchQuestFacts {
  survivedAboveTier4: boolean;
  pulseHitsOnTier3Plus: number;
  won: boolean;
}

/** Advances quest progress from one match's facts; returns completed quests
 *  newly crossing their target (claim happens in the persistence layer). */
export function advanceQuests(
  p: QuestProgress,
  facts: MatchQuestFacts,
): { updated: QuestProgress; completed: QuestDef[] } {
  const updated: QuestProgress = {
    utcDay: p.utcDay,
    progress: { ...p.progress },
    claimed: { ...p.claimed },
    echoGrantedToday: p.echoGrantedToday,
  };
  if (facts.survivedAboveTier4) updated.progress['survive-t4'] += 1;
  updated.progress['pulse-t3'] += facts.pulseHitsOnTier3Plus;
  if (facts.won) updated.progress.win += 1;

  const completed: QuestDef[] = [];
  for (const q of DAILY_QUESTS) {
    if (!updated.claimed[q.id] && updated.progress[q.id] >= q.target) {
      updated.claimed[q.id] = true;
      completed.push(q);
    }
  }
  return { updated, completed };
}

/** Milliseconds until the next 00:00 UTC reset (UI shows local time). */
export function msUntilReset(nowUtcMs: number): number {
  return (utcDayOf(nowUtcMs) + 1) * 86_400_000 - nowUtcMs;
}

export type QuestStore = Map<PlayerId, QuestProgress>;
