// ÆON v5 — One room = one arena = one game loop. Explicit FSM (LAW 10):
// IDLE → FILLING → COUNTDOWN → ACTIVE → ENDING → ARCHIVED. Fixed-timestep
// accumulator at 20Hz; the tick body is wrapped at the room boundary
// (ERROR HANDLING DOCTRINE) so one bad tick can never crash the process.

import { randomUUID } from 'node:crypto';
import { World } from './world.js';
import type { PlayerId, TierNumber, Vec2 } from '../../shared/src/types.js';
import { MatchId, Tick } from '../../shared/src/types.js';
import { movementSystem, type MovementInput } from './systems/movement.js';
import { collisionSystem } from './systems/collision.js';
import { combatSystem, type CombatInput } from './systems/combat.js';
import { decaySystem } from './systems/decay.js';
import { computeLeaderboard } from './systems/leaderboard.js';
import { ClipDetector, type ClipEvent } from './systems/clip-detector.js';
import { computeMatchGrants, type EchoGrant, type MatchOutcome } from './systems/economy.js';
import { InputBuffer } from './netcode/input.js';
import { ClientSnapshotState, buildFull, buildDelta } from './netcode/snapshot.js';
import {
  freshReconciliationStats,
  nextSnapshotSeq,
  recordAck,
  type ReconciliationStats,
} from './netcode/reconciliation.js';
import { MatchAuditor } from './anticheat/audit.js';
import { createBot, decideBot, type BotBrain } from './bots.js';
import { encode, MessageType } from '../../shared/src/protocol.js';
import {
  TICK_MS,
  MATCH_DURATION_MS,
  INITIAL_MOTES,
  ROOM_MAX_PLAYERS,
  BOT_FILL_THRESHOLD,
  COUNTDOWN_SECONDS,
  MATCH_END_LINGER_MS,
  HIGH_LATENCY_THRESHOLD_MS,
  SNAPSHOT_FALLBACK_HZ,
} from '../../shared/src/constants.js';

export type RoomPhase = 'IDLE' | 'FILLING' | 'COUNTDOWN' | 'ACTIVE' | 'ENDING' | 'ARCHIVED';

const ROOM_TRANSITIONS: Record<RoomPhase, readonly RoomPhase[]> = {
  IDLE: ['FILLING'],
  FILLING: ['COUNTDOWN', 'ARCHIVED'],
  COUNTDOWN: ['ACTIVE'],
  ACTIVE: ['ENDING'],
  ENDING: ['ARCHIVED'],
  ARCHIVED: [],
};

export interface RoomMember {
  playerId: PlayerId;
  guestToken: string;
  name: string;
  cosmeticId: number;
  isBot: boolean;
  isSpectator: boolean;
  shadowed: boolean;
  rttMs: number;
  kills: number;
  pulseHitsOnTier3Plus: number;
  diedThisMatch: boolean;
  spawnTick: Tick;
  inputBuffer: InputBuffer;
  snapshotState: ClientSnapshotState;
  reconStats: ReconciliationStats;
  send: (bytes: Uint8Array) => void;
}

export interface RoomEndReport {
  matchId: MatchId;
  durationMs: number;
  outcomes: (MatchOutcome & { survivedAboveTier4: boolean; pulseHits: number })[];
  grants: EchoGrant[];
  winner: PlayerId | null;
  replayBlob: Buffer;
}

export interface RoomHooks {
  onClip?: (roomId: number, clip: ClipEvent) => void;
  onKill?: (roomId: number, killer: PlayerId, victim: PlayerId, victimTier: number) => void;
  onEnd?: (roomId: number, report: RoomEndReport) => void;
  onTickPanic?: (roomId: number, error: unknown) => void;
  onTickDuration?: (ms: number) => void;
}

let nextRoomNumber = 1;

