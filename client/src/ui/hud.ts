// ÆON v5 — in-match HUD: ÆTHER/tier readout, PULSE charge conic arc,
// match countdown, kill feed (last 5), ping, network-unstable flag.
// Clean-UI mode (settings.cleanUi) reduces the HUD to a corner score only.

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';

export const descriptors = (): readonly ElementDescriptor[] => [
  { id: 'hud-root', labelKey: 'aether', testid: 'hud', minSizePx: MIN_TAP_TARGET_PX },
];

export interface HudState {
  readonly aether: number;
  readonly tier: number;
  readonly pulseChargePct: number; // 0..100
  readonly pulseReady: boolean;
  readonly matchRemainingMs: number;
  readonly killFeed: readonly { readonly killerName: string; readonly victimName: string }[];
  readonly pingMs: number;
  readonly networkUnstable: boolean;
  readonly cleanUi: boolean;
}

export interface HudHandle {
  update(state: HudState): void;
  destroy(): void;
}

const formatClock = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

export const mount = (container: HTMLElement, t: Translate): HudHandle => {
  const root = document.createElement('div');
  root.dataset['testid'] = 'hud';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', t('aether'));
  root.style.position = 'fixed';
  root.style.inset = '0';
  root.style.pointerEvents = 'none';

  const scoreCorner = document.createElement('div');
  scoreCorner.dataset['testid'] = 'hud-score';
  scoreCorner.style.position = 'fixed';
  scoreCorner.style.top = '8px';
  scoreCorner.style.left = '8px';
  scoreCorner.style.fontSize = '18px';
  root.appendChild(scoreCorner);

  const fullChrome = document.createElement('div');
  fullChrome.dataset['testid'] = 'hud-chrome';

  const clock = document.createElement('div');
  clock.dataset['testid'] = 'hud-clock';
  clock.style.position = 'fixed';
  clock.style.top = '8px';
  clock.style.left = '50%';
  clock.style.transform = 'translateX(-50%)';
  fullChrome.appendChild(clock);

  const pulseArc = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  pulseArc.dataset['testid'] = 'hud-pulse-arc';
  pulseArc.setAttribute('width', '48');
  pulseArc.setAttribute('height', '48');
  pulseArc.setAttribute('viewBox', '0 0 48 48');
  pulseArc.style.position = 'fixed';
  pulseArc.style.bottom = '8px';
  pulseArc.style.right = '8px';
  const arcPath = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  arcPath.setAttribute('cx', '24');
  arcPath.setAttribute('cy', '24');
  arcPath.setAttribute('r', '20');
  arcPath.setAttribute('fill', 'none');
  arcPath.setAttribute('stroke', '#00D4D8');
  arcPath.setAttribute('stroke-width', '4');
  const circumference = 2 * Math.PI * 20;
  arcPath.setAttribute('stroke-dasharray', `${circumference}`);
  pulseArc.appendChild(arcPath);
  fullChrome.appendChild(pulseArc);

  const killFeedEl = document.createElement('ul');
  killFeedEl.dataset['testid'] = 'hud-killfeed';
  killFeedEl.style.position = 'fixed';
  killFeedEl.style.top = '8px';
  killFeedEl.style.right = '8px';
  killFeedEl.style.listStyle = 'none';
  killFeedEl.style.margin = '0';
  killFeedEl.style.padding = '0';
  fullChrome.appendChild(killFeedEl);

  const pingEl = document.createElement('div');
  pingEl.dataset['testid'] = 'hud-ping';
  pingEl.style.position = 'fixed';
  pingEl.style.bottom = '8px';
  pingEl.style.left = '8px';
  fullChrome.appendChild(pingEl);

  const unstableEl = document.createElement('div');
  unstableEl.dataset['testid'] = 'hud-unstable';
  unstableEl.setAttribute('role', 'status');
  unstableEl.setAttribute('aria-live', 'polite');
  unstableEl.textContent = t('networkUnstable');
  unstableEl.style.position = 'fixed';
  unstableEl.style.top = '32px';
  unstableEl.style.left = '50%';
  unstableEl.style.transform = 'translateX(-50%)';
  unstableEl.style.display = 'none';
  fullChrome.appendChild(unstableEl);

  root.appendChild(fullChrome);
  container.appendChild(root);

  const update = (state: HudState): void => {
    scoreCorner.textContent = t('finalAether', { amount: state.aether });
    fullChrome.style.display = state.cleanUi ? 'none' : '';

    clock.textContent = t('matchTime', { time: formatClock(state.matchRemainingMs) });

    const offset = circumference * (1 - state.pulseChargePct / 100);
    arcPath.setAttribute('stroke-dashoffset', `${offset}`);
    arcPath.setAttribute('stroke', state.pulseReady ? '#00D4D8' : '#9460F7');
    pulseArc.setAttribute('aria-label', state.pulseReady ? t('pulseReady') : t('pulseCharging'));

    killFeedEl.replaceChildren();
    for (const entry of state.killFeed.slice(-5)) {
      const li = document.createElement('li');
      li.textContent = t('killedBy', { name: `${entry.killerName} → ${entry.victimName}` });
      killFeedEl.appendChild(li);
    }

    pingEl.textContent = `${Math.round(state.pingMs)}ms`;
    unstableEl.style.display = state.networkUnstable ? '' : 'none';
  };

  return {
    update,
    destroy(): void {
      root.remove();
    },
  };
};
