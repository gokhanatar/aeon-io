# Global Launch Strategy

## Principle

ÆON is built to launch in multiple markets simultaneously, with documented
tier ordering and gating where local regulations require it.

## Tier-1 launch markets (open day 1, no gating)

- EU + EEA (single GDPR-compliant rollout)
- UK
- US (excluding California — see Tier-1.5)
- Canada
- Australia
- New Zealand
- Japan
- South Korea
- Brazil
- Turkey
- South Africa
- Most of MENA
- India (with parental-consent flow for under-18 per DPDP Act)

## Tier-1.5 — California specifically

- CCPA "Do Not Sell My Personal Information" link visible (we sell nothing,
  but the link is required).
- Otherwise same as Tier-1.

## Tier-2 launch markets (open week 1–2, monitoring required)

- Singapore (PDPA — clear consent UI required)
- Indonesia (UU PDP — newer regulation; defaults are fine)
- Vietnam, Thailand, Philippines (general PDPA-like compliance)
- Argentina, Chile, Colombia, Mexico (LGPD-like compliance)
- Russia (where reachable; per local law)

## Gated markets (require partner / local infrastructure, out of MVP)

- **China (PRC)** — requires ICP filing, real-name verification, content
  review by NPPA, game license (版号) for any paid content, local hosting
  partner. Documented as a future expansion requiring a local partner.
- **Saudi Arabia** — content review required for app-store distribution
  (browser-based access is less constrained); GACA reviews apply.
- **UAE** — similar constraints to Saudi Arabia.

## Rationale for tier ordering

- Tier-1 markets are opened simultaneously because ÆON's default compliance
  posture (see `docs/compliance.md`) is already the most-conservative
  reading across every one of these jurisdictions — there is no additional
  work required to "finish" compliance before opening them.
- California is split into Tier-1.5 purely because of one visible UI
  element (the Do Not Sell link) that must be confirmed present, not because
  of any functional gap.
- Tier-2 markets are opened with a short delay so early operational
  metrics (crash rate, anti-cheat false-positive rate, moderation load) from
  Tier-1 can be reviewed before expanding further, and because several
  Tier-2 jurisdictions have less mature or newer regulatory regimes (e.g.,
  Indonesia's UU PDP) where a short monitoring buffer is prudent even though
  the technical defaults already comply.
- Gated markets are excluded entirely from MVP because their requirements
  (ICP filing, real-name verification, content review boards, local hosting)
  are not privacy-default questions — they are licensing and infrastructure
  requirements that need a local partner regardless of how conservative
  ÆON's own defaults are.

## Day-zero launch sequence

- **Hour 0** — Deploy to production VPS in Frankfurt/Amsterdam.
- **Hour 0** — Verify `/healthz`, `/readyz`, `/metrics`.
- **Hour 0** — Post launch announcement on the planned channels (Twitter/X,
  Reddit r/iogames, HackerNews "Show HN").
- **Hour 1–6** — Monitor metrics, anti-cheat rates, crash reports.
- **Hour 6–24** — First tuning pass (onboarding multiplier, anti-cheat
  threshold tweaks).
- **Day 2** — First post-launch retrospective in
  `docs/post-launch-day-2.md`.
- **Day 7** — Tier-2 markets receive marketing pushes.
- **Day 14** — First content rotation (if applicable).
- **Day 30** — Post-launch retrospective in `docs/post-launch-day-30.md`.

## Launch metrics

- Concurrent peak (geographically distributed).
- Region distribution.
- Retention curve per region.
- Compliance-incident count (target: 0).
- Cultural-misstep reports (target: 0).
- Anti-cheat false-positive rate.

## Short, culturally-neutral launch post drafts per region

These are intentionally generic — no region-specific idioms, no cultural
references, no flag emoji, no country-specific slang — consistent with the
global character neutrality principle. The same structure is reused with
minimal localization (language only, not tone).

**North America / UK / Australia / New Zealand (English):**
> ÆON is live. A 50-player geometric arena — gather, grow, contest. Free to
> play, no download, works in your browser. Jump in: aeon.io

**EU (English, adaptable per language):**
> ÆON just launched — a 50-player geometric arena game, playable instantly
> in your browser. No account required to start. Try it: aeon.io

**Brazil (Portuguese):**
> ÆON acabou de ser lançado — uma arena geométrica para 50 jogadores,
> jogável direto no navegador. Sem necessidade de conta para começar.
> Experimente: aeon.io

**Turkey (Turkish):**
> ÆON yayında — 50 oyunculu geometrik bir arena, tarayıcınızda anında
> oynanabilir. Başlamak için hesap gerekmez. Deneyin: aeon.io

**Japan (Japanese):**
> ÆON がリリースされました。50人対戦の幾何学アリーナゲームで、ブラウザで
> すぐに遊べます。アカウント登録は不要です。今すぐプレイ: aeon.io

**South Korea (Korean):**
> ÆON이 출시되었습니다. 50인 대전 기하학 아레나 게임으로, 브라우저에서
> 바로 플레이할 수 있습니다. 계정 없이 시작 가능합니다. 지금 플레이:
> aeon.io

**India (English, with note):**
> ÆON is live — a 50-player geometric arena, playable instantly in your
> browser. No download, no account needed to start. Try it: aeon.io

**MENA (English/neutral, avoiding region-specific idiom):**
> ÆON is now live. A 50-player geometric arena you can play instantly in
> your browser — no download required. Play now: aeon.io

Every draft above intentionally: (a) avoids idioms that don't translate
literally, (b) never references a place, holiday, flag, or political event,
(c) keeps the same three facts — what it is, that it's free/instant, and the
link — so the message can't drift into being "about" any one culture.

## "No Tier-1 surprises" checklist

Before Hour 0, every item below must be true simultaneously for every
Tier-1 market listed above:

- [ ] Age gate enforces the correct per-jurisdiction minimum age (see
      `docs/child-safety.md`).
- [ ] `DELETE /me` verified end-to-end (see `docs/compliance.md`).
- [ ] "Do Not Sell My Personal Information" link visible (Tier-1.5 /
      California requirement, shown globally).
- [ ] Cultural audit passed (`cultural-audit.spec.ts` green — see
      `docs/cultural-audit.md`).
- [ ] Moderation catalog covers all 12 MVP languages (see
      `docs/moderation-global.md`).
- [ ] Accessibility Lighthouse-CI score ≥ 95 (see
      `docs/accessibility-global.md`).
- [ ] No trademark-conflicted jurisdiction is being launched under "ÆON"
      without having switched to the "AEON" fallback (see
      `docs/trademark.md` — currently all jurisdictions are unverified, so
      this is a pre-launch blocker, not a checked box).
- [ ] Payment UI shows "MVP payment flow — no charge applied" notice in
      every locale (see `docs/payments.md`).
- [ ] `/healthz`, `/readyz`, `/metrics` all verified reachable from the
      production VPS.
- [ ] `security.txt` published at `/.well-known/security.txt` (see
      `docs/supply-chain.md`).
- [ ] SBOM generated for the launch release version (see
      `docs/supply-chain.md`).
- [ ] China explicitly excluded from all launch messaging and region
      selectors (Gated Market, out of MVP).
