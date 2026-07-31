# ÆON.IO — Red Team Analysis

Five attacker personas, their attack trees, and our defenses. This
complements the STRIDE model in `docs/anticheat.md` by organizing the same
defensive surface around *who* is attacking and *why*, rather than *what
category* of threat they represent — useful for reasoning about realistic,
combined attack sequences rather than isolated threat categories.

## Persona 1 — The Script Kiddie

**Profile:** low technical skill, uses off-the-shelf, publicly available
cheat tools without modification.

**Attack tree:**
- Aimbot (auto-targets PULSE toward nearby smaller shards).
- Speed hack (client reports/attempts movement faster than the tier-derived
  terminal speed allows).
- Teleport hack (client attempts to jump position without a continuous,
  physically-plausible movement path).

**Defense:** the kinematic validator checks every `CLIENT_INPUT` against
physical possibility (speed bound for the shard's tier, continuity of
position implied by velocity) before it is ever applied to world state
(invariant I22). Because these are off-the-shelf tools targeting the
*client's* rendering/input layer, and the server never trusts client-
reported position or velocity as truth, this entire class of attack is
rejected within 1–3 ticks — the attacker's inputs simply fail validation and
are dropped, with evidence logged (`docs/anticheat.md` §3). No effort is
spent trying to detect the *tool*; the defense is structural (server
authority) rather than signature-based, so it does not need updating as new
off-the-shelf tools appear.

## Persona 2 — The Botter

**Profile:** medium technical skill, runs scripted/headless clients to farm
currency (ECHO) at scale rather than to win any individual match
competitively.

**Attack tree:**
- Headless browser instances that speak the WebSocket protocol and play a
  minimal, repetitive strategy (e.g. always move toward the nearest Mote,
  never engage) purely to accumulate the survive/kill ECHO bonuses across
  many parallel accounts.
- Attempts to run many such accounts simultaneously to multiply farmed
  currency.

**Defense:** behavioral anomaly detection (the KS-test module in
`docs/anticheat.md` §2) flags accounts whose input-timing and
movement-vector distributions are "inhumanly consistent" — mechanical
repetition is exactly the signature a statistical test over many matches is
built to catch, even when each individual input is physically valid (unlike
Persona 1's attacks, botting doesn't violate kinematic bounds, so it
requires a statistical rather than a hard-threshold defense). Confirmed
bot accounts are shadow-banned into bot-only matches (invariant I23), which
removes both their competitive impact and their ability to farm currency
that affects the real economy (shadow-banned match outcomes are excluded
from the closure-proof accounting, per `docs/anticheat.md` §5). Additionally,
the economy's own hard per-match/per-day ceilings (`docs/economy-proof.md`)
bound the *maximum possible* damage even before any single bot account is
individually detected — one bot farming optimally is still capped at 12
ECHO/match and 200 ECHO/day per account, so scale (more accounts) is the
botter's only lever, and account-level anomaly detection targets exactly
that lever.

## Persona 3 — The Reverse-Engineer

**Profile:** high skill, writes a custom client that speaks the wire
protocol directly (bypassing the official client's rendering/input
constraints entirely) to send theoretically optimal inputs.

**Attack tree:**
- Implements `shared/src/protocol.ts`'s encode/decode independently (the
  protocol is not secret — it's necessarily observable from any legitimate
  client's traffic) and sends hand-crafted, frame-perfect `CLIENT_INPUT`
  messages.
- Attempts to exploit any gap between "what the validator allows" and "what
  is actually fair," since a custom client isn't constrained by a rendering
  loop, human reaction time via a real display, or human input precision.

**Defense:** server-authoritative simulation means there is no *rules*
advantage to bypassing the official client — the custom client can send
inputs faster or more precisely than a human, but PULSE timing, tier
thresholds, and collision resolution are computed identically regardless of
what produced the input. What remains exploitable is *superhuman
precision/consistency* (perfect reaction time, frame-perfect PULSE timing
every time), which is exactly what the KS-test anomaly detector (shared with
Persona 2's defense) is built to flag — statistically inhuman consistency
raises anomaly score and leads to the same escalation path
(`docs/anticheat.md` §4) regardless of whether the inhuman consistency comes
from a bot script or a highly optimized custom client. This persona is the
strongest argument for statistical detection existing at all: kinematic
validation alone cannot catch a custom client sending individually-valid but
collectively-inhuman inputs.

## Persona 4 — The DoS-er

**Profile:** skilled specifically at network-layer attacks, not gameplay
manipulation; goal is service disruption, not personal advantage.

**Attack tree:**
- WebSocket connection flood (up to the PRIME DIRECTIVE's stated design
  threat of 10,000 connection attempts/sec/IP).
- Oversized packet flood (attempting to force expensive decode work or
  memory pressure per message).
- Slow-loris-style connection holding (opening many connections and
  sending data slowly enough to exhaust connection-table resources without
  tripping simple rate limits).

**Defense:** per-IP connection rate limiting via a token bucket at TCP
accept (a SYN-cookie-equivalent defense at the application layer), a
per-connection message-rate token bucket, a hard maximum packet size
enforced at the decode boundary (1KB inbound / 2KB outbound — anything
larger is dropped and the connection closed before further processing), and
an idle timeout that closes connections making insufficient forward
progress (defeating slow-loris-style holding). Cloudflare sits in front of
the single VPS for network-edge DDoS absorption, so volumetric floods are
substantially absorbed before they ever reach the application-layer
defenses above.

## Persona 5 — The Insider

**Profile:** a compromised (or malicious) admin credential — the attacker
already has legitimate elevated access, which is a fundamentally different
threat shape than the four external personas above.

**Attack tree:**
- Bans legitimate players (competitive sabotage or grudge).
- Grants cosmetics to friends' accounts outside the normal earn/purchase
  path (economy integrity violation).
- Views player PII beyond what's operationally necessary (privacy
  violation).

**Defense:** admin endpoints are isolated under `/admin`, require a passkey
(not a password — removing the credential-stuffing/phishing surface a
password-based admin login would have), use a separate auth path from
player sessions, and **every** admin action is audit-logged with a replay
reference — an insider cannot ban, grant, or view without leaving a
reconstructible trail (this directly mirrors the Repudiation defense in
`docs/anticheat.md` §1, applied to admins rather than players). Post-MVP:
N-of-M approval required for ban actions specifically, to remove single-
credential unilateral banning power entirely (documented as a roadmap item,
not built in MVP — see `docs/roadmap.md`). PII is minimized at the source
(no PII collected by default at all, per `docs/privacy.md`), which bounds
the *blast radius* of this persona structurally: there is very little PII
for even a compromised admin credential to expose in the first place.

## Cross-persona note

Personas 1–3 escalate in sophistication but converge on the same two
structural defenses: **server authority** (nothing a client sends is ever
trusted as ground truth) and **statistical/behavioral detection** (for the
subset of attacks that are individually valid but collectively
inhuman/mechanical). Persona 4 is defended entirely at the network/transport
layer and does not depend on gameplay logic at all. Persona 5 is the one
persona defense-in-depth cannot fully prevent through access control alone
— it depends on audit-ability (make the attack detectable and attributable
after the fact) and on minimizing what there is to abuse in the first place
(least-privilege admin scope, minimal PII at rest).
