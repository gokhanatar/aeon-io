// ÆON v5 — cosmetics shop: 3 sections (free/earned/premium) sourced from
// GET /api/shop, equip persisted to 'aeon.equipped', earned buys via
// POST /api/shop/buy, premium buys via the Stripe stub then
// POST /api/shop/premium-grant. Premium section is hidden entirely for a
// confirmed under-age session (age-gate.spec.ts).

import type { ElementDescriptor, Translate } from './screen.js';
import { MIN_TAP_TARGET_PX } from './screen.js';
import { setEquippedCosmetic, getEquippedCosmetic } from '../persistence/local.js';
import { isUnderAgeUser } from '../compliance/age-gate.js';
import { checkoutCosmetic } from '../payment/stripe-stub.js';
import { formatCurrency } from '../i18n/number.js';
import type { Locale } from '../i18n/keys.js';

export const descriptors = (): readonly ElementDescriptor[] => [
  { id: 'shop-root', labelKey: 'shop', testid: 'shop', minSizePx: MIN_TAP_TARGET_PX },
];

export interface ShopCatalogItem {
  readonly id: number;
  readonly name: string;
  readonly tier: 'free' | 'earned' | 'premium';
  readonly unlockCondition: string | null;
  readonly echoCost: number | null;
  readonly priceUsdCents: number | null;
}

export interface ShopApiResponse {
  readonly catalog: readonly ShopCatalogItem[];
  readonly owned: readonly number[];
  readonly balance: number;
}

export interface ShopDeps {
  readonly t: Translate;
  readonly locale: Locale;
  readonly region: string;
  readonly guestToken: string;
  readonly onError: (message: string) => void;
}

export interface ShopHandle {
  destroy(): void;
}

const authHeaders = (guestToken: string): HeadersInit => ({ 'x-aeon-token': guestToken });

const fetchShop = async (guestToken: string): Promise<ShopApiResponse | null> => {
  try {
    const res = await fetch('/api/shop', { headers: authHeaders(guestToken) });
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as ShopApiResponse;
  } catch {
    return null;
  }
};

const buyEarned = async (guestToken: string, id: number): Promise<boolean> => {
  try {
    const res = await fetch(`/api/shop/buy?id=${id}`, {
      method: 'POST',
      headers: authHeaders(guestToken),
    });
    return res.ok;
  } catch {
    return false;
  }
};

const grantPremium = async (guestToken: string, id: number): Promise<boolean> => {
  try {
    const res = await fetch(`/api/shop/premium-grant?id=${id}`, {
      method: 'POST',
      headers: authHeaders(guestToken),
    });
    return res.ok;
  } catch {
    return false;
  }
};

const minTapButton = (label: string, testid: string, onClick: () => void): HTMLButtonElement => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.dataset['testid'] = testid;
  button.style.minWidth = `${MIN_TAP_TARGET_PX}px`;
  button.style.minHeight = `${MIN_TAP_TARGET_PX}px`;
  button.addEventListener('click', onClick);
  return button;
};

