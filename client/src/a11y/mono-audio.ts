// ÆON v5 — mono-audio accessibility toggle for single-sided hearing loss.
// applyMonoToContext sums L/R with -3dB compensation so combined loudness
// matches perceived stereo loudness (equal-power sum).

const STORAGE_KEY = 'aeon.a11y.monoAudio';

const readStored = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

const writeStored = (on: boolean): void => {
  try {
    if (on) {
      localStorage.setItem(STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage unavailable — non-fatal; setting still applies in-memory.
  }
};

let current = readStored();

export const isMonoAudio = (): boolean => current;

export const setMonoAudio = (on: boolean): void => {
  current = on;
  writeStored(on);
};

// -3dB gain compensation for summing two equal-power channels into one,
// preventing the mono mix from being perceived as louder than each
// original channel: 10^(-3/20) ≈ 0.7079.
const MINUS_3DB_GAIN = Math.pow(10, -3 / 20);

/**
 * Routes `source` through an L+R sum (via ChannelMerger fan-in on a
 * splitter) with -3dB gain compensation, returning the resulting node.
 * The caller connects the returned node onward (e.g. to ctx.destination).
 */
export const applyMonoToContext = (ctx: AudioContext, source: AudioNode): AudioNode => {
  const splitter = ctx.createChannelSplitter(2);
  const merger = ctx.createChannelMerger(2);
  const gain = ctx.createGain();
  gain.gain.value = MINUS_3DB_GAIN;

  source.connect(splitter);
  // Fan both L and R into both merger inputs -> identical mono signal on
  // each output channel.
  splitter.connect(merger, 0, 0);
  splitter.connect(merger, 0, 1);
  splitter.connect(merger, 1, 0);
  splitter.connect(merger, 1, 1);
  merger.connect(gain);

  return gain;
};
