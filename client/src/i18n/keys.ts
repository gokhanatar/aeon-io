// ÆON v5 — i18n string schema. Every player-facing string is a key here.
// No sentence concatenation anywhere else in the codebase (MASTER_PROMPT i18n plan).

export interface I18nStrings {
  // Menu
  readonly play: string;
  readonly joinFriend: string;
  readonly settings: string;
  readonly shop: string;
  readonly spectate: string;
  readonly leaderboard: string;

  // HUD
  readonly aether: string;
  readonly tier: string;
  readonly pulseReady: string;
  readonly pulseCharging: string;
  readonly matchTime: string;

  // Death recap
  readonly youDied: string;
  readonly killedBy: string; // 'Pulsed by {name}'
  readonly finalTier: string;
  readonly finalAether: string;
  readonly survivalTime: string;
  readonly echoEarned: string;
  readonly respawn: string;
  readonly exportReplay: string;
  readonly saveClip: string;
  readonly share: string;

  // Victory
  readonly victoryTitle: string;
  readonly perfectRound: string;

  // Shop
  readonly owned: string;
  readonly equip: string;
  readonly equipped: string;
  readonly buyFor: string; // 'Buy for {price}'
  readonly unlockHint: string;
  readonly premiumNotice: string; // 'MVP — no charge applied'
  readonly doNotSell: string;

  // Settings
  readonly audio: string;
  readonly music: string;
  readonly sfx: string;
  readonly reducedMotion: string;
  readonly highContrast: string;
  readonly monoAudio: string;
  readonly cleanUi: string;
  readonly inputRemap: string;
  readonly language: string;
  readonly region: string;
  readonly deleteMe: string;
  readonly privacyPolicy: string;

  // Quests
  readonly dailyQuests: string;
  readonly questSurvive: string; // 'Survive to tier {tier} in {count} matches'
  readonly questPulse: string; // 'Land {count} PULSE hits on tier {tier}+ shards'
  readonly questWin: string;
  readonly resetsIn: string; // 'Resets in {time}'

  // Consent
  readonly consentTitle: string;
  readonly consentNecessary: string;
  readonly consentAnalytics: string;
  readonly consentPurchase: string;
  readonly accept: string;
  readonly decline: string;

  // Age gate
  readonly ageGateTitle: string;
  readonly ageGatePrompt: string;
  readonly ageGateUnder: string;

  // Connection
  readonly connecting: string;
  readonly reconnecting: string;
  readonly sessionEnded: string;
  readonly networkUnstable: string;
  readonly unsupportedBrowser: string;
  readonly captivePortal: string;

  // Emotes (12 short gameplay-relevant phrases)
  readonly emoteGg: string;
  readonly emoteNice: string;
  readonly emoteClose: string;
  readonly emoteWow: string;
  readonly emoteOops: string;
  readonly emoteThanks: string;
  readonly emoteLetsGo: string;
  readonly emoteWellPlayed: string;
  readonly emoteAgain: string;
  readonly emoteLuck: string;
  readonly emotePulse: string;
  readonly emoteBye: string;

  // Errors
  readonly errorGeneric: string;
  readonly errorNetwork: string;
  readonly errorNameRejected: string;
  readonly errorPurchaseFailed: string;

  // Common
  readonly back: string;
  readonly close: string;
  readonly confirm: string;
  readonly cancel: string;
  readonly loading: string;
}

export type I18nKey = keyof I18nStrings;

export const LOCALES = [
  'en',
  'es',
  'pt-br',
  'fr',
  'de',
  'it',
  'ja',
  'ko',
  'ru',
  'pl',
  'tr',
  'ar',
] as const;

export type Locale = (typeof LOCALES)[number];
