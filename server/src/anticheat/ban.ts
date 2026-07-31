// ÆON v5 — Ban application: soft shadow-ban (matches only with shadowed
// accounts or bots — I23) and hard ban (handshake rejected, code 4).
// Every action carries evidence and is audit-logged.

import type { CheatEvidence } from './validator.js';

export type BanKind = 'shadow' | 'hard';

export interface BanRecord {
  guestToken: string;
  kind: BanKind;
  reason: string;
  evidence: CheatEvidence[];
  issuedAtUtc: number;
}

/** In-memory ban registry backed by the moderation table at boot; writes
 *  flow through persistence/moderation.ts (the registry is the hot-path
 *  read model). */
export class BanRegistry {
  private readonly bans = new Map<string, BanRecord>();

  load(records: readonly BanRecord[]): void {
    for (const r of records) this.bans.set(r.guestToken, r);
  }

  issue(record: BanRecord): void {
    this.bans.set(record.guestToken, record);
  }

  lift(guestToken: string): void {
    this.bans.delete(guestToken);
  }

  kindFor(guestToken: string): BanKind | null {
    return this.bans.get(guestToken)?.kind ?? null;
  }

  isShadowed(guestToken: string): boolean {
    return this.kindFor(guestToken) === 'shadow';
  }

  isHardBanned(guestToken: string): boolean {
    return this.kindFor(guestToken) === 'hard';
  }

  all(): BanRecord[] {
    return [...this.bans.values()];
  }
}

/** Escalation policy: repeated validator evidence escalates shadow → hard.
 *  Pure decision function — callers persist + log. */
export function decideEscalation(
  existing: BanKind | null,
  evidenceCount: number,
): BanKind | null {
  if (existing === 'hard') return null; // terminal
  if (evidenceCount >= 20) return 'hard';
  if (evidenceCount >= 5) return existing === 'shadow' ? null : 'shadow';
  return null;
}