export class Room {
  readonly roomId: number;
  readonly matchId: MatchId;
  readonly world: World;
  phase: RoomPhase = 'IDLE';
  readonly members = new Map<PlayerId, RoomMember>();
  readonly bots = new Map<PlayerId, BotBrain>();
  readonly spectators = new Set<RoomMember>();
  /** Friend-code rooms are joinable only via their code. */
  friendCode: string | null = null;
  readonly shadowRoom: boolean;

  private accumulatorMs = 0;
  private matchStartUtc = 0;
  private matchElapsedMs = 0;
  private countdownRemainingMs = COUNTDOWN_SECONDS * 1000;
  private endLingerRemainingMs = MATCH_END_LINGER_MS;
  private readonly spawnTicks = new Map<PlayerId, Tick>();
  private readonly clipDetector = new ClipDetector();
  private auditor: MatchAuditor;
  private nextPlayerNumber = 1;
  private snapshotPhaseFlip = false;

  constructor(
    readonly seed: bigint,
    private readonly hooks: RoomHooks,
    opts?: { shadowRoom?: boolean; friendCode?: string | null },
  ) {
    this.roomId = nextRoomNumber++;
    this.matchId = MatchId(randomUUID().replaceAll('-', ''));
    this.world = new World(seed);
    this.shadowRoom = opts?.shadowRoom ?? false;
    this.friendCode = opts?.friendCode ?? null;
    this.auditor = new MatchAuditor(this.matchId, seed, Date.now());
    this.transition('FILLING');
    for (let i = 0; i < INITIAL_MOTES; i++) this.world.spawnMote();
  }

  private transition(next: RoomPhase): void {
    // I25/I26: only declared transitions, only declared states.
    if (!ROOM_TRANSITIONS[this.phase].includes(next)) {
      throw new Error(`illegal room transition ${this.phase} → ${next}`);
    }
    this.phase = next;
  }

  allocPlayerId(): PlayerId {
    return (this.roomId * 1000 + this.nextPlayerNumber++) as PlayerId;
  }

  humanCount(): number {
    let n = 0;
    for (const m of this.members.values()) if (!m.isBot && !m.isSpectator) n++;
    return n;
  }

  playerCount(): number {
    let n = 0;
    for (const m of this.members.values()) if (!m.isSpectator) n++;
    return n;
  }

  hasSpace(): boolean {
    return (
      (this.phase === 'FILLING' || this.phase === 'COUNTDOWN' || this.phase === 'ACTIVE') &&
      this.playerCount() < ROOM_MAX_PLAYERS
    );
  }

  addMember(member: RoomMember): void {
    this.members.set(member.playerId, member);
    if (member.isSpectator) {
      this.spectators.add(member);
      // Spectators own no shard, but they still need the room's current
      // state to render anything at all — send a FULL snapshot immediately
      // so the viewer isn't stuck on a blank field waiting for a delta it
      // has no baseline for (D-049).
      member.snapshotState.invalidateBaseline();
      this.sendSnapshot(member, Date.now());
      return;
    }
    this.world.spawnShard(member.playerId, member.cosmeticId);
    this.spawnTicks.set(member.playerId, this.world.tick);
    member.spawnTick = this.world.tick;
    // The joining client must receive a FULL snapshot next: it is the only
    // message that carries playerId, without which the client cannot find
    // its own shard (D-049).
    member.snapshotState.invalidateBaseline();
    member.send(
      encode({
        type: MessageType.SERVER_MATCH_START,
        matchId: this.matchId,
        roomSeed: this.seed,
        playerCount: this.playerCount(),
        matchEndUTC:
          this.matchStartUtc > 0
            ? this.matchStartUtc + MATCH_DURATION_MS
            : Date.now() + MATCH_DURATION_MS,
      }),
    );
    // Immediately follow MATCH_START with a FULL snapshot so the joining
    // client sees its own shard together with its playerId — the delta
    // format has no playerId field, so without this the client can never
    // identify itself and stays stuck pre-ALIVE (D-049).
    if (!member.isBot) {
      this.sendSnapshot(member, Date.now());
    }
  }

