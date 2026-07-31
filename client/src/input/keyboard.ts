// ÆON v5 — keyboard input: binds the remap-configurable actions
// (pulse/emote/debug/menu) to `keydown`, resolving the active key via
// input/remap.ts on every event so a live rebind takes effect immediately.

import type { RemapAction } from './remap.js';
import { actionForCode } from './remap.js';

export interface KeyboardHandlerDeps {
  readonly onAction: (action: RemapAction) => void;
}

export class KeyboardTracker {
  private readonly deps: KeyboardHandlerDeps;
  private readonly handleKeyDown: (ev: KeyboardEvent) => void;
  private attached = false;

  constructor(deps: KeyboardHandlerDeps) {
    this.deps = deps;
    this.handleKeyDown = (ev: KeyboardEvent): void => {
      const action = actionForCode(ev.code);
      if (action !== null) {
        ev.preventDefault();
        this.deps.onAction(action);
      }
    };
  }

  attach(): void {
    if (this.attached) {
      return;
    }
    this.attached = true;
    window.addEventListener('keydown', this.handleKeyDown);
  }

  detach(): void {
    if (!this.attached) {
      return;
    }
    this.attached = false;
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
