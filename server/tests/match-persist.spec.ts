// ÆON v5 — Full match-end persistence path: a real room plays a complete
// match through the matchmaker, and the resulting report is persisted
// exactly as the server entry point does it (DoD #24, #60, #71).
import { describe, it, expect, beforeEach } from 'vitest';
import type { Db } from '../src/persistence/db.js';
import { openMemoryDb } from '../src/persistence/db.js';
import { seedCosmetics } from '../src/persistence/cosmetics.js';
import { ensureAccount } from '../src/persistence/accounts.js';
import { balanceOf } from '../src/persistence/economy.js';
import { replayBlobFor } from '../src/persistence/matches.js';
import { persistMatchEnd } from '../src/match-persist.js';
import { Matchmaker } from '../src/matchmaker.js';
import type { RoomEndReport, RoomMember } from '../src/room.js';
import { InputBuffer } from '../src/netcode/input.js';
import { ClientSnapshotState } from '../src/netcode/snapshot.js';
import { freshReconciliationStats } from '../src/netcode/reconciliation.js';
import { parseReplayBlob } from '../src/anticheat/audit.js';
import { Tick } from '../../shared/src/types.js';
import { TICK_MS, MATCH_DURATION_MS, ECHO_MAX_PER_MATCH_TOTAL } from '../../shared/src/constants.js';

const HUMAN_TOKEN = 'b'.repeat(32);
let db: Db;

beforeEach(() => {
  db = openMemoryDb();
  seedCosmetics(db);
  ensureAccount(db, HUMAN_TOKEN, 'TR');
});

function humanMember(room: { allocPlayerId: () => number }, token: string): RoomMember {
  return {
    playerId: room.allocPlayerId() as never,
    guestToken: token,
    name: 'tester',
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

describe('match-end persistence (full pipeline)', () => {
  it('plays a real match and writes match, participants, replay blob and ledger', () => {
    let report: RoomEndReport | null = null;
    const mm = new Matchmaker({ onEnd: (_id, r) => (report = r) });
    const room = mm.roomFor(false);
    const human = humanMember(room, HUMAN_TOKEN);
    room.addMember(human);

    let simulatedMs = 0;
    const step = TICK_MS * 4;
    while (room.phase !== 'ARCHIVED' && simulatedMs < MATCH_DURATION_MS + 60_000) {
      mm.advanceAll(step, simulatedMs);
      simulatedMs += step;
    }
    expect(report).not.toBeNull();
    const finished = report as unknown as RoomEndReport;

    // Only the human resolves to an account; bots return null (skipped).
    const tokenOf = (playerId: number): string | null =>
      playerId === (human.playerId as number) ? HUMAN_TOKEN : null;

    const result = persistMatchEnd(db, finished, tokenOf, Date.now() - finished.durationMs);

    // Match row + replay blob round-trip deterministically (LAW 12, I24).
    const blob = replayBlobFor(db, finished.matchId);
    expect(blob).not.toBeNull();
    const parsed = parseReplayBlob(blob as Buffer);
    expect(parsed.matchId).toBe(finished.matchId);
    expect(parsed.protocolVersion).toBe(5);
    expect(parsed.inputs.length).toBeGreaterThan(0);

    // Exactly one participant (the human); bots are not accounts.
    expect(result.participantsWritten).toBe(1);
    const participant = db
      .prepare('SELECT placement, kills, echo_earned FROM match_participants WHERE match_id = ?')
      .get(finished.matchId) as { placement: number; kills: number; echo_earned: number };
    expect(participant.placement).toBeGreaterThanOrEqual(1);

    // Ledger + balance agree with the grants, and stay inside the closure bound.
    expect(result.echoTotal).toBeLessThanOrEqual(ECHO_MAX_PER_MATCH_TOTAL);
    expect(balanceOf(db, HUMAN_TOKEN)).toBe(result.echoTotal);
    const ledgerSum = (
      db
        .prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM echo_ledger WHERE guest_token = ?')
        .get(HUMAN_TOKEN) as { total: number }
    ).total;
    expect(ledgerSum).toBe(result.echoTotal);
    expect(participant.echo_earned).toBe(result.echoTotal);

    // The match is marked completed, not left 'active' (crash-recovery hygiene).
    const status = (
      db.prepare('SELECT status FROM matches WHERE match_id = ?').get(finished.matchId) as {
        status: string;
      }
    ).status;
    expect(status).toBe('completed');
  }, 120_000);

  it('never throws when the database rejects the write', () => {
    const broken = openMemoryDb();
    broken.close(); // force every statement to fail
    const fakeReport: RoomEndReport = {
      matchId: 'a'.repeat(32) as never,
      durationMs: 1000,
      outcomes: [],
      grants: [],
      winner: null,
      replayBlob: Buffer.from('x'),
    };
    const result = persistMatchEnd(broken, fakeReport, () => null, Date.now());
    expect(result).toEqual({ grantsWritten: 0, participantsWritten: 0, echoTotal: 0 });
  });
});
