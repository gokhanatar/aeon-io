// ÆON v5 — Ambient type declarations for the client test hooks exposed on
// `window` in dev/test builds only (never in production bundles — stripped
// by the client build per docs/red-team.md's "no debug surface in prod"
// posture). These mirror the client state machine (client/src/state.ts)
// and the fast-match/export test utilities used by e2e specs.

export {};

declare global {
  type AeonFsmState =
    | 'MENU'
    | 'SETTINGS'
    | 'CONNECTING'
    | 'RECONNECTING'
    | 'COUNTDOWN'
    | 'ALIVE'
    | 'DEAD'
    | 'SPECTATING'
    | 'MATCH_END';

  interface AeonStateHook {
    readonly current: AeonFsmState;
    readonly matchElapsedMs: number;
    readonly locale: string;
    readonly settings: {
      readonly cleanUi: boolean;
      readonly highContrast: boolean;
    };
  }

  interface AeonTestHook {
    /** Fast-forwards the current match to completion against bots, for
     *  specs that need a finished match (e.g. replay export) without
     *  waiting the full 6-minute duration. */
    fastMatch: () => Promise<void>;
  }

  interface Window {
    __aeonState?: AeonStateHook;
    __aeonTest?: AeonTestHook;
    /** The active game WebSocket, exposed for reconnect-flow e2e tests. */
    __aeonSocket?: WebSocket;
  }
}
