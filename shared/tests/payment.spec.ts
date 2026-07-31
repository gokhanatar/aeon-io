// ÆON v5 — Stripe stub payment provider coverage (GLOBAL PAYMENT STRATEGY).
// Uses fake timers — no real 500ms waits.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createStripeStub } from '../src/payment-provider.js';
import type { PaymentProvider } from '../src/payment-provider.js';
import { isOk, isErr } from '../src/result.js';

describe('createStripeStub', () => {
  let provider: PaymentProvider;

  beforeEach(() => {
    vi.useFakeTimers();
    provider = createStripeStub();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('implements the PaymentProvider interface shape', () => {
    expect(provider.id).toBe('stripe');
    expect(typeof provider.displayName).toBe('string');
    expect(typeof provider.availableInRegion).toBe('function');
    expect(Array.isArray(provider.supportedCurrencies)).toBe(true);
    expect(typeof provider.createCheckout).toBe('function');
    expect(typeof provider.confirmPurchase).toBe('function');
    expect(typeof provider.refund).toBe('function');
  });

  it('createCheckout → confirmPurchase round-trip succeeds with simulated:true', async () => {
    const checkoutPromise = provider.createCheckout({
      cosmeticId: 21,
      priceUsdCents: 199,
      region: 'US',
    });

    await vi.advanceTimersByTimeAsync(500);
    const checkoutResult = await checkoutPromise;

    expect(isOk(checkoutResult)).toBe(true);
    if (!isOk(checkoutResult)) throw new Error('unreachable');
    expect(checkoutResult.value.simulated).toBe(true);

    const purchaseResult = await provider.confirmPurchase(checkoutResult.value.sessionId);
    expect(isOk(purchaseResult)).toBe(true);
    if (!isOk(purchaseResult)) throw new Error('unreachable');
    expect(purchaseResult.value.cosmeticId).toBe(21);
    expect(typeof purchaseResult.value.purchaseId).toBe('string');
    expect(typeof purchaseResult.value.completedAtUtc).toBe('number');
  });

  it('refund works once then errs "already-refunded"', async () => {
    const checkoutPromise = provider.createCheckout({
      cosmeticId: 5,
      priceUsdCents: 99,
      region: 'US',
    });
    await vi.advanceTimersByTimeAsync(500);
    const checkoutResult = await checkoutPromise;
    if (!isOk(checkoutResult)) throw new Error('unreachable');

    const purchaseResult = await provider.confirmPurchase(checkoutResult.value.sessionId);
    if (!isOk(purchaseResult)) throw new Error('unreachable');

    const firstRefund = await provider.refund(purchaseResult.value.purchaseId);
    expect(isOk(firstRefund)).toBe(true);

    const secondRefund = await provider.refund(purchaseResult.value.purchaseId);
    expect(isErr(secondRefund)).toBe(true);
    if (!isErr(secondRefund)) throw new Error('unreachable');
    expect(secondRefund.error.kind).toBe('already-refunded');
  });

  it('is unavailable in a gated region (CN)', () => {
    expect(provider.availableInRegion('CN')).toBe(false);
    expect(provider.availableInRegion('US')).toBe(true);
  });

  it('createCheckout errs for a gated region without advancing timers', async () => {
    const result = await provider.createCheckout({
      cosmeticId: 1,
      priceUsdCents: 99,
      region: 'CN',
    });
    expect(isErr(result)).toBe(true);
    if (!isErr(result)) throw new Error('unreachable');
    expect(result.error.kind).toBe('unavailable-in-region');
  });

  it('confirmPurchase errs "session-not-found" for an unknown session', async () => {
    const result = await provider.confirmPurchase('sess_does_not_exist');
    expect(isErr(result)).toBe(true);
    if (!isErr(result)) throw new Error('unreachable');
    expect(result.error.kind).toBe('session-not-found');
  });
});
