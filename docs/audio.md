# Audio Design

ÆON.IO's audio is 100% procedural synthesis (Tone.js). No audio files ship.
Every sound has gameplay meaning — nothing is purely decorative, because
decorative audio can mask a gameplay cue. This document is the source of
truth for `client/src/audio/synth.ts` and `client/src/audio/sfx.ts`.

## References

| Reference | Quality Borrowed | Lesson |
|---|---|---|
| **Geometry Wars** | "The sound of points piling up" — high-rate, satisfying | Pickup sounds layer cleanly, no muddy buildup |
| **Tetris Effect** | Music IS the gameplay | Every player action triggers a beat-aware audio response |
| **Devil Daggers** | Hostile soundscape, minimalist but terrifying | Silence is a tool |
| **Sayonara Wild Hearts** | Every action triggers a beat | Tempo-sync events to the music grid |
| **Hotline Miami** | Synthwave that the player wears | — |
| **Beat Saber** | Hits-on-beat dopamine | — |

## Instrument Voices (Tone.js, literal configuration)

All seven voices below are the literal synth definitions for
`client/src/audio/synth.ts`. Values are exact — do not retune without
updating this document.

### 1. KICK — sub-bass impact
Used for: pulse fire, big hit, level-up tick.

```typescript
export const kick = new Tone.MembraneSynth({
  pitchDecay: 0.05,
  octaves: 6,
  envelope: { attack: 0.001, decay: 0.08, sustain: 0.0, release: 0.05 },
  oscillator: { type: 'sine' },
}).toDestination();
kick.volume.value = -8;
```

### 2. PLUCK — bright triangle
Used for: mote pickup, UI click, kill stinger note.

```typescript
export const pluck = new Tone.Synth({
  oscillator: { type: 'triangle' },
  envelope: { attack: 0.002, decay: 0.08, sustain: 0.0, release: 0.06 },
}).toDestination();
pluck.volume.value = -16;
```

### 3. SWELL — saw + sub-saw with slow filter open
Used for: pulse charge, victory.

```typescript
export const swellFilter = new Tone.Filter({ type: 'lowpass', frequency: 200, Q: 1 }).toDestination();
export const swell = new Tone.PolySynth(Tone.Synth, {
  oscillator: { type: 'sawtooth' },
  envelope: { attack: 0.4, decay: 0.3, sustain: 0.4, release: 0.6 },
}).connect(swellFilter);
swell.volume.value = -18;
// Detune handled per-note via .triggerAttack with detune option.
```

### 4. MALLET — sine with shaped envelope
Used for: level-up triad, UI confirmations.

```typescript
export const mallet = new Tone.Synth({
  oscillator: { type: 'sine' },
  envelope: { attack: 0.005, decay: 0.2, sustain: 0.0, release: 0.15 },
}).toDestination();
mallet.volume.value = -14;
```

### 5. NOISE_BURST — filtered noise
Used for: hit landed, UI button click.

```typescript
export const noiseFilter = new Tone.Filter({ type: 'bandpass', frequency: 2000, Q: 4 }).toDestination();
export const noise = new Tone.NoiseSynth({
  noise: { type: 'white' },
  envelope: { attack: 0.001, decay: 0.012, sustain: 0.0, release: 0.01 },
}).connect(noiseFilter);
noise.volume.value = -20;
```

### 6. PAD — 3-voice sine ensemble
Used for: ambient music base layer.

```typescript
export const pad = new Tone.PolySynth(Tone.Synth, {
  oscillator: { type: 'sine' },
  envelope: { attack: 1.5, decay: 0.5, sustain: 1.0, release: 2.0 },
}).toDestination();
pad.volume.value = -22;
```

### 7. SUB_BASS — sine 50Hz duty-cycle pulse
Used for: music base, side-chained to kick.

```typescript
export const subBass = new Tone.Synth({
  oscillator: { type: 'sine' },
  envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.3 },
}).toDestination();
subBass.volume.value = -16;
```

### Master Mix

Brick-wall limiter at **-1 dBFS** true peak (LAW 6 audio safety):

```typescript
export const masterLimiter = new Tone.Limiter(-1).toDestination();
Tone.Destination.chain(masterLimiter);
```

Descriptive (non-literal) voice notes, preserved from the design brief:

- KICK: sine 60Hz with pitch envelope down to 40Hz over 80ms, fast decay.
- PLUCK: triangle wave, lowpass filter envelope, 80ms decay.
- SWELL: saw + sub-saw detuned by 7 cents, slow lowpass open, 600ms.
- MALLET: sine with shaped envelope, no detune, 200ms decay.
- NOISE BURST: filtered noise, 12ms duration, bandpass at 2kHz.
- PAD: 3-voice sine ensemble, slow attack, infinite sustain, slow release.
- SUB-BASS PULSE: sine 50Hz, 50% duty cycle, side-chained to kick.

## Event → Sound Mapping

Implemented in `client/src/audio/sfx.ts` with these exact triggers:

| Event | Sound | Notes |
|---|---|---|
| Pulse charge starts | swell at A2 fading up to A4 over `PULSE_CHARGE_MS_BY_TIER[tier]` | The swell IS the charge meter |
| Pulse fires | kick at C2 + noise burst | Hit-stop 30ms paired |
| Pulse lands a kill | swell stinger A-C-E-A, 4 notes in 240ms | Synced to next beat |
| Mote pickup | pluck at A4 + 2 semitones per consecutive pickup within 1s | Combo encouragement |
| Take damage | noise burst + crimson screen flash 80ms | Audio + visual paired |
| Tier-up | mallet C-E-G arpeggio in 180ms | Brief celebration |
| Match start | swell A2→A4 over 1.5s + kick on beat 1 | Establishes tension |
| Match end (win) | mallet ascending major scale, 8 notes over 800ms | Victory stinger |
| Match end (lose) | swell A→E→C→A descending over 380ms | Death cinematic audio |
| UI hover | noise burst at -28 dBFS, 12ms | Subtle |
| UI click | noise burst at -22 dBFS + pluck at A5 | Confirmed action |
| Engineered silence (death) | master rampTo -30 dBFS over 80ms, hold 280ms, rampTo 0 dBFS over 800ms | Critical pacing tool |

Additional descriptive mapping notes:

- Input register: 12ms sine 880Hz "tick" at -18 dBFS.
- Resource pickup: pluck A4, 80ms decay, +2 semitones per consecutive
  pickup within 1 sec.
- Hit landed: kick + low pluck D2 + 30ms hit-stop synced to audio.
- Kill: swell + stinger melody (A minor arpeggio).
- Death: descending arpeggio A→E→C→A, 380ms total.
- Level up: triad arpeggio C-E-G + sparkle (high mallet hits).
- UI button hover: tick -24 dBFS, 12ms.
- UI button click: noise burst 1ms + tick.

## Adaptive Music (3 Stems)

Implemented in `client/src/audio/music.ts` via `transitionTo(mode)`.

| Stem | BPM | Key | Volume | Composition |
|---|---|---|---|---|
| **CALM** | 96 | A minor | -12 dBFS | Sine pad (A2 + E3 + A3) + sub-bass pulse on beat 1 + soft mallet arpeggio A-C-E quarter notes |
| **TENSION** | 96 | A minor | -9 dBFS | Calm layer + filtered-noise wash + offbeat pluck stabs on the "&" of beats 2 and 4 |
| **CLIMAX** | 144 | A Phrygian (perfect 5th up from A minor base) | -6 dBFS | All previous + driving kick on beats 1 and 3 + chord stab on downbeat |

```typescript
export type Mode = 'calm' | 'tension' | 'climax';

const CALM_BPM = 96;
const CLIMAX_BPM = 144;
const CROSSFADE_MS = 1500;

export const calmVol = new Tone.Volume(-Infinity).toDestination();
export const tensionVol = new Tone.Volume(-Infinity).toDestination();
export const climaxVol = new Tone.Volume(-Infinity).toDestination();

calmVol.volume.rampTo(-12, 0); // start calm audible

export function transitionTo(mode: Mode): void {
  if (mode === currentMode) return;
  const targets = { calm: -12, tension: -9, climax: -6 };
  const mute = -Infinity;
  calmVol.volume.rampTo(mode === 'calm' ? targets.calm : mute, CROSSFADE_MS / 1000);
  tensionVol.volume.rampTo(mode === 'tension' ? targets.tension : mute, CROSSFADE_MS / 1000);
  climaxVol.volume.rampTo(mode === 'climax' ? targets.climax : mute, CROSSFADE_MS / 1000);
  if (mode === 'climax') Tone.Transport.bpm.rampTo(CLIMAX_BPM, 4);
  else Tone.Transport.bpm.rampTo(CALM_BPM, 4);
  currentMode = mode;
}
```

### Crossfade & Danger Metric

- Crossfade: **1500ms** exponential gain ramp between stems.
- Stem selection is driven by a **local danger metric per player**: a
  rolling **3-second proximity-weighted threat sum**. As the sum rises,
  the driver escalates calm → tension → climax; as it falls, it de-escalates.

### Stingers

- **KILL stinger**: 4-note arpeggio A-C-E-A in the current music key,
  240ms total, played on the next beat to feel intentional.
- **VICTORY stinger**: ascending major scale, 8 notes, 800ms.
- **COMEBACK stinger**: rising semitone glissando, 600ms, plays at the HP
  recovery moment.

## Spatial Audio

- Stereo panning based on entity x-position relative to camera center
  (-1 left, +1 right).
- Lowpass filter on distant entities: cutoff frequency scales inversely
  with distance, from **20kHz at center** to **800Hz at edge of AoI**.
- HRTF-lite: cheap, no Web Audio HRTF nodes required; perceptually
  sufficient for a 2D field.

## Engineered Silence

On player death: master bus drops to **-30 dBFS over 80ms**, holds for
**280ms**, ramps back over **800ms**. Respawn punches through the silence
with a "you are alive" sting. This is a deliberate pacing tool, not a bug.

## Master Mix

- Brick-wall limiter at **-1 dBFS** true peak.
- SFX bus side-chains the music bus during dense combat (music ducks
  **3 dB**).
- Master normalized to **-14 LUFS** integrated (loudness standard for game
  broadcast).

## Web Audio Quirk Protection

- Audio context created on the first user gesture (Chrome autoplay
  policy compliance).
- All instruments are lazy-instantiated on the first event of that type.
- Tone.js is loaded after first render (lazy import) — it must not block
  the ≤50KB first-paint bundle.
