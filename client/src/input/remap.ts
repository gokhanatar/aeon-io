// ÆON v5 — keybind remapping: a small persisted action->key table backing
// keyboard.ts. Actions are the fixed gameplay/meta set; keys are DOM
// KeyboardEvent.code values (e.g. 'Space', 'KeyE', 'F3', 'Escape').

import { loadSettings, updateSettings } from '../persistence/settings.js';

export type RemapAction = 'pulse' | 'emote' | 'debug' | 'menu';

export const DEFAULT_KEY_BINDS: Readonly<Record<RemapAction, string>> = {
  pulse: 'Space',
  emote: 'KeyE',
  debug: 'F3',
  menu: 'Escape',
};

const ACTIONS: readonly RemapAction[] = ['pulse', 'emote', 'debug', 'menu'];

const isRemapAction = (v: string): v is RemapAction => (ACTIONS as readonly string[]).includes(v);

/** Returns the effective action -> key-code map, falling back to
 *  DEFAULT_KEY_BINDS for any action the user hasn't remapped. */
export const listBindings = (): Record<RemapAction, string> => {
  const stored = loadSettings().keyBinds;
  const result = { ...DEFAULT_KEY_BINDS };
  for (const action of ACTIONS) {
    const bound = stored[action];
    if (bound !== undefined) {
      result[action] = bound;
    }
  }
  return result;
};

/** Persists a single action -> key-code binding. */
export const setBinding = (action: RemapAction, code: string): void => {
  const current = loadSettings().keyBinds;
  updateSettings({ keyBinds: { ...current, [action]: code } });
};

/** Resolves a DOM KeyboardEvent.code to the action bound to it, if any. */
export const actionForCode = (code: string): RemapAction | null => {
  const bindings = listBindings();
  for (const action of ACTIONS) {
    if (bindings[action] === code) {
      return action;
    }
  }
  return null;
};

export const remapActions = (): readonly RemapAction[] => ACTIONS;
export const isKnownAction = isRemapAction;
