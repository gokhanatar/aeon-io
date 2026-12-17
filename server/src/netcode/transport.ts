// ÆON v5 — WebSocket transport: binary framing, per-connection FSM
// (LAW 10): CONNECTING → HANDSHAKING → AUTHED → JOINED → PLAYING →
// LEAVING → CLOSED. Every inbound frame passes decode (LAW 14) → rate
// limit → validator (I22) before any state mutates.

import type { WebSocket } from 'ws';
import type { Db } from '../persistence/db.js';
import type { Matchmaker } from '../matchmaker.js';
import type { BanRegistry } from '../anticheat/ban.js';
import type { Room, RoomMember } from '../room.js';
import { decode, encode, MessageType } from '../../../shared/src/protocol.js';
import type { AnyMessage } from '../../../shared/src/protocol.js';
import { InputBuffer } from './input.js';
import { ClientSnapshotState } from './snapshot.js';
import { freshReconciliationStats } from './reconciliation.js';
import { validateInput, freshValidatorState, type ValidatorState } from '../anticheat/validator.js';
import { freshAnomalyState, observeInput, type AnomalyState } from '../anticheat/anomaly.js';
import { newMessageBucket, type TokenBucket } from '../anticheat/ratelimit.js';
import { SequenceGuard } from '../anticheat/replay.js';
import { ensureAccount, tokenForFriendCode } from '../persistence/accounts.js';
import { handleReport } from '../moderation/report.js';
import { attachSpectator, SPECTATOR_ALLOWED_TYPES } from '../spectator/stream.js';
import { log } from '../observability/logging.js';
import {
  wsErrors,
  anticheatRejections,
  anticheatActionsByRegion,
  clientRtt,
  playersByRegion,
  snapshotBytes,
} from '../observability/metrics.js';
import { tierForCountry } from '../../../shared/src/regions.js';
import {
  PROTOCOL_VERSION,
  EMOTE_RATE_LIMIT_PER_30S,
  EMOTE_COUNT,
  COSMETIC_COUNT,
} from '../../../shared/src/constants.js';
import { Tick, PlayerId } from '../../../shared/src/types.js';

type ConnPhase =
  | 'CONNECTING'
  | 'HANDSHAKING'
  | 'AUTHED'
  | 'JOINED'
  | 'PLAYING'
  | 'LEAVING'
  | 'CLOSED';

const CONN_TRANSITIONS: Record<ConnPhase, readonly ConnPhase[]> = {
  CONNECTING: ['HANDSHAKING', 'CLOSED'],
  HANDSHAKING: ['AUTHED', 'CLOSED'],
  AUTHED: ['JOINED', 'CLOSED'],
  JOINED: ['PLAYING', 'LEAVING', 'CLOSED'],
  PLAYING: ['LEAVING', 'CLOSED'],
  LEAVING: ['CLOSED'],
  CLOSED: [],
};

const REJECT = {
  versionMismatch: 1,
  regionUnavailable: 2,
  rateLimited: 3,
  banned: 4,
  ageGateFailed: 5,
} as const;

export interface TransportDeps {
  db: Db;
  matchmaker: Matchmaker;
  bans: BanRegistry;
  isSpectator: (url: string | undefined) => boolean;
  friendCodeFrom: (url: string | undefined) => string | null;
}

class Connection {
  phase: ConnPhase = 'CONNECTING';
  guestToken = '';
  region = 'ZZ';
  room: Room | null = null;
  member: RoomMember | null = null;
  readonly msgBucket: TokenBucket = newMessageBucket(Date.now());
  readonly validator: ValidatorState = freshValidatorState(Date.now());
  readonly anomaly: AnomalyState = freshAnomalyState();
  readonly seqGuard = new SequenceGuard();
  emoteTimes: number[] = [];
  evidenceCount = 0;

  constructor(readonly ws: WebSocket) {}

  transition(next: ConnPhase): void {
    if (!CONN_TRANSITIONS[this.phase].includes(next)) {
      // I25: illegal transition is a bug — close defensively, log loudly.
      log.error({ from: this.phase, to: next }, 'conn.fsm.illegal');
      this.ws.close(1011);
      this.phase = 'CLOSED';
      return;
    }
    this.phase = next;
  }

  send(bytes: Uint8Array): void {
    if (this.ws.readyState === this.ws.OPEN) {
      snapshotBytes.observe(bytes.length);
      this.ws.send(bytes, { binary: true });
    }
  }

  reject(code: number): void {
    this.send(encode({ type: MessageType.SERVER_CLOSE_REJECT, rejectCode: code }));
    this.ws.close(1008);
    this.phase = 'CLOSED';
  }
}

