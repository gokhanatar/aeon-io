# Global Compliance Matrix

## Principle

Privacy and child-safety defaults are the **most-conservative-across-all-
jurisdictions**. Features are loosened only where explicitly proven safe and
documented (see `docs/compliance-decisions.md`).

## The matrix

| Jurisdiction | Statute | Age of Consent | Key Obligations | ÆON Implementation |
|---|---|---|---|---|
| EU + EEA | GDPR | 13–16 (varies by member state) | Lawful basis, data minimization, right to access/delete/portability, breach notification within 72h, DPO if processing > 250 records | No PII by default; UUIDv7 guest tokens; `DELETE /me` endpoint; logs are 30-day retention; explicit consent for non-necessary processing |
| UK | UK GDPR + DPA 2018 | 13 | Largely GDPR-equivalent | Same as GDPR |
| US (California) | CCPA / CPRA | 13 (purchase); 16 (sale of data) | Right to know, delete, opt-out of sale | "Do Not Sell" link always visible; no data sale (we don't sell data); deletion endpoint same |
| US Federal | COPPA | < 13 special protections | Verifiable parental consent if collecting from < 13 | Age-gate blocks under-13 from any data collection; under-13 plays guest-only, no purchase |
| Brazil | LGPD | 18 (general); 13 (gaming consent w/ parent) | Largely GDPR-equivalent; data subject rights; DPO required for large processing | Same as GDPR |
| China (PRC) | PIPL | 14 | Cross-border transfer restrictions; sensitive data special handling | China-region operation requires ICP filing + local partner; documented in `docs/launch-strategy.md` as out-of-MVP-scope |
| Japan | APPI | 16 | Purpose limitation, consent, data subject rights, cross-border transfer rules | Same as GDPR-tier; consent UI mirrors GDPR |
| South Korea | PIPA | 14 | Strict consent, breach notification | Same as GDPR-tier |
| Turkey | KVKK | 18 (general); 13 in some contexts | Largely GDPR-equivalent; VERBIS registration if large processing | Same as GDPR; VERBIS only if processing exceeds threshold |
| South Africa | POPIA | 18 (general); 13 with parent | Lawful processing, data subject rights | Same as GDPR-tier |
| Singapore | PDPA | 13 | Consent, purpose limitation, deemed consent rules | Same as GDPR-tier; "deemed consent" not used in ÆON |
| Australia | Privacy Act 1988 | 18 (general); 13 contextual | APP principles | Same as GDPR-tier |
| Canada | PIPEDA / Law 25 (Quebec) | 13 (Quebec stricter) | Consent, breach notification | Same as GDPR-tier |
| India | DPDP Act 2023 | 18 (parental consent required for under-18) | Consent, data principal rights | Defaults toward conservative; parental consent flow documented |
| EU (additional) | Digital Services Act | n/a | Transparency reporting, notice-and-action, terms in plain language | Plain-language ToS shipped; transparency report scheduled per DSA timeline |

## Defaults that satisfy all of the above simultaneously

- NO analytics or tracking SDKs (zero third-party data flow).
- NO advertising integrations.
- NO data sale to anyone, ever.
- NO data leaves the EU without documented basis.
- UUIDv7 guest tokens only; no email required; no PII unless the user
  affirmatively creates a username + passkey.
- Hashed-IP for rate-limiting only; rotated salt; never stored beyond the
  rate-limit window.
- 30-day log retention; 90-day match retention (top-100 leaderboard only);
  7-day match retention for everyone else.
- `DELETE /me` deletes everything within 24 hours.
- Age gate is region-aware (most conservative interpretation by default).
- Consent is granular, explicit, revocable, and recorded.

Because these defaults are simultaneously the strictest reading of GDPR,
COPPA, LGPD, PIPL, APPI, PIPA, KVKK, POPIA, PDPA, the Privacy Act, PIPEDA/Law
25, and the DPDP Act, no jurisdiction-specific branching logic is required at
runtime — the same default configuration is legally sufficient everywhere.
Loosenings (e.g., enabling a regional payment provider) are additive and
scoped, never a reduction of the privacy floor.

## Obligation → code location map

| Obligation | Code location |
|---|---|
| Shared compliance types/flags, age-of-consent table, jurisdiction constants | `shared/src/compliance.ts` |
| Account + data erasure endpoint (GDPR right to erasure, CCPA right to delete, COPPA parental deletion) | `server` — `DELETE /me` route |
| Consent capture, storage, revocation UI state | `client/src/compliance/consent.ts` |
| Age gate (birth-year entry, region-aware minimum age enforcement) | `client/src/compliance/age-gate.ts` |
| Account deletion request UI / confirmation flow | `client/src/compliance/delete-me.ts` |
| Hashed, rotating-salt IP used only for rate-limiting (never stored as raw IP) | `server/src/lifecycle/ratelimit-tier.ts` |
| Log retention window (30 days), no raw IP/UA persisted | `server/src/observability/logging.ts` |

## Compliance tests

`compliance.spec.ts` asserts:

- Default consent state is "minimum necessary only".
- Age-gate triggers at the correct minimum age per region.
- `DELETE /me` actually deletes all linked records (account, match history
  beyond anonymized aggregate, consent records, cosmetics ownership pointer).
- No logs contain raw IP or raw UA strings.

## Data subject rights coverage

| Right | Mechanism |
|---|---|
| Right to access | `GET /me` returns all data held about the account |
| Right to rectification | Username change flow; no other mutable PII exists |
| Right to erasure ("right to be forgotten") | `DELETE /me`, 24h SLA |
| Right to data portability | `GET /me/export` returns a JSON export of account + match history |
| Right to object / withdraw consent | Consent toggle in Settings; immediately halts non-essential processing |
| Right to opt out of sale (CCPA/CPRA) | "Do Not Sell My Personal Information" link — always visible, always a no-op because we never sell data |
| Breach notification | 72-hour internal response plan, see `docs/compliance-decisions.md` #17 |

## What ÆON does NOT collect (relevant to every jurisdiction above)

- No email address (guest accounts use UUIDv7 tokens only).
- No phone number.
- No government ID.
- No precise geolocation (only coarse `CF-IPCountry` header, not stored long
  term).
- No third-party advertising identifiers.
- No biometric data.
