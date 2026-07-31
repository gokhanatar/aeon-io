// ÆON v5 — "engineered silence": the death-moment pacing tool. Master volume
// dips to -30dBFS over 80ms, holds for 280ms, then recovers to 0dBFS over
// 800ms (MASTER_PROMPT_v5 event-mapping table). respawnPunch plays a short
// accent through the recovery ramp to mark the respawn beat.

import type { Voices } from './synth.js';

const DUCK_MS = 80;
const HOLD_MS = 280;
const RECOVER_MS = 800;
const DUCK_DB = -30;
const RECOVER_DB = 0;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Ramps Tone.Destination's volume down to -30dBFS over 80ms, holds for
 *  280ms, then ramps back to 0dBFS over 800ms. Resolves once the full
 *  sequence (80 + 280 + 800 = 1160ms) completes. No-op if Tone/Web Audio is
 *  unavailable — resolves immediately in that case. */
export const engineeredSilence = async (): Promise<void> => {
  try {
    const Tone = await import('tone');
    Tone.Destination.volume.rampTo(DUCK_DB, DUCK_MS / 1000);
    await wait(DUCK_MS);
    await wait(HOLD_MS);
    Tone.Destination.volume.rampTo(RECOVER_DB, RECOVER_MS / 1000);
    await wait(RECOVER_MS);
  } catch {
    // Web Audio unavailable — silence sequence is a visual-only no-op.
  }
};

/** Short A5 pluck + kick accent timed to land during the silence recovery
 *  ramp, marking the respawn beat. No-op safely if voices/Tone unavailable. */
export const respawnPunch = (voices: Voices): void => {
  try {
    voices.pluck.triggerAttackRelease('A5', 0.1);
    voices.kick.triggerAttackRelease('C2', 0.1);
  } catch {
    // Voice unavailable — respawn punch is a non-critical accent.
  }
};
