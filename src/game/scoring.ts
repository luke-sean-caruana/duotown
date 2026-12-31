import { TIDE_CHART_LIST } from '../data/catalog';
import { FAMILY_LABELS, RARITY_ORDER } from '../data/fish';
import { LURE_BY_ID } from '../data/lures';
import { evaluateHatAndRodEffects, isMultBonusSuppressed } from '../expansion/bossUnlocks';
import type { HatId, LocationId, RelicRodId } from '../expansion/types';
import type {
  AquariumAuraSummary,
  BaitId,
  BossRuleId,
  CatchPerformance,
  CaughtFish,
  ComboResult,
  Edition,
  FishFamily,
  FishSpecies,
  FishSpeciesId,
  LureId,
  OwnedLure,
  Rarity,
  ScoringBreakdown,
  ScoringStep,
} from '../types/game';

export const EDITION_SCORE_FOIL = 50;
export const EDITION_MULT_HOLO = 10;
export const EDITION_XMULT_POLY = 1.5;
export const SWEET_STREAK_CAP = 10;
export const WATER_MATCH_XMULT = 1.5;
export const POWER_CAST_MULT = 2;
export const TROPHY_CAST_XMULT = 1.4;
/** Kraken Tax only bites while the player holds at least this much. */
export const KRAKEN_TAX_THRESHOLD = 5;

const EDITION_LABELS: Record<Edition, string> = {
  standard: 'Standard',
  foil: 'Foil',
  holo: 'Holo',
  polychrome: 'Polychrome',
};

/** Trims floating-point dust so displayed and multiplied values agree. */
const tidy = (n: number): number => Math.round(n * 10_000) / 10_000;

const rarityAtLeast = (rarity: Rarity, floor: Rarity): boolean =>
  RARITY_ORDER.indexOf(rarity) >= RARITY_ORDER.indexOf(floor);

/** Blueprint Jigs resolve to the lure they copy. A Jig with nothing to copy resolves to null. */
export function resolveLureIndex(lures: OwnedLure[], index: number): number | null {
  // The target only ever moves right, so chained Jigs always terminate.
  for (let i = index; i < lures.length; i++) {
    if (lures[i].id !== 'blueprint_jig') return i;
  }
  return null;
}

/** How many owned lures act as `id`, counting Blueprint Jig copies. */
export function countActiveLures(lures: OwnedLure[], id: LureId): number {
  return lures.filter((_, i) => {
    const target = resolveLureIndex(lures, i);
    return target !== null && lures[target].id === id;
  }).length;
}

export function detectCombos(
  livewell: CaughtFish[],
  pendingFish: { speciesId: FishSpeciesId; family: FishFamily; rarity: Rarity; weightKg: number },
): ComboResult[] {
  const combos: ComboResult[] = [];
  const previous = livewell.at(-1);
  const beforePrevious = livewell.at(-2);

  if (livewell.some((f) => f.speciesId === pendingFish.speciesId)) {
    combos.push({ id: 'pair', name: 'Twins', scoreBonus: 15, multBonus: 1, multFactor: 1, shortDesc: 'Same species as another catch in these waters' });
  }
  if (livewell.filter((f) => f.family === pendingFish.family).length >= 2) {
    combos.push({ id: 'school', name: 'School', scoreBonus: 25, multBonus: 2, multFactor: 1, shortDesc: '3 or more fish of one family' });
  }
  if (livewell.length >= 3) {
    combos.push({ id: 'full_cooler', name: 'Brimming Livewell', scoreBonus: 20, multBonus: 2, multFactor: 1, shortDesc: '4 or more fish in the Livewell' });
  }
  if (
    previous &&
    beforePrevious &&
    pendingFish.weightKg > previous.weightKg &&
    previous.weightKg > beforePrevious.weightKg
  ) {
    combos.push({ id: 'heavy_chain', name: 'Heavy Chain', scoreBonus: 30, multBonus: 1, multFactor: 1, shortDesc: '3 catches in a row, each heavier than the last' });
  }
  if (
    previous &&
    RARITY_ORDER.indexOf(pendingFish.rarity) > RARITY_ORDER.indexOf(previous.rarity)
  ) {
    combos.push({ id: 'rarity_climb', name: 'Rarity Climb', scoreBonus: 10, multBonus: 1, multFactor: 1, shortDesc: 'Rarer than your last catch' });
  }
  if (new Set([...livewell.map((f) => f.family), pendingFish.family]).size >= 4) {
    combos.push({ id: 'rainbow_haul', name: 'Rainbow Haul', scoreBonus: 0, multBonus: 0, multFactor: 1.5, shortDesc: '4 or more different families' });
  }
  return combos;
}

