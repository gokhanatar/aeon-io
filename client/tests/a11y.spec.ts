import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en.js';
import type { I18nKey } from '../src/i18n/keys.js';
import * as hud from '../src/ui/hud.js';
import * as menu from '../src/ui/menu.js';
import * as death from '../src/ui/death.js';
import * as victory from '../src/ui/victory.js';
import * as shop from '../src/ui/shop.js';
import * as settings from '../src/ui/settings.js';
import * as leaderboard from '../src/ui/leaderboard.js';
import * as emote from '../src/ui/emote.js';
import * as spectatorUi from '../src/ui/spectator.js';
import type { ElementDescriptor } from '../src/ui/screen.js';

const MIN_SIZE_PX = 44;

const SCREEN_MODULES: Record<string, { descriptors: () => readonly ElementDescriptor[] }> = {
  hud,
  menu,
  death,
  victory,
  shop,
  settings,
  leaderboard,
  emote,
  spectator: spectatorUi,
};

const i18nKeys: ReadonlySet<string> = new Set(Object.keys(en));

describe('UI descriptors (DOM-free)', () => {
  for (const [name, mod] of Object.entries(SCREEN_MODULES)) {
    describe(`${name} descriptors`, () => {
      const descriptors = mod.descriptors();

      it('is a non-empty array', () => {
        expect(Array.isArray(descriptors)).toBe(true);
        expect(descriptors.length).toBeGreaterThan(0);
      });

      it('every labelKey exists in I18nStrings (en.ts)', () => {
        for (const d of descriptors) {
          expect(i18nKeys.has(d.labelKey as I18nKey)).toBe(true);
        }
      });

      it('every minSizePx is >= 44', () => {
        for (const d of descriptors) {
          expect(d.minSizePx).toBeGreaterThanOrEqual(MIN_SIZE_PX);
        }
      });

      it('every id is non-empty and unique within this screen', () => {
        const ids = descriptors.map((d) => d.id);
        expect(ids.every((id) => id.length > 0)).toBe(true);
        expect(new Set(ids).size).toBe(ids.length);
      });
    });
  }

  it('testids are unique within each individual screen module', () => {
    for (const [, mod] of Object.entries(SCREEN_MODULES)) {
      const descriptors = mod.descriptors();
      const testids = descriptors.map((d) => d.testid);
      expect(new Set(testids).size).toBe(testids.length);
    }
  });

  it('emote wheel exposes exactly 12 slot descriptors', () => {
    expect(emote.descriptors().length).toBe(12);
  });
});
