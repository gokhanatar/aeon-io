// ÆON v5 — adaptive music driver: three stems (calm/tension/climax) on
// Tone.Transport loops, crossfaded on transitionTo(). Literal values from
// MASTER_PROMPT_v5 "ADAPTIVE MUSIC STEMS" (lines 2356-2393) plus the stem
// content described in the same section's inline comments. Lazily imports
// Tone.js and no-ops before start() has resolved.

import { createVoices } from './synth.js';
import type { Voices } from './synth.js';
import { registerMusicVolumeNode } from './mix.js';

export type MusicMode = 'calm' | 'tension' | 'climax';

const CALM_BPM = 96;
const CLIMAX_BPM = 144;
const CROSSFADE_MS = 1500;
const BPM_RAMP_S = 4;

const STEM_TARGET_DB: Record<MusicMode, number> = {
  calm: -12,
  tension: -9,
  climax: -6,
};

const MUTE_DB = -Infinity;

interface MusicState {
  voices: Voices | null;
  calmVol: import('tone').Volume | null;
  tensionVol: import('tone').Volume | null;
  climaxVol: import('tone').Volume | null;
  calmLoop: import('tone').Loop | null;
  tensionLoop: import('tone').Loop | null;
  climaxLoop: import('tone').Loop | null;
  mode: MusicMode;
  running: boolean;
}

const state: MusicState = {
  voices: null,
  calmVol: null,
  tensionVol: null,
  climaxVol: null,
  calmLoop: null,
  tensionLoop: null,
  climaxLoop: null,
  mode: 'calm',
  running: false,
};

// Climax stem is E-rooted phrygian (perfect 5th up from the A-minor calm
// root): E-F-G-A-B-C-D.
const CLIMAX_CHORD = ['E3', 'B3', 'E4'];
const CALM_CHORD = ['A2', 'E3', 'A3'];
const CALM_ARPEGGIO = ['A3', 'C4', 'E4'];

