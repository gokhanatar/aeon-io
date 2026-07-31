// ÆON v5 — Match audit trail (LAW 12, I24): every match's input stream +
// seed is recorded so any outcome is reconstructible deterministically.
// The replay blob is the anti-cheat evidence of last resort.

import { deflateSync, inflateSync } from 'node:zlib';
import type { PlayerId, MatchId } from '../../../shared/src/types.js';
import { PROTOCOL_VERSION } from '../../../shared/src/constants.js';

export interface RecordedInput {
  tick: number;
  playerId: PlayerId;
  seq: number;
  x: number;
  y: number;
  buttons: number;
}

export interface MatchRecording {
  matchId: MatchId;
  seed: string; // bigint as decimal string
  protocolVersion: number;
  startedAtUtc: number;
  inputs: RecordedInput[];
}

/** Accumulates one match's authoritative input stream. */
export class MatchAuditor {
  private readonly inputs: RecordedInput[] = [];

  constructor(
    private readonly matchId: MatchId,
    private readonly seed: bigint,
    private readonly startedAtUtc: number,
  ) {}

  record(input: RecordedInput): void {
    this.inputs.push(input);
  }

  /** Serializes the recording to a compressed .aeon-replay blob
   *  (~50KB per 10-minute match; nothing but seed + inputs + version —
   *  no IPs, no UAs, no PII per the failure-mode catalog). */
  toBlob(): Buffer {
    const recording: MatchRecording = {
      matchId: this.matchId,
      seed: this.seed.toString(),
      protocolVersion: PROTOCOL_VERSION,
      startedAtUtc: this.startedAtUtc,
      inputs: this.inputs,
    };
    return deflateSync(Buffer.from(JSON.stringify(recording), 'utf8'));
  }

  get inputCount(): number {
    return this.inputs.length;
  }
}

/** Parses a .aeon-replay blob back into a recording (admin audit + the
 *  /replay viewer). Throws only on corrupt blobs — callers wrap. */
export function parseReplayBlob(blob: Buffer): MatchRecording {
  const json = inflateSync(blob).toString('utf8');
  const parsed = JSON.parse(json) as MatchRecording;
  if (
    typeof parsed.matchId !== 'string' ||
    typeof parsed.seed !== 'string' ||
    parsed.protocolVersion !== PROTOCOL_VERSION ||
    !Array.isArray(parsed.inputs)
  ) {
    throw new Error('corrupt replay blob');
  }
  return parsed;
}
