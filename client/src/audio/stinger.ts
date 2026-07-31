// ÆON v5 — short musical stingers for kill/victory/comeback/defeat moments.
// Each schedules its notes against Tone.Transport when it is running (so the
// stinger lands quantized to the next beat, per the spec's "Synced to next
// beat" note on the kill stinger) and falls back to immediate scheduling
// otherwise. Lazily imports Tone.js.

import type { Voices } from './synth.js';

const noteNow = async (): Promise<number> => {
  const Tone = await import('tone');
  if (Tone.Transport.state === 'started') {
    return Tone.Transport.nextSubdivision('4n');
  }
  return Tone.now();
};

/** Kill stinger: swell A4-C5-E5-A5, 4 notes over 240ms, quantized to the
 *  next beat when Transport is running. */
export const killStinger = async (voices: Voices): Promise<void> => {
  const start = await noteNow();
  const notes = ['A4', 'C5', 'E5', 'A5'];
  const step = 0.24 / notes.length;
  notes.forEach((note, i) => {
    voices.swell.triggerAttackRelease(note, step * 0.9, start + i * step);
  });
};

/** Victory stinger: mallet ascending A major scale, 8 notes over 800ms. */
export const victoryStinger = async (voices: Voices): Promise<void> => {
  const start = await noteNow();
  const scale = ['A4', 'B4', 'C#5', 'D5', 'E5', 'F#5', 'G#5', 'A5'];
  const step = 0.8 / scale.length;
  scale.forEach((note, i) => {
    voices.mallet.triggerAttackRelease(note, step * 0.9, start + i * step);
  });
};

/** Comeback stinger: rising semitone glissando over 600ms (swell voice). */
export const comebackStinger = async (voices: Voices): Promise<void> => {
  const start = await noteNow();
  const startMidi = 57; // A3
  const steps = 12;
  const durationS = 0.6;
  const stepS = durationS / steps;
  for (let i = 0; i < steps; i++) {
    const midi = startMidi + i;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    voices.swell.triggerAttackRelease(freq, stepS * 0.9, start + i * stepS);
  }
};

/** Defeat arpeggio: swell A4 -> E4 -> C4 -> A3 descending over 380ms. */
export const defeatArpeggio = async (voices: Voices): Promise<void> => {
  const start = await noteNow();
  const notes = ['A4', 'E4', 'C4', 'A3'];
  const step = 0.38 / notes.length;
  notes.forEach((note, i) => {
    voices.swell.triggerAttackRelease(note, step * 0.9, start + i * step);
  });
};