  removeMember(playerId: PlayerId): void {
    const member = this.members.get(playerId);
    if (!member) return;
    this.members.delete(playerId);
    this.spectators.delete(member);
    const shard = this.world.shardByPlayer(playerId);
    if (shard) shard.alive = false;
  }

  fillWithBots(): void {
    // Bots fill when humans are below the threshold (spec: THE LOOP).
    const target = Math.max(BOT_FILL_THRESHOLD, this.playerCount());
    while (this.playerCount() < target) {
      const playerId = this.allocPlayerId();
      const skill = 0.35 + this.world.rng.nextFloat() * 0.4;
      const bot = createBot(playerId, skill);
      this.bots.set(playerId, bot);
      const member: RoomMember = {
        playerId,
        guestToken: `bot-${playerId}`,
        name: bot.name,
        cosmeticId: 1,
        isBot: true,
        isSpectator: false,
        shadowed: false,
        rttMs: 0,
        kills: 0,
        pulseHitsOnTier3Plus: 0,
        diedThisMatch: false,
        spawnTick: this.world.tick,
        inputBuffer: new InputBuffer(),
        snapshotState: new ClientSnapshotState(Date.now()),
        reconStats: freshReconciliationStats(),
        send: () => undefined,
      };
      this.addMember(member);
    }
  }

  onClientAck(playerId: PlayerId, ackSeq: number, nowUtc: number): void {
    const m = this.members.get(playerId);
    if (!m) return;
    if (recordAck(m.reconStats, ackSeq)) {
      m.snapshotState.onAck(ackSeq, m.reconStats.sentSeq, nowUtc);
    }
  }

  /** Advances simulated time; call from the server loop or tests. */
  advance(deltaMs: number, nowUtc: number): void {
    this.accumulatorMs += deltaMs;
    // Missed-tick handling (DoD #27): cap catch-up at 10 ticks, then drop
    // the remainder (a stalled process must not spiral).
    let ticksRun = 0;
    while (this.accumulatorMs >= TICK_MS && ticksRun < 10) {
      this.accumulatorMs -= TICK_MS;
      this.tickOnce(nowUtc);
      ticksRun += 1;
    }
    if (this.accumulatorMs >= TICK_MS) this.accumulatorMs = 0;
  }

  private tickOnce(nowUtc: number): void {
    const started = performance.now();
    try {
      this.tickBody(nowUtc);
    } catch (error) {
      // Room boundary: log, notify, drain — never crash the process.
      this.hooks.onTickPanic?.(this.roomId, error);
      if (this.phase === 'ACTIVE') {
        this.transition('ENDING');
        this.endLingerRemainingMs = 0;
      }
    }
    this.hooks.onTickDuration?.(performance.now() - started);
  }

