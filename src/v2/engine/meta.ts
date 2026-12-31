import { FISH_BY_ID, RARITY_ORDER } from '../../data/fish';
import {
  CHARM_BY_ID,
  CHARM_LIST,
  CHARM_MAX_RANK,
  computeMetaCharmBonuses,
  computeStarRank,
  EPIC_PITY_LIMIT,
  GACHA_PULL_COST_1,
  GACHA_PULL_COST_3,
  GOLD_PITY_LIMIT,
  pickWeighted,
} from '../../game/gacha';
import { getPassiveGearEffects } from '../../expansion/bossUnlocks';
import { getFish, V2_FISH_LIST } from '../content/registry';
import { passive } from './rules';
import { makeLocalRng } from '../core/rng';
import type { ArtSpriteId, CharmDef, FishFamily, FishSpeciesId } from '../../types/game';
import type { CharmId, FishTrait, Rarity } from '../types/ids';

import type { AquariumAuraSummary, GachaPullResult, MetaCharmBonuses } from '../../types/game';
import type { V2FishId } from '../types/ids';
import type { V2CollectionEntry, V2FishSpecies, V2GameState, V2MetaProfile, V2RunState } from '../types/state';

const V2_GACHA_RATES: Record<Rarity, number> = {
  common: 45,
  uncommon: 30,
  rare: 16,
  epic: 6.5,
  legendary: 2,
  mythic: 0.5,
};

const V2_MAX_STAR_DUPE_PEARLS: Record<Rarity, number> = {
  common: 1,
  uncommon: 1,
  rare: 2,
  epic: 2,
  legendary: 3,
  mythic: 3,
};

export function createDefaultV2Profile(): V2MetaProfile {
  return {
    collection: {},
    aquariumSlots: Array(6).fill(null),
    pearls: 0,
    goldenTickets: 0,
    charms: {},
    epicPity: 0,
    goldPity: 0,
    totalCatches: 0,
    bestRunTide: 0,
    bestSingleCatchScore: 0,
    runsPlayed: 0,
    runsWon: 0,
    v2Collection: {},
    v2AquariumSlots: Array<V2FishId | null>(6).fill(null),
    equippedCharms: [],
    unlockedEndings: [],
    highestHeatCleared: 0,
    seenMechanics: [],
    lastRunSummary: null,
    totalSimTimeSec: 0,
  };
}

export function createV2Game(initialProfile: V2MetaProfile = createDefaultV2Profile()): V2GameState {
  return {
    schemaVersion: 2,
    rulesVersion: '2.0.0',
    revision: 0,
    profile: initialProfile,
    session: null,
  };
}

