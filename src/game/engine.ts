import {
  BAIT_BY_ID,
  BAIT_LIST,
  BOSS_RULE_BY_ID,
  ROD_BY_ID,
  TIDE_CHART_BY_ID,
  TIDE_CHART_LIST,
  TIDE_TAG_BY_ID,
  getTideTargetScores,
} from '../data/catalog';
import { FISH_BY_ID, FISH_LIST, RARITY_ORDER } from '../data/fish';
import { LURE_LIST } from '../data/lures';
import {
  HAT_BY_ID,
  RELIC_ROD_BY_ID,
  getForcedEdition,
  getPassiveGearEffects,
  rollUnlockedDrop,
} from '../expansion/bossUnlocks';
import { LOCATION_BY_ID, getLocationSpawnWeightMultiplier } from '../expansion/locations';
import type { ExpansionMetaState, HatId, LocationId, RelicRodId } from '../expansion/types';
import type {
  ActiveBuffs,
  BaitId,
  BlindClearSummary,
  BlindOffer,
  BlindType,
  BossRuleId,
  CastFishResult,
  CastTier,
  CatchPerformance,
  CaughtFish,
  CollectionEntry,
  FishFamily,
  FishSpecies,
  FishSpeciesId,
  LureId,
  MetaProfile,
  PondFishEntity,
  Rarity,
  RodId,
  RunState,
  ScoringBreakdown,
  ShopItem,
  ShopState,
  TideTagId,
} from '../types/game';
import {
  EDITION_PRICE,
  computeAquariumAuras,
  computeMetaCharmBonuses,
  computeStarRank,
  computeWeightPercentile,
  createOwnedLure,
  editionBonusChance,
  lureSellValue,
  makeUid,
  pickWeighted,
  rollEdition,
  rollWeightKg,
} from './gacha';
import { countActiveLures, evaluateCatchScore, resolveLureIndex } from './scoring';

const FINAL_TIDE = 8;
const INTEREST_CAP = 5;
const BOG_REED_BONUS_CHUM = 2;
const RAW_TICKS_PER_STREAK = 5;
const MAX_SWEET_STREAK = 8;
const FREE_REROLL_TAG_AMOUNT = 3;
const BASE_REROLL_COST = 3;
const LURE_BAR_FULL_CLONE_CASH = 8;
const MIDAS_CAP = 15;
const CASH_STASH_AMOUNT = 6;
const PEARL_RAIN_AMOUNT = 4;
const CASH_PER_UNUSED_CAST = 2;
const BAIT_HOARDER_GROWTH = 3;
/** Chance that landing on a chosen shadow hooks that exact species. */
const TARGETED_HOOK_CHANCE = 0.82;
const HEAD_SWEET_SPOT_HOOK_CHANCE = 0.94;
const HEAD_SWEET_SPOT_LUCK = 0.15;
const HEAVY_SWELL_PENALTY = 0.06;
/** Relative nudge toward species the player has never caught. */
const UNDISCOVERED_BIAS = 1.3;

const SPAWN_RATES: Record<Rarity, number> = {
  common: 52,
  uncommon: 28,
  rare: 13,
  epic: 5,
  legendary: 1.7,
  mythic: 0.3,
};

/** First tide each boss can appear in, so early bosses stay gentle. */
const BOSS_MIN_TIDE: Record<BossRuleId, number> = {
  snag: 1,
  murk: 1,
  kraken_tax: 1,
  heavy_swell: 1,
  undertow: 2,
  famine: 2,
  rust_hook: 3,
  leviathan: 4,
};

const isRarePlus = (rarity: Rarity): boolean => RARITY_ORDER.indexOf(rarity) >= RARITY_ORDER.indexOf('rare');
const round2 = (n: number): number => Math.round(n * 100) / 100;
const pickOne = <T,>(items: readonly T[], rng: () => number): T => pickWeighted(items, () => 1, rng);

function createEmptyBuffs(): ActiveBuffs {
  return {
    nextCastPoly: false,
    nextCastGuaranteedRare: false,
    nextCastWeightBoost: 1,
    nextCastEcho: false,
    nextCastTurboReel: false,
    leviathanScentActive: false,
  };
}

/** Clears single-cast buffs. The blind-wide scent survives. */
const consumeCastBuffs = (buffs: ActiveBuffs): ActiveBuffs => ({
  ...createEmptyBuffs(),
  leviathanScentActive: buffs.leviathanScentActive,
});

// ---------------------------------------------------------------- expansion

/** Location and trade-off gear in play. Leave it out for the base game rules. */
export interface ExpansionContext {
  locationId?: LocationId;
  equippedHatId?: HatId | null;
  activeRelicRodId?: RelicRodId | null;
  waterMatchedBait?: boolean;
  /** Species of the pond shadow the player aimed at. Only used with a spot bonus. */
  targetedSpeciesId?: FishSpeciesId;
  /** The bobber landed right in front of the targeted fish's head. */
  headSweetSpot?: boolean;
  /**
   * Heaviest catch of each species earlier this run, for Trophy Scale. When omitted,
   * the all-time record is used instead.
   */
  runBestWeights?: Partial<Record<FishSpeciesId, number>>;
  /** Daily Challenge target multiplier. Pass it to `advanceFromShop` and `enterEndlessMode`. */
  dailyTargetMult?: number;
}

/** Turns the ReelBar's raw sweet-zone ticks into a 0 to 8 Sweet Streak. */
export function normalizeSweetStreak(rawTicks: number): number {
  return Math.max(0, Math.min(MAX_SWEET_STREAK, Math.floor(rawTicks / RAW_TICKS_PER_STREAK)));
}

export function getInterestCap(equippedHatId: HatId | null, meta?: MetaProfile): number {
  return (
    INTEREST_CAP +
    getPassiveGearEffects(equippedHatId, null).interestCapBonus +
    (meta ? computeMetaCharmBonuses(meta).interestCapBonus : 0)
  );
}

