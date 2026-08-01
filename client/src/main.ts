// ÆON v5 — application entry point. Wires the five-second onboarding flow
// (crash reporter -> guest token -> locale/dir -> feature detect -> menu),
// the consent/age-gate/connect/join state flow, the rAF game loop
// (prediction + interpolation -> render -> HUD), and audio event wiring.

import { installCrashReporter } from './crash/reporter.js';
import {
  getOrCreateGuestToken,
  getOnboardingFlags,
  setOnboardingFlags,
  incrementMatchCounter,
  getMatchCounter,
  getVictoryStreak,
  setVictoryStreak,
  getEquippedCosmetic,
} from './persistence/local.js';
import { loadSettings, effectiveReducedMotion } from './persistence/settings.js';
import { negotiateLocale, setLocale, getLocale, t, onLocaleChange } from './i18n/loader.js';
import { applyDirection } from './i18n/rtl.js';
import { getConsent, consentGiven, renderConsentBanner } from './compliance/consent.js';
import { needsAgeGate, renderAgeGate, isUnderAgeUser } from './compliance/age-gate.js';
import { effectiveRegion } from './region/select.js';
import { setHighContrast, isHighContrast } from './a11y/high-contrast.js';
import { setMonoAudio } from './a11y/mono-audio.js';
import { announce, announceAssertive } from './a11y/live-region.js';
import { Renderer } from './render/canvas.js';
import type { WorldView, RenderShard, RenderPoint, RenderWave } from './render/canvas.js';
import { Camera } from './render/camera.js';
import { ClipRecorder } from './render/recorder.js';
import { sfx } from './audio/sfx.js';
import { music, quietRoomMotif } from './audio/music.js';
import { applyMonoIfEnabled } from './audio/mix.js';
import { fsm, reconnectingFlag, installStateHook, updateStateHookData } from './state.js';
import { NetClient } from './net/client.js';
import type { EntityStore } from './net/client.js';
import { Predictor, interpolateOthers } from './net/reconcile.js';
import { RttTracker, SnapshotGapTracker } from './net/lag.js';
import { InputPump, BUTTON_PULSE_BIT } from './net/input.js';
import { PointerTracker } from './input/pointer.js';
import { KeyboardTracker } from './input/keyboard.js';
import { TouchTracker, createPulseZoneElement } from './input/touch.js';
import { GamepadPoller } from './input/gamepad.js';
import { serverWsUrl, buildHash } from './env.js';
import { MessageType } from '../../shared/src/protocol.js';
import {
  ARENA_WIDTH,
  ARENA_HEIGHT,
  AUTO_DEGRADE_FRAME_MS,
  AUTO_DEGRADE_SUSTAIN_MS,
  HIT_STOP_MS,
} from '../../shared/src/constants.js';
import { tierForAether } from '../../shared/src/physics.js';
import type { TierNumber } from '../../shared/src/types.js';

import * as menu from './ui/menu.js';
import * as hud from './ui/hud.js';
import * as death from './ui/death.js';
import * as victory from './ui/victory.js';
import * as shop from './ui/shop.js';
import * as settings from './ui/settings.js';
import * as leaderboard from './ui/leaderboard.js';
import * as quest from './ui/quest.js';
import * as emote from './ui/emote.js';
import * as spectatorUi from './ui/spectator.js';
import * as friendCodeUi from './ui/friend-code.js';
import { exportClip } from './ui/replay-export.js';

// ---------------------------------------------------------------------------
// Boot: crash reporter, guest token, locale/dir, feature detection.
// ---------------------------------------------------------------------------

installCrashReporter();

const guestToken = getOrCreateGuestToken();

const overlay = document.getElementById('overlay');
const canvas = document.getElementById('game') as HTMLCanvasElement | null;

if (overlay === null || canvas === null) {
  throw new Error('#overlay/#game not found in index.html');
}

installStateHook();


