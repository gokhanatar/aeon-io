// ÆON v5 — procedural cosmetic style flags for all 30 shipped cosmetics
// (MASTER_PROMPT_v5 §THE 30 COSMETICS CATALOG, lines 694-763). No asset
// files: every visual is a cheap flag the renderer interprets while drawing
// the shard, matching the "All cosmetic visuals are procedural" mandate.

export interface CosmeticStyle {
  tint?: string;
  glowMul?: number;
  trailLen?: number;
  orbitDots?: number;
  breathe?: boolean;
  afterimage?: boolean;
  innerPattern?: 'rune' | 'nebula' | 'aurora' | 'crackle' | 'facets' | null;
  hueShift?: boolean;
  outlineOnly?: boolean;
  selfDraw?: boolean;
  shimmer?: boolean;
  sparkle?: boolean;
  spiral?: boolean;
  flare?: boolean;
  lightBend?: boolean;
  filament?: boolean;
}

const EMPTY_STYLE: CosmeticStyle = {};

/** Cheap procedural style flags for each of the 30 v5 cosmetic ids. */
export const cosmeticStyle = (id: number): CosmeticStyle => {
  switch (id) {
    // FREE (1-10)
    case 1: // Default — base CYAN shard, no embellishment.
      return EMPTY_STYLE;
    case 2: // Drift — slow rotating shard (rotation handled by caller via rot).
      return { breathe: false };
    case 3: // Spiral — particles trail in a tight spiral.
      return { spiral: true, trailLen: 6 };
    case 4: // Quartz — subtle facet highlights.
      return { innerPattern: 'facets' };
    case 5: // Bloom — outer glow doubled.
      return { glowMul: 2 };
    case 6: // Trail — a long fading trail.
      return { trailLen: 12 };
    case 7: // Halo — thin ring orbits the shard 8px out.
      return { orbitDots: 1 };
    case 8: // Whisper — audio-only cosmetic, base visual.
      return EMPTY_STYLE;
    case 9: // Spark — small sparkle particles on mote pickup.
      return { sparkle: true };
    case 10: // Echo — brief CYAN afterimage on movement.
      return { afterimage: true };
    // EARNED (11-20)
    case 11: // Frost — pale cyan-white frosted texture.
      return { tint: '#E6FBFB' };
    case 12: // Ember — warm amber shard with internal glow flicker.
      return { tint: '#FF8830' };
    case 13: // Rune — inner geometric pattern slowly rotates.
      return { innerPattern: 'rune' };
    case 14: // Storm — crackling micro-particles inside the outline.
      return { innerPattern: 'crackle' };
    case 15: // Tide — outline gently breathes in/out.
      return { breathe: true };
    case 16: // Pulse-Wave-Ring — the pulse visual is doubled.
      return { orbitDots: 0 };
    case 17: // Drift-Trail — trail is longer and softer.
      return { trailLen: 16 };
    case 18: // Bloom-Bright — pulse fires with a brief extra bloom.
      return { glowMul: 1.6 };
    case 19: // Constellation — 3 small satellite dots orbit the shard.
      return { orbitDots: 3 };
    case 20: // Phoenix — death animation includes a 1s ember-shower.
      return { sparkle: true, tint: '#FF8830' };
    // PREMIUM (21-30)
    case 21: // Prism — faint rainbow refraction, subtle hue shift on move.
      return { hueShift: true };
    case 22: // Eclipse — dark shard with a thin glowing outline.
      return { outlineOnly: true };
    case 23: // Aurora — VIOLET+CYAN gradient, slowly rotates.
      return { innerPattern: 'aurora' };
    case 24: // Filament — glowing thin trail filament with gentle physics.
      return { filament: true, trailLen: 10 };
    case 25: // Nebula — soft VIOLET cloud interior, drifts slowly.
      return { innerPattern: 'nebula' };
    case 26: // Comet — long bright trail with sparkling particles.
      return { sparkle: true, trailLen: 20 };
    case 27: // Quasar — bright pulsing center, flares timed to pulse charge.
      return { flare: true };
    case 28: // Singularity — shard bends light around it (visual only).
      return { lightBend: true };
    case 29: // Origin — outline appears to draw itself each second.
      return { selfDraw: true };
    case 30: // ÆON — Founder's edition, unique shimmer signature.
      return { shimmer: true };
    default:
      return EMPTY_STYLE;
  }
};
