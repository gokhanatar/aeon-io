# Dopamine Loop — Ethical Design

**We engineer for engagement. We do not exploit.**

The dopamine loop is: **anticipation → action → reward → reflection.**
ÆON makes each phase satisfying without manipulation.

## Anticipation (10-second spawn buildup)

- Visible countdown timer.
- Crosshair animation.
- CALM music stem builds slightly.
- Player can survey the field — no time pressure to dive in.

## Action (gameplay)

- Tight controls (LAW 6 juice).
- Skill-correlated rewards (better play = bigger reward).
- No random rewards for the same action (no slot-machine).

## Reward (visual + audio)

- Coin floater shows exact amount earned + reason (e.g. "+10 kill bonus").
- Stinger plays on notable rewards.
- Reward magnitude is publicly explainable; no hidden bonuses.

## Reflection (death recap, victory recap)

- Recap shows what happened in 4 seconds, no longer.
- Personal best comparison if relevant (e.g. "you survived 47s longer
  than your average").
- Daily progress shown if a quest was advanced.
- One "play again" button. No newsfeed. No infinite scroll.

## Anti-Patterns We Explicitly Refuse

1. ❌ Daily login streak with punitive reset
2. ❌ FOMO timers on purchasable items
3. ❌ Loot box mechanics (any randomization of paid contents)
4. ❌ "Energy" systems that gate play behind real-time waits
5. ❌ Variable cost rewards (mystery boxes)
6. ❌ Newsfeed of friends' achievements (creates compulsive comparison)
7. ❌ Push notifications urging return
8. ❌ Sunk-cost UI ("you're so close — keep playing!")
9. ❌ Auto-purchase confirmations
10. ❌ Hidden information that resolves only after purchase
11. ❌ "Click here to make the pop-up go away" advertising patterns

## Positive Patterns We Embrace

1. ✅ Skill mastery rewards (visible progress along a tractable curve)
2. ✅ Cosmetic milestones tied to skill, not time
3. ✅ Honest information (cosmetic preview shows exactly what you get)
4. ✅ Easy stopping points (every match is self-contained)
5. ✅ Respectful re-engagement (no notifications; the game is there when
   you want it, not when an algorithm decides)
6. ✅ Time-limited *content* (rotating maps, post-MVP) — never
   time-limited purchase pressure

## Enforcement

Every feature or UI pattern added to ÆON is checked against both lists
before merge. If a proposed feature resembles any of the 11 refused
anti-patterns even partially, it is rejected or redesigned — see
Anti-Pattern #26/#27 in the master spec ("writing a 'click to dismiss'
pattern that auto-purchases", "writing reward UI that hides the cost of
an action"), which are direct code-review STOP conditions, not just
design guidance.