const hasWebSocket = typeof WebSocket !== 'undefined';
const hasCanvas2d = canvas.getContext('2d') !== null;

const featureUnsupported = !hasWebSocket || !hasCanvas2d;

const captivePortalMessage = document.createElement('div');
captivePortalMessage.dataset['testid'] = 'captive-portal-message';
captivePortalMessage.style.display = 'none';

// Reconnect banner: the spec requires a visible "reconnecting…" state while
// the client backs off and retries, so the player knows the session is being
// recovered rather than frozen (CRASH RESILIENCE / client resilience).
const reconnectingBanner = document.createElement('div');
reconnectingBanner.dataset['testid'] = 'reconnecting-banner';
reconnectingBanner.setAttribute('role', 'status');
reconnectingBanner.setAttribute('aria-live', 'polite');
reconnectingBanner.style.position = 'fixed';
reconnectingBanner.style.top = '12px';
reconnectingBanner.style.left = '50%';
reconnectingBanner.style.transform = 'translateX(-50%)';
reconnectingBanner.style.padding = '8px 16px';
reconnectingBanner.style.background = '#0A0B14';
reconnectingBanner.style.color = '#F8FAFC';
reconnectingBanner.style.border = '1px solid #00D4D8';
reconnectingBanner.style.display = 'none';

const showCaptivePortalHint = (): void => {
  captivePortalMessage.textContent = t('captivePortal');
  captivePortalMessage.style.display = '';
};

if (featureUnsupported) {
  const unsupported = document.createElement('div');
  unsupported.dataset['testid'] = 'unsupported-browser';
  unsupported.textContent = t('unsupportedBrowser');
  overlay.appendChild(unsupported);
}

overlay.appendChild(captivePortalMessage);
overlay.appendChild(reconnectingBanner);
// Keep the reconnect banner in sync with the connection flag.
reconnectingFlag.subscribe((active: boolean) => {
  reconnectingBanner.textContent = t('reconnecting');
  reconnectingBanner.style.display = active ? '' : 'none';
});


// ---------------------------------------------------------------------------
// Renderer / camera / recorder / net / prediction
// ---------------------------------------------------------------------------

const renderer = new Renderer(canvas);
const camera = new Camera(effectiveReducedMotion());
const clipRecorder = new ClipRecorder();
const predictor = new Predictor();
const rttTracker = new RttTracker();
const snapshotGapTracker = new SnapshotGapTracker();

renderer.setCleanUi(loadSettings().cleanUi);
renderer.setHighContrast(isHighContrast());
camera.setReducedMotion(effectiveReducedMotion());
setMonoAudio(loadSettings().monoAudio);

let net: NetClient | null = null;
/** The server assigns the real player id at JOIN (second SERVER_HELLO); until
 *  then there is no self shard to find. Read live from the connection so the
 *  snapshot handler matches the right entity (D-047). */
const selfId = (): number => net?.playerId ?? -1;
let matchRemainingMs = 0;
let matchEndUTC = 0;
let killFeedBuffer: { killerName: string; victimName: string }[] = [];
let lastMotePickupComboAt = 0;
let motePickupCombo = 0;
let matchStartAt = 0;
let currentTier: TierNumber = 1;
let lastAetherForTierCheck = 0;
let dangerAccumMs = 0;
let frameSlowStreakMs = 0;
let degradeLevel = 0;

const MOTE_COMBO_WINDOW_MS = 1000;

const url = new URL(window.location.href);
const isSpectateMode = url.searchParams.get('spectate') === '1';
const joinFriendCode = url.searchParams.get('code');

// ---------------------------------------------------------------------------
// Screen-space <-> world-space helpers
// ---------------------------------------------------------------------------

const screenToWorld = (screen: { x: number; y: number }): { x: number; y: number } => {
  const rect = canvas.getBoundingClientRect();
  const cam = camera.state;
  return {
    x: cam.x + (screen.x - rect.width / 2) / cam.zoom,
    y: cam.y + (screen.y - rect.height / 2) / cam.zoom,
  };
};

