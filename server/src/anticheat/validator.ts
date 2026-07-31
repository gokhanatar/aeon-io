// ÆON v5 — Input validator (LAW 11, I22): every input passes through here
// BEFORE world state mutates. Rejections carry structured evidence
// (playerId, timestamp, input snapshot, violated invariant).

import type { ClientInputMessage } from '../../../shared/src/protocol.js';
import type { PlayerId } from '../../../shared/src/types.js';
import type { Result } from '../../../shared/src/result.js';
import { ok, err } from '../../../shared/src/result.js';
import { ARENA_WIDTH, ARENA_HEIGHT, INPUT_RATE_HZ } from '../../../shared/src/constants.js';

export interface CheatEvidence {
  playerId: PlayerId;
  timestampUtc: number;
  input: { seq: number; x: number; y: number; buttons: number };
  violated: string; // invariant / rule identifier
  detail: string;
}

export interface ValidatorState {
  lastSeq: number;
  inputsThisSecond: number;
  windowStartUtc: number;
}

export function freshValidatorState(nowUtc: number): ValidatorState {
  return { lastSeq: -1, inputsThisSecond: 0, windowStartUtc: nowUtc };
}

const MAX_INPUTS_PER_SECOND = INPUT_RATE_HZ * 2; // 2× headroom over 60Hz
const CURSOR_MARGIN = 64; // cursor may lead slightly outside the arena view

/** Validates one CLIENT_INPUT against physical possibility. Mutates the
 *  per-connection validator state on success. */
export function validateInput(
  playerId: PlayerId,
  msg: ClientInputMessage,
  state: ValidatorState,
  nowUtc: number,
): Result<ClientInputMessage, CheatEvidence> {
  const snapshot = { seq: msg.seq, x: msg.cursor.x, y: msg.cursor.y, buttons: msg.buttons };
  const evidence = (violated: string, detail: string): CheatEvidence => ({
    playerId,
    timestampUtc: nowUtc,
    input: snapshot,
    violated,
    detail,
  });

  // I13 — strictly monotonic sequence numbers (replay/duplication defense).
  if (msg.seq <= state.lastSeq) {
    return err(evidence('I13', `seq ${msg.seq} <= last ${state.lastSeq}`));
  }
  // Finite, in-plausible-range cursor (speed/teleport hacks act through
  // cursor teleports beyond the arena + margin).
  if (!Number.isFinite(msg.cursor.x) || !Number.isFinite(msg.cursor.y)) {
    return err(evidence('I3', 'non-finite cursor'));
  }
  if (
    msg.cursor.x < -CURSOR_MARGIN ||
    msg.cursor.x > ARENA_WIDTH + CURSOR_MARGIN ||
    msg.cursor.y < -CURSOR_MARGIN ||
    msg.cursor.y > ARENA_HEIGHT + CURSOR_MARGIN
  ) {
    return err(evidence('I1', `cursor out of arena bounds (${msg.cursor.x},${msg.cursor.y})`));
  }
  // Reserved button bits must be zero (protocol byte layout, bits 2-7).
  if ((msg.buttons & 0b11111100) !== 0) {
    return err(evidence('I10', `reserved button bits set: ${msg.buttons.toString(2)}`));
  }
  // Impossible-input-burst detection (rate beyond 2× the 60Hz contract).
  if (nowUtc - state.windowStartUtc >= 1000) {
    state.windowStartUtc = nowUtc;
    state.inputsThisSecond = 0;
  }
  state.inputsThisSecond += 1;
  if (state.inputsThisSecond > MAX_INPUTS_PER_SECOND) {
    return err(evidence('rate', `${state.inputsThisSecond} inputs in window`));
  }

  state.lastSeq = msg.seq;
  return ok(msg);
}