/** Reel difficulty after the location's modifier, from 1 to 10. */
export function getEffectiveReelDifficulty(species: FishSpecies, locationId?: LocationId): number {
  const mod = locationId ? LOCATION_BY_ID[locationId].difficultyMod : 1;
  return Math.min(10, Math.max(1, round2(species.reelDifficulty * mod)));
}

const getBlindChum = (run: RunState, relicRodId?: RelicRodId | null): number =>
  ROD_BY_ID[run.rodId].startingChum +
  countActiveLures(run.lures, 'chum_bucket') +
  (relicRodId === 'bog_witch_reed' ? BOG_REED_BONUS_CHUM : 0);

/**
 * Applies a Relic Rod's Lure slots and Chum. Rightmost Lures over the new limit are sold
 * for their full sell value. Chum already used this blind stays used.
 */
export function applyRelicRodSwap(run: RunState, relicRodId: RelicRodId): RunState {
  const { lureSlots } = RELIC_ROD_BY_ID[relicRodId];
  const lures = run.lures.slice(0, lureSlots);
  const saleValue = run.lures
    .slice(lureSlots)
    .reduce((sum, l) => sum + lureSellValue(l.id, l.edition), 0);
  // Counted after the sale, in case a Chum Bucket was sold.
  const maxChum = getBlindChum({ ...run, lures }, relicRodId);
  const usedChum = run.maxChum - run.chumRemaining;
  return {
    ...run,
    lureSlots,
    lures,
    money: run.money + saleValue,
    totalMoneyEarned: run.totalMoneyEarned + saleValue,
    maxChum,
    chumRemaining: Math.max(0, maxChum - usedChum),
  };
}

/** One random unlocked Hat or Relic Rod that is not already equipped, for the Harbor Shop. */
export function rollShopUnlockedGearOffer(
  expMeta: ExpansionMetaState,
  equippedHatId: HatId | null,
  activeRelicRodId: RelicRodId | null,
  rng: () => number = Math.random,
):
  | { kind: 'hat'; id: HatId; price: number }
  | { kind: 'relic_rod'; id: RelicRodId; price: number }
  | null {
  const drop = rollUnlockedDrop(
    {
      ...expMeta,
      unlockedHats: expMeta.unlockedHats.filter((id) => id !== equippedHatId),
      unlockedRelicRods: expMeta.unlockedRelicRods.filter((id) => id !== activeRelicRodId),
    },
    rng,
  );
  if (!drop) return null;
  return drop.kind === 'hat'
    ? { ...drop, price: HAT_BY_ID[drop.id].price }
    : { ...drop, price: RELIC_ROD_BY_ID[drop.id].price };
}

// ---------------------------------------------------------------- run setup

export function createInitialRun(rodId: RodId, meta: MetaProfile, rng: () => number = Math.random): RunState {
  const rod = ROD_BY_ID[rodId];
  const blinds = generateTideBlinds(1, rng);
  return {
    phase: 'blind_select',
    rodId,
    tide: 1,
    endless: false,
    blinds,
    activeBlindIndex: 0,
    activeBossRuleId: null,
    roundScore: 0,
    targetScore: blinds[0].targetScore,
    castsRemaining: rod.startingCasts,
    maxCasts: rod.startingCasts,
    chumRemaining: rod.startingChum,
    maxChum: rod.startingChum,
    money: rod.startingMoney + computeMetaCharmBonuses(meta).startingMoney,
    pearls: 0,
    lureSlots: rod.lureSlots,
    baitSlots: rod.baitSlots,
    lures: rod.startingLureIds.map((id) => createOwnedLure(id)),
    baits: [],
    familyLevels: { shoreline: 1, reef: 1, crustacean: 1, deepwater: 1, bog: 1, leviathan: 1 },
    livewell: [],
    pendingTags: [],
    activeBuffs: createEmptyBuffs(),
    pondFish: [],
    caughtPondSpecies: [],
    shop: null,
    lastClearSummary: null,
    totalFishCaught: 0,
    bestCatchScore: 0,
    bestCatchSpeciesId: null,
    totalMoneyEarned: 0,
    snapCount: 0,
    lastSnapProtected: false,
    catchesThisRunByRarity: { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0, mythic: 0 },
  };
}

export function generateTideBlinds(
  tide: number,
  rng: () => number = Math.random,
): [BlindOffer, BlindOffer, BlindOffer] {
  const targets = getTideTargetScores(tide);
  const bossRuleId: BossRuleId =
    tide === FINAL_TIDE
      ? 'leviathan'
      : pickOne(Object.values(BOSS_RULE_BY_ID).filter((b) => BOSS_MIN_TIDE[b.id] <= tide), rng).id;
  const tags = Object.keys(TIDE_TAG_BY_ID) as TideTagId[];
  const calmTag = pickOne(tags, rng);
  const choppyTag = pickOne(tags.filter((t) => t !== calmTag), rng);
  const open = { cleared: false, skipped: false };
  return [
    { index: 0, type: 'calm', name: 'Calm Waters', targetScore: targets.calm, moneyReward: 3, pearlReward: 1, skipTagId: calmTag, ...open },
    { index: 1, type: 'choppy', name: 'Choppy Waters', targetScore: targets.choppy, moneyReward: 4, pearlReward: 2, skipTagId: choppyTag, ...open },
    { index: 2, type: 'boss', name: BOSS_RULE_BY_ID[bossRuleId].name, targetScore: targets.boss, moneyReward: 6, pearlReward: 3, bossRuleId, ...open },
  ];
}

/** Applies a Daily Challenge target multiplier to a fresh tide's blinds. */
export function scaleBlindsForDaily(blinds: RunState['blinds'], targetMult: number): RunState['blinds'] {
  if (targetMult === 1) return blinds;
  return blinds.map((b) => ({ ...b, targetScore: Math.round(b.targetScore * targetMult) })) as RunState['blinds'];
}

