// ÆON v5 — the client top-level finite state machine. State names are
// fixed by the e2e contract (e2e/global.d.ts's AeonFsmState) since Playwright
// specs poll `window.__aeonState.current` for these exact string literals:
// MENU | SETTINGS | CONNECTING | RECONNECTING | COUNTDOWN | ALIVE | DEAD |
// SPECTATING | MATCH_END.
//
// SHOP and LEADERBOARD are overlay screens reachable from MENU; they are
// not distinct FSM states (they don't appear in AeonFsmState) — showing
// them does not change `current`. Reconnecting is likewise modeled here as
// its own top-level state (matches the contract) rather than a flag, but a
// separate lightweight overlay-flag store is exposed for UI code that only
// cares "are we currently showing the reconnecting banner" without
// subscribing to the full FSM.

export type AeonState =
  | 'MENU'
  | 'SETTINGS'
  | 'CONNECTING'
  | 'RECONNECTING'
  | 'COUNTDOWN'
  | 'ALIVE'
  | 'DEAD'
  | 'SPECTATING'
  | 'MATCH_END';

type TransitionTable = Readonly<Record<AeonState, readonly AeonState[]>>;

// Explicit legal-transition table (I25: illegal transitions throw).
const TRANSITIONS: TransitionTable = {
  MENU: ['SETTINGS', 'CONNECTING', 'SPECTATING'],
  SETTINGS: ['MENU'],
  // SPECTATING is reached from CONNECTING: /?spectate=1 opens the socket
  // first and only becomes a spectator once the first snapshot arrives.
  CONNECTING: ['COUNTDOWN', 'ALIVE', 'SPECTATING', 'MENU', 'RECONNECTING'],
  RECONNECTING: ['ALIVE', 'COUNTDOWN', 'MENU', 'DEAD', 'MATCH_END'],
  COUNTDOWN: ['ALIVE', 'RECONNECTING', 'MENU'],
  ALIVE: ['DEAD', 'MATCH_END', 'RECONNECTING', 'MENU'],
  DEAD: ['CONNECTING', 'MENU', 'MATCH_END'],
  SPECTATING: ['MENU', 'RECONNECTING'],
  MATCH_END: ['CONNECTING', 'MENU'],
};

export class IllegalTransitionError extends Error {
  constructor(from: AeonState, to: AeonState) {
    super(`illegal FSM transition: ${from} -> ${to}`);
    this.name = 'IllegalTransitionError';
  }
}

type StateListener = (state: AeonState, previous: AeonState) => void;

class StateMachine {
  private current: AeonState = 'MENU';
  private readonly listeners = new Set<StateListener>();

  get state(): AeonState {
    return this.current;
  }

  /** Throws IllegalTransitionError (I25) if `to` is not reachable from the
   *  current state per TRANSITIONS. Applies the dataset hook and notifies
   *  subscribers only on a successful transition. */
  transitionTo(to: AeonState): void {
    const allowed = TRANSITIONS[this.current];
    if (!allowed.includes(to)) {
      throw new IllegalTransitionError(this.current, to);
    }
    const previous = this.current;
    this.current = to;
    try {
      if (typeof document !== 'undefined') {
        document.body.dataset['aeonState'] = to;
      }
    } catch {
      // No document in this environment (unit tests) — non-fatal.
    }
    for (const listener of this.listeners) {
      listener(to, previous);
    }
  }

  /** Whether `to` is currently reachable, without attempting the transition. */
  canTransitionTo(to: AeonState): boolean {
    return TRANSITIONS[this.current].includes(to);
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const fsm = new StateMachine();

// ---------------------------------------------------------------------------
// Reconnecting overlay flag store — separate from the FSM's own
// RECONNECTING state so UI code (e.g. a persistent banner) can react to
// "a reconnect attempt is in flight" without caring whether the FSM's
// `current` value happens to be RECONNECTING vs. something reachable from
// it mid-recovery.
// ---------------------------------------------------------------------------

type ReconnectingListener = (reconnecting: boolean) => void;

class ReconnectingFlagStore {
  private flag = false;
  private readonly listeners = new Set<ReconnectingListener>();

  get value(): boolean {
    return this.flag;
  }

  set(value: boolean): void {
    if (this.flag === value) {
      return;
    }
    this.flag = value;
    for (const listener of this.listeners) {
      listener(value);
    }
  }

  subscribe(listener: ReconnectingListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const reconnectingFlag = new ReconnectingFlagStore();

// ---------------------------------------------------------------------------
// window.__aeonState test hook (dev/test builds only per e2e/global.d.ts's
// documented posture — installed unconditionally here since the client
// build has no separate dev/prod entry point; stripping is a build-config
// concern outside this module's scope).
// ---------------------------------------------------------------------------

export interface AeonStateHookSettings {
  readonly cleanUi: boolean;
  readonly highContrast: boolean;
}

export interface AeonStateHookData {
  readonly matchElapsedMs: number;
  readonly locale: string;
  readonly settings: AeonStateHookSettings;
  readonly cursor?: { readonly x: number; readonly y: number };
  readonly pulseCharge?: number;
}

let hookData: AeonStateHookData = {
  matchElapsedMs: 0,
  locale: 'en',
  settings: { cleanUi: false, highContrast: false },
};

export const updateStateHookData = (partial: Partial<AeonStateHookData>): void => {
  hookData = { ...hookData, ...partial };
};

export const installStateHook = (): void => {
  if (typeof window === 'undefined') {
    return;
  }
  Object.defineProperty(window, '__aeonState', {
    configurable: true,
    get(): AeonStateHookData & { current: AeonState } {
      return { current: fsm.state, ...hookData };
    },
  });
};
