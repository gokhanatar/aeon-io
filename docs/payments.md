# Global Payment Strategy

## Principle

Payment provider is an interface, not a hardcoded choice. MVP ships a
Stripe stub (never charges). Future adapters can be added without touching
gameplay code.

## The interface (`shared/src/payment-provider.ts`)

```typescript
interface PaymentProvider {
  readonly id: string;            // 'stripe' | 'alipay' | 'wechat' | ...
  readonly displayName: string;   // Localized name
  readonly availableInRegion: (region: string) => boolean;
  readonly supportedCurrencies: readonly string[];
  createCheckout(input: CheckoutInput): Promise<Result<CheckoutSession, PaymentError>>;
  confirmPurchase(sessionId: string): Promise<Result<Purchase, PaymentError>>;
  refund(purchaseId: string): Promise<Result<Refund, PaymentError>>;
}
```

## MVP implementation

- `stripe-stub.ts`: implements the interface but **never makes external
  calls**. Simulates checkout-success after a **500 ms delay**.
- All cosmetic purchase UI calls through the interface — no UI code talks to
  a payment provider directly.
- An admin-only "test purchase" flow lets the team validate the integration
  shape without spending money.

## MVP payment behavior

- Premium cosmetics in the shop show "$1.99" or local-equivalent.
- The "Buy" button initiates the Stripe-stub flow.
- The stub returns success after 500ms.
- The cosmetic is granted to the account.
- A clear notice is shown on screen: **"MVP payment flow — no charge
  applied"**.

## Future adapters (documented, not built in MVP)

| Adapter | Region | Currency | Method |
|---|---|---|---|
| Stripe | Global (most countries) | Most | Card / Apple Pay / Google Pay |
| PayPal | Global | Most | Account / Card |
| Alipay | China | CNY | QR / App |
| WeChat Pay | China | CNY | QR / App |
| Pix | Brazil | BRL | Instant transfer |
| Boleto | Brazil | BRL | Bank slip |
| iDEAL | Netherlands | EUR | Bank transfer |
| UPI | India | INR | App-to-app |
| Klarna | Nordics + DE + NL | Multi | Buy-now-pay-later |
| Bancontact | Belgium | EUR | Card |
| Konbini | Japan | JPY | Convenience store |
| GrabPay | Southeast Asia | Multi | App |

## Region → provider mapping

Region detection (or manual override) determines which providers to show in
the shop UI.

| Region | Providers shown |
|---|---|
| Default / unknown region | Stripe + PayPal |
| EU + EEA | Stripe, PayPal, region-specific (iDEAL for NL, Bancontact for BE, Klarna for Nordics/DE/NL) |
| China | Alipay, WeChat Pay (post-MVP; China is gated out of MVP entirely — see `docs/launch-strategy.md`) |
| Brazil | Stripe/PayPal + Pix + Boleto |
| India | Stripe/PayPal + UPI |
| Japan | Stripe/PayPal + Konbini |
| Southeast Asia | Stripe/PayPal + GrabPay |
| All other regions | Stripe + PayPal |

This mapping is documentation for the future-adapter rollout; **in MVP, only
the Stripe stub exists**, so every region sees the same "$X.XX — MVP payment
flow, no charge applied" experience regardless of this table.

## Tax & VAT

- Stripe (in its real, non-stub form) handles VAT for EU transactions
  automatically via Stripe Tax.
- Future adapters handle taxes per their own jurisdiction's requirements
  (e.g., Brazil's Pix/Boleto flows interact with local tax reporting
  separately from Stripe).
- This is out of MVP scope but architecturally accommodated: the
  `PaymentProvider` interface's `createCheckout`/`confirmPurchase` methods
  are where tax-inclusive pricing would be computed per-adapter, without
  any change to the calling UI code.

## Post-MVP transition

When payment becomes live, the same UI flow points at the real Stripe
adapter (implementing the identical `PaymentProvider` interface). The rest
of the codebase — shop UI, cosmetic-granting logic, purchase history — does
not change, because it only ever depended on the interface, never on the
stub's internals.
