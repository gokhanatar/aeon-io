// ÆON v5 — thin client wrapper around the shared Stripe stub adapter.
// MVP behavior: never charges, simulates checkout success after a short
// delay; UI always shows the "no charge applied" notice (GLOBAL PAYMENT
// STRATEGY).

import { createStripeStub } from '../../../shared/src/payment-provider.js';
import type { Purchase, PaymentError } from '../../../shared/src/payment-provider.js';
import type { Result } from '../../../shared/src/result.js';

export const stripeStub = createStripeStub();

type Translate = (key: string, params?: Record<string, string | number>) => string;

/** Composes createCheckout -> confirmPurchase for a single cosmetic buy. */
export const checkoutCosmetic = async (
  cosmeticId: number,
  priceUsdCents: number,
  region: string,
): Promise<Result<Purchase, PaymentError>> => {
  const sessionResult = await stripeStub.createCheckout({
    cosmeticId,
    priceUsdCents,
    region,
  });

  if (!sessionResult.ok) {
    return sessionResult;
  }

  return stripeStub.confirmPurchase(sessionResult.value.sessionId);
};

/** UI-facing "MVP — no charge applied" notice, sourced from i18n. */
export const premiumNotice = (t: Translate): string => t('premiumNotice');
