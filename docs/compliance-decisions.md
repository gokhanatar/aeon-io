# Compliance Decisions Log

Every privacy / compliance choice gets a numbered entry with: the decision,
the per-jurisdiction basis, why the most-conservative interpretation was
chosen, and the code location that enforces it.

---

### 1. No PII collected by default

**Decision:** guest accounts require zero personally identifiable
information — no email, no phone, no name.

**Per-jurisdiction basis:** GDPR data minimization principle (Art. 5(1)(c));
CCPA/CPRA minimizes exposure surface for "sale"/"share" definitions; COPPA
avoids "collection from children" triggers entirely; LGPD Art. 6 data
minimization; PIPL Art. 6 necessity principle.

**Why most-conservative:** if data is never collected, no jurisdiction's
consent, notice, or deletion machinery is ever triggered by it. This is
strictly stronger than "consented collection" in every regime reviewed.

**Enforcing code:** `shared/src/compliance.ts` (guest-account schema has no
PII fields); `client/src/compliance/consent.ts` (no PII field is ever
rendered in the default onboarding flow).

---

### 2. UUIDv7 guest tokens instead of emails or device IDs

**Decision:** every account is identified by a UUIDv7 token generated
client-side/server-side, not an email, device fingerprint, or ad ID.

**Per-jurisdiction basis:** GDPR pseudonymization guidance (Art. 4(5), Recital
28); CCPA "de-identified data" carve-outs; COPPA — a random token is not
"personal information from a child" under the FTC's persistent-identifier
guidance when not combined with other PII.

**Why most-conservative:** avoids the strictest possible reading (any
device/ad identifier is treated as personal data in GDPR, CCPA, and COPPA
alike) by simply not using persistent cross-service identifiers.

**Enforcing code:** `shared/src/compliance.ts` (UUIDv7 generation helper),
account schema in server storage layer.

---

### 3. Consent is off by default (opt-in, not opt-out)

**Decision:** any non-essential processing (e.g., optional telemetry) starts
disabled; the player must affirmatively enable it.

**Per-jurisdiction basis:** GDPR Art. 4(11) requires consent to be freely
given, specific, informed, unambiguous — pre-ticked boxes are invalid (per
CJEU Planet49); LGPD mirrors this; PIPL Art. 13 requires affirmative consent
for non-necessary processing.

**Why most-conservative:** opt-out models are invalid under GDPR/LGPD/PIPL;
opt-in satisfies all regimes including the more permissive CCPA (which allows
opt-out) because opt-in is a strict superset of protection.

**Enforcing code:** `client/src/compliance/consent.ts` (`defaultConsentState
= "minimum-necessary-only"`).

---

### 4. 30-day log retention

**Decision:** server logs (access logs, error logs) are retained for 30 days
and then purged.

**Per-jurisdiction basis:** GDPR storage limitation principle (Art.
5(1)(e)) requires retention no longer than necessary; no jurisdiction in the
matrix mandates a longer minimum for operational logs.

**Why most-conservative:** 30 days is enough for abuse investigation and
incident response without becoming an indefinite retention store, which
would violate storage limitation in the EU/UK/Brazil/Japan/Korea regimes.

**Enforcing code:** `server/src/observability/logging.ts` (retention job /
log rotation configuration).

---

### 5. 90-day top-100 leaderboard retention, 7-day general match retention

**Decision:** match records are kept 7 days for all players; only the
top-100 leaderboard entries are retained 90 days.

**Per-jurisdiction basis:** GDPR storage limitation; CCPA reasonable
retention expectations tied to disclosed purpose.

**Why most-conservative:** retention window is tied strictly to the stated
purpose (weekly competitive ranking + a public leaderboard record), not
indefinite storage "in case it's useful."

**Enforcing code:** match-record TTL logic in the server persistence layer;
referenced from `shared/src/compliance.ts` retention constants.

---

### 6. `DELETE /me` completes within 24 hours

**Decision:** account deletion request is fulfilled within 24 hours across
all linked records.

**Per-jurisdiction basis:** COPPA parental-deletion expectations (prompt
deletion); GDPR "without undue delay" (Art. 12(3) allows up to 1 month, we
choose 24h as far stricter); CCPA 45-day statutory window, again far
exceeded by 24h.

**Why most-conservative:** 24h is stricter than every statutory maximum
reviewed (GDPR's 1 month, CCPA's 45 days); choosing the tightest bound avoids
building jurisdiction-specific SLA branching.

**Enforcing code:** server `DELETE /me` route handler; admin "minor-deletion"
workflow.

---

### 7. Unknown-region default age gate = 16

**Decision:** if the region cannot be determined, the age gate enforces a
minimum age of 16.

**Per-jurisdiction basis:** the highest minimum age of consent among
reviewed jurisdictions is Germany's GDPR Art. 8 opt-out age of 16 and Japan's
APPI-adjacent norm of 16.

**Why most-conservative:** defaulting to the highest reviewed minimum
guarantees compliance even if the true region turns out to be the strictest
one.

**Enforcing code:** `client/src/compliance/age-gate.ts`
(`DEFAULT_MIN_AGE_UNKNOWN_REGION = 16`).

