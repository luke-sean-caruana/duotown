import { describe, expect, it } from 'vitest';
import { RARITY_ORDER } from '../../data/fish';
import { makeCaughtFish } from '../../test/helpers';
import type { CaughtFish, Rarity } from '../../types/game';
import {
  buildMarketOffers,
  gutFishForChum,
  releaseFishForPearls,
  sellAllMarketFish,
  sellMarketFish,
} from '../fishMarket';
import { LOCATION_LIST } from '../locations';

const priceOf = (
  overrides: Partial<CaughtFish> = {},
  hat: Parameters<typeof buildMarketOffers>[2] = null,
  location: Parameters<typeof buildMarketOffers>[1] = 'gilded_wharf',
) => buildMarketOffers([makeCaughtFish('bass', { weightKg: 2, ...overrides })], location, hat, null)[0].sellPrice;

const makeFullHaul = () =>
  buildMarketOffers(
    RARITY_ORDER.map((rarity) => makeCaughtFish('bass', { uid: rarity, rarity, weightKg: 2 })),
    'gilded_wharf',
    null,
    null,
  );

describe('fish market', () => {
  it('prices fish by rarity, edition, and capped weight', () => {
    expect(RARITY_ORDER.map((rarity) => priceOf({ rarity }))).toEqual([2, 4, 7, 12, 22, 40]);
    expect((['foil', 'holo', 'polychrome'] as const).map((edition) => priceOf({ edition }))).toEqual([4, 6, 9]);
    expect(priceOf({ rarity: 'rare', weightKg: 35 })).toBe(10);
    expect(priceOf({ rarity: 'mythic', weightKg: 60_000 })).toBe(80);
  });

  it('applies location demand multipliers to the demanded family plus flat hazard pay', () => {
    const hazardBonus: Partial<Record<string, number>> = { midnight_trench: 1, storm_shoals: 2 };

    for (const loc of LOCATION_LIST) {
      const hazard = hazardBonus[loc.id] ?? 0;
      const otherFamily = loc.marketDemandFamily === 'bog' ? 'reef' : 'bog';
      const [demanded, regular] = buildMarketOffers(
        [
          makeCaughtFish('bass', { uid: 'hot', rarity: 'mythic', weightKg: 2, family: loc.marketDemandFamily }),
          makeCaughtFish('bass', { uid: 'cold', rarity: 'mythic', weightKg: 2, family: otherFamily }),
        ],
        loc.id,
        null,
        null,
      );

      expect(demanded).toMatchObject({
        demandBoosted: true,
        sellPrice: Math.round(40 * loc.marketPriceMult) + hazard,
      });
      expect(regular).toMatchObject({
        demandBoosted: false,
        sellPrice: 40 + hazard,
      });
    }
  });

  it('applies hat sell-price upsides and penalties', () => {
    expect(priceOf({}, 'straw_sunhat')).toBe(4);
    expect(priceOf({}, 'straw_sunhat', 'freshwater_creek')).toBe(6);
    expect(priceOf({ rarity: 'rare' }, 'straw_sunhat')).toBe(5);
    expect(priceOf({ rarity: 'mythic' }, 'straw_sunhat')).toBe(30);

    expect(priceOf({}, 'rusty_cap')).toBe(1);
    expect(priceOf({ rarity: 'uncommon' }, 'rusty_cap')).toBe(4);
  });

  it('sells single fish and remaining hauls without mutating inputs', () => {
    const offers = makeFullHaul();
    const soldOne = sellMarketFish(offers, 'epic');
    expect(soldOne.moneyEarned).toBe(12);
    expect(offers.some((o) => o.sold)).toBe(false);

    const soldRest = sellAllMarketFish(soldOne.nextOffers);
    expect(soldRest).toMatchObject({ moneyEarned: 75, soldCount: 5 });
    expect(soldRest.nextOffers.every((o) => o.sold)).toBe(true);
    expect(sellAllMarketFish(soldRest.nextOffers)).toMatchObject({ moneyEarned: 0, soldCount: 0 });
    expect(sellMarketFish(offers, 'missing')).toEqual({ nextOffers: offers, moneyEarned: 0 });
  });

  it('releases fish for Pearls and guts fish for Chum (scaling with rarity and weight)', () => {
    const offers = makeFullHaul();
    expect(RARITY_ORDER.map((r) => releaseFishForPearls(offers, r).pearlsEarned)).toEqual([0, 1, 1, 2, 4, 6]);
    expect(RARITY_ORDER.map((r) => gutFishForChum(offers, r).chumEarned)).toEqual([1, 1, 1, 2, 2, 2]);

    // Releasing a 0-Pearl Common leaves it available to sell
    const afterCommonRelease = releaseFishForPearls(offers, 'common').nextOffers;
    expect(sellMarketFish(afterCommonRelease, 'common').moneyEarned).toBe(2);

    const chumFor = (weightKg: number, rarity: Rarity = 'common') =>
      gutFishForChum(
        buildMarketOffers([makeCaughtFish('bass', { uid: 'f1', weightKg, rarity })], 'gilded_wharf', null, null),
        'f1',
      ).chumEarned;

    expect(chumFor(49.9)).toBe(1);
    expect(chumFor(50)).toBe(2);
    expect(chumFor(500)).toBe(3);
    expect(chumFor(60_000, 'mythic')).toBe(4);
  });

  it('prevents any fish from being sold, released, or gutted twice', () => {
    const offers = makeFullHaul();
    const spentStates = [
      sellMarketFish(offers, 'epic').nextOffers,
      releaseFishForPearls(offers, 'epic').nextOffers,
      gutFishForChum(offers, 'epic').nextOffers,
    ];

    for (const next of spentStates) {
      expect(sellMarketFish(next, 'epic').moneyEarned).toBe(0);
      expect(releaseFishForPearls(next, 'epic').pearlsEarned).toBe(0);
      expect(gutFishForChum(next, 'epic').chumEarned).toBe(0);
      expect(sellAllMarketFish(next)).toMatchObject({ moneyEarned: 75, soldCount: 5 });
    }
  });
});
