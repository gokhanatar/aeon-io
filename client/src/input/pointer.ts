// ÆON v5 — pointer input: tracks mouse/pointer position in screen space and
// treats a right-click as a single pulse-fire pulse (left click is reserved
// for standard UI interaction; movement itself is cursor-follow, not
// click-to-move).

export interface PointerTrackerDeps {
  readonly onMove: (screen: { x: number; y: number }) => void;
  readonly onPulse: () => void;
}

export class PointerTracker {
  private readonly target: HTMLElement;
  private readonly deps: PointerTrackerDeps;
  private readonly handleMove: (ev: PointerEvent) => void;
  private readonly handleContextMenu: (ev: MouseEvent) => void;
  private readonly handleAuxDown: (ev: PointerEvent) => void;
  private attached = false;

  constructor(target: HTMLElement, deps: PointerTrackerDeps) {
    this.target = target;
    this.deps = deps;
    this.handleMove = (ev: PointerEvent): void => {
      const rect = this.target.getBoundingClientRect();
      this.deps.onMove({ x: ev.clientX - rect.left, y: ev.clientY - rect.top });
    };
    this.handleContextMenu = (ev: MouseEvent): void => {
      ev.preventDefault();
    };
    this.handleAuxDown = (ev: PointerEvent): void => {
      if (ev.button === 2) {
        this.deps.onPulse();
      }
    };
  }

  attach(): void {
    if (this.attached) {
      return;
    }
    this.attached = true;
    this.target.addEventListener('pointermove', this.handleMove);
    this.target.addEventListener('pointerdown', this.handleAuxDown);
    this.target.addEventListener('contextmenu', this.handleContextMenu);
  }

  detach(): void {
    if (!this.attached) {
      return;
    }
    this.attached = false;
    this.target.removeEventListener('pointermove', this.handleMove);
    this.target.removeEventListener('pointerdown', this.handleAuxDown);
    this.target.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
