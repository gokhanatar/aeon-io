// ÆON v5 — Tone.js instrument voices. LITERAL configurations reproduced
// exactly from MASTER_PROMPT_v5 (lines 2286-2354, "THE TONE.JS AUDIO
// PRESETS"). Tone.js is dynamically imported so it never contributes to
// first-paint bundle weight (50KB budget) — nothing in this module touches
// `tone` at module-eval time.

export interface Voices {
  readonly kick: import('tone').MembraneSynth;
  readonly pluck: import('tone').Synth;
  readonly swellFilter: import('tone').Filter;
  readonly swell: import('tone').PolySynth<import('tone').Synth>;
  readonly mallet: import('tone').Synth;
  readonly noiseFilter: import('tone').Filter;
  readonly noise: import('tone').NoiseSynth;
  readonly pad: import('tone').PolySynth<import('tone').Synth>;
  readonly subBass: import('tone').Synth;
  readonly masterLimiter: import('tone').Limiter;
}

let cached: Voices | null = null;
let inFlight: Promise<Voices> | null = null;

const buildVoices = async (): Promise<Voices> => {
  const Tone = await import('tone');
  await Tone.start();

  // 1. KICK — sub-bass impact (pulse fire, big hit, level-up tick).
  const kick = new Tone.MembraneSynth({
    pitchDecay: 0.05,
    octaves: 6,
    envelope: { attack: 0.001, decay: 0.08, sustain: 0.0, release: 0.05 },
    oscillator: { type: 'sine' },
  }).toDestination();
  kick.volume.value = -8;

  // 2. PLUCK — bright triangle (mote pickup, UI click, kill-stinger note).
  const pluck = new Tone.Synth({
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.002, decay: 0.08, sustain: 0.0, release: 0.06 },
  }).toDestination();
  pluck.volume.value = -16;

  // 3. SWELL — saw+sub-saw with slow filter open (pulse charge, victory).
  const swellFilter = new Tone.Filter({ type: 'lowpass', frequency: 200, Q: 1 }).toDestination();
  const swell = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.4, decay: 0.3, sustain: 0.4, release: 0.6 },
  }).connect(swellFilter);
  swell.volume.value = -18;

  // 4. MALLET — sine with shaped envelope (level-up triad, UI confirmations).
  const mallet = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.005, decay: 0.2, sustain: 0.0, release: 0.15 },
  }).toDestination();
  mallet.volume.value = -14;

  // 5. NOISE_BURST — filtered noise (hit landed, UI button click).
  const noiseFilter = new Tone.Filter({ type: 'bandpass', frequency: 2000, Q: 4 }).toDestination();
  const noise = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.012, sustain: 0.0, release: 0.01 },
  }).connect(noiseFilter);
  noise.volume.value = -20;

  // 6. PAD — 3-voice sine ensemble (ambient music base layer).
  const pad = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'sine' },
    envelope: { attack: 1.5, decay: 0.5, sustain: 1.0, release: 2.0 },
  }).toDestination();
  pad.volume.value = -22;

  // 7. SUB_BASS — sine duty-cycle pulse (music base, side-chained).
  const subBass = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.3 },
  }).toDestination();
  subBass.volume.value = -16;

  // MASTER MIX — brick-wall limiter at -1 dBFS true peak (LAW 6 audio safety).
  const masterLimiter = new Tone.Limiter(-1).toDestination();
  Tone.Destination.chain(masterLimiter);

  return {
    kick,
    pluck,
    swellFilter,
    swell,
    mallet,
    noiseFilter,
    noise,
    pad,
    subBass,
    masterLimiter,
  };
};

/** Lazily creates (once) and returns the shared instrument voice set.
 *  Concurrent callers during construction share the same in-flight promise
 *  so Tone.js is only ever initialized once. */
export const createVoices = async (): Promise<Voices> => {
  if (cached) {
    return cached;
  }
  if (!inFlight) {
    inFlight = buildVoices().then((voices) => {
      cached = voices;
      return voices;
    });
  }
  return inFlight;
};

/** Test/debug helper: returns the cached voice set without triggering
 *  creation, or null if createVoices() has never resolved. */
export const cachedVoices = (): Voices | null => cached;
