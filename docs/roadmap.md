# ÆON.IO — Post-MVP Roadmap

Everything below is explicitly **out of MVP scope** but architecturally
anticipated — each item's entry states *why* the MVP architecture already
accommodates it, per design principle 25 ("global by construction... every
architectural decision permits migration without code changes — only
configuration," extended here to the general MVP → post-MVP posture of this
project).

## 1. MP4 clip export

**What:** export a clip-worthy moment (flagged by the server-side clip
detector — multikill, comeback, last-second win, streak, perfect round,
near-death, giant-slayer) directly to an MP4 file, rather than the MVP's
`.aeon-clip` binary blob + server-side replay-viewer link.

**Why it's post-MVP:** MP4 encoding requires either a server-side headless
rendering pipeline or a client-side video encoder, both of which add real
build complexity the MVP's zero-paid-services, no-Docker-required
constraint is explicitly trying to avoid.

**Why the MVP accommodates it without a redesign:** the `.aeon-clip` format
already contains everything needed to deterministically re-render the exact
6-second segment (seed, input stream, protocol version) via the same
deterministic client renderer used for live play (LAW 2). MP4 export
becomes "point a recorder at that deterministic replay and capture frames,"
not "invent a new capture pipeline."

## 2. Live payments + additional provider adapters

**What:** switch the `PaymentProvider` interface's active implementation
from the MVP's Stripe-stub (which never makes an external call and
always succeeds after 500ms) to a real, live Stripe integration, then add
further adapters: PayPal, Alipay, WeChat Pay, Pix, Boleto, iDEAL, UPI,
Klarna, Bancontact, Konbini, GrabPay (see the full region/currency/method
table in the master spec's Global Payment Strategy section).

**Why it's post-MVP:** design constraint 30 states payments are
provider-agnostic *architecture-only* in MVP — no live charges are made
anywhere in the MVP build.

**Why the MVP accommodates it without a redesign:** every cosmetic-purchase
UI path already calls through the `PaymentProvider` interface
(`shared/src/payment-provider.ts`), never a concrete Stripe API call
directly. Going live is swapping the bound implementation behind that
interface; the rest of the codebase, including all gameplay code, does not
change. Each new adapter (Alipay, WeChat Pay, etc.) is a new implementation
of the same interface, gated by `availableInRegion`.

## 3. Multi-region deployment

**What:** add additional regional server processes (candidates: Singapore
or Tokyo for the Asia-Pacific hemisphere, then further regions as
`aeon_players_by_region` / RPS data warrants — see the master spec's
five-step migration path) plus a region-router that connects each client to
its lowest-measured-RTT server.

**Why it's post-MVP:** the MVP thesis is deliberately "one server, in one
region [Frankfurt/Amsterdam], that plays well for the whole world" —
adding a fleet before there's traffic data to justify it would be premature
infrastructure.

**Why the MVP accommodates it without a redesign:** each room is already
independent with no cross-room state; each match is already replayable from
inputs + seed (region-independent by construction); player accounts already
live in SQLite, which is straightforward to migrate/shard; friend codes
already don't reference region; the cosmetic economy is already
account-scoped, not server-scoped. Multi-region is additive server
processes plus a routing layer, not a rewrite of any of the above — see
`docs/regions.md` for the full step-by-step path and `docs/netcode.md` §6
for the RTT-tier acceptance criteria multi-region deployment is meant to
improve.

## 4. 12-language activation

**What:** activate the remaining 11 launch-target languages beyond MVP
English: Spanish (es-ES + es-419 LATAM), Portuguese (pt-BR), French (fr-FR),
German (de-DE), Italian (it-IT), Japanese (ja-JP), Korean (ko-KR), Russian
(ru-RU), Polish (pl-PL), Turkish (tr-TR), Arabic (ar, RTL).

**Why it's post-MVP:** MVP ships English only, per design constraint 28,
to avoid blocking launch on translation completeness.

**Why the MVP accommodates it without a redesign:** the i18n structure is
already built for this from day one — every player-facing string lives in
`client/src/i18n/<lang>.ts` as a key, never inline-concatenated into a
sentence; all numbers/dates already route through `Intl.NumberFormat` /
`Intl.DateTimeFormat`; pluralization is already `Intl.PluralRules`-based
(handling Arabic's 6 forms and Chinese's zero-plural case); the UI has
already been stress-tested against a German/Finnish/Hungarian
"+60% character count" simulation and an RTL-mirrored test mode. Activating
a new language is adding a new `<lang>.ts` key file, not touching component
code.

## 5. Creator-mode palette

**What:** a high-contrast palette variation specifically optimized for
video-compression artifacts (i.e. a palette that survives Twitch/YouTube's
lossy encoding without banding or color bleed at typical streaming
bitrates), distinct from the accessibility high-contrast mode.

**Why it's post-MVP:** documented in the master spec explicitly as
"post-MVP roadmap, documented but not built" — it's a creator-experience
refinement layered on top of already-shipped creator features (spectator
mode, clean-UI toggle, replay export, friend codes are all MVP-day-one), not
a blocker for creator adoption itself.

**Why the MVP accommodates it without a redesign:** the palette is already
a swappable, centrally-defined module (`shared/src/palette.ts`), with the
high-contrast accessibility variant already proving the pattern of shipping
alternate palettes behind a settings toggle without touching rendering
code elsewhere.

## 6. Seasonal rotations

**What:** time-boxed cosmetic or event rotations tied to a season/calendar.

**Why it's post-MVP:** not present anywhere in the locked 30-cosmetic MVP
catalog, and deliberately so — design constraint 23 (ethical dopamine) and
the "no purchase-only limited-time cosmetics in MVP" rule mean any future
seasonal system must be designed carefully to avoid becoming a FOMO
mechanic, which is a hard boundary this project will not cross casually.
Any seasonal rotation design must pass the same LAW 4 fairness audit as the
base catalog and must not introduce time-pressure purchase psychology (no
countdown timers on purchasable items) — this is a constraint on the
feature's eventual design, not just a scheduling question.

**Why the MVP accommodates it without a redesign:** the cosmetic system
already separates "catalog entry" from "unlock condition" (skill-gated,
ECHO-cost, or real-money) — a seasonal system is most likely a new unlock-
condition type layered on the existing catalog/shop/equip pipeline, not a
new pipeline.

## 7. Replay-of-the-day automation

**What:** an automated system that selects a standout match (e.g. from the
top of the leaderboard, or from clip-detector-flagged matches) each day and
surfaces it as a player-facing "replay of the day," per design constraint
18 (replayability).

**Why it's post-MVP:** MVP ships the underlying capability (every match's
authoritative input stream is recorded and deterministically replayable,
~50KB per 10-minute match compressed) but not the curation/automation layer
that picks and surfaces a specific replay to all players.

**Why the MVP accommodates it without a redesign:** replay recording,
storage, and the `/replay/<id>` viewer already exist as MVP features (used
today for anti-cheat audit and top-of-leaderboard verification per design
constraint 18, and for the player-initiated "Export Replay" creator
feature). Replay-of-the-day is a selection/scheduling job on top of
already-recorded, already-viewable data — it does not require a new replay
format or a new viewer.

## 8. Mobile app store presence

**What:** a native-wrapped (e.g. Capacitor) build distributed via app
stores, referenced in `docs/comparison.md`'s honest-limitations section as
explicitly out of MVP scope.

**Why it's post-MVP:** the MVP is browser-first by design (design principle
around zero-install, instant-play .io conventions); an app-store submission
process, native-platform review, and store-specific payment integration
requirements are a substantial independent workstream.

**Why the MVP accommodates it without a redesign:** the game has no
browser-only dependency that would block a Capacitor wrap — rendering is
canvas-based, networking is WebSocket, and input already supports a
touch-first mode with no UX compromise (design constraint 2). A native wrap
is primarily a packaging exercise on top of the existing client, not a
rewrite of gameplay or netcode.
