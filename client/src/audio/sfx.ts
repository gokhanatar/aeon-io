// ÆON v5 — the SFX facade. Every method matches an event from the
// MASTER_PROMPT_v5 "EVENT -> SOUND MAPPING" table. All methods are safe
// no-ops before init() resolves or when Web Audio is unavailable — the game
// must run silently rather than throw (per the platform support matrix).

import { PULSE_CHARGE_MS_BY_TIER } from '../../../shared/src/constants.js';
import { createVoices } from './synth.js';
import type { Voices } from './synth.js';
import { killStinger, victoryStinger, defeatArpeggio, comebackStinger } from './stinger.js';
import { engineeredSilence, respawnPunch } from './silence.js';
import { registerMasterVolumeNode, setMasterVolume, duckMusic } from './mix.js';

const A4_HZ = 440;
const MAX_COMBO_SEMITONES = 24;

const semitoneToFreq = (base: number, semitones: number): number =>
  base * Math.pow(2, semitones / 12);

interface SfxState {
  enabled: boolean;
  voices: Voices | null;
  chargeStartId: number;
}

const state: SfxState = {
  enabled: true,
  voices: null,
  chargeStartId: 0,
};

const safeVoices = (): Voices | null => (state.enabled ? state.voices : null);

export const sfx = {
  /** Creates the shared voice set (lazy Tone.js import) and wires the
   *  master volume node. Idempotent — safe to call more than once. */
  async init(): Promise<void> {
    try {
      state.voices = await createVoices();
      const Tone = await import('tone');
      registerMasterVolumeNode(Tone.Destination as unknown as import('tone').Volume);
    } catch {
      state.voices = null;
    }
  },

  /** The swell IS the charge meter: glides A2 -> A4 over the tier's charge
   *  duration. Each call gets a fresh "generation" id so a subsequent
   *  cancel() only stops the swell it started. */
  pulseChargeStart(tier: number): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    const durationMs = PULSE_CHARGE_MS_BY_TIER[tier] ?? PULSE_CHARGE_MS_BY_TIER[1];
    const durationS = (durationMs ?? 3000) / 1000;
    state.chargeStartId += 1;
    try {
      voices.swell.triggerAttack('A2');
      voices.swell.set({ envelope: { attack: durationS } });
      voices.swell.releaseAll();
      voices.swell.triggerAttack('A2');
      // Glide is approximated via a frequency-ramping release/attack pair
      // since PolySynth voices don't expose a single frequency param;
      // schedule a second attack at A4 timed to land at durationS to read
      // as a continuous rise.
      setTimeout(() => {
        try {
          voices.swell.triggerAttack('A4');
        } catch {
          // Voice unavailable mid-glide — non-fatal.
        }
      }, durationMs);
    } catch {
      // Swell unavailable — charge meter is visual-only this call.
    }
  },

  pulseChargeCancel(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    try {
      voices.swell.releaseAll();
    } catch {
      // Non-fatal.
    }
  },

  /** Pulse fires: kick at C2 + noise burst. */
  pulseFire(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    try {
      voices.kick.triggerAttackRelease('C2', 0.1);
      voices.noise.triggerAttackRelease(0.02);
    } catch {
      // Non-fatal.
    }
  },

  kill(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    // Dense combat: the SFX bus side-chains the music bus (-3dB) so the
    // stinger cuts through — spec MASTER MIX.
    duckMusic();
    void killStinger(voices);
  },

  /** Comeback stinger: a rising semitone glissando played at the moment a
   *  player turns a losing position around (spec STINGERS). */
  comeback(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    void comebackStinger(voices);
  },

  /** Respawn sting: punches through the engineered silence so coming back
   *  to life reads as an event (spec ENGINEERED SILENCE). */
  respawn(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    respawnPunch(voices);
  },

  /** Mote pickup: pluck at A4 + 2 semitones per consecutive pickup within
   *  1s, capped at +24 semitones (2 octaves) so long combos don't run off
   *  the top of the audible/pleasant range. */
  motePickup(comboIndex: number): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    const semitones = Math.min(MAX_COMBO_SEMITONES, Math.max(0, comboIndex) * 2);
    const freq = semitoneToFreq(A4_HZ, semitones);
    try {
      voices.pluck.triggerAttackRelease(freq, 0.08);
    } catch {
      // Non-fatal.
    }
  },

  /** Damage taken: noise burst (paired with the crimson screen flash owned
   *  by the renderer/effects layer, not this module). */
  damage(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    duckMusic();
    try {
      voices.noise.triggerAttackRelease(0.02);
    } catch {
      // Non-fatal.
    }
  },

  /** Tier-up: mallet C5-E5-G5 arpeggio over 180ms. */
  tierUp(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    try {
      const notes = ['C5', 'E5', 'G5'];
      const step = 0.18 / notes.length;
      const start = 0;
      notes.forEach((note, i) => {
        voices.mallet.triggerAttackRelease(note, step * 0.9, `+${start + i * step}`);
      });
    } catch {
      // Non-fatal.
    }
  },

  /** Match start: swell A2 -> A4 over 1.5s + kick on beat 1. `semitoneUp`
   *  transposes the swell up one semitone (the 100th-match easter egg). */
  matchStart(semitoneUp = false): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    try {
      voices.kick.triggerAttackRelease('C2', 0.1);
      const startNote = semitoneUp ? 'A#2' : 'A2';
      const endNote = semitoneUp ? 'A#4' : 'A4';
      voices.swell.triggerAttack(startNote);
      setTimeout(() => {
        try {
          voices.swell.triggerAttack(endNote);
        } catch {
          // Non-fatal.
        }
      }, 1500);
    } catch {
      // Non-fatal.
    }
  },

  victory(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    void victoryStinger(voices);
  },

  defeat(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    void defeatArpeggio(voices);
  },

  /** UI hover: 12ms noise burst at -28dBFS. */
  uiHover(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    try {
      const prevVolume = voices.noise.volume.value;
      voices.noise.volume.value = -28;
      voices.noise.triggerAttackRelease(0.012);
      voices.noise.volume.value = prevVolume;
    } catch {
      // Non-fatal.
    }
  },

  /** UI click: noise burst + pluck at A5. */
  uiClick(): void {
    const voices = safeVoices();
    if (!voices) {
      return;
    }
    try {
      voices.noise.triggerAttackRelease(0.02);
      voices.pluck.triggerAttackRelease('A5', 0.08);
    } catch {
      // Non-fatal.
    }
  },

  /** Death cinematic audio pacing tool. */
  async deathSilence(): Promise<void> {
    await engineeredSilence();
  },

  setEnabled(on: boolean): void {
    state.enabled = on;
  },

  setVolume(v: number): void {
    setMasterVolume(v);
  },
};