  private tickBody(nowUtc: number): void {
    switch (this.phase) {
      case 'FILLING': {
        // A watching spectator is reason enough to start: otherwise a room
        // entered only via /?spectate=1 would sit in FILLING forever and the
        // viewer would never see a match (D-049).
        if (this.humanCount() >= 1 || this.spectators.size > 0) {
          this.fillWithBots();
          this.transition('COUNTDOWN');
        }
        return;
      }
      case 'COUNTDOWN': {
        this.countdownRemainingMs -= TICK_MS;
        if (this.countdownRemainingMs <= 0) {
          this.matchStartUtc = nowUtc;
          // No snapshots flow during COUNTDOWN, so every client's baseline is
          // stale by definition when play begins. Forcing a FULL first frame
          // is what lets each client find its own shard (only FULL carries
          // playerId on the wire — D-049).
          for (const member of this.members.values()) {
            member.snapshotState.invalidateBaseline();
          }
          this.transition('ACTIVE');
        }
        return;
      }
      case 'ACTIVE':
        break;
      case 'ENDING': {
        this.endLingerRemainingMs -= TICK_MS;
        if (this.endLingerRemainingMs <= 0) this.transition('ARCHIVED');
        return;
      }
      case 'IDLE':
      case 'ARCHIVED':
        return;
    }

    this.world.tick = Tick(this.world.tick + 1);
    this.world.clearTickEvents();
    this.matchElapsedMs += TICK_MS;

    // 1. Gather inputs (humans from buffers, bots from AI).
    const moveInputs = new Map<PlayerId, MovementInput>();
    const combatInputs = new Map<PlayerId, CombatInput>();
    for (const member of this.members.values()) {
      if (member.isSpectator) continue;
      if (member.isBot) {
        const brain = this.bots.get(member.playerId);
        if (brain) {
          const decision = decideBot(this.world, brain);
          moveInputs.set(member.playerId, { cursor: decision.cursor, accelMultiplier: 1 });
          combatInputs.set(member.playerId, { pulsePressed: decision.pulsePressed });
          this.auditor.record({
            tick: this.world.tick,
            playerId: member.playerId,
            seq: this.world.tick,
            x: decision.cursor.x,
            y: decision.cursor.y,
            buttons: decision.pulsePressed ? 1 : 0,
          });
        }
        continue;
      }
      const consumed = member.inputBuffer.consume(nowUtc);
      if (consumed) {
        moveInputs.set(member.playerId, {
          cursor: consumed.cursor,
          accelMultiplier: consumed.accelMultiplier,
        });
        combatInputs.set(member.playerId, { pulsePressed: consumed.pulsePressed });
        this.auditor.record({
          tick: this.world.tick,
          playerId: member.playerId,
          seq: member.reconStats.sentSeq,
          x: consumed.cursor.x,
          y: consumed.cursor.y,
          buttons: consumed.pulsePressed ? 1 : 0,
        });
      }
    }

    // 2. Systems in declared, deterministic order (I8).
    movementSystem(this.world, moveInputs);
    combatSystem(this.world, combatInputs, this.spawnTicks);
    collisionSystem(this.world);
    decaySystem(this.world);

    // 3. Kill bookkeeping + feed + quest facts.
    for (const kill of this.world.kills) {
      const killer = this.members.get(kill.killer);
      const victim = this.members.get(kill.victim);
      if (killer) {
        killer.kills += 1;
        if (kill.victimTier >= 3) killer.pulseHitsOnTier3Plus += 1;
      }
      if (victim) victim.diedThisMatch = true;
      this.hooks.onKill?.(this.roomId, kill.killer, kill.victim, kill.victimTier);
      const feed = encode({
        type: MessageType.SERVER_KILL_FEED,
        killerPlayerId: kill.killer,
        victimPlayerId: kill.victim,
        victimTier: kill.victimTier,
        timestampMs: nowUtc,
      });
      this.broadcast(feed);
    }

    // 4. Clip detection (LAW 16).
    for (const clip of this.clipDetector.onTick(this.world, this.matchElapsedMs)) {
      this.hooks.onClip?.(this.roomId, clip);
      const target = this.members.get(clip.player);
      target?.send(
        encode({
          type: MessageType.SERVER_CLIP_DETECTED,
          kindCode: clip.kindCode,
          startTickOffset: Math.min(65535, 120),
        }),
      );
    }

    // 5. Snapshots (per-member delta/full; spectators at half rate).
    this.snapshotPhaseFlip = !this.snapshotPhaseFlip;
    for (const member of this.members.values()) {
      if (member.isBot) continue;
      const halfRate =
        member.isSpectator || member.rttMs > 2 * HIGH_LATENCY_THRESHOLD_MS
          ? true
          : 20 <= SNAPSHOT_FALLBACK_HZ; // constant-folded false for 20Hz rooms
      if (halfRate && this.snapshotPhaseFlip) continue;
      this.sendSnapshot(member, nowUtc);
    }

    // 6. End conditions: 6-minute cap OR one player left alive.
    const alive = this.world.aliveShards();
    if (this.matchElapsedMs >= MATCH_DURATION_MS || alive.length <= 1) {
      this.finishMatch();
    }
  }