export const mount = (container: HTMLElement, deps: ShopDeps): ShopHandle => {
  const { t } = deps;
  const root = document.createElement('div');
  root.dataset['testid'] = 'shop';
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.gap = '16px';
  root.style.padding = '24px';

  const notice = document.createElement('p');
  notice.dataset['testid'] = 'shop-premium-notice';
  notice.textContent = t('premiumNotice');
  root.appendChild(notice);

  const freeSection = document.createElement('section');
  freeSection.dataset['testid'] = 'shop-free-section';
  const freeTitle = document.createElement('h3');
  freeTitle.textContent = t('shop');
  freeSection.appendChild(freeTitle);
  const freeList = document.createElement('ul');
  freeSection.appendChild(freeList);
  root.appendChild(freeSection);

  const earnedSection = document.createElement('section');
  earnedSection.dataset['testid'] = 'shop-earned-section';
  const earnedList = document.createElement('ul');
  earnedSection.appendChild(earnedList);
  root.appendChild(earnedSection);

  const underAge = isUnderAgeUser();
  const premiumSection = document.createElement('section');
  premiumSection.dataset['testid'] = 'shop-premium-section';
  const premiumList = document.createElement('ul');
  premiumSection.appendChild(premiumList);
  if (underAge) {
    // Kept in the DOM tree (hidden, not absent) so Playwright's
    // toBeHidden() assertion resolves the element and confirms it's
    // actually hidden, rather than failing to find it at all.
    premiumSection.style.display = 'none';
    premiumSection.setAttribute('aria-hidden', 'true');
  }
  root.appendChild(premiumSection);

  const doNotSellLink = document.createElement('a');
  doNotSellLink.href = '/privacy#do-not-sell';
  doNotSellLink.textContent = t('doNotSell');
  doNotSellLink.dataset['testid'] = 'shop-do-not-sell';
  root.appendChild(doNotSellLink);

  const privacyLink = document.createElement('a');
  privacyLink.href = '/privacy';
  privacyLink.textContent = t('privacyPolicy');
  privacyLink.dataset['testid'] = 'shop-privacy-link';
  root.appendChild(privacyLink);

  container.appendChild(root);

  const buildRow = (
    item: ShopCatalogItem,
    owned: readonly number[],
    equipped: number | null,
  ): HTMLLIElement => {
    const li = document.createElement('li');
    li.style.display = 'flex';
    li.style.gap = '8px';
    li.style.alignItems = 'center';

    const label = document.createElement('span');
    label.textContent = item.name;
    li.appendChild(label);

    const isOwned = item.tier === 'free' || owned.includes(item.id);

    if (isOwned) {
      const ownedLabel = document.createElement('span');
      ownedLabel.textContent = t('owned');
      li.appendChild(ownedLabel);

      const equipButton = minTapButton(
        equipped === item.id ? t('equipped') : t('equip'),
        `shop-equip-${item.id}`,
        () => {
          setEquippedCosmetic(item.id);
          equipButton.textContent = t('equipped');
        },
      );
      if (equipped === item.id) {
        equipButton.disabled = true;
      }
      li.appendChild(equipButton);
    } else if (item.tier === 'earned' && item.echoCost !== null) {
      const buyButton = minTapButton(
        t('buyFor', { price: item.echoCost }),
        `shop-buy-${item.id}`,
        () => {
          void buyEarned(deps.guestToken, item.id).then((ok) => {
            if (ok) {
              buyButton.textContent = t('owned');
              buyButton.disabled = true;
            } else {
              deps.onError(t('errorPurchaseFailed'));
            }
          });
        },
      );
      li.appendChild(buyButton);
    } else if (item.tier === 'premium' && item.priceUsdCents !== null) {
      const priceLabel = formatCurrency(deps.locale, item.priceUsdCents);
      const buyButton = minTapButton(
        t('buyFor', { price: priceLabel }),
        `shop-buy-${item.id}`,
        () => {
          void checkoutCosmetic(item.id, item.priceUsdCents as number, deps.region).then(
            (result) => {
              if (!result.ok) {
                deps.onError(t('errorPurchaseFailed'));
                return;
              }
              void grantPremium(deps.guestToken, item.id).then((granted) => {
                if (granted) {
                  buyButton.textContent = t('owned');
                  buyButton.disabled = true;
                } else {
                  deps.onError(t('errorPurchaseFailed'));
                }
              });
            },
          );
        },
      );
      li.appendChild(buyButton);
    } else if (item.unlockCondition !== null) {
      const hint = document.createElement('span');
      hint.textContent = t('unlockHint', { hint: item.unlockCondition });
      li.appendChild(hint);
    }

    return li;
  };

  void fetchShop(deps.guestToken).then((data) => {
    if (data === null) {
      deps.onError(t('errorNetwork'));
      return;
    }
    const equipped = getEquippedCosmetic();
    for (const item of data.catalog) {
      const row = buildRow(item, data.owned, equipped);
      if (item.tier === 'free') {
        freeList.appendChild(row);
      } else if (item.tier === 'earned') {
        earnedList.appendChild(row);
      } else {
        premiumList.appendChild(row);
      }
    }
  });

  return {
    destroy(): void {
      root.remove();
    },
  };
};
