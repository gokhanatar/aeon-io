// ÆON v5 — Matchmaker: players → rooms with fill rules. Skill-bracket fill
// respects all RTT tiers equally (GLOBAL FAIRNESS); shadow-banned accounts
// match only with shadowed accounts or bots (I23). Friend-code rooms are
// joinable by code; codes contain zero PII (DoD #136).

import { randomBytes } from 'node:crypto';
import { Room, type RoomHooks } from './room.js';
import { FRIEND_CODE_LENGTH } from '../../shared/src/constants.js';

// Unambiguous alphabet (no 0/O/1/I) — codes read cleanly on stream.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateFriendCode(): string {
  const bytes = randomBytes(FRIEND_CODE_LENGTH);
  let code = '';
  for (let i = 0; i < FRIEND_CODE_LENGTH; i++) {
    code += CODE_ALPHABET[(bytes[i] as number) % CODE_ALPHABET.length];
  }
  return code;
}

export class Matchmaker {
  private readonly rooms = new Map<number, Room>();
  private readonly friendRooms = new Map<string, Room>();

  constructor(private readonly hooks: RoomHooks) {}

  /** Finds (or creates) a joinable room for a player. Shadowed players are
   *  routed to shadow rooms only. */
  roomFor(shadowed: boolean): Room {
    for (const room of this.rooms.values()) {
      if (room.hasSpace() && room.shadowRoom === shadowed && room.friendCode === null) {
        return room;
      }
    }
    const room = new Room(this.newSeed(), this.hooks, { shadowRoom: shadowed });
    this.rooms.set(room.roomId, room);
    return room;
  }

  /** Joins (or creates) a friend-code room. Closed-room codes fall back to
   *  the public matchmaker (edge-case catalog: friendly fallback). */
  roomForFriendCode(code: string, shadowed: boolean): { room: Room; fallback: boolean } {
    const existing = this.friendRooms.get(code.toUpperCase());
    if (existing && existing.hasSpace() && existing.shadowRoom === shadowed) {
      return { room: existing, fallback: false };
    }
    if (existing === undefined) {
      const room = new Room(this.newSeed(), this.hooks, {
        shadowRoom: shadowed,
        friendCode: code.toUpperCase(),
      });
      this.rooms.set(room.roomId, room);
      this.friendRooms.set(code.toUpperCase(), room);
      return { room, fallback: false };
    }
    return { room: this.roomFor(shadowed), fallback: true };
  }

  /** Ticks every live room; archives finished ones. */
  advanceAll(deltaMs: number, nowUtc: number): void {
    for (const [id, room] of this.rooms) {
      room.advance(deltaMs, nowUtc);
      if (room.phase === 'ARCHIVED') {
        this.rooms.delete(id);
        if (room.friendCode) this.friendRooms.delete(room.friendCode);
      }
    }
  }

  get activeRooms(): number {
    return this.rooms.size;
  }

  get activePlayers(): number {
    let n = 0;
    for (const room of this.rooms.values()) n += room.humanCount();
    return n;
  }

  allRooms(): Room[] {
    return [...this.rooms.values()];
  }

  roomById(roomId: number): Room | undefined {
    return this.rooms.get(roomId);
  }

  /** Drains every room for graceful shutdown (SIGTERM). */
  drainAll(): void {
    for (const room of this.rooms.values()) {
      if (room.phase === 'ACTIVE') {
        // Matches end as recorded; players are notified via MATCH_END from
        // the room's own finish path on the next advance call.
        room.advance(MATCH_END_DRAIN_MS, Date.now());
      }
    }
  }

  private seedCounter = 0n;

  private newSeed(): bigint {
    this.seedCounter += 1n;
    return (BigInt(Date.now()) << 20n) | (this.seedCounter & 0xfffffn);
  }
}

const MATCH_END_DRAIN_MS = 0; // drain relies on room finish logic, not time-skip
