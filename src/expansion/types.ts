// Isolated Wave 2 expansion types (locations, trade-off hats/relic rods, rival bosses, fish market).
// Imports read-only types from ../types/game without modifying Wave 1 files.

import type {
  BaitId,
  BossRuleId,
  Edition,
  FishFamily,
  FishSpeciesId,
  Rarity,
  RodId,
} from '../types/game';

export type WaterType = 'freshwater' | 'saltwater' | 'brackish' | 'abyssal';

export type LocationId =
  | 'freshwater_creek'
  | 'coral_atoll'
  | 'misty_bayou'
  | 'midnight_trench'
  | 'gilded_wharf'
  | 'storm_shoals';

export type RelicRodId =
  | 'captains_harpoon'
  | 'bog_witch_reed'
  | 'clockwork_winch'
  | 'prismglass_rod';

export type AnyRodId = RodId | RelicRodId;

export type HatId =
  | 'rusty_cap'
  | 'lantern_beanie'
  | 'storm_souwester'
  | 'straw_sunhat'
  | 'gilded_tricorne'
  | 'diving_helm'
  | 'tinfoil_bucket'
  | 'choog_crown';

export type BossPortraitId =
  | 'boss_barnacle_pete'
  | 'boss_old_foggy'
  | 'boss_riptide_rita'
  | 'boss_famine_jack'
  | 'boss_baron_tentacle'
  | 'boss_swellbeard'
  | 'boss_tetanus_ned'
  | 'boss_choog_sovereign';

export type ExpansionSpriteId = HatId | RelicRodId | BossPortraitId;

export interface LocationDef {
  id: LocationId;
  name: string;
  waterType: WaterType;
  shortDesc: string;
  favoredFamilies: FishFamily[];
  matchedBaits: BaitId[];
  baitBonusLabel: string;
  marketDemandFamily: FishFamily;
  marketPriceMult: number; // e.g. 1.4
  difficultyMod: number; // multiplier on reel difficulty, e.g. 0.92..1.18
}

export interface HatDef {
  id: HatId;
  name: string;
  bossRuleId: BossRuleId;
  rarity: Rarity;
  price: number;
  upside: string;
  tradeoff: string;
  shortDesc: string;
}

export interface RelicRodDef {
  id: RelicRodId;
  name: string;
  bossRuleId: BossRuleId;
  rarity: Rarity;
  price: number;
  upside: string;
  tradeoff: string;
  shortDesc: string;
  startingMoney: number;
  startingPearls: number;
  startingCasts: number;
  startingChum: number;
  lureSlots: number;
  baitSlots: number;
  rarityLuckBonus: number;
  sweetZoneBonus: number;
}

export interface RivalBossDef {
  bossRuleId: BossRuleId;
  portraitId: BossPortraitId;
  name: string;
  title: string;
  taunt: string;
  dropHatId: HatId;
  dropRelicRodId?: RelicRodId;
}

export interface MarketFishOffer {
  caughtUid: string;
  speciesId: FishSpeciesId;
  name: string;
  rarity: Rarity;
  edition: Edition;
  weightKg: number;
  sellPrice: number;
  demandBoosted: boolean;
  pearlValue: number;
  sold: boolean;
  keptForTank: boolean;
  guttedForBait: boolean;
}

export interface PendingBossReward {
  bossRuleId: BossRuleId;
  hatId: HatId;
  relicRodId?: RelicRodId;
  isNewHatUnlock: boolean;
  isNewRodUnlock: boolean;
}

export interface ExpansionMetaState {
  unlockedHats: HatId[];
  unlockedRelicRods: RelicRodId[];
  defeatedBosses: BossRuleId[];
  equippedStartHat: HatId | null;
}

export interface ExpansionRunState {
  currentLocationId: LocationId;
  dailyLocationChoices: LocationId[];
  locationPickedForTide: number;
  equippedHatId: HatId | null;
  activeRelicRodId: RelicRodId | null;
  marketFish: MarketFishOffer[];
  pendingBossReward: PendingBossReward | null;
}

export interface BiomePalette {
  id: LocationId;
  skyTop: string;
  skyBottom: string;
  cloud: string;
  cloudShadow: string;
  farHill: string;
  nearHill: string;
  waterTop: string;
  waterMid: string;
  waterDeep: string;
  waveHighlight: string;
  dockWood: string;
  dockWoodDark: string;
  lanternGlow: string;
  vortexA: string;
  vortexB: string;
  vortexC: string;
  accent: string;
}

export interface GearEffectResult {
  scoreDelta: number;
  multDelta: number;
  multFactor: number;
  moneyDelta: number;
  pearlDelta: number;
  interestCapBonus: number;
  sellValueMult: number;
  maxCastDelta: number;
  snapEndsBlind: boolean;
  forceEdition?: Edition;
  notes: {
    sourceId: string;
    label: string;
    scoreDelta?: number;
    multDelta?: number;
    multFactor?: number;
    moneyDelta?: number;
    pearlDelta?: number;
  }[];
}
