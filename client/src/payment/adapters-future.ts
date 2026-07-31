// ÆON v5 — documented future payment adapters (GLOBAL PAYMENT STRATEGY
// table). Data only: real region/currency/method mapping, not stub code.
// Also provides a structural runtime check any future adapter must pass.

import type { PaymentProvider } from '../../../shared/src/payment-provider.js';

export interface FutureAdapter {
  readonly id: string;
  readonly regions: readonly string[];
  readonly currencies: readonly string[];
  readonly method: string;
}

export const FUTURE_ADAPTERS: readonly FutureAdapter[] = [
  {
    id: 'paypal',
    regions: ['GLOBAL'],
    currencies: ['USD', 'EUR', 'GBP'],
    method: 'Account / Card',
  },
  { id: 'alipay', regions: ['CN'], currencies: ['CNY'], method: 'QR / App' },
  { id: 'wechat', regions: ['CN'], currencies: ['CNY'], method: 'QR / App' },
  { id: 'pix', regions: ['BR'], currencies: ['BRL'], method: 'Instant transfer' },
  { id: 'boleto', regions: ['BR'], currencies: ['BRL'], method: 'Bank slip' },
  { id: 'ideal', regions: ['NL'], currencies: ['EUR'], method: 'Bank transfer' },
  { id: 'upi', regions: ['IN'], currencies: ['INR'], method: 'App-to-app' },
  {
    id: 'klarna',
    regions: ['SE', 'NO', 'DK', 'FI', 'DE', 'NL'],
    currencies: ['SEK', 'NOK', 'DKK', 'EUR'],
    method: 'Buy-now-pay-later',
  },
  { id: 'bancontact', regions: ['BE'], currencies: ['EUR'], method: 'Card' },
  { id: 'konbini', regions: ['JP'], currencies: ['JPY'], method: 'Convenience store' },
  {
    id: 'grabpay',
    regions: ['SG', 'MY', 'TH', 'VN', 'PH', 'ID'],
    currencies: ['SGD', 'MYR', 'THB', 'VND', 'PHP', 'IDR'],
    method: 'App',
  },
] as const;

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isStringArray = (v: unknown): v is readonly string[] =>
  Array.isArray(v) && v.every((item) => typeof item === 'string');
const isFunction = (v: unknown): v is (...args: never[]) => unknown => typeof v === 'function';

/**
 * Structural runtime check: asserts any future adapter satisfies the
 * PaymentProvider interface shape (used by interfaceContractTests).
 */
export const validateProviderShape = (p: unknown): p is PaymentProvider => {
  if (typeof p !== 'object' || p === null) {
    return false;
  }
  const candidate = p as Record<string, unknown>;
  return (
    isNonEmptyString(candidate['id']) &&
    isNonEmptyString(candidate['displayName']) &&
    isFunction(candidate['availableInRegion']) &&
    isStringArray(candidate['supportedCurrencies']) &&
    isFunction(candidate['createCheckout']) &&
    isFunction(candidate['confirmPurchase']) &&
    isFunction(candidate['refund'])
  );
};

/**
 * Pure function bundle used by tests to assert any future adapter
 * satisfies the PaymentProvider interface contract.
 */
export const interfaceContractTests = {
  validateProviderShape,
};
