import { BAIT_LIST } from '../data/catalog';
import { FISH_BY_ID, FISH_LIST, RARITY_ORDER } from '../data/fish';
import { LURE_BY_ID, LURE_LIST } from '../data/lures';
import type {
  AquariumAuraSummary,
  Edition,
  FishSpecies,
  GachaPullResult,
  LureDef,
  LureId,
  MetaProfile,
  OwnedLure,
  Rarity,
  RunState,
} from '../types/game';
import { countActiveLures } from './scoring';

export const GACHA_PULL_COST_1 = 3;
export const GACHA_PULL_COST_3 = 8;
export const EPIC_PITY_LIMIT = 5;
export const GOLD_PITY_LIMIT = 12;

const GACHA_RATES: Record<Rarity, number> = {
  common: 45,
  uncommon: 30,
  rare: 16,
  epic: 6.5,
  legendary: 2,
  mythic: 0.5,
};

export const GACHA_RATES_TEXT: { rarity: Rarity; pct: string }[] = RARITY_ORDER.map((rarity) => ({
  rarity,
  pct: `${GACHA_RATES[rarity]}%`,
}));

/** Cash for pulling a specimen that is already at 5 stars. */
const MAX_STAR_DUPE_CASH: Record<Rarity, number> = {
  common: 5,
  uncommon: 6,
  rare: 8,
  epic: 12,
  legendary: 18,
  mythic: 25,
};

/** Most xMult a full Aquarium can give, however many Mythics are displayed. */
export const AQUARIUM_XMULT_CAP = 1.5;

/** Exponent of the weight curve: higher means trophy fish are scarcer. */
const WEIGHT_SKEW = 1.8;

