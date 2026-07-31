// ÆON v5 — minimal gamepad support: polls the left stick for steer and the
// primary face button (index 0) for pulse-fire, on a simple rAF-driven poll
// loop (the Gamepad API has no event-based analog stick reading).

const STICK_DEADZONE = 0.15;

export interface GamepadPollDeps {
  readonly onSteer: (dx: number, dy: number) => void;
  readonly onPulse: () => void;
}

const applyDeadzone = (v: number): number => (Math.abs(v) < STICK_DEADZONE ? 0 : v);

export class GamepadPoller {
  private readonly deps: GamepadPollDeps;
  private rafId: number | null = null;
  private pulseWasPressed = false;

  constructor(deps: GamepadPollDeps) {
    this.deps = deps;
  }

  start(): void {
    if (
      this.rafId !== null ||
      typeof navigator === 'undefined' ||
      navigator.getGamepads === undefined
    ) {
      return;
    }
    const loop = (): void => {
      this.poll();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private poll(): void {
    const pads = navigator.getGamepads();
    const pad = pads[0];
    if (!pad) {
      return;
    }
    const dx = applyDeadzone(pad.axes[0] ?? 0);
    const dy = applyDeadzone(pad.axes[1] ?? 0);
    if (dx !== 0 || dy !== 0) {
      this.deps.onSteer(dx, dy);
    }
    const pulsePressed = pad.buttons[0]?.pressed ?? false;
    if (pulsePressed && !this.pulseWasPressed) {
      this.deps.onPulse();
    }
    this.pulseWasPressed = pulsePressed;
  }
}