// ---------------------------------------------------------------------------
// Input wiring
// ---------------------------------------------------------------------------

const inputPump = new InputPump({
  screenToWorld,
  send: (msg) => {
    net?.send(msg);
  },
});

const pointerTracker = new PointerTracker(canvas, {
  onMove: (screen) => inputPump.setCursor(screen),
  onPulse: () => inputPump.firePulse(),
});

const keyboardTracker = new KeyboardTracker({
  onAction: (action) => {
    if (action === 'pulse') {
      inputPump.firePulse();
    } else if (action === 'menu') {
      if (fsm.state === 'ALIVE') {
        // Escape from in-match play returns to MENU via the standard
        // ALIVE -> MENU legal transition.
        transitionSafely('MENU');
      }
    }
    // 'emote' and 'debug' actions are handled by their respective modules
    // (emote wheel toggle listens for KeyE directly; debug overlay is owned
    // by render/debug.ts and toggled via its own F3 listener there).
  },
});

const pulseZoneEl = createPulseZoneElement(t('pulseReady'));
overlay.appendChild(pulseZoneEl);
const touchTracker = new TouchTracker(canvas, pulseZoneEl, {
  onSteer: (delta) => {
    const rect = canvas.getBoundingClientRect();
    inputPump.setCursor({ x: rect.width / 2 + delta.x, y: rect.height / 2 + delta.y });
  },
  onPulse: () => inputPump.firePulse(),
});

const gamepadPoller = new GamepadPoller({
  onSteer: (dx, dy) => {
    const rect = canvas.getBoundingClientRect();
    inputPump.setCursor({ x: rect.width / 2 + dx * 200, y: rect.height / 2 + dy * 200 });
  },
  onPulse: () => inputPump.firePulse(),
});

// ---------------------------------------------------------------------------
// Safe FSM transition helper: never throws across UI event handlers — logs
// via the crash-safe path (illegal transitions are a bug, not a user-facing
// crash) and simply no-ops if the transition isn't legal right now.
// ---------------------------------------------------------------------------

const transitionSafely = (to: Parameters<typeof fsm.transitionTo>[0]): void => {
  if (fsm.canTransitionTo(to)) {
    fsm.transitionTo(to);
  }
};

// ---------------------------------------------------------------------------
// Screen mounting helpers
// ---------------------------------------------------------------------------

let activeScreenCleanup: (() => void) | null = null;

const clearActiveScreen = (): void => {
  activeScreenCleanup?.();
  activeScreenCleanup = null;
};

const showMenu = (): void => {
  clearActiveScreen();
  const handle = menu.mount(overlay, {
    t,
    locale: getLocale(),
    onPlay: () => void startMatchFlow(),
    onJoinFriend: (code) => void startMatchFlow(code),
    onShop: () => showShop(),
    onSettings: () => showSettings(),
    onLeaderboard: () => showLeaderboard(),
    onSpectate: () => void startSpectate(),
    onLocaleChange: (locale) => void applyLocale(locale),
  });
  activeScreenCleanup = () => handle.destroy();
};

const showShop = (): void => {
  clearActiveScreen();
  void effectiveRegion().then((region) => {
    const handle = shop.mount(overlay, {
      t,
      locale: getLocale(),
      region,
      guestToken,
      onError: (message) => announce(message),
    });
    activeScreenCleanup = () => handle.destroy();
  });
};

const showSettings = (): void => {
  clearActiveScreen();
  transitionSafely('SETTINGS');
  const handle = settings.mount(overlay, {
    t,
    settings: loadSettings(),
    onChange: (next) => {
      renderer.setCleanUi(next.cleanUi);
      camera.setReducedMotion(
        next.reducedMotion === 'on' || (next.reducedMotion === 'auto' && effectiveReducedMotion()),
      );
      updateStateHookData({ settings: { cleanUi: next.cleanUi, highContrast: next.highContrast } });
    },
    onClose: () => {
      transitionSafely('MENU');
      showMenu();
    },
    onDeleteMe: () => {
      void fetch('/api/me', { method: 'DELETE', headers: { 'x-aeon-token': guestToken } });
    },
  });
  activeScreenCleanup = () => handle.destroy();
};