const updateBlind = (run: RunState, index: 0 | 1 | 2, patch: Partial<BlindOffer>): RunState['blinds'] =>
  run.blinds.map((b) => (b.index === index ? { ...b, ...patch } : b)) as RunState['blinds'];

export function startBlind(
  run: RunState,
  blindIndex: 0 | 1 | 2,
  meta: MetaProfile,
  rng: () => number = Math.random,
  expansion?: ExpansionContext,
): RunState {
  if (run.phase !== 'blind_select' || blindIndex !== run.activeBlindIndex) return run;
  const rod = ROD_BY_ID[run.rodId];
  const blind = run.blinds[blindIndex];
  const { maxCastDelta } = getPassiveGearEffects(
    expansion?.equippedHatId ?? null,
    expansion?.activeRelicRodId ?? null,
  );
  const casts = Math.max(1, rod.startingCasts - (blind.bossRuleId === 'famine' ? 1 : 0) + maxCastDelta);
  const chum = getBlindChum(run, expansion?.activeRelicRodId);
  const next: RunState = {
    ...run,
    phase: 'fishing',
    activeBossRuleId: blind.bossRuleId ?? null,
    roundScore: 0,
    targetScore: blind.targetScore,
    castsRemaining: casts,
    maxCasts: casts,
    chumRemaining: chum,
    maxChum: chum,
    livewell: [],
    caughtPondSpecies: [],
    shop: null,
    lastClearSummary: null,
    lastSnapProtected: false,
    // Recharge Snap Insurance. A Jig keeps its own charge for when it copies one.
    lures: run.lures.map((l) =>
      l.id === 'snap_insurance' || l.id === 'blueprint_jig' ? { ...l, scalingValue: 1 } : l,
    ),
  };
  return { ...next, pondFish: spawnPondForRun(next, meta, 0, rng, expansion) };
}

export function skipBlind(
  run: RunState,
  blindIndex: 0 | 1 | 2,
  _meta: MetaProfile,
  rng: () => number = Math.random,
): RunState {
  const tag = run.blinds[blindIndex].skipTagId;
  if (run.phase !== 'blind_select' || blindIndex !== run.activeBlindIndex || blindIndex === 2 || !tag) return run;

  const nextIndex = blindIndex === 0 ? 1 : 2;
  const next: RunState = {
    ...run,
    blinds: updateBlind(run, blindIndex, { skipped: true }),
    activeBlindIndex: nextIndex,
    targetScore: run.blinds[nextIndex].targetScore,
  };
  switch (tag) {
    case 'cash_stash':
      return { ...next, money: run.money + CASH_STASH_AMOUNT, totalMoneyEarned: run.totalMoneyEarned + CASH_STASH_AMOUNT };
    case 'pearl_rain':
      return { ...next, pearls: run.pearls + PEARL_RAIN_AMOUNT };
    case 'chart_surge': {
      const familyLevels = { ...run.familyLevels };
      const families = Object.keys(familyLevels) as FishFamily[];
      const first = pickOne(families, rng);
      const second = pickOne(families.filter((f) => f !== first), rng);
      familyLevels[first] += 1;
      familyLevels[second] += 1;
      return { ...next, familyLevels };
    }
    case 'mythic_capsule':
      return { ...next, pearls: run.pearls + 3 };
    case 'free_rerolls':
    case 'poly_next':
      return { ...next, pendingTags: [...run.pendingTags, tag] };
  }
}

export function applySkipTagToMeta(meta: MetaProfile, tagId: TideTagId): MetaProfile {
  switch (tagId) {
    case 'pearl_rain':
      return { ...meta, pearls: meta.pearls + PEARL_RAIN_AMOUNT };
    case 'mythic_capsule':
      return {
        ...meta,
        pearls: meta.pearls + 3,
        goldenTickets: meta.goldenTickets + 1,
      };
    default:
      return meta;
  }
}

// -------------------------------------------------------------- fish rolling

function rollSpecies(
  tide: number,
  meta: MetaProfile,
  luck: number,
  opts: {
    scent: boolean;
    rareOnly: boolean;
    locationId?: LocationId;
    excludeSpecies?: ReadonlySet<FishSpeciesId>;
  },
  rng: () => number,
): FishSpecies {
  const tideFactor = 1 + 0.1 * (Math.min(tide, 12) - 1);
  const minIdx = opts.rareOnly ? RARITY_ORDER.indexOf('rare') : 0;
  const rarity = pickWeighted(
    opts.rareOnly ? RARITY_ORDER.filter(isRarePlus) : RARITY_ORDER,
    (r) => {
      if (!isRarePlus(r)) return SPAWN_RATES[r];
      const scentFactor = !opts.scent ? 1 : r === 'legendary' || r === 'mythic' ? 6 : 3;
      return SPAWN_RATES[r] * tideFactor * Math.max(0, 1 + luck) * scentFactor;
    },
    rng,
  );
  const pickFromPool = (pool: FishSpecies[]) => {
    const { locationId } = opts;
    return pickWeighted(
      pool,
      (f) =>
        f.dropWeight *
        (meta.collection[f.id] ? 1 : UNDISCOVERED_BIAS) *
        (locationId ? getLocationSpawnWeightMultiplier(f.family, locationId) : 1),
      rng,
    );
  };
  const startIdx = RARITY_ORDER.indexOf(rarity);
  const search = (respectExclude: boolean): FishSpecies | null => {
    const matches = (idx: number) =>
      FISH_LIST.filter(
        (f) =>
          f.rarity === RARITY_ORDER[idx] &&
          f.minTide <= tide &&
          (!respectExclude || !opts.excludeSpecies?.has(f.id)),
      );
    for (let i = startIdx; i >= minIdx; i--) {
      const pool = matches(i);
      if (pool.length > 0) return pickFromPool(pool);
    }
    for (let i = startIdx + 1; i < RARITY_ORDER.length; i++) {
      const pool = matches(i);
      if (pool.length > 0) return pickFromPool(pool);
    }
    return null;
  };
  // Search downward then upward while respecting exclusions; only repeat if the pool is exhausted.
  return search(true) ?? search(false) ?? FISH_LIST[0];
}

