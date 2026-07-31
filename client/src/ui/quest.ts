// ÆON v5 — daily quest tracker: 3 fixed quests (survive to tier in N
// matches, land N PULSE hits on tier3+, win a match), resetting at local
// midnight display of the next UTC-midnight deadline (GLOBAL TIME
// HANDLING: UTC is the only internal clock; local time is presentation
// only). Hidden entirely under clean-UI per e2e/clean-ui.spec.ts.

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';
import { nextUtcMidnightMs } from '../i18n/datetime.js';
import { QUEST_SURVIVE_T4_MATCHES, QUEST_PULSE_HITS_T3 } from '../../../shared/src/constants.js';
import type { Locale } from '../i18n/keys.js';
import { formatRelative } from '../i18n/datetime.js';

export const descriptors = (): readonly ElementDescriptor[] => [
  {
    id: 'quest-tracker',
    labelKey: 'dailyQuests',
    testid: 'quest-tracker',
    minSizePx: MIN_TAP_TARGET_PX,
  },
];

export interface QuestProgress {
  readonly surviveT4Progress: number;
  readonly pulseHitsProgress: number;
  readonly winProgress: number;
}

export interface QuestDeps {
  readonly t: Translate;
  readonly locale: Locale;
  readonly progress: QuestProgress;
  readonly cleanUi: boolean;
  readonly nowMs: number;
}

export interface QuestHandle {
  update(progress: QuestProgress, cleanUi: boolean): void;
  destroy(): void;
}

export const mount = (container: HTMLElement, deps: QuestDeps): QuestHandle => {
  const { t } = deps;
  const root = document.createElement('div');
  root.dataset['testid'] = 'quest-tracker';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', t('dailyQuests'));
  root.style.position = 'fixed';
  root.style.left = '8px';
  root.style.bottom = '56px';

  const title = document.createElement('h3');
  title.textContent = t('dailyQuests');
  root.appendChild(title);

  const list = document.createElement('ul');
  root.appendChild(list);

  const resetsIn = document.createElement('p');
  resetsIn.dataset['testid'] = 'quest-resets-in';
  root.appendChild(resetsIn);

  container.appendChild(root);

  const render = (progress: QuestProgress, cleanUi: boolean): void => {
    root.style.display = cleanUi ? 'none' : '';
    list.replaceChildren();

    const surviveLi = document.createElement('li');
    surviveLi.textContent = `${t('questSurvive', { tier: 4, count: QUEST_SURVIVE_T4_MATCHES })} (${progress.surviveT4Progress}/${QUEST_SURVIVE_T4_MATCHES})`;
    list.appendChild(surviveLi);

    const pulseLi = document.createElement('li');
    pulseLi.textContent = `${t('questPulse', { count: QUEST_PULSE_HITS_T3, tier: 3 })} (${progress.pulseHitsProgress}/${QUEST_PULSE_HITS_T3})`;
    list.appendChild(pulseLi);

    const winLi = document.createElement('li');
    winLi.textContent = `${t('questWin')} (${progress.winProgress}/1)`;
    list.appendChild(winLi);

    const remainingMs = nextUtcMidnightMs(deps.nowMs);
    resetsIn.textContent = t('resetsIn', { time: formatRelative(deps.locale, remainingMs) });
  };

  render(deps.progress, deps.cleanUi);

  return {
    update: render,
    destroy(): void {
      root.remove();
    },
  };
};