---

### 8. EU age gate varies per member state (13–16)

**Decision:** the age gate uses the member-state-specific GDPR Art. 8
digital-consent age (e.g., Belgium = 13, Germany = 16) rather than a single
EU-wide number.

**Per-jurisdiction basis:** GDPR Art. 8(1) permits member states to set their
own threshold between 13 and 16; each state has legislated a specific value.

**Why most-conservative:** using the actual per-state legal minimum (rather
than flattening to the EU-wide max) is the legally correct reading — using a
lower number nationwide would under-protect stricter states, and it is
straightforward to encode the real per-state table instead of guessing.

**Enforcing code:** `client/src/compliance/age-gate.ts` (per-member-state
lookup table); `shared/src/compliance.ts` (canonical age table).

---

### 9. Under-age users blocked from purchases and custom usernames

**Decision:** an under-age account (per the regional age gate) cannot
initiate a purchase or create a passkey-protected username; it stays a guest
token.

**Per-jurisdiction basis:** COPPA prohibits commercial transactions and
persistent-identifier-linked profiles for under-13 without verifiable
parental consent; GDPR Art. 8 requires parental consent for
information-society services below the state threshold.

**Why most-conservative:** rather than building a verifiable-parental-consent
flow (complex, and still legally risky if implemented imperfectly), MVP
simply removes the two data/commerce surfaces that trigger the requirement.

**Enforcing code:** `client/src/compliance/age-gate.ts` (feature-gating
flags consumed by the shop UI and username-creation UI).

---

### 10. Hashed IP with rotating salt, rate-limit-only, never persisted long-term

**Decision:** the server never stores a raw IP address; it stores
`hash(ip + rotating_salt)` solely for rate-limiting, discarded once outside
the rate-limit window.

**Per-jurisdiction basis:** GDPR treats IP addresses as personal data
(Breyer v. Germany, CJEU); hashing with a rotating (non-recoverable) salt is
recognized pseudonymization that substantially reduces re-identification
risk.

**Why most-conservative:** treating IP as personal data (the strictest
reading, per GDPR case law) and then minimizing its footprint (hash + rotate
+ short window) satisfies every jurisdiction's weaker treatment of IP as well.

**Enforcing code:** `server/src/lifecycle/ratelimit-tier.ts`.

---

### 11. No cross-border data transfer without documented basis

**Decision:** player data does not leave the EU hosting region without an
explicit, documented transfer mechanism.

**Per-jurisdiction basis:** GDPR Chapter V (adequacy decisions / SCCs); PIPL
Art. 38–40 cross-border transfer restrictions; LGPD Art. 33.

**Why most-conservative:** the simplest way to satisfy the strictest
cross-border regimes (GDPR, PIPL) is to not transfer data cross-border at
all in MVP; this trivially satisfies every less-strict regime too.

**Enforcing code:** single-region hosting architecture, `docs/regions.md`;
no third-party SaaS analytics/CRM integrations exist to leak data
cross-border.

---

### 12. Plain-language Terms of Service (DSA transparency)

**Decision:** the ToS is written in plain, non-legalese language and is
directly linked from the client.

**Per-jurisdiction basis:** EU Digital Services Act Art. 14 requires terms
in "clear, plain, intelligible, user-friendly and unambiguous language."

**Why most-conservative:** plain-language terms exceed the readability bar
required by any other reviewed jurisdiction, so writing once at DSA's
standard satisfies all of them.

**Enforcing code:** static ToS page shipped with the client build; linked
from onboarding and Settings.

---

### 13. "Do Not Sell My Personal Information" link always visible

**Decision:** the link is shown in the footer/settings regardless of
detected region, even though we never sell data.

**Per-jurisdiction basis:** CCPA/CPRA Section 1798.135 requires the link for
any business that could plausibly be in scope; showing it universally avoids
region-detection edge cases.

**Why most-conservative:** always-on avoids any chance of a California user
being missed by imperfect region detection, and costs nothing since the
underlying action is a no-op (no data is ever sold).

**Enforcing code:** `client/src/compliance/consent.ts` (link rendering
logic, gated on `true` not on region).

---

### 14. COPPA parental deletion workflow

**Decision:** a parent can email a published address to request deletion of
a minor's account; the admin panel processes it within 24 hours.

**Per-jurisdiction basis:** COPPA 16 CFR § 312.6 grants parents the right to
review and delete a child's information.

**Why most-conservative:** COPPA's parental-rights requirement is unique
among the reviewed statutes in requiring a parent-initiated (not just
child/account-holder-initiated) deletion path; building it satisfies the
strictest bar and is a superset of every other jurisdiction's self-service
deletion right.

**Enforcing code:** admin panel "minor-deletion" workflow; same underlying
`DELETE /me` mechanism, triggered by an admin on the parent's behalf.

---

### 15. No push notifications

**Decision:** ÆON ships with no push-notification capability of any kind in
MVP.

**Per-jurisdiction basis:** avoids ePrivacy Directive / GDPR consent
requirements for direct marketing communications, and avoids COPPA's
restrictions on contacting a child outside the service.

