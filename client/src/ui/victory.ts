// ÆON v5 — victory recap + shareable 1080x1080 PNG card. The card layout is
// exposed as a pure function (cardLayout) so client/tests/ui.spec.ts can
// assert long-name ellipsizing without touching canvas/DOM.

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';

export const descriptors = (): readonly ElementDescriptor[] => [
  { id: 'victory-share', labelKey: 'share', testid: 'victory-share', minSizePx: MIN_TAP_TARGET_PX },
];

const CARD_SIZE_PX = 1080;
const MAX_NAME_CHARS = 22;

export interface VictoryCardData {
  readonly name: string;
  readonly score: number;
  readonly dateLabel: string;
  readonly thirdVictoryGlint: boolean;
}

export interface CardLayoutLine {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly fontPx: number;
}

export interface CardLayout {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly displayName: string;
  readonly lines: readonly CardLayoutLine[];
  readonly gradientColors: readonly [string, string];
}

/** Ellipsizes a name to MAX_NAME_CHARS, preserving a trailing ellipsis
 *  rather than hard-truncating so long names still read as truncated. */
export const ellipsizeName = (name: string): string =>
  name.length > MAX_NAME_CHARS ? `${name.slice(0, MAX_NAME_CHARS - 1)}…` : name;

/** Pure layout for the 1080x1080 victory share card: name/score/date/
 *  wordmark positions plus the palette gradient (VOID -> VIOLET normally,
 *  VOID -> AMBER on a 3rd-consecutive-victory glint). No canvas calls. */
export const cardLayout = (data: VictoryCardData): CardLayout => {
  const displayName = ellipsizeName(data.name);
  const center = CARD_SIZE_PX / 2;
  return {
    widthPx: CARD_SIZE_PX,
    heightPx: CARD_SIZE_PX,
    displayName,
    lines: [
      { text: 'ÆON.IO', x: center, y: 160, fontPx: 48 },
      { text: displayName, x: center, y: 480, fontPx: 64 },
      { text: String(data.score), x: center, y: 580, fontPx: 96 },
      { text: data.dateLabel, x: center, y: 940, fontPx: 28 },
    ],
    gradientColors: data.thirdVictoryGlint ? ['#0A0B14', '#FF8830'] : ['#0A0B14', '#9460F7'],
  };
};

/** Renders the pure layout to an actual 1080x1080 canvas and resolves a PNG
 *  Blob. Kept separate from cardLayout so tests exercise the pure part. */
export const renderCardPng = async (data: VictoryCardData): Promise<Blob | null> => {
  const layout = cardLayout(data);
  const canvas = document.createElement('canvas');
  canvas.width = layout.widthPx;
  canvas.height = layout.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  const gradient = ctx.createLinearGradient(0, 0, 0, layout.heightPx);
  gradient.addColorStop(0, layout.gradientColors[0]);
  gradient.addColorStop(1, layout.gradientColors[1]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, layout.widthPx, layout.heightPx);

  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  for (const line of layout.lines) {
    ctx.font = `${line.fontPx}px sans-serif`;
    ctx.fillText(line.text, line.x, line.y);
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
};

export interface VictoryDeps {
  readonly t: Translate;
  readonly card: VictoryCardData;
  readonly perfectRound: boolean;
  readonly onShare: () => void;
}

export interface VictoryHandle {
  destroy(): void;
}

export const mount = (container: HTMLElement, deps: VictoryDeps): VictoryHandle => {
  const { t } = deps;
  const root = document.createElement('div');
  root.dataset['testid'] = 'victory';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.gap = '12px';
  root.style.padding = '24px';

  const title = document.createElement('h2');
  title.textContent = t('victoryTitle');
  root.appendChild(title);

  if (deps.perfectRound) {
    const perfect = document.createElement('p');
    perfect.dataset['testid'] = 'victory-perfect-round';
    perfect.textContent = t('perfectRound');
    root.appendChild(perfect);
  }

  const shareButton = document.createElement('button');
  shareButton.type = 'button';
  shareButton.textContent = t('share');
  shareButton.dataset['testid'] = 'victory-share';
  shareButton.style.minWidth = `${MIN_TAP_TARGET_PX}px`;
  shareButton.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  shareButton.addEventListener('click', deps.onShare);
  root.appendChild(shareButton);

  container.appendChild(root);

  return {
    destroy(): void {
      root.remove();
    },
  };
};