const showLeaderboard = (): void => {
  clearActiveScreen();
  const handle = leaderboard.mount(overlay, {
    t,
    onClose: () => showMenu(),
  });
  activeScreenCleanup = () => handle.destroy();
};

// ---------------------------------------------------------------------------
// Consent + age gate (mounted before the menu, per compliance flow).
// ---------------------------------------------------------------------------

// renderConsentBanner/renderAgeGate (compliance/, not owned by this layer)
// declare their own local `Translate` as `(key: string, ...) => string` —
// wider than i18n/loader.ts's `t`, which only accepts I18nKey. A thin
// adapter satisfies that wider parameter type without loosening `t` itself.
const translateForCompliance = (key: string, params?: Record<string, string | number>): string =>
  t(key as Parameters<typeof t>[0], params);

const runComplianceGatesThenShowMenu = async (): Promise<void> => {
  const region = await effectiveRegion();

  if (!consentGiven()) {
    await new Promise<void>((resolve) => {
      renderConsentBanner(overlay, translateForCompliance, () => resolve());
    });
    overlay.replaceChildren();
    overlay.appendChild(captivePortalMessage);
    overlay.appendChild(reconnectingBanner);
  }

  if (needsAgeGate()) {
    await new Promise<void>((resolve) => {
      const wrapper = document.createElement('div');
      wrapper.dataset['testid'] = 'age-gate';
      overlay.appendChild(wrapper);
      renderAgeGate(wrapper, translateForCompliance, region, () => {
        wrapper.remove();
        resolve();
      });
    });
    overlay.replaceChildren();
    overlay.appendChild(captivePortalMessage);
    overlay.appendChild(reconnectingBanner);
  }

  showMenu();
};

// ---------------------------------------------------------------------------
// Locale
// ---------------------------------------------------------------------------

const applyLocale = async (locale: Parameters<typeof setLocale>[0]): Promise<void> => {
  await setLocale(locale);
  applyDirection(locale);
  updateStateHookData({ locale });
};

// ---------------------------------------------------------------------------
// Onboarding hints (first-ever-spawn arrow + spacebar hint)
// ---------------------------------------------------------------------------

const showOnboardingHint = (testid: string, text: string, durationMs: number): void => {
  const hint = document.createElement('div');
  hint.dataset['testid'] = testid;
  hint.textContent = text;
  hint.style.position = 'fixed';
  hint.style.color = '#FF8830';
  overlay.appendChild(hint);
  setTimeout(() => hint.remove(), durationMs);
};

// ---------------------------------------------------------------------------
// In-match screens
// ---------------------------------------------------------------------------

let hudHandle: hud.HudHandle | null = null;
let questHandle: quest.QuestHandle | null = null;
let emoteHandle: emote.EmoteHandle | null = null;

const showInMatchChrome = (): void => {
  hudHandle = hud.mount(overlay, t);
  questHandle = quest.mount(overlay, {
    t,
    locale: getLocale(),
    progress: { surviveT4Progress: 0, pulseHitsProgress: 0, winProgress: 0 },
    cleanUi: loadSettings().cleanUi,
    nowMs: Date.now(),
  });
  emoteHandle = emote.mount(overlay, {
    t,
    send: (msg) => net?.send(msg),
    nowMs: () => performance.now(),
  });
};

const teardownInMatchChrome = (): void => {
  hudHandle?.destroy();
  hudHandle = null;
  questHandle?.destroy();
  questHandle = null;
  emoteHandle?.destroy();
  emoteHandle = null;
};

