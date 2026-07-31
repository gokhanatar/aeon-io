// ÆON v5 — Server-side reconciliation bookkeeping: tracks per-client sent
// vs acked snapshot sequences and enforces I15 (ack ≤ latest sent) and
// I16's server half (the client clamps visual jumps to RECONCILE_MAX_JUMP_PX;
// the server guarantees the authoritative state it sends is continuous by
// construction of the fixed-timestep simulation).

import { RECONCILE_MAX_JUMP_PX } from '../../../shared/src/constants.js';
import type { Vec2 } from '../../../shared/src/types.js';
import { vDist } from '../../../shared/src/math.js';

export interface ReconciliationStats {
  sentSeq: number;
  ackedSeq: number;
  impossibleAcks: number;
  fullResends: number;
}

export function freshReconciliationStats(): ReconciliationStats {
  return { sentSeq: 0, ackedSeq: 0, impossibleAcks: 0, fullResends: 0 };
}

/** Advances the sent counter (strictly monotonic — I14). */
export function nextSnapshotSeq(stats: ReconciliationStats): number {
  stats.sentSeq += 1;
  return stats.sentSeq;
}

/** Validates an incoming ack; returns false for impossible acks (I15). */
export function recordAck(stats: ReconciliationStats, ackSeq: number): boolean {
  if (ackSeq > stats.sentSeq) {
    stats.impossibleAcks += 1;
    return false;
  }
  if (ackSeq > stats.ackedSeq) stats.ackedSeq = ackSeq;
  return true;
}

/** Whether a server-authoritative position step would force the client to
 *  jump beyond the reconciliation clamp — used by the differential test to
 *  verify prediction agreement stays within bounds (I16). */
export function withinReconcileBound(predicted: Vec2, authoritative: Vec2): boolean {
  return vDist(predicted, authoritative) <= RECONCILE_MAX_JUMP_PX;
}