/**
 * `luckBonus` is the total Rare+ luck, as returned by `getTotalRarityLuck`.
 * When omitted, only the Aquarium's luck applies.
 */
export function spawnPondFish(
  tide: number,
  blindType: BlindType,
  meta: MetaProfile,
  leviathanActive = false,
  luckBonus = computeAquariumAuras(meta).rarityLuck,
  rng: () => number = Math.random,
  expansion?: ExpansionContext,
  excludeSpecies?: ReadonlySet<FishSpeciesId>,
): PondFishEntity[] {
  const count = blindType === 'calm' ? 7 : 8;
  const used = new Set<FishSpeciesId>(excludeSpecies);
  return Array.from({ length: count }, (_, i) => {
    const species = rollSpecies(
      tide, meta, luckBonus,
      {
        scent: leviathanActive,
        rareOnly: false,
        locationId: expansion?.locationId,
        excludeSpecies: used,
      },
      rng,
    );
    used.add(species.id);
    const dir = rng() < 0.5 ? -1 : 1;
    return {
      id: makeUid('pond'),
      speciesId: species.id,
      rarity: species.rarity,
      family: species.family,
      // One lane per fish keeps shadows from stacking up.
      x: 0.1 + (0.8 * (i + rng())) / count,
      y: 0.25 + 0.6 * rng(),
      vx: dir * (0.02 + 0.04 * rng()),
      vy: (rng() - 0.5) * 0.02,
      size: round2(0.8 + RARITY_ORDER.indexOf(species.rarity) * 0.15 + rng() * 0.2),
      dir,
      glint: isRarePlus(species.rarity),
      phase: rng() * Math.PI * 2,
    };
  });
}

/** The Leviathan punishes small fish, so its waters hold more big ones. */
const waterLuck = (run: RunState, meta: MetaProfile, expansion?: ExpansionContext): number =>
  getTotalRarityLuck(run, meta, expansion?.activeRelicRodId) + (run.activeBossRuleId === 'leviathan' ? 0.75 : 0);

function spawnPondForRun(
  run: RunState,
  meta: MetaProfile,
  extraLuck: number,
  rng: () => number,
  expansion?: ExpansionContext,
): PondFishEntity[] {
  const excluded = new Set(run.caughtPondSpecies ?? []);
  const pond = spawnPondFish(
    run.tide,
    run.blinds[run.activeBlindIndex].type,
    meta,
    run.activeBuffs.leviathanScentActive,
    waterLuck(run, meta, expansion) + extraLuck,
    rng,
    expansion,
    excluded,
  );
  // Every other lane, so a thin pond is still spread out.
  return run.activeBossRuleId === 'famine' ? pond.filter((_, i) => i % 2 === 0) : pond;
}

export function useChum(
  run: RunState,
  meta: MetaProfile,
  rng: () => number = Math.random,
  expansion?: ExpansionContext,
): RunState {
  if (run.phase !== 'fishing' || run.chumRemaining <= 0) return run;
  let pondFish = spawnPondForRun({ ...run, caughtPondSpecies: [] }, meta, 0.6, rng, expansion);
  if (!pondFish.some((f) => f.glint)) {
    // Chum always attracts at least one Rare or better fish without duplicating another shadow.
    const lucky = Math.floor(rng() * pondFish.length);
    const otherIds = new Set(pondFish.filter((_, i) => i !== lucky).map((f) => f.speciesId));
    const species = rollSpecies(
      run.tide, meta, waterLuck(run, meta, expansion),
      { scent: false, rareOnly: true, locationId: expansion?.locationId, excludeSpecies: otherIds },
      rng,
    );
    pondFish = pondFish.map((f, i) =>
      i === lucky
        ? { ...f, speciesId: species.id, rarity: species.rarity, family: species.family, glint: true, size: f.size + 0.3 }
        : f,
    );
  }
  return { ...run, chumRemaining: run.chumRemaining - 1, pondFish, caughtPondSpecies: [] };
}

/** 0-based index of the cast in progress. */
const getCastIndex = (run: RunState): number => run.maxCasts - run.castsRemaining;

