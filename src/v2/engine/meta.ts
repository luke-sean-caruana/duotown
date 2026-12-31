import { computeMetaCharmBonuses, GACHA_PULL_COST_1, pullMetaGacha } from '../../game/gacha';
import { getPassiveGearEffects } from '../../expansion/bossUnlocks';
import { getFish } from '../content/registry';
import { passive } from './rules';
import { makeLocalRng } from '../core/rng';
import type { FishFamily, FishSpeciesId } from '../../types/game';
import type { FishTrait } from '../types/ids';

import type { AquariumAuraSummary, GachaPullResult, MetaCharmBonuses } from '../../types/game';
import type { V2FishId } from '../types/ids';
import type { V2GameState, V2MetaProfile, V2RunState } from '../types/state';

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
  return Math.min(
    8,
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
        a.multX = Math.min(1.25, a.multX * (1 + (b.value - 1) * power));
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
export function pullV2MetaGacha(
  p: V2MetaProfile,
  count: 1 | 3,
  rng = makeLocalRng(p.totalCatches + p.pearls + p.epicPity),
): { results: GachaPullResult[]; nextProfile: V2MetaProfile } | null {
  const free = count === 1 && p.goldenTickets > 0;
  const out = pullMetaGacha(free ? { ...p, pearls: p.pearls + GACHA_PULL_COST_1 } : p, count, rng);
  if (!out) return null;
  const nextProfile = { ...p, ...out.nextMeta, v2Collection: { ...p.v2Collection } };
  // The frozen command set has no equip action. Fill open notches on acquisition.
  nextProfile.equippedCharms = [
    ...new Set([...p.equippedCharms, ...(Object.keys(nextProfile.charms) as V2MetaProfile['equippedCharms'])]),
  ].slice(0, 3);
  for (const entry of Object.values(nextProfile.collection)) {
    if (!entry || entry === p.collection[entry.speciesId]) continue;
    if (!p.collection[entry.speciesId]) entry.firstCaughtAt = p.totalSimTimeSec * 1000;
    nextProfile.v2Collection[entry.speciesId] = entry;
  }
  return { results: out.results, nextProfile };
}