export function computeV2MetaCharmBonuses(p: V2MetaProfile): MetaCharmBonuses {
  return computeMetaCharmBonuses({
    ...p,
    charms: Object.fromEntries([...new Set(p.equippedCharms)].slice(0, 3).map((id) => [id, p.charms[id]])),
  });
}
export function getV2InterestCap(r: V2RunState, p: V2MetaProfile) {
  const endlessTides = r.tide > 10 ? r.tide - 10 : 0;
  const maxCap = Math.min(16, 12 + 2 * Math.floor(endlessTides / 5));
  return Math.min(
    maxCap,
    passive(r, 'interestCap', 4) +
      computeV2MetaCharmBonuses(p).interestCapBonus +
      getPassiveGearEffects(r.equippedHatId, r.activeRelicRodId).interestCapBonus,
  );
}
export function tankBonuses(r: V2RunState, p: V2MetaProfile) {
  const a: AquariumAuraSummary = {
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
  const extra = {
    edition_chance: 0,
    socket_power: 0,
    curse_dampen: 0,
    crew_charge: 0,
    traits: {} as Partial<Record<FishTrait, number>>,
  };
  const scale = passive(r, 'aquariumAuraMult', 1);
  for (const id of r.shipboardTank) {
    if (!id) continue;
    const b = getFish(id).aquariumBuff,
      f = b.family as FishFamily;
    const power = scale * (1 + 0.05 * (p.v2Collection[id]?.starRank ?? 1)),
      v = b.value * power;
    a.activeLabels.push({ speciesId: id as FishSpeciesId, label: b.label });
    switch (b.kind) {
      case 'mult_x':
        a.multX = Math.min(1.6, a.multX * (1 + (b.value - 1) * power));
        break;
      case 'family_score':
        a.familyScore[f] = (a.familyScore[f] ?? 0) + v;
        break;
      case 'family_mult':
        a.familyMult[f] = (a.familyMult[f] ?? 0) + v;
        break;
      case 'trait_mult':
        if (b.trait) extra.traits[b.trait] = (extra.traits[b.trait] ?? 0) + v;
        break;
      case 'score_flat':
        a.scoreFlat += v;
        break;
      case 'mult_flat':
        a.multFlat += v;
        break;
      case 'sweet_zone':
        a.sweetZoneBonus += v;
        break;
      case 'rarity_luck':
        a.rarityLuck += v;
        break;
      case 'cash_per_catch':
        a.cashPerCatch += v;
        break;
      case 'pearl_bonus':
        a.pearlBonus += v;
        break;
      case 'weight_bonus':
        a.weightBonus += v;
        break;
      default:
        extra[b.kind] += v;
    }
  }
  return { a, ...extra };
}
export function computeV2ShipboardAuras(run: V2RunState, profile: V2MetaProfile): AquariumAuraSummary {
  return tankBonuses(run, profile).a;
}
function charmRankOf(rank: number | undefined): number {
  if (typeof rank !== 'number' || !Number.isFinite(rank)) return 0;
  return Math.min(CHARM_MAX_RANK, Math.max(0, Math.floor(rank)));
}

function charmRarityRank(id: CharmId): number {
  return RARITY_ORDER.indexOf(CHARM_BY_ID[id].rarity);
}

export function pullV2MetaGacha(
  p: V2MetaProfile,
  count: 1 | 3,
  rng = makeLocalRng(p.totalCatches + p.pearls + p.epicPity),
): { results: GachaPullResult[]; nextProfile: V2MetaProfile } | null {
  const freeTicket = count === 1 && p.goldenTickets > 0;
  const cost = freeTicket ? 0 : count === 3 ? GACHA_PULL_COST_3 : GACHA_PULL_COST_1;
  if (p.pearls < cost) return null;

  const nextProfile: V2MetaProfile = {
    ...p,
    pearls: p.pearls - cost,
    collection: { ...p.collection },
    v2Collection: { ...p.v2Collection },
    charms: { ...(p.charms ?? {}) },
    equippedCharms: [...p.equippedCharms],
  };
  const results: GachaPullResult[] = [];
  const pulledCharmIds: CharmId[] = [];

  const rollRarity = (floor: Rarity): Rarity => {
    const pool = RARITY_ORDER.slice(RARITY_ORDER.indexOf(floor));
    return pickWeighted(pool, (r) => V2_GACHA_RATES[r], rng);
  };

  const awardCharm = (charm: CharmDef): GachaPullResult => {
    const oldRank = charmRankOf(nextProfile.charms[charm.id]);
    const nextRank = Math.min(charm.maxRank, oldRank + 1);
    nextProfile.charms[charm.id] = nextRank;
    pulledCharmIds.push(charm.id);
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

  const awardSpecimen = (species: V2FishSpecies): GachaPullResult => {
    const existing = nextProfile.v2Collection[species.id];
    const caughtCount = (existing?.caughtCount ?? 0) + 1;
    const oldRank = existing?.starRank ?? 0;
    const starRank = Math.max(oldRank, computeStarRank(caughtCount, species.rarity));
    const entry: V2CollectionEntry = existing
      ? { ...existing, caughtCount, starRank }
      : {
          speciesId: species.id,
          caughtCount,
          starRank,
          bestWeightKg: species.baseWeightMinKg,
          bestScore: 0,
          firstCaughtAt: Math.floor(p.totalSimTimeSec * 1000),
        };
    nextProfile.v2Collection[species.id] = entry;
    if (Object.hasOwn(FISH_BY_ID, species.id)) {
      const v1Id = species.id as FishSpeciesId;
      nextProfile.collection[v1Id] = { ...entry, speciesId: v1Id };
    }

    let subtitle = 'New species. Ready for your Aquarium';
    let pearlRebate: number | undefined;
    if (oldRank === 5) {
      pearlRebate = V2_MAX_STAR_DUPE_PEARLS[species.rarity];
      nextProfile.pearls += pearlRebate;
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
      spriteId: species.id as ArtSpriteId,
      isNew: !existing,
      ...(oldRank > 0 && starRank > oldRank ? { newStarRank: starRank } : {}),
      ...(pearlRebate !== undefined ? { pearlRebate } : {}),
      title: species.name,
      subtitle,
    };
  };

  const awardOne = (rarity: Rarity): GachaPullResult => {
    const charm = CHARM_LIST.find(
      (c) => c.rarity === rarity && charmRankOf(nextProfile.charms[c.id]) < c.maxRank,
    );
    const speciesPool = V2_FISH_LIST.filter((f) => f.rarity === rarity);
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
    return awardSpecimen(pickWeighted(speciesPool, (f) => Math.max(1, f.dropWeight), rng));
  };

  for (let i = 0; i < count; i++) {
    nextProfile.epicPity += 1;
    nextProfile.goldPity += 1;

    let floor: Rarity = 'common';
    const hasRarePlus = results.some((r) => RARITY_ORDER.indexOf(r.rarity) >= RARITY_ORDER.indexOf('rare'));
    if (count === 3 && i === 2 && !hasRarePlus) floor = 'rare';
    if (nextProfile.epicPity >= EPIC_PITY_LIMIT) floor = 'epic';
    const goldPityDue = nextProfile.goldPity >= GOLD_PITY_LIMIT;
    const useTicket = freeTicket || (!goldPityDue && nextProfile.goldenTickets > 0);
    if (goldPityDue || useTicket) floor = 'legendary';
    if (useTicket) nextProfile.goldenTickets -= 1;

    const rarity = rollRarity(floor);
    if (RARITY_ORDER.indexOf(rarity) >= RARITY_ORDER.indexOf('epic')) nextProfile.epicPity = 0;
    if ((!useTicket || goldPityDue) && RARITY_ORDER.indexOf(rarity) >= RARITY_ORDER.indexOf('legendary'))
      nextProfile.goldPity = 0;
    results.push(awardOne(rarity));
  }

  // Keep valid owned equipped charms, fill open notches with highest-rarity owned charms,
  // and upgrade a lower-rarity equipped notch when a higher-rarity charm is pulled.
  const ownedCharms = (Object.keys(nextProfile.charms) as CharmId[])
    .filter((id) => Object.hasOwn(CHARM_BY_ID, id) && charmRankOf(nextProfile.charms[id]) > 0)
    .sort((a, b) => charmRarityRank(b) - charmRarityRank(a));
  const equipped = [...new Set(nextProfile.equippedCharms.filter((id) => ownedCharms.includes(id)))].slice(0, 3);
  for (const id of ownedCharms) {
    if (equipped.length >= 3) break;
    if (!equipped.includes(id)) equipped.push(id);
  }
  for (const id of pulledCharmIds) {
    if (equipped.includes(id)) continue;
    let worstIdx = 0;
    for (let j = 1; j < equipped.length; j++) {
      if (charmRarityRank(equipped[j]) < charmRarityRank(equipped[worstIdx])) worstIdx = j;
    }
    if (equipped.length < 3) equipped.push(id);
    else if (charmRarityRank(id) > charmRarityRank(equipped[worstIdx])) equipped[worstIdx] = id;
  }
  nextProfile.equippedCharms = equipped;

  return { results, nextProfile };
}