export function rollFishForCast(
  run: RunState,
  meta: MetaProfile,
  spotBonus: boolean,
  castTier: CastTier,
  rng: () => number = Math.random,
  expansion?: ExpansionContext,
): CastFishResult {
  const buffs = run.activeBuffs;
  const rareOnly = buffs.nextCastGuaranteedRare;
  const excluded = new Set(run.caughtPondSpecies ?? []);

  // Aiming at a shadow usually hooks that fish. Otherwise, landing on one usually hooks
  // something that is really in the pond.
  const aimed = spotBonus && expansion?.targetedSpeciesId ? FISH_BY_ID[expansion.targetedSpeciesId] : undefined;
  const canHookAimed =
    aimed !== undefined && !excluded.has(aimed.id) && (!rareOnly || isRarePlus(aimed.rarity));
  const headSweetSpot = canHookAimed && expansion?.headSweetSpot === true;
  const candidates = spotBonus
    ? run.pondFish.filter((f) => !excluded.has(f.speciesId) && (!rareOnly || isRarePlus(f.rarity)))
    : [];
  let species: FishSpecies;
  if (canHookAimed && rng() < (headSweetSpot ? HEAD_SWEET_SPOT_HOOK_CHANCE : TARGETED_HOOK_CHANCE)) {
    species = aimed;
  } else if (candidates.length > 0 && rng() < 0.7) {
    species = FISH_BY_ID[pickWeighted(candidates, (f) => (f.glint ? 1.5 : 1), rng).speciesId];
  } else {
    const tierLuck = castTier === 3 ? 0.3 : castTier === 2 ? 0.1 : 0;
    const spotLuck = (spotBonus ? 0.2 : 0) + (headSweetSpot ? HEAD_SWEET_SPOT_LUCK : 0);
    const luck = waterLuck(run, meta, expansion) + tierLuck + spotLuck;
    species = rollSpecies(
      run.tide, meta, luck,
      { scent: buffs.leviathanScentActive, rareOnly, locationId: expansion?.locationId, excludeSpecies: excluded },
      rng,
    );
  }

  const weightFactor = (1 + computeAquariumAuras(meta).weightBonus) * buffs.nextCastWeightBoost;
  const weightKg = Math.max(0.01, round2(rollWeightKg(species, rng) * weightFactor));
  const edition = buffs.nextCastPoly ? 'polychrome' : rollEdition(rng, editionBonusChance(run.lures, meta));
  return {
    species,
    weightKg,
    edition: getForcedEdition(expansion?.activeRelicRodId, run.totalFishCaught, edition) ?? edition,
    percentile: computeWeightPercentile(species, weightKg),
  };
}

// ------------------------------------------------------------------ catches

export function recordCatchInMeta(
  meta: MetaProfile,
  species: FishSpecies,
  weightKg: number,
  scoreValue: number,
): {
  nextMeta: MetaProfile;
  isNewSpecies: boolean;
  isNewWeightRecord: boolean;
  isNewScoreRecord: boolean;
  starRank: number;
} {
  const existing = meta.collection[species.id];
  const caughtCount = (existing?.caughtCount ?? 0) + 1;
  const starRank = Math.max(existing?.starRank ?? 1, computeStarRank(caughtCount, species.rarity));
  const entry: CollectionEntry = {
    speciesId: species.id,
    caughtCount,
    starRank,
    bestWeightKg: Math.max(existing?.bestWeightKg ?? 0, weightKg),
    bestScore: Math.max(existing?.bestScore ?? 0, scoreValue),
    firstCaughtAt: existing?.firstCaughtAt ?? Date.now(),
  };
  return {
    nextMeta: {
      ...meta,
      collection: { ...meta.collection, [species.id]: entry },
      totalCatches: meta.totalCatches + 1,
      bestSingleCatchScore: Math.max(meta.bestSingleCatchScore, scoreValue),
    },
    isNewSpecies: !existing,
    isNewWeightRecord: weightKg > (existing?.bestWeightKg ?? 0),
    isNewScoreRecord: scoreValue > (existing?.bestScore ?? 0),
    starRank,
  };
}

function clearBlind(run: RunState, interestCap: number): RunState {
  const blind = run.blinds[run.activeBlindIndex];
  const interestEarned = Math.min(interestCap, Math.floor(run.money / 5));
  const unusedCastBonus = run.castsRemaining * CASH_PER_UNUSED_CAST;
  const summary: BlindClearSummary = {
    blindType: blind.type,
    blindName: blind.name,
    targetScore: run.targetScore,
    achievedScore: run.roundScore,
    baseReward: blind.moneyReward,
    interestEarned,
    unusedCastBonus,
    pearlsEarned: blind.pearlReward,
    totalMoneyEarned: blind.moneyReward + interestEarned + unusedCastBonus,
  };
  const isVictory = run.tide === FINAL_TIDE && blind.type === 'boss' && !run.endless;
  return {
    ...run,
    phase: isVictory ? 'victory' : 'blind_clear',
    blinds: updateBlind(run, run.activeBlindIndex, { cleared: true }),
    money: run.money + summary.totalMoneyEarned,
    totalMoneyEarned: run.totalMoneyEarned + summary.totalMoneyEarned,
    pearls: run.pearls + blind.pearlReward,
    activeBuffs: { ...run.activeBuffs, leviathanScentActive: false },
    lastClearSummary: summary,
  };
}

/**
 * Scores a landed fish and spends the cast. `runsPlayed` counts a run at its
 * first catch, because a run can end on a snap, which has no access to meta.
 */
