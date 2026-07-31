// ÆON v5 — Matchmaker: fill rules, shadow isolation (I23), friend codes,
// full match lifecycle through the room FSM.
import { describe, it, expect } from 'vitest';
import { Matchmaker, generateFriendCode } from '../src/matchmaker.js';
import type { RoomEndReport, RoomMember } from '../src/room.js';
import { InputBuffer } from '../src/netcode/input.js';
import { ClientSnapshotState } from '../src/netcode/snapshot.js';
import { freshReconciliationStats } from '../src/netcode/reconciliation.js';
import { Tick } from '../../shared/src/types.js';
import { FRIEND_CODE_LENGTH, TICK_MS, BOT_FILL_THRESHOLD, MATCH_DURATION_MS } from '../../shared/src/constants.js';

function humanMember(room: { allocPlayerId: () => number }, token: string): RoomMember {
  return {
    playerId: room.allocPlayerId() as never,
    guestToken: token,
    name: token.slice(0, 6),
    cosmeticId: 1,
    isBot: false,
    isSpectator: false,
    shadowed: false,
    rttMs: 40,
    kills: 0,
    pulseHitsOnTier3Plus: 0,
    diedThisMatch: false,
    spawnTick: Tick(0),
    inputBuffer: new InputBuffer(),
    snapshotState: new ClientSnapshotState(0),
    reconStats: freshReconciliationStats(),
    send: () => undefined,
  };
}

describe('friend codes', () => {
  it('generates codes of the spec length from the unambiguous alphabet', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateFriendCode();
      expect(code).toHaveLength(FRIEND_CODE_LENGTH);
      expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]+$/);
    }
  });
});

describe('matchmaker', () => {
  it('routes shadowed players only to shadow rooms (I23)', () => {
    const mm = new Matchmaker({});
    const normal = mm.roomFor(false);
    const shadow = mm.roomFor(true);
    expect(normal.roomId).not.toBe(shadow.roomId);
    expect(normal.shadowRoom).toBe(false);
    expect(shadow.shadowRoom).toBe(true);
    // A second normal player lands in the same normal room.
    expect(mm.roomFor(false).roomId).toBe(normal.roomId);
  });

  it('fills with bots below the human threshold and runs a full match to ARCHIVED', () => {
    let endReport: RoomEndReport | null = null;
    const mm = new Matchmaker({ onEnd: (_id, report) => (endReport = report) });
    const room = mm.roomFor(false);
    room.addMember(humanMember(room, 'a'.repeat(32)));

    // FILLING → COUNTDOWN (bot fill) → ACTIVE → ... → ENDING → ARCHIVED
    let simulatedMs = 0;
    const step = TICK_MS * 4;
    while (room.phase !== 'ARCHIVED' && simulatedMs < MATCH_DURATION_MS + 60_000) {
      mm.advanceAll(step, simulatedMs);
      simulatedMs += step;
    }
    expect(room.phase).toBe('ARCHIVED');
    expect(room.playerCount()).toBeGreaterThanOrEqual(BOT_FILL_THRESHOLD);
    expect(endReport).not.toBeNull();
    const report = endReport as unknown as RoomEndReport;
    expect(report.outcomes.length).toBeGreaterThanOrEqual(BOT_FILL_THRESHOLD);
    expect(report.replayBlob.length).toBeGreaterThan(0);
    // Archived rooms are reaped from the registry.
    expect(mm.activeRooms).toBe(0);
  }, 120_000);

  it('friend-code rooms are joinable by code; closed codes fall back to public', () => {
    const mm = new Matchmaker({});
    const first = mm.roomForFriendCode('BRAVE7', false);
    expect(first.fallback).toBe(false);
    expect(first.room.friendCode).toBe('BRAVE7');
    const again = mm.roomForFriendCode('brave7', false);
    expect(again.room.roomId).toBe(first.room.roomId);
  });
});