export const music = {
  /** Lazily builds the three stems and their Transport loops. Idempotent. */
  async start(): Promise<void> {
    if (state.running) {
      return;
    }
    try {
      const Tone = await import('tone');
      state.voices = await createVoices();
      const voices = state.voices;

      state.calmVol = new Tone.Volume(MUTE_DB).toDestination();
      state.tensionVol = new Tone.Volume(MUTE_DB).toDestination();
      state.climaxVol = new Tone.Volume(MUTE_DB).toDestination();
      state.calmVol.volume.rampTo(STEM_TARGET_DB.calm, 0);
      registerMusicVolumeNode(state.calmVol, STEM_TARGET_DB.calm);

      voices.pad.connect(state.calmVol);
      voices.subBass.connect(state.calmVol);
      voices.mallet.connect(state.calmVol);
      voices.noise.connect(state.tensionVol);
      voices.pluck.connect(state.tensionVol);
      voices.kick.connect(state.climaxVol);
      voices.swell.connect(state.climaxVol);

      Tone.Transport.bpm.value = CALM_BPM;

      // Monophonic Tone.Synth voices throw when a trigger is scheduled at or
      // before their own previous start time — which happens whenever the
      // Transport re-fires a loop at a coincident time, or two stems land on
      // the same beat. `safeTrigger` keeps a per-voice monotonic clock so
      // every start is strictly increasing; the nudge is sub-millisecond and
      // inaudible (decision D-048).
      const NUDGE_S = 0.001;
      const lastStartByVoice = new Map<string, number>();
      const safeTrigger = (
        voiceKey: string,
        fire: (t: number) => void,
        requested: number,
      ): void => {
        const previous = lastStartByVoice.get(voiceKey);
        const when = previous !== undefined && requested <= previous ? previous + NUDGE_S : requested;
        lastStartByVoice.set(voiceKey, when);
        try {
          fire(when);
        } catch {
          // A single dropped note must never break the render loop (LAW 14).
        }
      };
      let beatCount = 0;
      state.calmLoop = new Tone.Loop((time) => {
        if (beatCount % 4 === 0) {
          safeTrigger('pad', (t) => voices.pad.triggerAttackRelease(CALM_CHORD, '2n', t), time);
          safeTrigger('subBass', (t) => voices.subBass.triggerAttackRelease('A1', '4n', t), time);
        }
        const note = CALM_ARPEGGIO[beatCount % CALM_ARPEGGIO.length];
        if (note) {
          safeTrigger('mallet', (t) => voices.mallet.triggerAttackRelease(note, '8n', t), time);
        }
        beatCount += 1;
      }, '4n');

      let tensionBeat = 0;
      state.tensionLoop = new Tone.Loop((time) => {
        safeTrigger('noise', (t) => voices.noise.triggerAttackRelease('8n', t), time);
        if (tensionBeat === 1 || tensionBeat === 3) {
          safeTrigger(
            'pluck',
            (t) => voices.pluck.triggerAttackRelease('E5', '16n', t),
            time + Tone.Time('8n').toSeconds(),
          );
        }
        tensionBeat = (tensionBeat + 1) % 4;
      }, '4n');

      let climaxBeat = 0;
      state.climaxLoop = new Tone.Loop((time) => {
        if (climaxBeat === 0 || climaxBeat === 2) {
          safeTrigger('kick', (t) => voices.kick.triggerAttackRelease('C2', '8n', t), time);
        }
        if (climaxBeat === 0) {
          safeTrigger(
            'swell',
            (t) => voices.swell.triggerAttackRelease(CLIMAX_CHORD, '4n', t),
            time,
          );
        }
        climaxBeat = (climaxBeat + 1) % 4;
      }, '4n');

      state.calmLoop.start(0);
      state.tensionLoop.start(0);
      state.climaxLoop.start(0);
      Tone.Transport.start();
      state.running = true;
      state.mode = 'calm';
    } catch {
      state.running = false;
    }
  },

  stop(): void {
    if (!state.running) {
      return;
    }
    try {
      state.calmLoop?.stop();
      state.tensionLoop?.stop();
      state.climaxLoop?.stop();
    } catch {
      // Non-fatal — Transport may already be torn down.
    }
    state.running = false;
  },

  /** Crossfades stem volumes over 1500ms and ramps Transport BPM over 4s
   *  (144 for climax, 96 otherwise). No-op if `mode` is already active or
   *  music hasn't started. */
  transitionTo(mode: MusicMode): void {
    if (!state.running || mode === state.mode) {
      return;
    }
    try {
      const fadeS = CROSSFADE_MS / 1000;
      state.calmVol?.volume.rampTo(mode === 'calm' ? STEM_TARGET_DB.calm : MUTE_DB, fadeS);
      state.tensionVol?.volume.rampTo(mode === 'tension' ? STEM_TARGET_DB.tension : MUTE_DB, fadeS);
      state.climaxVol?.volume.rampTo(mode === 'climax' ? STEM_TARGET_DB.climax : MUTE_DB, fadeS);
      void import('tone').then((Tone) => {
        Tone.Transport.bpm.rampTo(mode === 'climax' ? CLIMAX_BPM : CALM_BPM, BPM_RAMP_S);
      });
      state.mode = mode;
    } catch {
      // Non-fatal.
    }
  },

  setVolume(v: number): void {
    const clamped = Math.max(0, Math.min(1, v));
    const db = clamped <= 0 ? -60 : 20 * Math.log10(clamped);
    const offset = db - 0; // relative trim applied on top of per-stem targets
    try {
      if (state.calmVol) {
        state.calmVol.volume.value = STEM_TARGET_DB[state.mode] + offset;
      }
    } catch {
      // Non-fatal.
    }
  },

  get currentMode(): MusicMode {
    return state.mode;
  },
};

/** The 03:33 easter egg: a 3-note D minor motif (D4-F4-A4) played once
 *  through the mallet voice, independent of the active stem crossfade. */
export const quietRoomMotif = (): void => {
  const voices = state.voices;
  if (!voices) {
    return;
  }
  try {
    const notes = ['D4', 'F4', 'A4'];
    const step = 0.3;
    notes.forEach((note, i) => {
      voices.mallet.triggerAttackRelease(note, '4n', `+${i * step}`);
    });
  } catch {
    // Non-fatal — easter egg is a bonus flourish, not gameplay-critical.
  }
};