export function applyCatchToRun(
  run: RunState,
  meta: MetaProfile,
  castFish: CastFishResult,
  performance: CatchPerformance,
  rng: () => number = Math.random,
  expansion?: ExpansionContext,
): { nextRun: RunState; nextMeta: MetaProfile; caught: CaughtFish; breakdown: ScoringBreakdown } {
  const { species, weightKg, percentile } = castFish;
  const { locationId, equippedHatId = null, activeRelicRodId = null, waterMatchedBait, runBestWeights } = expansion ?? {};
  const castIndexInBlind = getCastIndex(run);
  // Usually already forced by rollFishForCast. Repeated so the caught fish always matches its score.
  const edition = getForcedEdition(activeRelicRodId, run.totalFishCaught, castFish.edition) ?? castFish.edition;
  const castsRemaining = Math.max(0, run.castsRemaining - 1);
  // Score depends on rank and records, neither of which depends on the score.
  const preview = recordCatchInMeta(meta, species, weightKg, 0);

  const breakdown = evaluateCatchScore({
    species,
    weightKg,
    edition,
    starRank: preview.starRank,
    performance,
    livewell: run.livewell,
    lures: run.lures,
    baits: run.baits,
    familyLevels: run.familyLevels,
    aquariumAuras: computeAquariumAuras(meta),
    aquariumCount: meta.aquariumSlots.filter(Boolean).length,
    charmMultX: computeMetaCharmBonuses(meta).multX,
    bossRuleId: run.activeBossRuleId,
    castsRemainingAfter: castsRemaining,
    chumRemaining: run.chumRemaining,
    isNewWeightRecord: preview.isNewWeightRecord,
    isNewRunWeightRecord: runBestWeights
      ? weightKg > (runBestWeights[species.id] ?? 0)
      : preview.isNewWeightRecord,
    echoActive: run.activeBuffs.nextCastEcho,
    money: run.money,
    rng,
    locationId,
    equippedHatId,
    activeRelicRodId,
    waterMatchedBait,
    castIndexInBlind,
    totalFishCaught: run.totalFishCaught,
  });
  const points = breakdown.totalPoints;
  const record = recordCatchInMeta(meta, species, weightKg, points);

  const caught: CaughtFish = {
    uid: makeUid('fish'),
    speciesId: species.id,
    name: species.name,
    family: species.family,
    rarity: species.rarity,
    edition,
    weightKg,
    percentile,
    starRank: record.starRank,
    isNewSpecies: record.isNewSpecies,
    isNewWeightRecord: record.isNewWeightRecord,
    isNewScoreRecord: record.isNewScoreRecord,
    scoreValue: points,
    moneyEarned: breakdown.moneyEarned,
    pearlsEarned: breakdown.pearlsEarned,
    caughtAtTide: run.tide,
  };
  // A stray duplicate call after the blind has ended must not pay out twice.
  if (run.phase !== 'fishing') return { nextRun: run, nextMeta: meta, caught, breakdown };

  const isBest = points > run.bestCatchScore;
  const prevCaught = run.caughtPondSpecies ?? [];
  const nextCaughtPondSpecies = prevCaught.includes(species.id)
    ? prevCaught
    : [...prevCaught, species.id];
  let nextRun: RunState = {
    ...run,
    roundScore: run.roundScore + points,
    castsRemaining,
    money: Math.max(0, run.money + breakdown.moneyEarned),
    pearls: run.pearls + breakdown.pearlsEarned,
    lures: breakdown.updatedLures,
    livewell: [...run.livewell, caught],
    activeBuffs: consumeCastBuffs(run.activeBuffs),
    pondFish: run.pondFish.filter((f) => f.speciesId !== species.id),
    caughtPondSpecies: nextCaughtPondSpecies,
    totalFishCaught: run.totalFishCaught + 1,
    bestCatchScore: isBest ? points : run.bestCatchScore,
    bestCatchSpeciesId: isBest ? species.id : run.bestCatchSpeciesId,
    totalMoneyEarned: run.totalMoneyEarned + Math.max(0, breakdown.moneyEarned),
    lastSnapProtected: false,
    catchesThisRunByRarity: {
      ...run.catchesThisRunByRarity,
      [species.rarity]: run.catchesThisRunByRarity[species.rarity] + 1,
    },
  };
  if (nextRun.roundScore >= nextRun.targetScore) nextRun = clearBlind(nextRun, getInterestCap(equippedHatId, meta));
  else if (castsRemaining <= 0) nextRun = { ...nextRun, phase: 'gameover' };

  return {
    nextRun,
    nextMeta: {
      ...record.nextMeta,
      pearls: meta.pearls + (nextRun.pearls - run.pearls),
      bestRunTide: Math.max(meta.bestRunTide, run.tide),
      runsPlayed: meta.runsPlayed + (run.totalFishCaught === 0 ? 1 : 0),
      runsWon: meta.runsWon + (nextRun.phase === 'victory' ? 1 : 0),
    },
    caught,
    breakdown,
  };
}

export function applySnapToRun(
  run: RunState,
  activeRelicRodId?: RelicRodId | null,
): { nextRun: RunState; protectedByLure: boolean } {
  if (run.phase !== 'fishing') return { nextRun: run, protectedByLure: false };

  const insured = run.lures.findIndex((l, i) => {
    const target = resolveLureIndex(run.lures, i);
    return target !== null && run.lures[target].id === 'snap_insurance' && l.scalingValue > 0;
  });
  if (insured >= 0) {
    const lures = run.lures.map((l, i) => (i === insured ? { ...l, scalingValue: 0 } : l));
    return { nextRun: { ...run, lures, lastSnapProtected: true }, protectedByLure: true };
  }

  const { snapEndsBlind } = getPassiveGearEffects(null, activeRelicRodId ?? null);
  const castsRemaining = snapEndsBlind ? 0 : Math.max(0, run.castsRemaining - 1);
  return {
    nextRun: {
      ...run,
      castsRemaining,
      activeBuffs: consumeCastBuffs(run.activeBuffs),
      snapCount: run.snapCount + 1,
      lastSnapProtected: false,
      phase: castsRemaining <= 0 ? 'gameover' : 'fishing',
    },
    protectedByLure: false,
  };
}

// --------------------------------------------------------------------- shop

const LURE_SHOP_WEIGHT: Record<Rarity, number> = {
  common: 40,
  uncommon: 32,
  rare: 18,
  epic: 8,
  legendary: 2.5,
  mythic: 0,
};