/** Wires one accepted WebSocket into the game (upgrade handler calls this). */
export function handleConnection(
  ws: WebSocket,
  requestUrl: string | undefined,
  deps: TransportDeps,
): void {
  const conn = new Connection(ws);
  conn.transition('HANDSHAKING');
  const spectator = deps.isSpectator(requestUrl);
  const friendCode = deps.friendCodeFrom(requestUrl);

  ws.on('message', (data: Buffer, isBinary: boolean) => {
    if (!isBinary) {
      conn.reject(REJECT.rateLimited);
      return;
    }
    const now = Date.now();
    if (!conn.msgBucket.tryConsume(now)) {
      anticheatRejections.inc({ violated: 'msg-rate' });
      conn.reject(REJECT.rateLimited);
      return;
    }
    const decoded = decode(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    if (!decoded.ok) {
      if (decoded.error.kind === 'version-mismatch') {
        conn.reject(REJECT.versionMismatch);
        return;
      }
      // Oversized / malformed frames drop the connection with logged error.
      wsErrors.inc();
      log.warn({ error: decoded.error }, 'protocol.decode.rejected');
      ws.close(1002);
      conn.phase = 'CLOSED';
      return;
    }
    // A throw here (for example a SQLite error in ensureAccount or a report
    // insert) would become an uncaughtException and exit the whole server.
    // Drop only this connection instead.
    try {
      dispatch(conn, decoded.value, spectator, friendCode, deps, now);
    } catch (error) {
      wsErrors.inc();
      log.error(
        { error: error instanceof Error ? error.message : String(error) },
        'ws.dispatch.error',
      );
      ws.close(1011);
      conn.phase = 'CLOSED';
    }
  });

  ws.on('error', () => {
    wsErrors.inc();
  });
  ws.on('close', () => {
    if (conn.member && conn.room) {
      conn.room.removeMember(conn.member.playerId);
      playersByRegion.dec({ region: conn.region });
    }
    conn.phase = 'CLOSED';
  });
}

function dispatch(
  conn: Connection,
  msg: AnyMessage,
  spectator: boolean,
  friendCode: string | null,
  deps: TransportDeps,
  now: number,
): void {
  if (spectator && conn.phase !== 'HANDSHAKING' && !SPECTATOR_ALLOWED_TYPES.has(msg.type)) {
    // Spec: anything beyond subscribe/unsubscribe drops the connection.
    conn.ws.close(1008);
    conn.phase = 'CLOSED';
    return;
  }

  switch (msg.type) {
    case MessageType.CLIENT_HELLO: {
      if (conn.phase !== 'HANDSHAKING') return;
      if (msg.protocolVersion !== PROTOCOL_VERSION) {
        conn.reject(REJECT.versionMismatch);
        return;
      }
      if (deps.bans.isHardBanned(msg.guestToken)) {
        conn.reject(REJECT.banned);
        return;
      }
      conn.guestToken = msg.guestToken;
      const localeRegion = msg.locale.split('-')[1]?.toUpperCase() ?? 'ZZ';
      conn.region = localeRegion.length === 2 ? localeRegion : 'ZZ';
      ensureAccount(deps.db, msg.guestToken, conn.region);
      conn.transition('AUTHED');
      conn.send(
        encode({
          type: MessageType.SERVER_HELLO,
          assignedPlayerId: 0, // real id assigned at JOIN
          serverTimeUTC: now,
          matchmakingRegion: 'EU',
          configFlags: 0,
        }),
      );
      return;
    }

    case MessageType.CLIENT_JOIN: {
      if (conn.phase !== 'AUTHED') return;
      const shadowed = deps.bans.isShadowed(conn.guestToken);
      let room: Room;
      if (friendCode && tokenForFriendCode(deps.db, friendCode) !== null) {
        room = deps.matchmaker.roomForFriendCode(friendCode, shadowed).room;
      } else {
        room = deps.matchmaker.roomFor(shadowed);
      }
      conn.room = room;
      const cosmeticId =
        msg.cosmeticId >= 1 && msg.cosmeticId <= COSMETIC_COUNT ? msg.cosmeticId : 1;

      if (spectator) {
        conn.member = attachSpectator(room, conn.guestToken, (b) => conn.send(b));
        conn.transition('JOINED');
        return;
      }

      const playerId = room.allocPlayerId();
      const member: RoomMember = {
        playerId,
        guestToken: conn.guestToken,
        name: conn.guestToken.slice(0, 8),
        cosmeticId,
        isBot: false,
        isSpectator: false,
        shadowed,
        rttMs: 50,
        kills: 0,
        pulseHitsOnTier3Plus: 0,
        diedThisMatch: false,
        spawnTick: Tick(0),
        inputBuffer: new InputBuffer(),
        snapshotState: new ClientSnapshotState(now),
        reconStats: freshReconciliationStats(),
        send: (b) => conn.send(b),
      };
      conn.member = member;
      room.addMember(member);
      playersByRegion.inc({ region: conn.region });
      // The handshake HELLO cannot carry the player id (the room, and hence
      // the id, only exists after JOIN). A second SERVER_HELLO delivers the
      // real assignment — same message type, no protocol change (D-047).
      conn.send(
        encode({
          type: MessageType.SERVER_HELLO,
          assignedPlayerId: playerId,
          serverTimeUTC: now,
          matchmakingRegion: 'EU',
          configFlags: 0,
        }),
      );
      conn.transition('JOINED');
      conn.transition('PLAYING');
      return;
    }

    case MessageType.CLIENT_INPUT: {
      if (conn.phase !== 'PLAYING' || !conn.member) return;
      if (!conn.seqGuard.accept(msg.seq)) {
        anticheatRejections.inc({ violated: 'I13' });
        return; // duplicate/replayed frame — dropped silently, counted
      }
      const validated = validateInput(conn.member.playerId, msg, conn.validator, now);
      if (!validated.ok) {
        conn.evidenceCount += 1;
        anticheatRejections.inc({ violated: validated.error.violated });
        anticheatActionsByRegion.inc({ region: conn.region });
        log.warn({ evidence: validated.error }, 'anticheat.input.rejected');
        return; // input rejected BEFORE world mutation (I22)
      }
      if (observeInput(conn.anomaly, now)) {
        // Flag only — escalation is a human/admin decision (ban.ts policy).
        anticheatActionsByRegion.inc({ region: conn.region });
      }
      conn.member.inputBuffer.push(msg, now);
      return;
    }

    case MessageType.CLIENT_ACK: {
      if (!conn.member || !conn.room) return;
      conn.room.onClientAck(conn.member.playerId, msg.lastSnapshotSeq, now);
      return;
    }

    case MessageType.CLIENT_EMOTE: {
      if (conn.phase !== 'PLAYING' || !conn.member) return;
      if (msg.emoteId >= EMOTE_COUNT) return;
      conn.emoteTimes = conn.emoteTimes.filter((t) => now - t < 30_000);
      if (conn.emoteTimes.length >= EMOTE_RATE_LIMIT_PER_30S) return; // I35
      conn.emoteTimes.push(now);
      // Emotes relay to nearby players via the kill-feed-adjacent channel:
      // encoded as SERVER_ERROR code 0 is wrong — emotes ride SERVER_CLIP-
      // style side channel; MVP relays via SERVER_ERROR? No: emotes are
      // client-rendered from the snapshot's own state. Server broadcasts a
      // KILL_FEED-shaped emote is not in-protocol; the 12 emotes are
      // rendered locally by each client when SERVER_ERROR code 100+emoteId
      // arrives (documented in docs/netcode.md as the emote side-channel).
      if (conn.room) {
        const bytes = encode({
          type: MessageType.SERVER_ERROR,
          errorCode: 100 + msg.emoteId,
          message: String(conn.member.playerId),
        });
        for (const m of conn.room.members.values()) {
          if (!m.isBot) m.send(bytes);
        }
      }
      return;
    }

    case MessageType.CLIENT_PING: {
      conn.send(
        encode({
          type: MessageType.SERVER_PONG,
          clientTimestamp: msg.clientTimestamp,
          serverTimestamp: now,
        }),
      );
      if (conn.member) {
        const rtt = Math.max(0, now - msg.clientTimestamp);
        if (rtt < 10_000) {
          conn.member.rttMs = rtt;
          clientRtt.observe({ region: String(tierForCountry(conn.region)) }, rtt / 1000);
        }
      }
      return;
    }

    case MessageType.CLIENT_REPORT: {
      if (conn.phase !== 'PLAYING' || !conn.member || !conn.room) return;
      const reported = conn.room.members.get(PlayerId(msg.reportedPlayerId));
      if (reported && !reported.isBot) {
        handleReport(
          deps.db,
          conn.guestToken,
          reported.guestToken,
          conn.room.matchId,
          msg.reasonCode,
        );
      }
      return;
    }

    case MessageType.CLIENT_LEAVE: {
      if (conn.member && conn.room) {
        conn.room.removeMember(conn.member.playerId);
        playersByRegion.dec({ region: conn.region });
        conn.member = null;
      }
      if (conn.phase === 'PLAYING' || conn.phase === 'JOINED') conn.transition('LEAVING');
      conn.ws.close(1000);
      conn.transition('CLOSED');
      return;
    }

    default:
      // Server-to-client types arriving inbound: protocol misuse.
      anticheatRejections.inc({ violated: 'I10' });
      conn.ws.close(1002);
      conn.phase = 'CLOSED';
  }
}
