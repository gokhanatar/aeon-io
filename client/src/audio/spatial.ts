// ÆON v5 — stereo panning + distance-based lowpass for positional SFX. The
// pure math is exported standalone (panAndFilterFor) so it can be unit
// tested without touching Tone.js or the DOM; applySpatial wires it onto an
// actual voice via a lazily-imported Tone Panner+Filter pair.

const PAN_DIVISOR_PX = 1200;
const CUTOFF_NEAR_HZ = 20000;
const CUTOFF_FAR_HZ = 800;
const CUTOFF_FAR_DISTANCE_PX = 1200;

export interface SpatialParams {
  readonly pan: number;
  readonly cutoffHz: number;
}

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

/** Pure positional-audio math: `dx` is the source's horizontal offset from
 *  the listener (px, world space), `distance` is the straight-line distance
 *  (px). Pan is dx/1200 clamped to [-1, 1]; cutoff falls linearly from
 *  20000Hz (at distance 0) to 800Hz (at distance >= 1200px). */
export const panAndFilterFor = (dx: number, distance: number): SpatialParams => {
  const pan = clamp(dx / PAN_DIVISOR_PX, -1, 1);
  const t = clamp(distance / CUTOFF_FAR_DISTANCE_PX, 0, 1);
  const cutoffHz = CUTOFF_NEAR_HZ + (CUTOFF_FAR_HZ - CUTOFF_NEAR_HZ) * t;
  return { pan, cutoffHz };
};

/** Attaches a Panner + lowpass Filter in front of `voice`'s destination
 *  chain, tuned by `panAndFilterFor(dx, distance)`. Lazily imports Tone.js.
 *  No-op (returns null) if Tone or Web Audio is unavailable. */
export const applySpatial = async (
  voice: { connect: (node: unknown) => unknown },
  dx: number,
  distance: number,
): Promise<{ panner: import('tone').Panner; filter: import('tone').Filter } | null> => {
  try {
    const Tone = await import('tone');
    const { pan, cutoffHz } = panAndFilterFor(dx, distance);
    const filter = new Tone.Filter({ type: 'lowpass', frequency: cutoffHz, Q: 1 }).toDestination();
    const panner = new Tone.Panner(pan).connect(filter);
    voice.connect(panner);
    return { panner, filter };
  } catch {
    return null;
  }
};
