// ÆON v5 — easing curves for UI/entity motion. No linear motion helpers: the
// visual design language (MASTER_PROMPT_v5 §VISUAL DESIGN LANGUAGE) mandates
// every animated value ride a curve, never a straight interpolation.

/** Cubic-bezier(0.33, 1.0, 0.68, 1.0) approximation — a fast-out, gentle-in
 *  ease used for UI reveals and camera-adjacent motion. Monotonic on [0,1],
 *  f(0)=0, f(1)=1. */
export const easeOutCubicBezier = (t: number): number => {
  const c = 1 - t;
  return 1 - c * c * c;
};

/** Classic ease-in-cubic: slow start, accelerating finish. */
export const easeInCubic = (t: number): number => t * t * t;

/** Elastic-out with a ~1.15-amplitude overshoot that decays and settles near
 *  1 well before t=1. Tuned for the 280ms spawn-in pop specified for
 *  shard/UI entrances. */
export const elasticOut = (t: number): number => {
  if (t <= 0) {
    return 0;
  }
  if (t >= 1) {
    return 1;
  }
  const amplitude = 1.15;
  const period = 0.3;
  const phaseShift = period / 4;
  return (
    amplitude * Math.pow(2, -12 * t) * Math.sin(((t - phaseShift) * (2 * Math.PI)) / period) + 1
  );
};

export type Ease = (t: number) => number;

/** Interpolates from `from` to `to` at progress `t`, shaped by `ease`. */
export const tween = (from: number, to: number, t: number, ease: Ease): number =>
  from + (to - from) * ease(t);