**Why most-conservative:** the strictest reading of "no re-engagement
messaging without explicit, separately-scoped consent" is satisfied by
simply not having the capability at all.

**Enforcing code:** absence of any push/notification SDK in the dependency
tree; verified by `supply-chain` dependency audit (`docs/supply-chain.md`).

---

### 16. No third-party trackers or analytics SDKs

**Decision:** zero third-party analytics, advertising, or tracking SDKs are
integrated.

**Per-jurisdiction basis:** GDPR/ePrivacy consent-for-cookies-and-trackers
requirement; CCPA "sale/share" definitions are triggered by many analytics
SDKs; COPPA strictly limits third-party data collection from children.

**Why most-conservative:** the only way to guarantee no jurisdiction's
tracker-consent regime is triggered is to have no trackers, rather than
building per-region consent banners for third-party SDKs.

**Enforcing code:** verified by `pnpm audit`/dependency list review in
`docs/supply-chain.md`; no analytics import exists anywhere in `client/src`
or `server/src`.

---

### 17. 72-hour breach notification response plan

**Decision:** a documented internal incident-response plan requires
acknowledgment of a suspected breach within 72 hours and a public/regulator
notification decision within that window.

**Per-jurisdiction basis:** GDPR Art. 33 mandates notification to the
supervisory authority within 72 hours of becoming aware of a breach; this is
the tightest deadline among reviewed regimes (LGPD requires "reasonable
time," PIPA Korea requires "without delay").

**Why most-conservative:** meeting GDPR's 72-hour bar structurally satisfies
every looser "reasonable time" or "without delay" standard elsewhere.

**Enforcing code:** operational runbook (`docs/compliance.md` breach section
cross-reference); `security.txt` contact address for report intake
(`docs/supply-chain.md`).

---

### 18. China gated out of MVP entirely

**Decision:** ÆON does not operate a China-region deployment, and does not
attempt PIPL cross-border-transfer compliance, in MVP.

**Per-jurisdiction basis:** PIPL requires ICP filing, potential local data
residency, security assessments for cross-border transfer, and (for games)
NPPA content review + game license (版号).

**Why most-conservative:** rather than attempting partial compliance (which
risks being both incomplete and legally exposed), MVP declines to operate in
the jurisdiction at all until a local partner and dedicated infrastructure
exist.

**Enforcing code:** `docs/launch-strategy.md` (China listed under Gated
Markets, out of MVP); no China-region server exists in `docs/regions.md`.

---

### 19. Admin actions are audit-logged

**Decision:** every admin action (ban, mute, minor-deletion processing,
report review) is written to an append-only audit log with admin identity,
timestamp, and action.

**Per-jurisdiction basis:** GDPR accountability principle (Art. 5(2)) and
COPPA's expectation of auditable parental-request handling both require
demonstrable process integrity, not just a policy statement.

**Why most-conservative:** an audit trail is required to *prove* compliance
under GDPR's accountability principle, not just to achieve it — this is the
strictest available standard and satisfies every other regime's lighter
record-keeping expectations.

**Enforcing code:** admin panel action handlers, each writing to the audit
log table before/after mutation.

---

### 20. Region-aware age gate uses birth-year only (no day/month)

**Decision:** the age gate collects only a 4-digit birth year, never a full
date of birth.

**Per-jurisdiction basis:** GDPR data minimization (Art. 5(1)(c)) — full DOB
is more precise than needed to determine an age bracket; COPPA guidance also
favors minimal collection for age-screening mechanisms.

**Why most-conservative:** collecting the minimum data sufficient for the
purpose (bracket determination, not exact age) is required under the
strictest minimization reading, and a coarser data point is strictly safer
to hold under every regime.

**Enforcing code:** `client/src/compliance/age-gate.ts` (form field is
`birthYear: number`, no `birthMonth`/`birthDay` field exists in the schema).

---

### 21. No cross-border currency / no real-money value stored server-side beyond cosmetic ledger

**Decision:** the in-game economy has no cash-out mechanism and cosmetic
ownership is not treated as a financial instrument subject to cross-border
money-transfer regulation.

**Per-jurisdiction basis:** avoids triggering money-services-business /
e-money regulations in any reviewed jurisdiction (which would add an
entirely separate compliance regime beyond privacy law).

**Why most-conservative:** designing the economy so it can never be
characterized as a transferable financial instrument avoids the strictest
possible interpretation (that cosmetic currency is e-money) in every market
simultaneously.

**Enforcing code:** cosmetic economy design in `shared/src/payment-provider.ts`
and the `docs/payments.md` interface — no wallet-to-wallet or
wallet-to-cash transfer capability exists.

---

### 22. Consent, once revoked, immediately halts non-essential processing

**Decision:** toggling consent off in Settings takes effect immediately,
client- and server-side, not on next login.

**Per-jurisdiction basis:** GDPR Art. 7(3) requires withdrawal of consent to
be as easy as giving it, and effective without delay.

**Why most-conservative:** immediate effect is the strictest reading of
"without delay" and trivially satisfies jurisdictions with looser
expectations.

**Enforcing code:** `client/src/compliance/consent.ts` (toggle handler calls
the processing-halt function synchronously, not queued).