  private sendSnapshot(member: RoomMember, nowUtc: number): void {
    const seq = nextSnapshotSeq(member.reconStats);
    if (member.snapshotState.needsFull(nowUtc)) {
      member.reconStats.fullResends += 1;
      const { msg, view } = buildFull(this.world, member.playerId, seq, nowUtc);
      member.snapshotState.remember(seq, view);
      member.send(encode(msg));
    } else {
      const baseline = member.snapshotState.baseline;
      if (!baseline) return;
      const { msg, view } = buildDelta(
        this.world,
        member.playerId,
        seq,
        member.snapshotState.ackedSeq,
        nowUtc,
        baseline,
      );
      member.snapshotState.remember(seq, view);
      member.send(encode(msg));
    }
  }

  private broadcast(bytes: Uint8Array): void {
    for (const member of this.members.values()) {
      if (!member.isBot) member.send(bytes);
    }
  }

  private finishMatch(): void {
    const rows = computeLeaderboard(this.world, this.spawnTicks);
    const winner =
      rows.length > 0 && (rows[0] as { alive: boolean }).alive
        ? (rows[0] as { playerId: PlayerId }).playerId
        : null;

    const outcomes: RoomEndReport['outcomes'] = [];
    rows.forEach((row, index) => {
      const member = this.members.get(row.playerId);
      if (!member || member.isSpectator) return;
      outcomes.push({
        player: row.playerId,
        kills: member.kills,
        survived: row.alive,
        placement: index + 1,
        survivedAboveTier4: row.alive && row.tier >= 4,
        pulseHits: member.pulseHitsOnTier3Plus,
      });
    });
    const grants = computeMatchGrants(outcomes);

    // Per-player MATCH_END with their placement + echoes.
    rows.forEach((row, index) => {
      const member = this.members.get(row.playerId);
      if (!member || member.isBot || member.isSpectator) return;
      const earned = grants
        .filter((g) => g.player === row.playerId)
        .reduce((s, g) => s + g.amount, 0);
      member.send(
        encode({
          type: MessageType.SERVER_MATCH_END,
          matchId: this.matchId,
          placementRank: index + 1,
          echoesEarned: earned,
          durationMs: this.matchElapsedMs,
        }),
      );
    });

    const winnerMember = winner !== null ? this.members.get(winner) : undefined;
    for (const clip of this.clipDetector.onMatchEnd(
      winner,
      winnerMember?.diedThisMatch ?? true,
      this.world.tick,
    )) {
      this.hooks.onClip?.(this.roomId, clip);
    }

    this.transition('ENDING');
    this.hooks.onEnd?.(this.roomId, {
      matchId: this.matchId,
      durationMs: this.matchElapsedMs,
      outcomes,
      grants,
      winner,
      replayBlob: this.auditor.toBlob(),
    });
  }

  /** For tests: direct access to elapsed match time. */
  get elapsedMs(): number {
    return this.matchElapsedMs;
  }

  /** Historical rewind helper for lag-compensated review (200ms window). */
  cursorAt(playerId: PlayerId, rewindMs: number, nowUtc: number): Vec2 | null {
    return this.members.get(playerId)?.inputBuffer.cursorAt(rewindMs, nowUtc) ?? null;
  }

  /** Winner's tier — used by matchmaker for giant-slayer continuity. */
  topTier(): TierNumber | null {
    const rows = computeLeaderboard(this.world, this.spawnTicks);
    return rows.length > 0 ? ((rows[0] as { tier: number }).tier as TierNumber) : null;
  }
}