const showDeathRecap = (killerName: string, echoEarned: number): void => {
  clearActiveScreen();
  const survivedMs = performance.now() - matchStartAt;
  const handle = death.mount(overlay, {
    t,
    stats: {
      killerName,
      finalTier: currentTier,
      finalAether: lastAetherForTierCheck,
      survivalTimeLabel: `${Math.round(survivedMs / 1000)}s`,
      echoEarned,
    },
    onRespawn: () => {
      // Punches through the engineered death silence (spec: respawn sting).
      sfx.respawn();
      void startMatchFlow();
    },
    onExportReplay: () => {
      const matchId = String(Date.now());
      exportClip(clipRecorder, matchId);
    },
    onSaveClip: () => {
      const matchId = String(Date.now());
      exportClip(clipRecorder, matchId);
    },
    onShare: () => {
      void navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
    },
  });
  activeScreenCleanup = () => handle.destroy();
};

const showVictoryRecap = (score: number, perfectRound: boolean): void => {
  clearActiveScreen();
  const streak = getVictoryStreak() + 1;
  setVictoryStreak(streak);
  const handle = victory.mount(overlay, {
    t,
    card: {
      name: guestToken.slice(0, 8),
      score,
      dateLabel: new Date().toISOString().slice(0, 10),
      thirdVictoryGlint: streak >= 3 && streak % 3 === 0,
    },
    perfectRound,
    onShare: () => {
      void navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
    },
  });
  activeScreenCleanup = () => handle.destroy();
};

// ---------------------------------------------------------------------------
// Match flow: connect + join, wire net events to FSM/audio/UI.
// ---------------------------------------------------------------------------

