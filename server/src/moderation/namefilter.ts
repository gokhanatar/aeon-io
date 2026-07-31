// ÆON v5 — Server-side name filter (I36): normalize → transliteration-fold
// → profanity check; failures fall back to a procedural noun-adjective name.

import { checkName, generateFallbackName } from '../../../shared/src/moderation/profanity.js';
import { log } from '../observability/logging.js';

export interface NameDecision {
  accepted: boolean;
  finalName: string;
  matchLanguage?: string;
}

/** Filters a proposed display name; always returns a usable name. */
export function filterName(proposed: string, fallbackSeed: number): NameDecision {
  const trimmed = proposed.trim().slice(0, 24);
  if (trimmed.length < 2) {
    return { accepted: false, finalName: generateFallbackName(fallbackSeed) };
  }
  const result = checkName(trimmed);
  if (result.pass) return { accepted: true, finalName: trimmed };
  log.info({ language: result.language }, 'moderation.name.rejected');
  const decision: NameDecision = {
    accepted: false,
    finalName: generateFallbackName(fallbackSeed),
  };
  if (result.language !== undefined) decision.matchLanguage = result.language;
  return decision;
}