export interface EvaluateCatchParams {
  species: FishSpecies;
  weightKg: number;
  edition: Edition;
  starRank: number;
  performance: CatchPerformance;
  livewell: CaughtFish[];
  lures: OwnedLure[];
  baits: BaitId[];
  familyLevels: Record<FishFamily, number>;
  aquariumAuras: AquariumAuraSummary;
  aquariumCount: number;
  charmMultX?: number;
  bossRuleId: BossRuleId | null;
  castsRemainingAfter: number;
  chumRemaining: number;
  isNewWeightRecord: boolean;
  /** Heaviest of its species this run, for Trophy Scale. Falls back to `isNewWeightRecord`. */
  isNewRunWeightRecord?: boolean;
  echoActive: boolean;
  /** Money held before the catch, for Kraken Tax. Treated as rich when omitted. */
  money?: number;
  rng?: () => number;
  /** Where the fish was caught. Scoring reads the bait match from `waterMatchedBait`. */
  locationId?: LocationId;
  equippedHatId?: HatId | null;
  activeRelicRodId?: RelicRodId | null;
  /** True when the bait used on this cast suits the current water. */
  waterMatchedBait?: boolean;
  /** 0-based. Falls back to the number of fish already landed this blind. */
  castIndexInBlind?: number;
  /** Fish landed this run before this one. Falls back to `castIndexInBlind`. */
  totalFishCaught?: number;
}

type StepSource = Pick<ScoringStep, 'sourceType' | 'sourceId' | 'label'>;
type StepEffect = Pick<
  ScoringStep,
  'scoreDelta' | 'multDelta' | 'multFactor' | 'moneyDelta' | 'pearlDelta'
>;

