// ÆON v5 — touch input: the left third of the viewport is a virtual
// joystick-ish steer surface (drag sets the cursor target relative to the
// touch-start point), the right third is a dedicated pulse-fire tap zone
// (data-testid="pulse-zone" per e2e/mobile.spec.ts), both at least 44px.

export interface TouchTrackerDeps {
  readonly onSteer: (screen: { x: number; y: number }) => void;
  readonly onPulse: () => void;
}

const PULSE_ZONE_MIN_SIZE_PX = 44;

/** Creates (but does not attach to the DOM) the on-screen pulse-fire zone
 *  element. Callers append it into the overlay container. */
export const createPulseZoneElement = (labelText: string): HTMLButtonElement => {
  const el = document.createElement('button');
  el.type = 'button';
  el.dataset['testid'] = 'pulse-zone';
  el.setAttribute('aria-label', labelText);
  el.style.position = 'fixed';
  el.style.right = '0';
  el.style.bottom = '0';
  el.style.width = '33vw';
  el.style.height = '33vh';
  el.style.minWidth = `${PULSE_ZONE_MIN_SIZE_PX}px`;
  el.style.minHeight = `${PULSE_ZONE_MIN_SIZE_PX}px`;
  el.style.background = 'transparent';
  el.style.border = 'none';
  el.style.touchAction = 'none';
  // The zone is a touch affordance only. On pointer devices it would sit
  // invisibly over the lower-right third of every screen and swallow clicks
  // on whatever is underneath (menu, settings, recap buttons), so it is
  // hidden unless the device actually reports coarse-pointer input.
  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
  if (!isTouchDevice) {
    el.style.display = 'none';
    el.setAttribute('aria-hidden', 'true');
    el.tabIndex = -1;
  }
  return el;
};

export class TouchTracker {
  private readonly target: HTMLElement;
  private readonly pulseZone: HTMLElement;
  private readonly deps: TouchTrackerDeps;
  private steerStart: { x: number; y: number } | null = null;
  private readonly handleTouchStart: (ev: TouchEvent) => void;
  private readonly handleTouchMove: (ev: TouchEvent) => void;
  private readonly handleTouchEnd: (ev: TouchEvent) => void;
  private readonly handlePulseTap: (ev: Event) => void;
  private attached = false;

  constructor(target: HTMLElement, pulseZone: HTMLElement, deps: TouchTrackerDeps) {
    this.target = target;
    this.pulseZone = pulseZone;
    this.deps = deps;

    this.handleTouchStart = (ev: TouchEvent): void => {
      const touch = ev.touches[0];
      if (touch === undefined) {
        return;
      }
      const rect = this.target.getBoundingClientRect();
      // Only the left third of the surface starts a steer gesture.
      if (touch.clientX - rect.left > rect.width / 3) {
        return;
      }
      this.steerStart = { x: touch.clientX, y: touch.clientY };
    };

    this.handleTouchMove = (ev: TouchEvent): void => {
      if (this.steerStart === null) {
        return;
      }
      const touch = ev.touches[0];
      if (touch === undefined) {
        return;
      }
      this.deps.onSteer({
        x: touch.clientX - this.steerStart.x,
        y: touch.clientY - this.steerStart.y,
      });
    };

    this.handleTouchEnd = (): void => {
      this.steerStart = null;
    };

    this.handlePulseTap = (ev: Event): void => {
      ev.preventDefault();
      this.deps.onPulse();
    };
  }

  attach(): void {
    if (this.attached) {
      return;
    }
    this.attached = true;
    this.target.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    this.target.addEventListener('touchmove', this.handleTouchMove, { passive: true });
    this.target.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    this.target.addEventListener('touchcancel', this.handleTouchEnd, { passive: true });
    this.pulseZone.addEventListener('touchstart', this.handlePulseTap);
    this.pulseZone.addEventListener('click', this.handlePulseTap);
  }

  detach(): void {
    if (!this.attached) {
      return;
    }
    this.attached = false;
    this.target.removeEventListener('touchstart', this.handleTouchStart);
    this.target.removeEventListener('touchmove', this.handleTouchMove);
    this.target.removeEventListener('touchend', this.handleTouchEnd);
    this.target.removeEventListener('touchcancel', this.handleTouchEnd);
    this.pulseZone.removeEventListener('touchstart', this.handlePulseTap);
    this.pulseZone.removeEventListener('click', this.handlePulseTap);
  }
}
