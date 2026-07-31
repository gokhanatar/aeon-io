// ÆON v5 — master mix controls: volume, SFX-triggered music ducking, and
// mono-audio accessibility routing. All Tone.js access is lazy and guarded
// so the game runs silently (never throws) when Web Audio is unavailable.

import { isMonoAudio, applyMonoToContext } from '../a11y/mono-audio.js';

const DUCK_DB = -3;
const DUCK_MS = 400;

let musicVolumeNode: import('tone').Volume | null = null;
let masterVolumeNode: import('tone').Volume | null = null;
let duckTimer: ReturnType<typeof setTimeout> | null = null;
let baseMusicDb = 0;

/** Registers the music stem's Volume node so duckMusic() can attenuate it.
 *  Called once by music.ts after its stems are constructed. */
export const registerMusicVolumeNode = (node: import('tone').Volume, baseDb: number): void => {
  musicVolumeNode = node;
  baseMusicDb = baseDb;
};

/** Registers the master Volume/Limiter node so setMasterVolume() has
 *  something to drive. Called once during audio init. */
export const registerMasterVolumeNode = (node: import('tone').Volume): void => {
  masterVolumeNode = node;
};

/** Sets overall output level. `v` in [0, 1] maps to [-60dB, 0dB]. No-op if
 *  the master node hasn't been registered yet (audio not yet initialized). */
export const setMasterVolume = (v: number): void => {
  if (!masterVolumeNode) {
    return;
  }
  const clamped = Math.max(0, Math.min(1, v));
  const db = clamped <= 0 ? -60 : 20 * Math.log10(clamped);
  try {
    masterVolumeNode.volume.rampTo(db, 0.05);
  } catch {
    // Tone context not ready — non-fatal.
  }
};

/** Briefly attenuates the music stem by DUCK_DB for DUCK_MS so dense SFX
 *  bursts (kill stingers, tier-up arpeggios) read clearly. Re-entrant: a
 *  duck triggered while another is active simply restarts the hold timer. */
export const duckMusic = (): void => {
  if (!musicVolumeNode) {
    return;
  }
  try {
    musicVolumeNode.volume.rampTo(baseMusicDb + DUCK_DB, 0.05);
  } catch {
    return;
  }
  if (duckTimer) {
    clearTimeout(duckTimer);
  }
  duckTimer = setTimeout(() => {
    try {
      musicVolumeNode?.volume.rampTo(baseMusicDb, 0.15);
    } catch {
      // Tone context torn down — non-fatal.
    }
  }, DUCK_MS);
};

/** Applies the mono-audio accessibility routing to the current Tone audio
 *  context when the setting is enabled. Guarded: Tone's raw context access
 *  varies by version/environment, so any failure here is swallowed and the
 *  game continues in normal stereo. */
export const applyMonoIfEnabled = async (): Promise<void> => {
  if (!isMonoAudio()) {
    return;
  }
  try {
    const Tone = await import('tone');
    const ctx = Tone.getContext().rawContext as unknown as AudioContext;
    const destination = Tone.getDestination();
    const inputNode = (destination as unknown as { input?: AudioNode }).input;
    if (ctx && inputNode) {
      const monoNode = applyMonoToContext(ctx, inputNode);
      monoNode.connect(ctx.destination);
    }
  } catch {
    // Mono routing unavailable in this environment — stereo output remains.
  }
};