export function evaluateCatchScore(params: EvaluateCatchParams): ScoringBreakdown {
  const {
    species, weightKg, starRank, performance, livewell, lures, baits, familyLevels,
    aquariumAuras: auras, aquariumCount, charmMultX, bossRuleId, castsRemainingAfter, chumRemaining,
    isNewWeightRecord, isNewRunWeightRecord = isNewWeightRecord, echoActive, money = Infinity, rng = Math.random,
    equippedHatId = null, activeRelicRodId = null, waterMatchedBait = false,
    castIndexInBlind = livewell.length, totalFishCaught,
  } = params;
  const { family, rarity } = species;

  const gear =
    equippedHatId || activeRelicRodId
      ? evaluateHatAndRodEffects({
          hatId: equippedHatId,
          relicRodId: activeRelicRodId,
          family,
          rarity,
          weightKg,
          edition: params.edition,
          castIndexInBlind,
          totalCastsThisBlind: castIndexInBlind + 1 + castsRemainingAfter,
          // Omitted money means "rich" for Kraken Tax only. Hats must not turn it into Mult.
          money: Number.isFinite(money) ? money : 0,
          sweetStreak: performance.sweetStreak,
          totalFishCaught,
        })
      : null;
  const edition = gear?.forceEdition ?? params.edition;
  const noMultBonus = isMultBonusSuppressed(equippedHatId, family, rarity);

  const steps: ScoringStep[] = [];
  let score = 0;
  let mult = 0;
  let moneyEarned = 0;
  let pearlsEarned = 0;

  /**
   * Applies Score, then +Mult, then xMult. Effects that change nothing are dropped
   * unless `keepEmpty` is set.
   */
  const emit = (source: StepSource, rawEffect: StepEffect, keepEmpty = false): void => {
    const effect = { ...rawEffect };
    // Choog Crown: non-Bog Commons keep Score and cash from these, but no Mult bonus.
    if (noMultBonus && ['lure', 'combo', 'aquarium'].includes(source.sourceType)) {
      if ((effect.multDelta ?? 0) > 0) delete effect.multDelta;
      if ((effect.multFactor ?? 1) > 1) delete effect.multFactor;
    }
    const step: ScoringStep = { ...source, runningScore: 0, runningMult: 0 };
    if (effect.scoreDelta) step.scoreDelta = tidy(effect.scoreDelta);
    if (effect.multDelta) step.multDelta = tidy(effect.multDelta);
    if (effect.multFactor !== undefined && effect.multFactor !== 1) step.multFactor = tidy(effect.multFactor);
    if (effect.moneyDelta) step.moneyDelta = effect.moneyDelta;
    if (effect.pearlDelta) step.pearlDelta = effect.pearlDelta;
    if (Object.keys(step).length === 5 && !keepEmpty) return;

    score = tidy(score + (step.scoreDelta ?? 0));
    mult = tidy((mult + (step.multDelta ?? 0)) * (step.multFactor ?? 1));
    moneyEarned += step.moneyDelta ?? 0;
    pearlsEarned += step.pearlDelta ?? 0;
    step.runningScore = score;
    step.runningMult = mult;
    steps.push(step);
  };

  // 1. Fish base
  const baseScore = species.baseScore * (echoActive ? 2 : 1);
  emit(
    { sourceType: 'fish', sourceId: species.id, label: echoActive ? `${species.name} (Echo)` : species.name },
    { scoreDelta: baseScore, multDelta: species.baseMult },
  );

  // 2. Tide Chart levels
  const chart = TIDE_CHART_LIST.find((c) => c.family === family);
  const extraLevels = Math.max(0, familyLevels[family] - 1);
  if (chart) {
    emit(
      { sourceType: 'family', sourceId: chart.id, label: `${FAMILY_LABELS[family]} Lv.${familyLevels[family]}` },
      { scoreDelta: chart.scoreBonus * extraLevels, multDelta: chart.multBonus * extraLevels },
    );
  }

  // 3. Star Rank
  const extraStars = Math.max(0, starRank - 1);
  emit(
    { sourceType: 'star', sourceId: 'star_rank', label: `Star Rank ${starRank}` },
    { scoreDelta: 15 * extraStars, multDelta: extraStars },
  );

  // 4. Weight: up to +50% of base Score at the species maximum, +100% for boosted giants
  const weightRatio =
    (weightKg - species.baseWeightMinKg) / (species.baseWeightMaxKg - species.baseWeightMinKg);
  const weightScore = Math.round(species.baseScore * 0.5 * Math.min(2, Math.max(0, weightRatio)));
  emit(
    { sourceType: 'fish', sourceId: 'weight', label: `${weightKg} kg` },
    { scoreDelta: weightScore },
  );

  // 5. Edition. Foil and Holo feed the xMult Lures; Polychrome is a finisher (step 11).
  const editionEffects: Record<Edition, StepEffect> = {
    standard: {},
    foil: { scoreDelta: EDITION_SCORE_FOIL },
    holo: { multDelta: EDITION_MULT_HOLO },
    polychrome: { multFactor: EDITION_XMULT_POLY },
  };
  const editionSource: StepSource = { sourceType: 'edition', sourceId: edition, label: EDITION_LABELS[edition] };
  if (edition !== 'polychrome') emit(editionSource, editionEffects[edition]);

  // 6. Skill
  const streak = Math.max(0, performance.sweetStreak);
  if (performance.perfectHook) {
    emit({ sourceType: 'skill', sourceId: 'perfect_hook', label: 'Perfect Hook' }, { scoreDelta: 15, multDelta: 1 });
  }
  emit(
    { sourceType: 'skill', sourceId: 'sweet_streak', label: 'Sweet Streak' },
    { scoreDelta: 2 * Math.min(SWEET_STREAK_CAP, streak) },
  );
  if (performance.headSweetSpot) {
    emit(
      { sourceType: 'skill', sourceId: 'head_sweet_spot', label: 'Head Sweet-Spot' },
      { scoreDelta: 20, multDelta: 1 },
    );
  } else if (performance.spotBonus) {
    emit({ sourceType: 'skill', sourceId: 'spot_bonus', label: 'On Target' }, { scoreDelta: 10 });
  }
  if (performance.castTier >= 2) {
    emit(
      { sourceType: 'skill', sourceId: 'cast_tier', label: performance.castTier === 3 ? 'Trophy Cast ×3' : 'Power Cast ×2' },
      { multDelta: POWER_CAST_MULT },
    );
  }

  // 7. Livewell Combos
  const combos = detectCombos(livewell, { speciesId: species.id, family, rarity, weightKg });
  for (const combo of combos) {
    emit(
      { sourceType: 'combo', sourceId: combo.id, label: combo.name },
      { scoreDelta: combo.scoreBonus, multDelta: combo.multBonus, multFactor: combo.multFactor },
    );
  }

  // 8. Aquarium auras. Fractional cash and pearls are paid as a chance.
  const payFraction = (value: number): number => {
    const whole = Math.floor(value);
    const chance = tidy(value - whole);
    return whole + (chance > 0 && rng() < chance ? 1 : 0);
  };
  emit(
    { sourceType: 'aquarium', sourceId: 'aquarium', label: 'Aquarium' },
    { scoreDelta: auras.scoreFlat, multDelta: auras.multFlat },
  );
  emit(
    { sourceType: 'aquarium', sourceId: `aquarium_${family}`, label: `Aquarium ${FAMILY_LABELS[family]}` },
    { scoreDelta: auras.familyScore[family] ?? 0, multDelta: auras.familyMult[family] ?? 0 },
  );
  emit({ sourceType: 'aquarium', sourceId: 'aquarium_x', label: 'Aquarium Glow' }, { multFactor: auras.multX });
  emit(
    { sourceType: 'aquarium', sourceId: 'aquarium_income', label: 'Aquarium Tickets' },
    { moneyDelta: payFraction(auras.cashPerCatch), pearlDelta: payFraction(auras.pearlBonus) },
  );
  if (charmMultX && charmMultX > 1) {
    emit(
      { sourceType: 'charm', sourceId: 'astral_compass', label: 'Astral Compass' },
      { multFactor: charmMultX },
    );
  }

  // 9. Lures, strictly left to right. Scaling lures grow once per catch, before
  // anything triggers, so copies and retriggers all read the same value.
  const isRarePlus = rarityAtLeast(rarity, 'rare');
  const updatedLures = lures.map((lure): OwnedLure => {
    if (lure.id === 'prism_feather') {
      return { ...lure, scalingValue: tidy(Math.max(1, lure.scalingValue) + (isRarePlus ? 0.1 : 0)) };
    }
    if (lure.id === 'trophy_scale') {
      return { ...lure, scalingValue: tidy(Math.max(1, lure.scalingValue) + (isNewRunWeightRecord ? 0.1 : 0)) };
    }
    return { ...lure };
  });

  const luckyChance = Math.min(1, (1 / 3) * 2 ** countActiveLures(lures, 'lucky_clover'));

  const retriggerFish = (source: StepSource, bonus: StepEffect = {}): void => {
    emit(
      { ...source, label: `${source.label}: ${species.name} again` },
      {
        scoreDelta: baseScore + weightScore + (chart?.scoreBonus ?? 0) * extraLevels + (bonus.scoreDelta ?? 0),
        multDelta: species.baseMult + (chart?.multBonus ?? 0) * extraLevels + (bonus.multDelta ?? 0),
      },
    );
  };

  const triggerLure = (index: number, isRetrigger: boolean): void => {
    const targetIndex = resolveLureIndex(updatedLures, index);
    if (targetIndex === null) return;
    const slot = updatedLures[index];
    const target = updatedLures[targetIndex];
    const name = LURE_BY_ID[target.id].name;
    const source: StepSource = {
      sourceType: 'lure',
      sourceId: slot.instanceId,
      label: `${isRetrigger ? 'Echo: ' : ''}${slot === target ? name : `Blueprint Jig: ${name}`}`,
    };
    const fire = (effect: StepEffect): void => emit(source, effect);

    switch (target.id) {
      case 'rusty_spoon': return fire({ scoreDelta: 30 });
      case 'heavy_lead': return fire({ scoreDelta: Math.min(150, Math.max(1, Math.round(weightKg * 5))) });
      case 'coral_crown': return family === 'reef' ? fire({ scoreDelta: 60 }) : undefined;
      case 'abyssal_bell': return family === 'deepwater' ? fire({ scoreDelta: 90 }) : undefined;
      case 'depth_charge':
        if (performance.castTier === 1) return undefined;
        return fire({ scoreDelta: performance.castTier === 3 ? 150 : 60 });

      case 'ruby_bobber': return fire({ multDelta: 4 });
      case 'combo_spinner': return combos.length > 0 ? fire({ multDelta: 8 }) : undefined;
      case 'last_cast_hero': return castsRemainingAfter <= 0 ? fire({ multDelta: 14 }) : undefined;
      case 'oddity_lens': return family === 'bog' ? fire({ multDelta: 10 }) : undefined;
      case 'power_reel': return fire({ multDelta: Math.min(16, streak * 2) });
      case 'bait_hoarder': return fire({ multDelta: baits.length * 2 + target.scalingValue });

      case 'prism_feather':
      case 'trophy_scale': return fire({ multFactor: target.scalingValue });
      case 'aquarium_whisperer': return fire({ multFactor: 1 + 0.2 * aquariumCount });
      case 'gilded_scale': return edition !== 'standard' ? fire({ multFactor: 1.5 }) : undefined;
      case 'gamblers_dice': return fire(rng() < luckyChance ? { multFactor: 3 } : { scoreDelta: 20 });
      case 'choog_idol':
        if (rarityAtLeast(rarity, 'epic')) retriggerFish(source);
        return fire({ multFactor: 1.5 });
      case 'schooling_net':
        // Only the flat Foil and Holo bonuses repeat. Polychrome multiplies once, at the end.
        return family === 'shoreline' || family === 'reef' ? retriggerFish(source, editionEffects[edition]) : undefined;
      case 'echo_lure': {
        // An Echo Lure never retriggers itself, directly or through a Jig.
        const first = resolveLureIndex(updatedLures, 0);
        if (!isRetrigger && index !== 0 && first !== null && updatedLures[first].id !== 'echo_lure') {
          triggerLure(0, true);
        }
        return echoActive ? fire({ multFactor: 1.25 }) : undefined;
      }

      case 'golden_hook': return fire({ moneyDelta: 2 });
      case 'greedy_crab_pot': return family === 'crustacean' ? fire({ moneyDelta: 3 }) : undefined;
      case 'chum_bucket': return fire({ moneyDelta: Math.min(3, Math.max(0, chumRemaining)) });
      case 'tax_collector': return rarityAtLeast(rarity, 'epic') ? fire({ moneyDelta: 4 }) : undefined;
      case 'pearl_diver': return rarityAtLeast(rarity, 'uncommon') ? fire({ pearlDelta: 1 }) : undefined;
      case 'mythic_magnet': return isRarePlus ? fire({ pearlDelta: 1 }) : undefined;

      // Passive: Lucky Clover is read above and when rolling editions, Snap
      // Insurance when a line snaps.
      case 'lucky_clover':
      case 'snap_insurance':
      case 'blueprint_jig':
        return undefined;
    }
  };

  updatedLures.forEach((lure, index) => {
    const source: StepSource = {
      sourceType: 'lure',
      sourceId: lure.instanceId,
      label: `${EDITION_LABELS[lure.edition]} ${LURE_BY_ID[lure.id].name}`,
    };
    // A lure's own Foil or Holo lands before its effect and Polychrome after.
    if (lure.edition !== 'polychrome') emit(source, editionEffects[lure.edition]);
    triggerLure(index, false);
    if (lure.edition === 'polychrome') emit(source, editionEffects.polychrome);
  });

  // 10. Hat and Relic Rod. Penalties stop at 0 Score and 1 Mult, so a weak fish
  // never shows a negative total.
  for (const { sourceId, label, ...effect } of gear?.notes ?? []) {
    const { scoreDelta = 0, multDelta = 0 } = effect;
    emit(
      { sourceType: 'skill', sourceId, label },
      {
        ...effect,
        scoreDelta: Math.max(scoreDelta, Math.min(0, -score)),
        multDelta: Math.max(multDelta, Math.min(0, 1 - mult)),
      },
      true,
    );
  }

  // 11. Finishers: after every +Mult source, so they multiply the whole built-up Mult.
  if (waterMatchedBait) {
    emit(
      { sourceType: 'skill', sourceId: 'water_match', label: 'Water-Matched Bait' },
      { multFactor: WATER_MATCH_XMULT },
    );
  }
  if (performance.castTier === 3) {
    emit({ sourceType: 'skill', sourceId: 'cast_tier', label: 'Trophy Cast ×3' }, { multFactor: TROPHY_CAST_XMULT });
  }
  if (edition === 'polychrome') emit(editionSource, editionEffects.polychrome);

  // 12. Boss rule
  if (bossRuleId === 'rust_hook') {
    emit({ sourceType: 'boss', sourceId: 'rust_hook', label: 'Rust Hook' }, { multFactor: 0.75 });
  } else if (bossRuleId === 'leviathan' && !isRarePlus) {
    emit({ sourceType: 'boss', sourceId: 'leviathan', label: 'Leviathan scoffs' }, { multFactor: 0.5 });
  } else if (bossRuleId === 'kraken_tax' && money >= KRAKEN_TAX_THRESHOLD) {
    emit({ sourceType: 'boss', sourceId: 'kraken_tax', label: 'Kraken Tax' }, { moneyDelta: -1 });
  }

  return {
    steps,
    finalScore: score,
    finalMult: mult,
    totalPoints: Math.max(1, Math.round(score * mult)),
    moneyEarned,
    pearlsEarned,
    combos,
    updatedLures,
  };
}

