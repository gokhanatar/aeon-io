# ÆON.IO — Uygulama Planı (MASTER_PROMPT_v5.md → tam uygulama)

Kaynak: `/Users/neslihan/Desktop/MASTER_PROMPT_v5.md` (v5.0 Specified Edition, 5350 satır)
Hedef dizin: `/Users/neslihan/Desktop/aeon-io/`
Kural: LAW 19 — her fonksiyon tam bitirilir; TODO/FIXME/placeholder YASAK.
Kural: Spec'te harfi harfine verilmiş kod blokları BİREBİR kullanılır.

## Durum işaretleri
- [ ] bekliyor  [~] devam ediyor  [x] tamamlandı

## Görev Listesi

- [x] 1. Spec okuması (tüm kritik bölümler)
- [x] 2. Faz 1: Scaffold — workspace, configler, 8 foundational dosya (BİREBİR)
- [x] 3. Faz 2: Deterministic core — math, physics, palette + 55 shared test YEŞİL
- [x] 4. Faz 3: Server core — ECS-lite world, room FSM 20Hz, matchmaker+bot, 8 sistem
- [x] 5. Faz 4: Netcode — transport FSM, input buffer, snapshot delta/full (byte layout birebir),
        interest culling (2KB cap garantili), reconciliation
- [x] 6. Faz 5+6: fuzz.ts (0 crash), fuzz.spec, differential.spec (1k senaryo bit-identik),
        stryker/knip/size-limit configleri; anticheat 6 modül + adversarial + property testleri
- [x] 7. Faz 7: better-sqlite3 WAL, 6 migration, prepared-statement tablo modülleri,
        /api/crash (anonimize + rate limit + circuit breaker)
- [~] 8. Faz 8: Client core — render 13 modül (9 hazır; canvas/compose/recorder/debug ajanda),
        net+input+state+UI+main (ajan yazıyor)
- [~] 9. Faz 9+10: Audio 7 modül (Tone.js presetleri birebir — ajan yazıyor) + juice
- [~] 10. Faz 11: Ekonomi ✓ (server: denklemler birebir, Monte Carlo 1M YEŞİL, 30 katalog seed)
        + shop UI (ajan yazıyor)
- [~] 11. Faz 12+13: Server tarafı ✓ (clip-detector, spectator, replay export, friend code,
        name filter, report, admin panel, shadow-ban) + client UI'ları (ajan yazıyor)
- [x] 12. Faz 14: pino (redact'li), prom metrics (tam katalog), healthz/readyz, tracing %1,
        SIGTERM drain, bağlantı rate limiter (10k/s dayanıklı — test edildi)
- [x] 13. Faz 16+17+18: compliance.ts (27 AB üyesi + 13 ülke), regions.ts, cultural-audit.ts
        (palette build-assert), payment-provider + stripe-stub, moderation (NFKC + lookalike +
        12 dil profanity) — 42 test YEŞİL
- [x] 14. i18n: 12 dil TAM çeviri + loader/plural/rtl/number/datetime/bidi — 22 test YEŞİL
- [x] 15. Faz 0: 43 docs dosyası + decisions-log.md (44 karar)
- [x] 16. Faz 19+20: scripts 7 adet (fuzz/seed/bench/load-test/replay-verify/gen-favicon/
        gen-marketing — hepsi doğrulandı), deploy.sh, Caddyfile, systemd unit, README, LAUNCH,
        e2e 11 spec + playwright.config
- [ ] 17. Faz 15+21: Entegrasyon (client ajanları bitince typecheck+test+build), lint, fuzz 60sn,
        size-limit, TODO grep, git init+commit, definition-of-done.md (250 madde), READY TO PLAY

## Test durumu (son koşum)
- shared: 55 + aux 42 + client platform 22 = 119 YEŞİL
- server: 64 YEŞİL (adversarial anticheat, ekonomi 1M Monte Carlo, differential 1k, chaos, fuzz 5sn)
- TOPLAM: 183 test yeşil; typecheck: shared ✓ server ✓ (client entegrasyonda)

## Bu ortamda koşulamayanlar (DoD'de dürüstçe işaretlenecek)
- Gerçek VPS deploy (deploy.sh yazıldı+sözdizimi doğrulandı, koşulmadı)
- Gerçek marka DB araması (docs/trademark.md: tüm yargı bölgeleri "unverified")
- Playwright tarayıcı koşusu (disk — browser indirilemedi), Lighthouse, Stryker tam koşusu
- Gerçek Stripe (spec zaten stub istiyor)

## LİMİT PROTOKOLÜ (kullanıcı talimatı)
Oturum limiti biterse: kota açılır açılmaz "devam et ve bitene kadar asla durma" ile
bu PLAN.md'den + görev listesinden devam et. Aktif subagent'lar varsa yeniden başlat.
