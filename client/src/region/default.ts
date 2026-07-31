// ÆON v5 — single-region MVP server default (GLOBAL DEPLOYMENT
// ARCHITECTURE: one server, Frankfurt/Amsterdam, that plays well for the
// whole world via client-side prediction). Multi-region migration is a
// configuration change, not a refactor — this function is that hook.

/**
 * Returns the server region the client should connect to. MVP is
 * single-region ('EU'); VITE_AEON_REGION documents the future
 * multi-region override point without requiring any code change.
 */
export const defaultServerRegion = (): string => {
  const raw: unknown = import.meta.env['VITE_AEON_REGION'];
  const configured = typeof raw === 'string' ? raw : undefined;
  return configured !== undefined && configured.length > 0 ? configured : 'EU';
};
