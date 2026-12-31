// Daily fishing locations: water types, biome bias, bait matching and market demand.

import type { BaitId, FishFamily } from '../types/game';
import type { LocationDef, LocationId, WaterType } from './types';

export const WATER_TYPE_LABELS: Record<WaterType, string> = {
  freshwater: 'Freshwater',
  saltwater: 'Saltwater',
  brackish: 'Brackish',
  abyssal: 'Abyssal',
};

export const LOCATION_LIST: LocationDef[] = [
  {
    id: 'freshwater_creek',
    name: 'Freshwater Creek',
    waterType: 'freshwater',
    shortDesc: 'Gentle shallows full of Shoreline fish. Easy on the reel.',
    favoredFamilies: ['shoreline'],
    matchedBaits: ['bloodworm', 'lucky_chum'],
    baitBonusLabel: 'Bloodworm & Lucky Chum ×1.5',
    marketDemandFamily: 'shoreline',
    marketPriceMult: 1.4,
    difficultyMod: 0.92,
  },
  {
    id: 'coral_atoll',
    name: 'Coral Atoll',
    waterType: 'saltwater',
    shortDesc: 'Bright saltwater reef. Reef fish and Crustaceans swarm here.',
    favoredFamilies: ['reef', 'crustacean'],
    matchedBaits: ['prism_scale', 'echo_sonar'],
    baitBonusLabel: 'Prism Scale & Echo Sonar ×1.5',
    marketDemandFamily: 'reef',
    marketPriceMult: 1.45,
    difficultyMod: 1.0,
  },
  {
    id: 'misty_bayou',
    name: 'Misty Bayou',
    waterType: 'brackish',
    shortDesc: 'Murky backwater. Bog oddities and Crustaceans lurk below.',
    favoredFamilies: ['bog', 'crustacean'],
    matchedBaits: ['clone_jar', 'lucky_chum'],
    baitBonusLabel: 'Clone Jar & Lucky Chum ×1.5',
    marketDemandFamily: 'bog',
    marketPriceMult: 1.5,
    difficultyMod: 1.06,
  },
  {
    id: 'midnight_trench',
    name: 'Midnight Trench',
    waterType: 'abyssal',
    shortDesc: 'Lightless depths. Deepwater giants and Leviathans fight hard.',
    favoredFamilies: ['deepwater', 'leviathan'],
    matchedBaits: ['lead_sinker', 'leviathan_scent'],
    baitBonusLabel: 'Lead Sinker & Leviathan Scent ×1.5',
    marketDemandFamily: 'deepwater',
    marketPriceMult: 1.55,
    difficultyMod: 1.15,
  },
  {
    id: 'gilded_wharf',
    name: 'Gilded Wharf',
    waterType: 'saltwater',
    shortDesc: 'A rich harbor where buyers overpay for Crustaceans.',
    favoredFamilies: ['shoreline', 'crustacean'],
    matchedBaits: ['midas_hook', 'tide_pearl'],
    baitBonusLabel: 'Midas Hook & Tide Pearl ×1.5',
    marketDemandFamily: 'crustacean',
    marketPriceMult: 1.5,
    difficultyMod: 0.98,
  },
  {
    id: 'storm_shoals',
    name: 'Storm Shoals',
    waterType: 'abyssal',
    shortDesc: 'Violent swells. The hardest reeling, and Leviathans sell high.',
    favoredFamilies: ['deepwater', 'leviathan', 'reef'],
    matchedBaits: ['turbo_reel', 'lead_sinker'],
    baitBonusLabel: 'Turbo Reel & Lead Sinker ×1.5',
    marketDemandFamily: 'leviathan',
    marketPriceMult: 1.6,
    difficultyMod: 1.18,
  },
];

export const LOCATION_BY_ID = Object.fromEntries(
  LOCATION_LIST.map((l) => [l.id, l]),
) as Record<LocationId, LocationDef>;

const MATCHED_BAIT_MULT = 1.5;
const FAVORED_SPAWN_MULT = 2.1;
const OFF_BIOME_SPAWN_MULT = 0.8;

/** Removes and returns one random entry. Mutates `pool`. */
function draw(pool: LocationId[], rng: () => number): LocationId {
  const index = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool.splice(index, 1)[0];
}

/**
 * Three distinct waters for the day, in random display order.
 * - Tide 1: Freshwater Creek plus at least one saltwater water, and no abyssal water.
 * - Tide 2: any three.
 * - Tide 3+: at least one abyssal (hard, high-reward) water.
 */
export function pickDailyLocationOffers(
  tide: number,
  rng: () => number = Math.random,
): [LocationId, LocationId, LocationId] {
  const idsOf = (water: WaterType) =>
    LOCATION_LIST.filter((l) => l.waterType === water).map((l) => l.id);

  const picks: LocationId[] = [];
  if (tide <= 1) picks.push('freshwater_creek', draw(idsOf('saltwater'), rng));
  else if (tide >= 3) picks.push(draw(idsOf('abyssal'), rng));

  const pool = LOCATION_LIST.filter(
    (l) => !picks.includes(l.id) && (tide > 1 || l.waterType !== 'abyssal'),
  ).map((l) => l.id);
  while (picks.length < 3) picks.push(draw(pool, rng));

  return [draw(picks, rng), draw(picks, rng), draw(picks, rng)];
}

export function isBaitMatchedToLocation(baitId: BaitId, locationId: LocationId): boolean {
  return LOCATION_BY_ID[locationId].matchedBaits.includes(baitId);
}

export function getBaitLocationMultiplier(baitId: BaitId, locationId: LocationId): number {
  return isBaitMatchedToLocation(baitId, locationId) ? MATCHED_BAIT_MULT : 1.0;
}

export function getLocationSpawnWeightMultiplier(
  family: FishFamily,
  locationId: LocationId,
): number {
  return LOCATION_BY_ID[locationId].favoredFamilies.includes(family)
    ? FAVORED_SPAWN_MULT
    : OFF_BIOME_SPAWN_MULT;
}
