// ÆON v5 — Spectator mode (STREAMER & CREATOR FEATURES): read-only room
// stream at half snapshot rate (10Hz). Spectator inputs beyond
// subscribe/unsubscribe drop the connection (spec: validated as no-ops).

import type { Room, RoomMember } from '../room.js';
import { InputBuffer } from '../netcode/input.js';
import { ClientSnapshotState } from '../netcode/snapshot.js';
import { freshReconciliationStats } from '../netcode/reconciliation.js';
import type { PlayerId } from '../../../shared/src/types.js';
import { Tick } from '../../../shared/src/types.js';

/** Attaches a spectator to a room; returns the member handle. */
export function attachSpectator(
  room: Room,
  guestToken: string,
  send: (bytes: Uint8Array) => void,
): RoomMember {
  const member: RoomMember = {
    playerId: room.allocPlayerId(),
    guestToken,
    name: 'spectator',
    cosmeticId: 1,
    isBot: false,
    isSpectator: true,
    shadowed: false,
    rttMs: 0,
    kills: 0,
    pulseHitsOnTier3Plus: 0,
    diedThisMatch: false,
    spawnTick: Tick(0),
    inputBuffer: new InputBuffer(),
    snapshotState: new ClientSnapshotState(Date.now()),
    reconStats: freshReconciliationStats(),
    send,
  };
  room.addMember(member);
  return member;
}

/** Message types a spectator may send. Anything else → disconnect. */
export const SPECTATOR_ALLOWED_TYPES: ReadonlySet<number> = new Set([
  0x10, // CLIENT_HELLO — the handshake itself (subscribe)
  0x11, // CLIENT_JOIN — attaches the spectator to a room (subscribe)
  0x13, // CLIENT_ACK — needed for delta stream health
  0x15, // CLIENT_PING
  0x17, // CLIENT_LEAVE (unsubscribe)
]);

export function detachSpectator(room: Room, playerId: PlayerId): void {
  room.removeMember(playerId);
}
