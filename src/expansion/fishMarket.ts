// Fish Market: each catch can be sold for cash, released for Pearls, or gutted for Chum.

import type { CaughtFish, Edition, Rarity } from '../types/game';
import { evaluateHatAndRodEffects } from './bossUnlocks';
import { LOCATION_BY_ID } from './locations';
import type { HatId, LocationId, MarketFishOffer, RelicRodId } from './types';

const RARITY_PRICE: Record<Rarity, number> = {
  common: 2,
  uncommon: 4,
  rare: 7,
  epic: 12,
  legendary: 22,
  mythic: 40,
};

const EDITION_BONUS: Record<Edition, number> = { standard: 0, foil: 2, holo: 4, polychrome: 7 };

const PEARL_VALUE: Record<Rarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 1,
  epic: 2,
  legendary: 4,
  mythic: 6,
};

const CHUM_VALUE: Record<Rarity, number> = {
  common: 1,
  uncommon: 1,
  rare: 1,
  epic: 2,
  legendary: 2,
  mythic: 2,
};

/** Flat hazard pay per fish sold from the dangerous waters. */
const HAZARD_BONUS: Partial<Record<LocationId, number>> = { midnight_trench: 1, storm_shoals: 2 };

const KG_PER_BONUS_DOLLAR = 10;

/** +$1 per 10 kg, capped at the rarity price because giants weigh tens of tonnes. */
function weightBonus(rarity: Rarity, weightKg: number): number {
  return Math.min(RARITY_PRICE[rarity], Math.floor(weightKg / KG_PER_BONUS_DOLLAR));
}

/** Extra Chum for gutting a big fish. */
function weightChum(weightKg: number): number {
  if (weightKg >= 500) return 2;
  return weightKg >= 50 ? 1 : 0;
}

export function buildMarketOffers(
  livewell: CaughtFish[],
  locationId: LocationId,
  equippedHatId: HatId | null,
  relicRodId: RelicRodId | null,
): MarketFishOffer[] {
  const { marketDemandFamily, marketPriceMult } = LOCATION_BY_ID[locationId];
  const hazardBonus = HAZARD_BONUS[locationId] ?? 0;

  return livewell.map((fish) => {
    const demandBoosted = fish.family === marketDemandFamily;
    const { sellValueMult } = evaluateHatAndRodEffects({
      hatId: equippedHatId,
      relicRodId,
      family: fish.family,
      rarity: fish.rarity,
      weightKg: fish.weightKg,
      edition: fish.edition,
      castIndexInBlind: 0,
      totalCastsThisBlind: 0,
      money: 0,
      sweetStreak: 0,
    });
    const price =
      (RARITY_PRICE[fish.rarity] +
        weightBonus(fish.rarity, fish.weightKg) +
        EDITION_BONUS[fish.edition]) *
      (demandBoosted ? marketPriceMult : 1) *
      sellValueMult;
    // Round penalties down, or 15% off a $2 Common would round back up to $2.
    // The epsilon stops float error from costing an extra dollar.
    const rounded = sellValueMult < 1 ? Math.floor(price + 1e-9) : Math.round(price);

    return {
      caughtUid: fish.uid,
      speciesId: fish.speciesId,
      name: fish.name,
      rarity: fish.rarity,
      edition: fish.edition,
      weightKg: fish.weightKg,
      sellPrice: Math.max(1, rounded) + hazardBonus,
      demandBoosted,
      pearlValue: PEARL_VALUE[fish.rarity],
      sold: false,
      keptForTank: false,
      guttedForBait: false,
    };
  });
}

/** A fish can be used once. `keptForTank` also marks fish that were released for Pearls. */
const isAvailable = (o: MarketFishOffer) => !o.sold && !o.keptForTank && !o.guttedForBait;

const findAvailable = (offers: MarketFishOffer[], uid: string) =>
  offers.find((o) => o.caughtUid === uid && isAvailable(o));

const replaceOffer = (
  offers: MarketFishOffer[],
  target: MarketFishOffer,
  patch: Partial<MarketFishOffer>,
) => offers.map((o) => (o === target ? { ...o, ...patch } : o));

export function sellMarketFish(
  offers: MarketFishOffer[],
  uid: string,
): { nextOffers: MarketFishOffer[]; moneyEarned: number } {
  const offer = findAvailable(offers, uid);
  if (!offer) return { nextOffers: offers, moneyEarned: 0 };
  return {
    nextOffers: replaceOffer(offers, offer, { sold: true }),
    moneyEarned: offer.sellPrice,
  };
}

export function sellAllMarketFish(offers: MarketFishOffer[]): {
  nextOffers: MarketFishOffer[];
  moneyEarned: number;
  soldCount: number;
} {
  const available = offers.filter(isAvailable);
  return {
    nextOffers: offers.map((o) => (isAvailable(o) ? { ...o, sold: true } : o)),
    moneyEarned: available.reduce((sum, o) => sum + o.sellPrice, 0),
    soldCount: available.length,
  };
}

/** Commons are worth 0 Pearls, so releasing one does nothing rather than wasting it. */
export function releaseFishForPearls(
  offers: MarketFishOffer[],
  uid: string,
): { nextOffers: MarketFishOffer[]; pearlsEarned: number } {
  const offer = findAvailable(offers, uid);
  if (!offer || offer.pearlValue <= 0) return { nextOffers: offers, pearlsEarned: 0 };
  return {
    nextOffers: replaceOffer(offers, offer, { keptForTank: true }),
    pearlsEarned: offer.pearlValue,
  };
}

export function gutFishForChum(
  offers: MarketFishOffer[],
  uid: string,
): { nextOffers: MarketFishOffer[]; chumEarned: number } {
  const offer = findAvailable(offers, uid);
  if (!offer) return { nextOffers: offers, chumEarned: 0 };
  return {
    nextOffers: replaceOffer(offers, offer, { guttedForBait: true }),
    chumEarned: CHUM_VALUE[offer.rarity] + weightChum(offer.weightKg),
  };
}