function rollShopItems(
  run: RunState,
  meta: MetaProfile,
  rng: () => number,
  forceFirstLurePoly = false,
): ShopItem[] {
  const items: ShopItem[] = [];
  const taken = new Set<LureId>(run.lures.map((l) => l.id));
  for (let i = 0; i < 3; i++) {
    const pool = LURE_LIST.filter((l) => !taken.has(l.id));
    const def = pickWeighted(
      pool,
      (l) => LURE_SHOP_WEIGHT[l.rarity] * (isRarePlus(l.rarity) ? 1 + 0.12 * (Math.min(run.tide, 10) - 1) : 1),
      rng,
    );
    taken.add(def.id);
    const isTaggedPoly = forceFirstLurePoly && i === 0;
    const edition = isTaggedPoly ? 'polychrome' : rollEdition(rng, editionBonusChance(run.lures, meta));
    items.push({
      itemId: makeUid('shop'), kind: 'lure', refId: def.id, edition, name: def.name, rarity: def.rarity,
      price: isTaggedPoly ? def.price : def.price + EDITION_PRICE[edition], shortDesc: def.shortDesc, sold: false,
    });
  }

  let baits = BAIT_LIST;
  for (let i = 0; i < 2; i++) {
    const bait = pickWeighted(baits, (b) => LURE_SHOP_WEIGHT[b.rarity], rng);
    baits = baits.filter((b) => b !== bait);
    items.push({
      itemId: makeUid('shop'), kind: 'bait', refId: bait.id, name: bait.name, rarity: bait.rarity,
      price: bait.price, shortDesc: bait.shortDesc, sold: false,
    });
  }

  const charts = TIDE_CHART_LIST.filter((c) => c.family !== 'leviathan' || run.tide >= 3);
  const chart = pickOne(charts, rng);
  items.push({
    itemId: makeUid('shop'), kind: 'chart', refId: chart.id, name: chart.name,
    rarity: chart.family === 'leviathan' ? 'rare' : 'common',
    // Each level already owned adds $1, so one family cannot snowball for free.
    price: chart.price + run.familyLevels[chart.family] - 1, shortDesc: chart.shortDesc, sold: false,
  });
  return items;
}

/** Reads shop tags from `pendingTags`. `openShopAfterClear` is what spends them. */
export function buildShopState(
  run: RunState,
  meta: MetaProfile,
  rng: () => number = Math.random,
): ShopState {
  return {
    items: rollShopItems(run, meta, rng, run.pendingTags.includes('poly_next')),
    rerollCost: BASE_REROLL_COST,
    rerollsUsed: 0,
    freeRerolls: run.pendingTags.filter((t) => t === 'free_rerolls').length * FREE_REROLL_TAG_AMOUNT,
  };
}

export function openShopAfterClear(run: RunState, meta: MetaProfile, rng: () => number = Math.random): RunState {
  if (run.phase !== 'blind_clear') return run;
  const pendingTags = run.pendingTags.filter((t) => t !== 'free_rerolls');
  // Each shop spends one Prism Tag, so a second one waits its turn.
  const polyIndex = pendingTags.indexOf('poly_next');
  if (polyIndex >= 0) pendingTags.splice(polyIndex, 1);
  return { ...run, phase: 'shop', shop: buildShopState(run, meta, rng), pendingTags };
}

export function buyShopItem(
  run: RunState,
  meta: MetaProfile,
  itemId: string,
): { nextRun: RunState; nextMeta: MetaProfile; ok: boolean } {
  const refused = { nextRun: run, nextMeta: meta, ok: false };
  const item = run.shop?.items.find((i) => i.itemId === itemId);
  if (!run.shop || !item || item.sold || run.money < item.price) return refused;

  const nextRun: RunState = {
    ...run,
    money: run.money - item.price,
    shop: { ...run.shop, items: run.shop.items.map((i) => (i === item ? { ...i, sold: true } : i)) },
  };
  if (item.kind === 'lure') {
    if (run.lures.length >= run.lureSlots) return refused;
    nextRun.lures = [...run.lures, createOwnedLure(item.refId as LureId, item.edition)];
  } else if (item.kind === 'bait') {
    if (run.baits.length >= run.baitSlots) return refused;
    nextRun.baits = [...run.baits, item.refId as BaitId];
  } else {
    const { family } = TIDE_CHART_BY_ID[item.refId];
    nextRun.familyLevels = { ...run.familyLevels, [family]: run.familyLevels[family] + 1 };
  }
  return { nextRun, nextMeta: meta, ok: true };
}

export function rerollShop(run: RunState, meta: MetaProfile, rng: () => number = Math.random): RunState {
  const { shop } = run;
  if (!shop) return run;
  const isFree = shop.freeRerolls > 0;
  if (!isFree && run.money < shop.rerollCost) return run;
  return {
    ...run,
    money: isFree ? run.money : run.money - shop.rerollCost,
    shop: {
      ...shop,
      items: rollShopItems(run, meta, rng, false),
      rerollsUsed: shop.rerollsUsed + 1,
      freeRerolls: isFree ? shop.freeRerolls - 1 : 0,
      rerollCost: isFree ? shop.rerollCost : shop.rerollCost + 1,
    },
  };
}

export function sellLure(run: RunState, instanceId: string): RunState {
  const lure = run.lures.find((l) => l.instanceId === instanceId);
  if (!lure) return run;
  const value = lureSellValue(lure.id, lure.edition);
  return {
    ...run,
    lures: run.lures.filter((l) => l !== lure),
    money: run.money + value,
    totalMoneyEarned: run.totalMoneyEarned + value,
  };
}

export function reorderLures(run: RunState, fromIdx: number, toIdx: number): RunState {
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < run.lures.length;
  if (!inRange(fromIdx) || !inRange(toIdx) || fromIdx === toIdx) return run;
  const lures = [...run.lures];
  const [moved] = lures.splice(fromIdx, 1);
  lures.splice(toIdx, 0, moved);
  return { ...run, lures };
}

// --------------------------------------------------------------------- bait

