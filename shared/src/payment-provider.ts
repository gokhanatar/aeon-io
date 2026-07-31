// ÆON v5 — Payment provider interface (GLOBAL PAYMENT STRATEGY).
// Provider is an interface, not a hardcoded choice. MVP ships only a Stripe
// stub that never performs network I/O and never charges anyone.

import type { Result } from './result.js';
import { ok, err } from './result.js';
import { isGatedRegion } from './compliance.js';

export interface CheckoutInput {
  readonly cosmeticId: number;
  readonly priceUsdCents: number;
  readonly region: string;
}

export interface CheckoutSession {
  readonly sessionId: string;
  readonly simulated: boolean;
}

export interface Purchase {
  readonly purchaseId: string;
  readonly cosmeticId: number;
  readonly completedAtUtc: number;
}

export interface Refund {
  readonly refundId: string;
  readonly purchaseId: string;
}

export type PaymentError =
  | { readonly kind: 'unavailable-in-region'; readonly detail: string }
  | { readonly kind: 'invalid-item'; readonly detail: string }
  | { readonly kind: 'session-not-found'; readonly detail: string }
  | { readonly kind: 'already-refunded'; readonly detail: string };

export interface PaymentProvider {
  readonly id: string;
  readonly displayName: string;
  readonly availableInRegion: (region: string) => boolean;
  readonly supportedCurrencies: readonly string[];
  createCheckout(input: CheckoutInput): Promise<Result<CheckoutSession, PaymentError>>;
  confirmPurchase(sessionId: string): Promise<Result<Purchase, PaymentError>>;
  refund(purchaseId: string): Promise<Result<Refund, PaymentError>>;
}

const STRIPE_SIMULATED_DELAY_MS = 500;

interface StubSession {
  readonly cosmeticId: number;
  readonly region: string;
  confirmed: boolean;
}

interface StubPurchase {
  readonly purchaseId: string;
  readonly cosmeticId: number;
  readonly completedAtUtc: number;
  refunded: boolean;
}

/** Builds a fresh Stripe stub provider: no network I/O, simulates a 500ms checkout delay, deterministic IDs. */
export function createStripeStub(): PaymentProvider {
  const sessions = new Map<string, StubSession>();
  const purchases = new Map<string, StubPurchase>();
  let sessionCounter = 0;
  let purchaseCounter = 0;
  let refundCounter = 0;

  const availableInRegion = (region: string): boolean => !isGatedRegion(region);

  return {
    id: 'stripe',
    displayName: 'Stripe (MVP stub — no charge applied)',
    availableInRegion,
    supportedCurrencies: ['USD', 'EUR', 'GBP'] as const,

    async createCheckout(input: CheckoutInput): Promise<Result<CheckoutSession, PaymentError>> {
      if (!availableInRegion(input.region)) {
        return err({ kind: 'unavailable-in-region', detail: `region ${input.region} is gated` });
      }
      if (!Number.isInteger(input.cosmeticId) || input.cosmeticId < 1 || input.cosmeticId > 30) {
        return err({
          kind: 'invalid-item',
          detail: `cosmeticId ${input.cosmeticId} is out of range`,
        });
      }

      sessionCounter += 1;
      const sessionId = `sess_${sessionCounter}`;
      sessions.set(sessionId, {
        cosmeticId: input.cosmeticId,
        region: input.region,
        confirmed: false,
      });

      await new Promise((r) => setTimeout(r, STRIPE_SIMULATED_DELAY_MS));

      return ok({ sessionId, simulated: true });
    },

    async confirmPurchase(sessionId: string): Promise<Result<Purchase, PaymentError>> {
      await Promise.resolve(); // simulated provider round-trip boundary
      const session = sessions.get(sessionId);
      if (!session) {
        return err({ kind: 'session-not-found', detail: `no session ${sessionId}` });
      }

      session.confirmed = true;

      purchaseCounter += 1;
      const purchaseId = `pur_${purchaseCounter}`;
      const completedAtUtc = Date.now();
      purchases.set(purchaseId, {
        purchaseId,
        cosmeticId: session.cosmeticId,
        completedAtUtc,
        refunded: false,
      });

      return ok({ purchaseId, cosmeticId: session.cosmeticId, completedAtUtc });
    },

    async refund(purchaseId: string): Promise<Result<Refund, PaymentError>> {
      await Promise.resolve(); // simulated provider round-trip boundary
      const purchase = purchases.get(purchaseId);
      if (!purchase) {
        return err({ kind: 'session-not-found', detail: `no purchase ${purchaseId}` });
      }
      if (purchase.refunded) {
        return err({ kind: 'already-refunded', detail: `purchase ${purchaseId} already refunded` });
      }

      purchase.refunded = true;
      refundCounter += 1;
      const refundId = `ref_${refundCounter}`;

      return ok({ refundId, purchaseId });
    },
  };
}