let uidCounter = 0;
/** Unique across reloads and independent of the gameplay rng. */
export function makeUid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}`;
}

export function pickWeighted<T>(items: readonly T[], weightOf: (item: T) => number, rng: () => number): T {
  const total = items.reduce((sum, item) => sum + weightOf(item), 0);
  let roll = rng() * total;
  for (const item of items) {
    roll -= weightOf(item);
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

/** Base 8% chance of a special edition, plus any bonus. */
export function rollEdition(rng: () => number, bonusChance = 0): Edition {
  if (rng() >= 0.08 + bonusChance) return 'standard';
  const roll = rng();
  if (roll < 0.55) return 'foil';
  return roll < 0.85 ? 'holo' : 'polychrome';
}

export const editionBonusChance = (lures: OwnedLure[]): number =>
  0.15 * countActiveLures(lures, 'lucky_clover');

export const EDITION_PRICE: Record<Edition, number> = { standard: 0, foil: 2, holo: 3, polychrome: 5 };

export const lureSellValue = (id: LureId, edition: Edition): number =>
  LURE_BY_ID[id].sellValue + Math.floor(EDITION_PRICE[edition] / 2);

export function createOwnedLure(id: LureId, edition: Edition = 'standard'): OwnedLure {
  // xMult scalers store their current factor, bait_hoarder stores bonus Mult, and
  // Snap Insurance (or a Jig copying it) stores its remaining charge.
  return { instanceId: makeUid('lure'), id, edition, scalingValue: id === 'bait_hoarder' ? 0 : 1 };
}

/** Catches needed for 2, 3, 4 and 5 stars. Scarce fish climb faster. */
const STAR_THRESHOLDS = [3, 6, 10, 15];
const SCARCE_STAR_THRESHOLDS = [2, 4, 6, 8];

export function computeStarRank(caughtCount: number, rarity?: Rarity): number {
  const scarce = rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic';
  const thresholds = scarce ? SCARCE_STAR_THRESHOLDS : STAR_THRESHOLDS;
  return 1 + thresholds.filter((needed) => caughtCount >= needed).length;
}

/** Rolls a natural weight. Light fish are common and trophies are rare. */
export function rollWeightKg(species: FishSpecies, rng: () => number): number {
  const { baseWeightMinKg: min, baseWeightMaxKg: max } = species;
  return min + (max - min) * rng() ** WEIGHT_SKEW;
}

/** Exact inverse of `rollWeightKg`, so "beat X% of anglers" is true. */
export function computeWeightPercentile(species: FishSpecies, weightKg: number): number {
  const { baseWeightMinKg: min, baseWeightMaxKg: max } = species;
  const ratio = Math.min(1, Math.max(0, (weightKg - min) / (max - min)));
  const pct = Math.round(ratio ** (1 / WEIGHT_SKEW) * 1000) / 10;
  return Math.min(99.9, Math.max(1, pct));
}

export function computeAquariumAuras(meta: MetaProfile): AquariumAuraSummary {
  const auras: AquariumAuraSummary = {
    scoreFlat: 0,
    multFlat: 0,
    multX: 1,
    familyScore: {},
    familyMult: {},
    rarityLuck: 0,
    sweetZoneBonus: 0,
    cashPerCatch: 0,
    pearlBonus: 0,
    weightBonus: 0,
    activeLabels: [],
  };

  for (const id of meta.aquariumSlots.slice(0, 6)) {
    if (!id) continue;
    const { kind, value, family, label } = FISH_BY_ID[id].aquariumBuff;
    const starRank = meta.collection[id]?.starRank ?? 1;
    const scale = 1 + (starRank - 1) * 0.25;
    const scaled = value * scale;

    switch (kind) {
      case 'score_flat': auras.scoreFlat += scaled; break;
      case 'mult_flat': auras.multFlat += scaled; break;
      case 'mult_x': auras.multX *= 1 + (value - 1) * scale; break;
      case 'family_score':
        if (family) auras.familyScore[family] = (auras.familyScore[family] ?? 0) + scaled;
        break;
      case 'family_mult':
        if (family) auras.familyMult[family] = (auras.familyMult[family] ?? 0) + scaled;
        break;
      case 'rarity_luck': auras.rarityLuck += scaled; break;
      case 'sweet_zone': auras.sweetZoneBonus += scaled; break;
      case 'cash_per_catch': auras.cashPerCatch += scaled; break;
      case 'pearl_bonus': auras.pearlBonus += scaled; break;
      case 'weight_bonus': auras.weightBonus += scaled; break;
    }
    auras.activeLabels.push({
      speciesId: id,
      label: starRank > 1 ? `${label} (${starRank}★: +${Math.round((scale - 1) * 100)}%)` : label,
    });
  }
  auras.multX = Math.min(AQUARIUM_XMULT_CAP, auras.multX);
  return auras;
}

function rollPullRarity(rng: () => number, floor: Rarity): Rarity {
  const pool = RARITY_ORDER.slice(RARITY_ORDER.indexOf(floor));
  return pickWeighted(pool, (r) => GACHA_RATES[r], rng);
}

export function pullGacha(
  meta: MetaProfile,
  run: RunState,
  count: 1 | 3,
  rng: () => number = Math.random,
): { results: GachaPullResult[]; nextMeta: MetaProfile; nextRun: RunState } | null {
  const cost = count === 3 ? GACHA_PULL_COST_3 : GACHA_PULL_COST_1;
  if (run.pearls < cost) return null;

  const nextRun: RunState = {
    ...run,
    pearls: run.pearls - cost,
    lures: [...run.lures],
    baits: [...run.baits],
    pendingTags: [...run.pendingTags],
    shop: run.shop && { ...run.shop },
  };
  const nextMeta: MetaProfile = { ...meta, collection: { ...meta.collection } };
  const results: GachaPullResult[] = [];

  const earn = (amount: number): void => {
    nextRun.money += amount;
    nextRun.totalMoneyEarned += amount;
  };

  const awardLure = (def: LureDef): GachaPullResult => {
    let edition = rollEdition(rng, editionBonusChance(nextRun.lures));
    if (nextRun.shop?.nextCapsuleEdition) {
      edition = nextRun.shop.nextCapsuleEdition;
      nextRun.shop.nextCapsuleEdition = null;
    }
    const result = { kind: 'lure', rarity: def.rarity, itemId: def.id, edition, title: def.name } as const;
    if (nextRun.lures.length < nextRun.lureSlots) {
      const isNew = !nextRun.lures.some((l) => l.id === def.id);
      nextRun.lures.push(createOwnedLure(def.id, edition));
      return { ...result, isNew, subtitle: def.shortDesc };
    }
    const value = lureSellValue(def.id, edition);
    earn(value);
    return { ...result, isNew: false, subtitle: `Lure slots full. Sold for $${value}` };
  };

  const awardSpecimen = (species: FishSpecies): GachaPullResult => {
    const existing = nextMeta.collection[species.id];
    const caughtCount = (existing?.caughtCount ?? 0) + 1;
    const oldRank = existing?.starRank ?? 0;
    const starRank = Math.max(oldRank, computeStarRank(caughtCount, species.rarity));
    nextMeta.collection[species.id] = existing
      ? { ...existing, caughtCount, starRank }
      : {
          speciesId: species.id,
          caughtCount,
          starRank,
          // A capsule fish is a minimum-weight juvenile, so a real catch still sets a record.
          bestWeightKg: species.baseWeightMinKg,
          bestScore: 0,
          firstCaughtAt: Date.now(),
        };

    let subtitle = 'New species! Ready for your Aquarium';
    if (oldRank === 5) {
      const cash = MAX_STAR_DUPE_CASH[species.rarity];
      earn(cash);
      subtitle = `Already at 5 stars. +$${cash}`;
    } else if (existing) {
      subtitle = starRank > oldRank ? `Star Rank up! Now ${starRank}★` : `Duplicate ${caughtCount}, on the way to ${starRank + 1}★`;
    }
    return {
      kind: 'specimen', rarity: species.rarity, itemId: species.id,
      isNew: !existing, title: species.name, subtitle,
      // Only a real rank up, never a new species or an unchanged duplicate.
      ...(oldRank > 0 && starRank > oldRank ? { newStarRank: starRank } : {}),
    };
  };

  const awardOne = (rarity: Rarity): GachaPullResult => {
    const ownedIds = new Set(nextRun.lures.map((l) => l.id));
    const allLures = LURE_LIST.filter((l) => l.rarity === rarity);
    const freshLures = allLures.filter((l) => !ownedIds.has(l.id));
    const lures = freshLures.length > 0 ? freshLures : allLures;
    const baits = BAIT_LIST.filter((b) => b.rarity === rarity);
    const species = FISH_LIST.filter((f) => f.rarity === rarity);
    const pickFrom = <T,>(pool: T[]): T => pickWeighted(pool, () => 1, rng);

    const kind = pickWeighted(
      [
        { kind: 'lure', weight: lures.length ? 45 : 0 },
        { kind: 'bait', weight: baits.length ? 20 : 0 },
        { kind: 'specimen', weight: 35 },
      ] as const,
      (k) => k.weight,
      rng,
    ).kind;

    if (kind === 'lure') return awardLure(pickFrom(lures));
    if (kind === 'specimen') return awardSpecimen(pickFrom(species));

    const bait = pickFrom(baits);
    const result = { kind: 'bait', rarity, itemId: bait.id, title: bait.name } as const;
    if (nextRun.baits.length < nextRun.baitSlots) {
      nextRun.baits.push(bait.id);
      return { ...result, subtitle: bait.shortDesc };
    }
    const value = Math.ceil(bait.price / 2);
    earn(value);
    return { ...result, subtitle: `Bait slots full. Sold for $${value}` };
  };

  for (let i = 0; i < count; i++) {
    nextMeta.epicPity += 1;
    nextMeta.goldPity += 1;

    let floor: Rarity = 'common';
    const hasRarePlus = results.some((r) => RARITY_ORDER.indexOf(r.rarity) >= RARITY_ORDER.indexOf('rare'));
    if (count === 3 && i === 2 && !hasRarePlus) floor = 'rare';
    if (nextMeta.epicPity >= EPIC_PITY_LIMIT) floor = 'epic';
    // A pull that pity already guarantees keeps the tag for the next one.
    const goldPityDue = nextMeta.goldPity >= GOLD_PITY_LIMIT;
    const tagIndex = nextRun.pendingTags.indexOf('mythic_capsule');
    const hasMythicTag = !goldPityDue && tagIndex >= 0;
    if (goldPityDue || hasMythicTag) floor = 'legendary';
    if (hasMythicTag) nextRun.pendingTags.splice(tagIndex, 1);

    const rarity = rollPullRarity(rng, floor);
    if (RARITY_ORDER.indexOf(rarity) >= RARITY_ORDER.indexOf('epic')) nextMeta.epicPity = 0;
    // The tag's Legendary is a bonus, so it does not cost the player their pity.
    if (!hasMythicTag && RARITY_ORDER.indexOf(rarity) >= RARITY_ORDER.indexOf('legendary')) nextMeta.goldPity = 0;
    results.push(awardOne(rarity));
  }

  return { results, nextMeta, nextRun };
}