/** Uses a bait. Baits that would do nothing right now are kept instead of wasted. */
export function activateBait(
  run: RunState,
  meta: MetaProfile,
  baitSlotIdx: number,
  rng: () => number = Math.random,
  expansion?: ExpansionContext,
): { nextRun: RunState; nextMeta: MetaProfile } {
  const unchanged = { nextRun: run, nextMeta: meta };
  const baitId = run.baits[baitSlotIdx];
  if (!baitId || !BAIT_BY_ID[baitId]) return unchanged;

  let next: RunState = { ...run, baits: run.baits.filter((_, i) => i !== baitSlotIdx) };
  let nextMeta: MetaProfile = meta;
  const buff = (patch: Partial<ActiveBuffs>): RunState => ({
    ...next,
    activeBuffs: { ...next.activeBuffs, ...patch },
  });
  const earn = (amount: number): RunState => ({
    ...next,
    money: next.money + amount,
    totalMoneyEarned: next.totalMoneyEarned + amount,
  });

  switch (baitId) {
    case 'bloodworm':
      next = buff({ nextCastGuaranteedRare: true });
      break;
    case 'prism_scale':
      next = buff({ nextCastPoly: true });
      break;
    case 'lead_sinker':
      next = buff({ nextCastWeightBoost: next.activeBuffs.nextCastWeightBoost * 1.6 });
      break;
    case 'echo_sonar':
      next = buff({ nextCastEcho: true });
      break;
    case 'turbo_reel':
      next = buff({ nextCastTurboReel: true });
      break;
    case 'leviathan_scent':
      next = buff({ leviathanScentActive: true });
      if (next.phase === 'fishing') next = { ...next, pondFish: spawnPondForRun(next, meta, 0, rng, expansion) };
      break;
    case 'lucky_chum':
      // Chum refills at the start of each blind, so it is only worth using mid-blind.
      if (run.phase !== 'fishing') return unchanged;
      next = { ...next, chumRemaining: next.chumRemaining + 2, maxChum: Math.max(next.maxChum, next.chumRemaining + 2) };
      break;
    case 'midas_hook':
      if (run.money <= 0) return unchanged;
      next = earn(Math.min(MIDAS_CAP, run.money));
      break;
    case 'tide_pearl':
      next = { ...next, pearls: next.pearls + 3 };
      nextMeta = { ...meta, pearls: meta.pearls + 3 };
      break;
    case 'clone_jar': {
      if (run.lures.length >= run.lureSlots) {
        next = earn(LURE_BAR_FULL_CLONE_CASH);
        break;
      }
      if (run.lures.length === 0) return unchanged;
      const original = pickOne(run.lures, rng);
      next = { ...next, lures: [...run.lures, { ...original, instanceId: makeUid('lure') }] };
      break;
    }
  }

  next = {
    ...next,
    lures: next.lures.map((l) => (l.id === 'bait_hoarder' ? { ...l, scalingValue: l.scalingValue + BAIT_HOARDER_GROWTH } : l)),
  };
  return { nextRun: next, nextMeta };
}

// -------------------------------------------------------------- progression

function moveToTide(run: RunState, tide: number, rng: () => number, targetMult: number): RunState {
  const blinds = scaleBlindsForDaily(generateTideBlinds(tide, rng), targetMult);
  return { ...run, tide, blinds, activeBlindIndex: 0, targetScore: blinds[0].targetScore };
}

/** `targetMult` is the Daily Challenge multiplier, applied when a new tide begins. */
export function advanceFromShop(run: RunState, rng: () => number = Math.random, targetMult = 1): RunState {
  if (run.phase !== 'shop') return run;
  const next: RunState = {
    ...run,
    phase: 'blind_select',
    shop: null,
    activeBossRuleId: null,
    roundScore: 0,
    livewell: [],
    pondFish: [],
    caughtPondSpecies: [],
  };
  if (run.activeBlindIndex === 2) return moveToTide(next, run.tide + 1, rng, targetMult);
  const nextIndex = run.activeBlindIndex === 0 ? 1 : 2;
  return { ...next, activeBlindIndex: nextIndex, targetScore: run.blinds[nextIndex].targetScore };
}

export function enterEndlessMode(run: RunState, rng: () => number = Math.random, targetMult = 1): RunState {
  if (run.phase !== 'victory') return run;
  return moveToTide(
    {
      ...run,
      phase: 'blind_select',
      endless: true,
      activeBossRuleId: null,
      roundScore: 0,
      livewell: [],
      pondFish: [],
      caughtPondSpecies: [],
    },
    run.tide + 1,
    rng,
    targetMult,
  );
}

/** Only caught species can be displayed, one slot each. Placing a displayed fish moves it. */
export function setAquariumSlot(
  meta: MetaProfile,
  slotIdx: number,
  speciesId: FishSpeciesId | null,
): MetaProfile {
  if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= meta.aquariumSlots.length) return meta;
  if (speciesId && !meta.collection[speciesId]) return meta;
  return {
    ...meta,
    aquariumSlots: meta.aquariumSlots.map((id, i) => {
      if (i === slotIdx) return speciesId;
      return speciesId && id === speciesId ? null : id;
    }),
  };
}

/** A Relic Rod's luck and sweet zone add to the starting rod's, like its Chum does. */
export function getTotalRarityLuck(
  run: RunState,
  meta: MetaProfile,
  activeRelicRodId?: RelicRodId | null,
): number {
  return (
    ROD_BY_ID[run.rodId].rarityLuckBonus +
    (activeRelicRodId ? RELIC_ROD_BY_ID[activeRelicRodId].rarityLuckBonus : 0) +
    computeAquariumAuras(meta).rarityLuck +
    computeMetaCharmBonuses(meta).rarityLuck +
    0.5 * countActiveLures(run.lures, 'mythic_magnet')
  );
}

/** Rod, Aquarium and boss effects. The ReelBar adds Turbo Reel itself through `turboActive`. */
export function getTotalSweetZoneBonus(
  run: RunState,
  meta: MetaProfile,
  activeRelicRodId?: RelicRodId | null,
): number {
  return (
    ROD_BY_ID[run.rodId].sweetZoneBonus +
    (activeRelicRodId ? RELIC_ROD_BY_ID[activeRelicRodId].sweetZoneBonus : 0) +
    computeAquariumAuras(meta).sweetZoneBonus +
    computeMetaCharmBonuses(meta).sweetZoneBonus -
    (run.activeBossRuleId === 'heavy_swell' ? HEAVY_SWELL_PENALTY : 0)
  );
}
