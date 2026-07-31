// ÆON v5 — Input buffer + lag compensation window (200ms; 400ms above
// 250ms RTT). Sequence numbers strictly monotonic (I13); out-of-order
// packets buffered up to 100ms then dropped (counted by the caller).

import type { ClientInputMessage } from '../../../shared/src/protocol.js';
import type { PlayerId, Vec2 } from '../../../shared/src/types.js';
import {
  LAG_COMP_WINDOW_MS,
  LAG_COMP_WINDOW_HIGH_LATENCY_MS,
  HIGH_LATENCY_THRESHOLD_MS,
  TICK_MS,
  ONBOARDING_ACCEL_WINDOW_MS,
  ONBOARDING_ACCEL_MULTIPLIER,
} from '../../../shared/src/constants.js';

export interface BufferedInput {
  seq: number;
  cursor: Vec2;
  buttons: number;
  receivedAtUtc: number;
}

/** Per-player input buffer sized to the lag-compensation window. */
export class InputBuffer {
  private readonly inputs: BufferedInput[] = [];
  private lastConsumed: BufferedInput | null = null;
  private prevButtons = 0;
  private firstInputAtUtc: number | null = null;
  rttMs = 50;

  private get windowMs(): number {
    return this.rttMs > HIGH_LATENCY_THRESHOLD_MS
      ? LAG_COMP_WINDOW_HIGH_LATENCY_MS
      : LAG_COMP_WINDOW_MS;
  }

  /** Pushes a validated input; keeps the buffer within the lag window. */
  push(msg: ClientInputMessage, nowUtc: number): void {
    if (this.firstInputAtUtc === null) this.firstInputAtUtc = nowUtc;
    this.inputs.push({
      seq: msg.seq,
      cursor: msg.cursor,
      buttons: msg.buttons,
      receivedAtUtc: nowUtc,
    });
    // Insertion keeps arrival order; seq order is enforced by the validator.
    const cutoff = nowUtc - this.windowMs;
    while (this.inputs.length > 0 && (this.inputs[0] as BufferedInput).receivedAtUtc < cutoff) {
      this.inputs.shift();
    }
    // Hard cap: window at 60Hz ≈ 24 inputs (memory budget 1.6KB/player).
    while (this.inputs.length > 32) this.inputs.shift();
  }

  /** Consumes the freshest input for this tick; falls back to the last
   *  consumed input when the buffer is empty (dropped-input recovery). */
  consume(nowUtc: number): {
    cursor: Vec2;
    pulsePressed: boolean;
    accelMultiplier: number;
  } | null {
    const latest =
      this.inputs.length > 0
        ? (this.inputs[this.inputs.length - 1] as BufferedInput)
        : this.lastConsumed;
    if (!latest) return null;
    const pulseHeld = (latest.buttons & 1) !== 0;
    const pulsePressed = pulseHeld && (this.prevButtons & 1) === 0;
    this.prevButtons = latest.buttons;
    this.lastConsumed = latest;
    this.inputs.length = 0;
    const onboarding =
      this.firstInputAtUtc !== null && nowUtc - this.firstInputAtUtc < ONBOARDING_ACCEL_WINDOW_MS;
    return {
      cursor: latest.cursor,
      pulsePressed,
      accelMultiplier: onboarding ? ONBOARDING_ACCEL_MULTIPLIER : 1,
    };
  }

  /** Historical cursor at (now - rewindMs), for lag-compensated hit review.
   *  Returns null when the window holds no sample that old. */
  cursorAt(rewindMs: number, nowUtc: number): Vec2 | null {
    const target = nowUtc - Math.min(rewindMs, this.windowMs);
    for (let i = this.inputs.length - 1; i >= 0; i--) {
      const input = this.inputs[i] as BufferedInput;
      if (input.receivedAtUtc <= target) return input.cursor;
    }
    return this.lastConsumed?.cursor ?? null;
  }

  get bufferedTicks(): number {
    return Math.ceil(this.inputs.length / (TICK_MS / (1000 / 60)));
  }
}

export type InputBuffers = Map<PlayerId, InputBuffer>;
