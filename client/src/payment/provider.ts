// ÆON v5 — client-side payment provider selection (GLOBAL PAYMENT
// STRATEGY: provider is an interface, not a hardcoded choice; MVP ships a
// Stripe stub everywhere non-gated).

import type {
  CheckoutInput,
  CheckoutSession,
  PaymentError,
  PaymentProvider,
  Purchase,
  Refund,
} from '../../../shared/src/payment-provider.js';
import { createStripeStub } from '../../../shared/src/payment-provider.js';
import { isGatedRegion } from '../../../shared/src/compliance.js';
import type { Result } from '../../../shared/src/result.js';

export type {
  CheckoutInput,
  CheckoutSession,
  PaymentError,
  PaymentProvider,
  Purchase,
  Refund,
  Result,
};

/** MVP: Stripe everywhere non-gated (per compliance.isGatedRegion); no providers in gated regions. */
export const providersForRegion = (region: string): string[] =>
  isGatedRegion(region) ? [] : ['stripe'];

let singleton: PaymentProvider | null = null;

/** Returns the singleton active provider instance (MVP: Stripe stub). */
export const activeProvider = (): PaymentProvider => {
  if (singleton === null) {
    singleton = createStripeStub();
  }
  return singleton;
};
