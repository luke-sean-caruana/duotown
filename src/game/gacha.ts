import { FISH_BY_ID, FISH_LIST, RARITY_ORDER } from '../data/fish';
import { LURE_BY_ID } from '../data/lures';
import type {
  AquariumAuraSummary,
  CharmDef,
  CharmId,
  Edition,
  FishSpecies,
  GachaPullResult,
  LureId,
  MetaCharmBonuses,
  MetaProfile,
  OwnedLure,
  Rarity,
} from '../types/game';
import { countActiveLures } from './scoring';

export const GACHA_PULL_COST_1 = 3;
export const GACHA_PULL_COST_3 = 8;
export const EPIC_PITY_LIMIT = 5;
export const GOLD_PITY_LIMIT = 12;
export const CHARM_MAX_RANK = 3;

export const CHARM_LIST: CharmDef[] = [
  {
    id: 'dock_ledger',
    name: 'Dock Ledger',
    rarity: 'common',
    spriteId: 'ui_coin',
    maxRank: CHARM_MAX_RANK,
    shortDesc: '+$1 starting cash per rank',
    activeDesc: (rank) => `+$${rank} starting cash`,
  },
  {
    id: 'brass_swivel',
    name: 'Brass Swivel',
    rarity: 'uncommon',
    spriteId: 'power_reel',
    maxRank: CHARM_MAX_RANK,
    shortDesc: '+1% reel power per rank',
    activeDesc: (rank) => `+${rank}% reel power`,
  },
  {
    id: 'lucky_charm',
    name: 'Lucky Charm',
    rarity: 'rare',
    spriteId: 'lucky_clover',
    maxRank: CHARM_MAX_RANK,
    shortDesc: '+5% Rare+ luck per rank',
    activeDesc: (rank) => `+${rank * 5}% Rare+ luck`,
  },
  {
    id: 'prism_polish',
    name: 'Prism Polish',
    rarity: 'epic',
    spriteId: 'prism_scale',
    maxRank: CHARM_MAX_RANK,
    shortDesc: '+3% edition chance per rank',
    activeDesc: (rank) => `+${rank * 3}% edition chance`,
  },
  {
    id: 'anglers_bankroll',
    name: "Angler's Bankroll",
    rarity: 'legendary',
    spriteId: 'golden_hook',
    maxRank: CHARM_MAX_RANK,
    shortDesc: '+$1 interest cap per rank',
    activeDesc: (rank) => `+$${rank} interest cap`,
  },
  {
    id: 'astral_compass',
    name: 'Astral Compass',
    rarity: 'mythic',
    spriteId: 'ui_star',
    maxRank: CHARM_MAX_RANK,
    shortDesc: '+0.05× catch Mult per rank',
    activeDesc: (rank) => `×${(1 + rank * 0.05).toFixed(2)} catch Mult`,
  },
];

export const CHARM_BY_ID = Object.fromEntries(CHARM_LIST.map((c) => [c.id, c])) as Record<
  CharmId,
  CharmDef
>;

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

