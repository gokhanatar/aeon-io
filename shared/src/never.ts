// ÆON v5 — Exhaustive switch helper (LAW 15).
// At runtime, throws if a case was missed; at compile time, prevents that.

export function exhaustive(_x: never, message?: string): never {
  throw new Error(message ?? `Non-exhaustive switch reached: ${JSON.stringify(_x)}`);
}
