// ÆON v5 — 60Hz input pump: samples the current pointer/cursor state and
// button bitmask, encodes a CLIENT_INPUT message, and hands it to the net
// client. Cursor is converted to world space via an injected
// `screenToWorld` callback so this module has no camera/canvas dependency.

import type { Vec2 } from '../../../shared/src/types.js';
import { MessageType } from '../../../shared/src/protocol.js';
import { INPUT_RATE_HZ } from '../../../shared/src/constants.js';

export const BUTTON_PULSE_BIT = 1 << 0;

export interface InputPumpDeps {
  /** Converts a screen-space cursor position to world space. */
  readonly screenToWorld: (screen: Vec2) => Vec2;
  /** Sends an encoded CLIENT_INPUT frame. */
  readonly send: (msg: {
    type: typeof MessageType.CLIENT_INPUT;
    seq: number;
    cursor: Vec2;
    buttons: number;
  }) => void;
}

const INTERVAL_MS = 1000 / INPUT_RATE_HZ;

export class InputPump {
  private seq = 0;
  private screenCursor: Vec2 = { x: 0, y: 0 };
  private pulsePulsePending = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly deps: InputPumpDeps) {}

  setCursor(screen: Vec2): void {
    this.screenCursor = screen;
  }

  /** Marks a single-tick pulse-fire bit; consumed (cleared) on the next
   *  pump tick so it reads as a pulse rather than a held button. */
  firePulse(): void {
    this.pulsePulsePending = true;
  }

  start(): void {
    if (this.timer !== null) {
      return;
    }
    this.timer = setInterval(() => {
      this.tick();
    }, INTERVAL_MS);
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private lastWorld: Vec2 = { x: 0, y: 0 };

  /** The most recent world-space cursor sent to the server — the exact value
   *  the predictor must replay against (LAW 2: same inputs both sides). */
  get lastWorldCursor(): Vec2 {
    return this.lastWorld;
  }

  private tick(): void {
    const cursor = this.deps.screenToWorld(this.screenCursor);
    this.lastWorld = cursor;
    const buttons = this.pulsePulsePending ? BUTTON_PULSE_BIT : 0;
    this.pulsePulsePending = false;
    this.seq += 1;
    this.deps.send({ type: MessageType.CLIENT_INPUT, seq: this.seq, cursor, buttons });
  }
}