/** Pearl rebate for pulling a specimen that is already at 5 stars. */
const MAX_STAR_DUPE_PEARLS: Record<Rarity, number> = {
  common: 1,
  uncommon: 1,
  rare: 2,
  epic: 2,
  legendary: 3,
  mythic: 3,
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

function clampCharmRank(rank: number | undefined): number {
  if (typeof rank !== 'number' || !Number.isFinite(rank)) return 0;
  return Math.min(CHARM_MAX_RANK, Math.max(0, Math.floor(rank)));
}

export function computeMetaCharmBonuses(meta: MetaProfile): MetaCharmBonuses {
  const charms = meta.charms ?? {};
  const ledger = clampCharmRank(charms.dock_ledger);
  const swivel = clampCharmRank(charms.brass_swivel);
  const lucky = clampCharmRank(charms.lucky_charm);
  const prism = clampCharmRank(charms.prism_polish);
  const bankroll = clampCharmRank(charms.anglers_bankroll);
  const compass = clampCharmRank(charms.astral_compass);
  return {
    startingMoney: ledger,
    sweetZoneBonus: swivel * 0.01,
    rarityLuck: lucky * 0.05,
    editionChance: prism * 0.03,
    interestCapBonus: bankroll,
    multX: Math.round((1 + compass * 0.05) * 100) / 100,
  };
}

export const editionBonusChance = (lures: OwnedLure[], meta?: MetaProfile): number =>
  0.15 * countActiveLures(lures, 'lucky_clover') + (meta ? computeMetaCharmBonuses(meta).editionChance : 0);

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

export function pullMetaGacha(
  meta: MetaProfile,
  count: 1 | 3,
  rng: () => number = Math.random,
): { results: GachaPullResult[]; nextMeta: MetaProfile } | null {
  const cost = count === 3 ? GACHA_PULL_COST_3 : GACHA_PULL_COST_1;
  if (meta.pearls < cost) return null;

  const nextMeta: MetaProfile = {
    ...meta,
    pearls: meta.pearls - cost,
    collection: { ...meta.collection },
    charms: { ...(meta.charms ?? {}) },
  };
  const results: GachaPullResult[] = [];

  const awardCharm = (charm: CharmDef): GachaPullResult => {
    const oldRank = clampCharmRank(nextMeta.charms[charm.id]);
    const nextRank = Math.min(charm.maxRank, oldRank + 1);
    nextMeta.charms[charm.id] = nextRank;
    return {
      kind: 'charm',
      rarity: charm.rarity,
      itemId: charm.id,
      spriteId: charm.spriteId,
      isNew: oldRank === 0,
      ...(oldRank > 0 ? { newCharmRank: nextRank } : {}),
      title: charm.name,
      subtitle:
        oldRank === 0
          ? charm.activeDesc(1)
          : `Rank ${nextRank}/${charm.maxRank}, ${charm.activeDesc(nextRank)}`,
    };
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
          // A gacha fish is a minimum-weight juvenile, so a real catch still sets a record.
          bestWeightKg: species.baseWeightMinKg,
          bestScore: 0,
          firstCaughtAt: Date.now(),
        };

    let subtitle = 'New species. Ready for your Aquarium';
    let pearlRebate: number | undefined;
    if (oldRank === 5) {
      pearlRebate = MAX_STAR_DUPE_PEARLS[species.rarity];
      nextMeta.pearls += pearlRebate;
      subtitle = `Already at 5 stars. +${pearlRebate} ${pearlRebate === 1 ? 'Pearl' : 'Pearls'}`;
    } else if (existing) {
      subtitle =
        starRank > oldRank
          ? `Star Rank up to ${starRank}`
          : `Duplicate ${caughtCount}, toward star ${starRank + 1}`;
    }
    return {
      kind: 'specimen',
      rarity: species.rarity,
      itemId: species.id,
      spriteId: species.id,
      isNew: !existing,
      ...(oldRank > 0 && starRank > oldRank ? { newStarRank: starRank } : {}),
      ...(pearlRebate !== undefined ? { pearlRebate } : {}),
      title: species.name,
      subtitle,
    };
  };

  const awardOne = (rarity: Rarity): GachaPullResult => {
    const charm = CHARM_LIST.find(
      (c) => c.rarity === rarity && clampCharmRank(nextMeta.charms[c.id]) < c.maxRank,
    );
    const species = FISH_LIST.filter((f) => f.rarity === rarity);
    const pickSpecies = () => pickWeighted(species, () => 1, rng);

    if (charm) {
      const kind = pickWeighted(
        [
          { kind: 'specimen', weight: 70 },
          { kind: 'charm', weight: 30 },
        ] as const,
        (k) => k.weight,
        rng,
      ).kind;
      if (kind === 'charm') return awardCharm(charm);
    }
    return awardSpecimen(pickSpecies());
  };

  for (let i = 0; i < count; i++) {
    nextMeta.epicPity += 1;
    nextMeta.goldPity += 1;

    let floor: Rarity = 'common';
    const hasRarePlus = results.some((r) => RARITY_ORDER.indexOf(r.rarity) >= RARITY_ORDER.indexOf('rare'));
    if (count === 3 && i === 2 && !hasRarePlus) floor = 'rare';
    if (nextMeta.epicPity >= EPIC_PITY_LIMIT) floor = 'epic';
    // A pull that pity already guarantees keeps the Golden Ticket for the next one.
    const goldPityDue = nextMeta.goldPity >= GOLD_PITY_LIMIT;
    const useTicket = !goldPityDue && nextMeta.goldenTickets > 0;
    if (goldPityDue || useTicket) floor = 'legendary';
    if (useTicket) nextMeta.goldenTickets -= 1;

    const rarity = rollPullRarity(rng, floor);
    if (RARITY_ORDER.indexOf(rarity) >= RARITY_ORDER.indexOf('epic')) nextMeta.epicPity = 0;
    // The ticket's Legendary is a bonus, so it does not cost the player their pity.
    if (!useTicket && RARITY_ORDER.indexOf(rarity) >= RARITY_ORDER.indexOf('legendary')) nextMeta.goldPity = 0;
    results.push(awardOne(rarity));
  }

  return { results, nextMeta };
}
