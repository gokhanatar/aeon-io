# ÆON.IO — Privacy

Privacy and child-safety defaults are the most-conservative-across-all-
jurisdictions (LAW 18), then loosened only where explicitly proven safe. No
PII is collected by default. No email is required to play.

## 1. Identity model

- Account creation uses a **generated guest token (UUIDv7)** stored in
  `localStorage`. UUIDv7 is used (rather than UUIDv4) because it is
  time-ordered, which is useful for server-side indexing without adding any
  identifying information — the timestamp component reveals only account
  *creation time*, not identity.
- The guest token is convertible, at the player's explicit option, to a
  username + passkey. This conversion is opt-in and never required to play,
  purchase a stub cosmetic, or access any core feature.
- **No PII is collected by default.** No email, no phone number, no real
  name, no address is ever requested unless the player affirmatively
  chooses to create a persistent username + passkey account, and even then
  only a username (not verified to be a real name) and a passkey credential
  are stored — no email is required even for the upgraded account tier.
- No third-party analytics SDKs. No advertising trackers. No third-party
  data flow of any kind — zero external services process player data
  (design constraint 16, LAW 18 defaults).

## 2. Data retention

| Data class | Retention |
|---|---|
| Logs (structured, Pino) | 30 days |
| Top-100 leaderboard match records | 90 days |
| All other match records | 7 days |

Retention windows are enforced by scheduled purge jobs, not by manual
process — a record older than its class's window is deleted automatically.
Match records past their retention window are not anonymized-and-kept; they
are deleted outright, consistent with data minimization.

## 3. Account deletion

`DELETE /me` deletes the account and every linked record **within 24
hours**, across every store that holds player-linked data (account record,
match participation records, currency ledger, cosmetic ownership, friend
code, any logs that are not already past their independent 30-day window).
This is a hard SLA, not a best-effort — deletion completeness is covered by
`compliance.spec.ts`, which asserts that after a `DELETE /me` call, no
linked record remains queryable for that identity.

Deletion is global: there is no per-region partial-deletion state in the
MVP's single-region architecture, and the multi-region migration path
(`docs/regions.md`) is designed so a future deletion request still resolves
against every region's data store, not just the player's "home" region.

## 4. IP handling

- Raw IP addresses are **never stored in plaintext**, anywhere (invariant
  I39).
- IPs are used **only** for rate-limiting purposes (connection-attempt
  throttling, per-IP token buckets — see `docs/anticheat.md` §1 STRIDE-D).
- For this purpose, IPs are **hashed with a rotating salt** — the salt
  rotates on a schedule such that a hash from one rotation window cannot be
  correlated with a hash from a later window, which prevents the
  rate-limiting hash store from becoming a de-facto long-term tracking
  identifier.
- Hashed-IP records exist only for the rate-limit window, not for the log
  retention window — they are not persisted as part of the 30-day log
  retention class.
- No raw IP or raw User-Agent string appears in any log by default
  (invariant I40: UUIDv7 tokens are the only identifier in logs by default).

## 5. Zero third-party services

The MVP architecture uses **zero third-party data-processing services**:

- No analytics SDK (no Google Analytics, no Mixpanel, no Amplitude, etc.).
- No advertising network or ad SDK.
- No third-party crash-reporting SaaS — crash reports are ingested by
  ÆON's own `/api/crash` endpoint, rate-limited and sanitized in-house (see
  `docs/observability.md` and `docs/runbook.md`).
- No third-party payment processor is *live* in the MVP — the
  `PaymentProvider` interface's MVP implementation is a local stub that
  makes no external network calls at all (see `docs/monetization.md` §3).
- Cloudflare sits in front of the VPS for DDoS absorption and GeoIP hints
  only (`CF-IPCountry` header) — this is a network-layer pass-through, not a
  data processor with access to player account data, and is documented as
  the one infrastructure-level exception to "zero third parties," scoped
  narrowly to connection-layer traffic.

This means there is no third-party data flow to document under GDPR Article
28 (processor agreements) beyond the network-edge exception above, which
simplifies the entire cross-jurisdiction compliance posture (see
`docs/compliance.md` for the full jurisdiction-by-jurisdiction matrix).

## 6. Plain-language privacy policy (draft)

> **ÆON.IO Privacy Policy**
>
> **What we collect by default: nothing that identifies you.** When you
> first play ÆON.IO, we generate a random guest ID on your device. That's
> it — no email, no name, no phone number.
>
> **If you choose to create an account** (optional — you never have to), we
> store a username you pick and a passkey credential. We still don't ask
> for your email or real name.
>
> **What we track:** how you play (matches, scores, cosmetics you've
> unlocked) so your progress persists. We do not track you across other
> websites or apps. We have no advertising and no ad partners, so there is
> nothing to track you *for*.
>
> **Your IP address** is used briefly, in a scrambled (hashed) form, only
> to stop abuse like connection flooding. We don't keep a record that ties
> your real IP to your account.
>
> **How long we keep things:** game logs for 30 days. Match history for 7
> days, except top-100 leaderboard matches, kept 90 days so we can verify
> fair play. After that, it's deleted.
>
> **Deleting your account:** press delete, and within 24 hours every trace
> of your account — matches, currency, cosmetics, everything — is gone from
> every system we run. Permanently.
>
> **Third parties:** we don't sell your data. We don't share it with
> advertisers. We don't use third-party analytics. The only outside service
> in front of our game server is Cloudflare, which helps us stay online
> under attack — it sees your connection, not your gameplay data.
>
> **If you're under the age where your region requires parental consent for
> online services,** ÆON.IO gives you a stripped-down experience: no
> purchases, no data collection beyond the anonymous guest ID needed to
> play at all.
>
> **Questions or a deletion request that didn't complete?** Contact us
> through the in-game report/contact flow and we'll investigate — this is
> treated as an operational incident on our side, not routine paperwork.

This draft is written for a general audience at roughly a plain-language
reading level, consistent with DSA transparency expectations and GDPR's
"concise, transparent, intelligible, easily accessible" language
requirement (Art. 12). The authoritative jurisdiction-by-jurisdiction legal
mapping lives in `docs/compliance.md`; this document is the player-facing
translation of that mapping.