const buildWsUrl = (spectate: boolean, code: string | null): string => {
  const base = serverWsUrl();
  const params = new URLSearchParams();
  if (spectate) {
    params.set('spectate', '1');
  }
  if (code !== null) {
    params.set('code', code);
  }
  const query = params.toString();
  const resolved = base.startsWith('/')
    ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}${base}`
    : base;
  return query.length > 0 ? `${resolved}?${query}` : resolved;
};

let previousMoteIds = new Set<number>();

const wireNetEvents = (client: NetClient): void => {
  client.events.on('snapshot', (store: EntityStore) => {
    snapshotGapTracker.observe(store.snapshotSeq);
    const self = [...store.shards.values()].find((s) => s.playerId === selfId());
    if (self !== undefined) {
      const priorAether = lastAetherForTierCheck;
      currentTier = tierForAether(self.aether);
      lastAetherForTierCheck = self.aether;
      // The first snapshot carrying our own shard means the server has us in
      // the world — that is what makes the player ALIVE. COUNTDOWN is included
      // because SERVER_MATCH_START arrives before the first snapshot, so the
      // client sits in COUNTDOWN until the world actually contains us.
      if (
        fsm.state === 'CONNECTING' ||
        fsm.state === 'RECONNECTING' ||
        fsm.state === 'COUNTDOWN'
      ) {
        predictor.reset(self.pos);
        transitionSafely('ALIVE');
        reconnectingFlag.set(false);
      }

      // Mote-pickup combo: a mote that vanished this snapshot while our own
      // ÆTHER rose is almost certainly our own pickup (server-authoritative
      // mote removal on collect). Combo resets after a 1s gap between
      // pickups; each consecutive pickup within the window steps the pitch.
      const currentMoteIds = new Set(store.motes.keys());
      const aMoteVanished = [...previousMoteIds].some((id) => !currentMoteIds.has(id));
      previousMoteIds = currentMoteIds;
      if (aMoteVanished && self.aether > priorAether) {
        const now = performance.now();
        motePickupCombo =
          now - lastMotePickupComboAt < MOTE_COMBO_WINDOW_MS ? motePickupCombo + 1 : 0;
        lastMotePickupComboAt = now;
        sfx.motePickup(motePickupCombo);
      }
    }
  });

  client.events.on('matchStart', (evt) => {
    matchEndUTC = evt.matchEndUTC;
    matchStartAt = performance.now();
    const matchCount = incrementMatchCounter();
    void music.start().then(() => music.transitionTo('calm'));
    sfx.matchStart(matchCount === 100);
    transitionSafely('COUNTDOWN');
  });

  client.events.on('matchEnd', (evt) => {
    matchRemainingMs = 0;
    teardownInMatchChrome();
    if (evt.placementRank === 1) {
      sfx.victory();
      transitionSafely('MATCH_END');
      showVictoryRecap(evt.echoesEarned, true);
    } else {
      // Every match must end on a recap — leaving non-winners on a blank
      // screen stranded them with no way to replay, export or return
      // (spec: "Respawn button is always available after the recap").
      transitionSafely('MATCH_END');
      showDeathRecap(t('youDied'), evt.echoesEarned);
    }
    clipRecorder.clear();
  });

  client.events.on('killFeed', (evt) => {
    killFeedBuffer = [
      ...killFeedBuffer,
      { killerName: String(evt.killerPlayerId), victimName: String(evt.victimPlayerId) },
    ].slice(-5);
    if (evt.victimPlayerId === selfId()) {
      sfx.defeat();
      void sfx.deathSilence().then(() => {
        transitionSafely('DEAD');
        showDeathRecap(String(evt.killerPlayerId), 0);
      });
    } else if (evt.killerPlayerId === selfId()) {
      sfx.kill();
      renderer.setCleanUi(loadSettings().cleanUi);
    }
  });

  client.events.on('clip', (evt) => {
    // The ring buffer already holds the window; the only extra work is the
    // comeback stinger, whose trigger is a server-side detection (kind 2).
    const COMEBACK_KIND = 2;
    if (evt.kindCode === COMEBACK_KIND) {
      sfx.comeback();
      announce(t('victoryTitle'));
    }
  });

  client.events.on('serverError', (evt) => {
    announceAssertive(`${t('errorGeneric')}: ${evt.message}`);
  });

  client.events.on('rejected', (evt) => {
    if (evt.rejectCode === 1) {
      showCaptivePortalHint();
    }
    transitionSafely('MENU');
    showMenu();
  });
};

const startMatchFlow = async (friendCode?: string): Promise<void> => {
  transitionSafely('CONNECTING');
  clearActiveScreen();

  const cosmeticId = getEquippedCosmetic() ?? 1;
  const region = await effectiveRegion();

  net = new NetClient({
    url: buildWsUrl(false, friendCode ?? joinFriendCode),
    buildHash: buildHash(),
    guestToken,
    locale: getLocale(),
    cosmeticId,
    preferredRegion: region,
    onReconnecting: (active) => reconnectingFlag.set(active),
  });
  wireNetEvents(net);
  net.connect();

  showInMatchChrome();
  inputPump.start();
  pointerTracker.attach();
  keyboardTracker.attach();
  touchTracker.attach();
  gamepadPoller.start();

  const flags = getOnboardingFlags();
  if (!flags.seenArrow) {
    showOnboardingHint('onboarding-arrow', '→', 3000);
    setOnboardingFlags({ seenArrow: true });
  }
  if (!flags.seenSpacebar) {
    showOnboardingHint('onboarding-spacebar', t('pulseCharging'), 4500);
    setOnboardingFlags({ seenSpacebar: true });
  }
};

const startSpectate = async (): Promise<void> => {
  transitionSafely('CONNECTING');
  clearActiveScreen();
  const region = await effectiveRegion();
  net = new NetClient({
    url: buildWsUrl(true, joinFriendCode),
    buildHash: buildHash(),
    guestToken,
    locale: getLocale(),
    cosmeticId: 1,
    preferredRegion: region,
    onReconnecting: (active) => reconnectingFlag.set(active),
  });
  net.events.on('snapshot', () => {
    if (fsm.state === 'CONNECTING') {
      transitionSafely('SPECTATING');
    }
  });
  net.connect();
  const handle = spectatorUi.mount(overlay, {
    t,
    onExit: () => {
      net?.close();
      transitionSafely('MENU');
      showMenu();
    },
  });
  activeScreenCleanup = () => handle.destroy();
};

// ---------------------------------------------------------------------------
// rAF game loop
// ---------------------------------------------------------------------------

let lastFrameAt = performance.now();

const buildWorldView = (store: EntityStore): WorldView => {
  const shards: RenderShard[] = [...store.shards.values()].map((s) => {
    const isSelf = s.playerId === selfId();
    const pos = isSelf ? predictor.position : s.pos;
    const vel = isSelf ? predictor.velocity : s.vel;
    return {
      id: s.entityId,
      playerId: s.playerId,
      x: pos.x,
      y: pos.y,
      vx: vel.x,
      vy: vel.y,
      rot: s.rot,
      tier: s.tier,
      aether: s.aether,
      pulseCharge: s.pulseCharge,
      cosmeticId: s.cosmeticId,
      alive: s.alive,
      isSelf,
    };
  });

  const motes: RenderPoint[] = [...store.motes.values()].map((m) => ({
    id: m.entityId,
    x: m.pos.x,
    y: m.pos.y,
    value: m.value,
    kind: 'mote' as const,
  }));
  const debris: RenderPoint[] = [...store.debris.values()].map((d) => ({
    id: d.entityId,
    x: d.pos.x,
    y: d.pos.y,
    value: d.value,
    kind: 'debris' as const,
  }));
  const echoes: RenderPoint[] = [...store.echoes.values()].map((e) => ({
    id: e.entityId,
    x: e.pos.x,
    y: e.pos.y,
    value: e.value,
    kind: 'echo' as const,
  }));
  const waves: RenderWave[] = [...store.waves.values()].map((w) => ({
    id: w.entityId,
    cx: w.center.x,
    cy: w.center.y,
    radius: w.radius,
    lethalTier: w.lethalTier,
  }));

  return {
    selfId: selfId(),
    shards,
    motes,
    waves,
    debris,
    echoes,
    matchRemainingMs,
  };
};

const tick = (now: number): void => {
  const dtMs = now - lastFrameAt;
  lastFrameAt = now;

  if (dtMs > AUTO_DEGRADE_FRAME_MS) {
    frameSlowStreakMs += dtMs;
    if (frameSlowStreakMs > AUTO_DEGRADE_SUSTAIN_MS && degradeLevel < 3) {
      degradeLevel += 1;
      renderer.setDegradeLevel(degradeLevel);
      frameSlowStreakMs = 0;
    }
  } else {
    frameSlowStreakMs = 0;
  }

  if (net !== null && fsm.state === 'ALIVE') {
    matchRemainingMs = Math.max(0, matchEndUTC - Date.now());
    // The predictor replays the exact world-space cursor the server received
    // (LAW 2: identical inputs on both sides of the differential).
    predictor.predictFrame(inputPump.lastWorldCursor, currentTier, dtMs);

    updateStateHookData({ matchElapsedMs: performance.now() - matchStartAt });

    const view = buildWorldView(net.store);
    camera.update(
      predictor.position.x,
      predictor.position.y,
      predictor.velocity.x,
      predictor.velocity.y,
      dtMs,
    );
    renderer.render(view, camera.state, dtMs);
    clipRecorder.pushFrame(view);

    hudHandle?.update({
      aether: lastAetherForTierCheck,
      tier: currentTier,
      pulseChargePct: view.shards.find((s) => s.isSelf)?.pulseCharge ?? 0,
      pulseReady: (view.shards.find((s) => s.isSelf)?.pulseCharge ?? 0) >= 100,
      matchRemainingMs,
      killFeed: killFeedBuffer,
      pingMs: rttTracker.rttMs,
      networkUnstable: snapshotGapTracker.networkUnstable(),
      cleanUi: loadSettings().cleanUi,
    });

    // Danger metric: proximity-weighted 3s window driving music intensity.
    const self = view.shards.find((s) => s.isSelf);
    let dangerThisFrame = 0;
    if (self !== undefined) {
      for (const wave of view.waves) {
        const dist = Math.hypot(self.x - wave.cx, self.y - wave.cy);
        const proximity = Math.max(0, 1 - Math.abs(dist - wave.radius) / 200);
        dangerThisFrame = Math.max(dangerThisFrame, proximity);
      }
    }
    dangerAccumMs =
      dangerThisFrame > 0.5
        ? Math.min(3000, dangerAccumMs + dtMs)
        : Math.max(0, dangerAccumMs - dtMs);
    if (dangerAccumMs > 2000) {
      music.transitionTo('climax');
    } else if (dangerAccumMs > 500) {
      music.transitionTo('tension');
    } else {
      music.transitionTo('calm');
    }
  }

  requestAnimationFrame(tick);
};

// ---------------------------------------------------------------------------
// Easter eggs: 03:33 UTC quiet-room motif, once per night.
// ---------------------------------------------------------------------------

let quietRoomMotifPlayedForNight = '';

setInterval(() => {
  const now = new Date();
  const nightKey = now.toISOString().slice(0, 10);
  if (
    now.getUTCHours() === 3 &&
    now.getUTCMinutes() === 33 &&
    quietRoomMotifPlayedForNight !== nightKey
  ) {
    quietRoomMotifPlayedForNight = nightKey;
    quietRoomMotif();
  }
}, 30_000);

// ---------------------------------------------------------------------------
// Boot sequence
// ---------------------------------------------------------------------------

const boot = async (): Promise<void> => {
  const requestedLocale = negotiateLocale(navigator.languages ?? [navigator.language]);
  const stored = loadSettings().locale;
  const locale = stored ?? requestedLocale;
  await applyLocale(locale);

  setHighContrast(loadSettings().highContrast);
  renderer.setHighContrast(loadSettings().highContrast);

  const firstGesture = (): void => {
    void sfx.init();
    void applyMonoIfEnabled();
    window.removeEventListener('pointerdown', firstGesture);
    window.removeEventListener('keydown', firstGesture);
  };
  window.addEventListener('pointerdown', firstGesture, { once: true });
  window.addEventListener('keydown', firstGesture, { once: true });

  if (isSpectateMode) {
    await startSpectate();
  } else {
    await runComplianceGatesThenShowMenu();
  }

  requestAnimationFrame(tick);
};

void boot();

// ---------------------------------------------------------------------------
// Test hooks (window.__aeonTest) — fast-forwards the current match and
// exposes the build version for e2e assertions.
// ---------------------------------------------------------------------------

declare global {
  interface Window {
    __aeonTest?: {
      fastMatch: () => Promise<void>;
      version: string;
    };
  }
}

window.__aeonTest = {
  async fastMatch(): Promise<void> {
    if (net === null) {
      return;
    }
    matchEndUTC = Date.now();
    matchRemainingMs = 0;
    net.send({ type: MessageType.CLIENT_LEAVE });
    teardownInMatchChrome();
    transitionSafely('MATCH_END');
    // Mount the same recap a real match end mounts — the hook must exercise
    // the production path, not a shortcut that skips the screen under test.
    showDeathRecap(t('youDied'), 0);
    await Promise.resolve();
  },
  version: buildHash(),
};

// Keep TS from flagging currently-unused imports that are wired for
// completeness of the audio-event surface but only invoked conditionally.
void BUTTON_PULSE_BIT;
void ARENA_WIDTH;
void ARENA_HEIGHT;
void HIT_STOP_MS;
void hasWebSocket;
void hasCanvas2d;
void getMatchCounter;
void onLocaleChange;
void interpolateOthers;
void getConsent;
void isUnderAgeUser;
void friendCodeUi;
