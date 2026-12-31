import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BAIT_LIST, BOSS_RULE_BY_ID, ROD_LIST, TIDE_CHART_BY_ID, TIDE_CHART_LIST, TIDE_TAG_BY_ID, getTideTargetScores,
} from '../../data/catalog';
import { FAMILY_COLORS, FAMILY_LABELS, FISH_BY_ID, FISH_LIST, RARITY_COLORS, RARITY_ORDER } from '../../data/fish';
import { LURE_BY_ID, LURE_LIST } from '../../data/lures';
import { createDefaultExpansionMeta, HAT_BY_ID, RELIC_ROD_BY_ID, unlockBossReward } from '../../expansion/bossUnlocks';
import { buildMarketOffers } from '../../expansion/fishMarket';
import type {
  BaitId, BossRuleId, CastFishResult, CatchPerformance, CaughtFish, Edition, FishSpeciesId, LureId, MetaProfile,
  OwnedLure, Rarity, RunState, TideTagId,
} from '../../types/game';
import {
  activateBait, advanceFromShop, applyCatchToRun, applyRelicRodSwap, applySkipTagToMeta, applySnapToRun, buyShopItem, createInitialRun, enterEndlessMode,
  generateTideBlinds, getEffectiveReelDifficulty, getInterestCap, getTotalRarityLuck, getTotalSweetZoneBonus, normalizeSweetStreak, openShopAfterClear, recordCatchInMeta, reorderLures,
  scaleBlindsForDaily, rerollShop, rollFishForCast, rollShopUnlockedGearOffer, sellLure, setAquariumSlot, skipBlind, spawnPondFish, startBlind, useChum,
} from '../engine';
import {
  CHARM_LIST, CHARM_MAX_RANK, EPIC_PITY_LIMIT, GACHA_PULL_COST_1, GACHA_PULL_COST_3, GACHA_RATES_TEXT, GOLD_PITY_LIMIT,
  computeAquariumAuras, computeMetaCharmBonuses, computeStarRank, computeWeightPercentile, editionBonusChance, pullMetaGacha,
} from '../gacha';
import { detectCombos, evaluateCatchScore, type EvaluateCatchParams } from '../scoring';
import {
  clearSavedRun, clearSession, createDefaultMeta, loadMeta, loadRun, loadSession, resetAllData, saveMeta, saveRun, saveSession,
  type SavedSessionEnvelope,
} from '../storage';

/** Deterministic rng (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NO_SKILL: CatchPerformance = { perfectHook: false, sweetStreak: 0, spotBonus: false, castTier: 1 };
const rank = (r: Rarity) => RARITY_ORDER.indexOf(r);

const lure = (id: LureId, scalingValue = id === 'bait_hoarder' ? 0 : 1, edition: Edition = 'standard'): OwnedLure => ({
  instanceId: `${id}_${Math.random()}`, id, edition, scalingValue,
});

const minWeight = (id: FishSpeciesId) => FISH_BY_ID[id].baseWeightMinKg;

function caughtFish(speciesId: FishSpeciesId, weightKg = 1): CaughtFish {
  const { name, family, rarity } = FISH_BY_ID[speciesId];
  return {
    uid: `u${Math.random()}`, speciesId, name, family, rarity, edition: 'standard', weightKg, percentile: 50,
    starRank: 1, isNewSpecies: false, isNewWeightRecord: false, isNewScoreRecord: false, scoreValue: 1,
    moneyEarned: 0, pearlsEarned: 0, caughtAtTide: 1,
  };
}

/** Scores a minimum-weight, no-skill catch, so only the base stats and overrides count. */
function score(speciesId: FishSpeciesId, lures: OwnedLure[] = [], over: Partial<EvaluateCatchParams> = {}) {
  return evaluateCatchScore({
    species: FISH_BY_ID[speciesId], weightKg: minWeight(speciesId), edition: 'standard', starRank: 1,
    performance: NO_SKILL, livewell: [], lures, baits: [],
    familyLevels: { shoreline: 1, reef: 1, crustacean: 1, deepwater: 1, bog: 1, leviathan: 1 },
    aquariumAuras: computeAquariumAuras(createDefaultMeta()), aquariumCount: 0, bossRuleId: null,
    castsRemainingAfter: 3, chumRemaining: 0, isNewWeightRecord: false, echoActive: false, rng: () => 0.99,
    ...over,
  });
}

const cast = (speciesId: FishSpeciesId, weightKg = minWeight(speciesId)): CastFishResult => ({
  species: FISH_BY_ID[speciesId], weightKg, edition: 'standard', percentile: 50,
});

function fishingRun(over: Partial<RunState> = {}, bossRuleId?: BossRuleId): { run: RunState; meta: MetaProfile } {
  const meta = createDefaultMeta();
  const run = createInitialRun('bamboo', meta, seeded(1));
  if (bossRuleId) {
    run.activeBlindIndex = 2;
    run.blinds[2] = { ...run.blinds[2], bossRuleId };
  }
  return { run: { ...startBlind(run, run.activeBlindIndex, meta, seeded(2)), ...over }, meta };
}

function shopRun(over: Partial<RunState> = {}): { run: RunState; meta: MetaProfile } {
  const { run, meta } = fishingRun({ roundScore: 9999 });
  const cleared = applyCatchToRun(run, meta, cast('bass'), NO_SKILL, seeded(3));
  return { run: openShopAfterClear({ ...cleared.nextRun, ...over }, cleared.nextMeta, seeded(4)), meta: cleared.nextMeta };
}

describe('catalogs', () => {
  it('has 30 well-formed fish inside their rarity bands', () => {
    const bands: Record<Rarity, [number, number, number, number, number, number]> = {
      common: [18, 32, 1, 2, 1, 2], uncommon: [35, 55, 2, 3, 2, 4], rare: [60, 95, 3, 5, 3, 5],
      epic: [105, 160, 5, 8, 5, 7], legendary: [180, 280, 8, 12, 7, 9], mythic: [320, 500, 14, 20, 9, 10],
    };
    expect(FISH_LIST).toHaveLength(30);
    expect(Object.keys(FISH_BY_ID)).toHaveLength(30);
    for (const f of FISH_LIST) {
      const [s0, s1, m0, m1, d0, d1] = bands[f.rarity];
      expect(f.baseScore >= s0 && f.baseScore <= s1, `${f.id} score`).toBe(true);
      expect(f.baseMult >= m0 && f.baseMult <= m1, `${f.id} mult`).toBe(true);
      expect(f.reelDifficulty >= d0 && f.reelDifficulty <= d1, `${f.id} difficulty`).toBe(true);
      expect(f.baseWeightMaxKg).toBeGreaterThan(f.baseWeightMinKg);
      expect(f.dropWeight).toBeGreaterThan(0);
      expect(f.flavor && f.aquariumBuff.label).toBeTruthy();
      if (f.aquariumBuff.kind.startsWith('family')) expect(f.aquariumBuff.family).toBeDefined();
    }
    const counts = RARITY_ORDER.map((r) => FISH_LIST.filter((f) => f.rarity === r).length);
    expect(counts).toEqual([7, 6, 5, 4, 5, 3]);
    expect(FISH_BY_ID.choogfish).toMatchObject({ rarity: 'legendary', baseWeightMinKg: 120, baseWeightMaxKg: 450 });
    expect(Object.keys(RARITY_COLORS)).toEqual(RARITY_ORDER);
    expect(Object.keys(FAMILY_LABELS)).toEqual(Object.keys(FAMILY_COLORS));
  });

  it('has every lure, bait, chart, rod, boss rule and tide tag', () => {
    expect(LURE_LIST).toHaveLength(28);
    expect(Object.keys(LURE_BY_ID)).toHaveLength(28);
    for (const l of LURE_LIST) {
      expect(l.sellValue).toBeLessThan(l.price);
      expect(l.shortDesc).toBeTruthy();
    }
    expect(new Set(BAIT_LIST.map((b) => b.id)).size).toBe(10);
    expect(new Set(TIDE_CHART_LIST.map((c) => c.family)).size).toBe(6);
    for (const c of TIDE_CHART_LIST) expect(c.id).toBe(`ui_chart_${c.family}`);
    expect(new Set(ROD_LIST.map((r) => r.id)).size).toBe(4);
    for (const r of ROD_LIST) {
      expect(r.startingLureIds.every((id) => id in LURE_BY_ID)).toBe(true);
      expect(r.startingPearls).toBe(0);
    }
    const gachaRod = ROD_LIST.find((r) => r.id === 'gacha_angler')!;
    expect(gachaRod.startingLureIds).toEqual(['pearl_diver']);
    expect(gachaRod.rarityLuckBonus).toBe(0.2);
    expect(Object.keys(BOSS_RULE_BY_ID)).toHaveLength(8);
    expect(Object.keys(TIDE_TAG_BY_ID)).toHaveLength(6);
  });

  it('has rising targets through Endless', () => {
    expect(getTideTargetScores(1)).toEqual({ calm: 420, choppy: 680, boss: 1050 });
    expect(getTideTargetScores(8).boss).toBe(68_000);
    for (let t = 1; t <= 20; t++) {
      const { calm, choppy, boss } = getTideTargetScores(t);
      expect(calm < choppy && choppy < boss).toBe(true);
      const next = getTideTargetScores(t + 1);
      expect(next.calm > calm && next.boss > boss).toBe(true);
    }
    expect(getTideTargetScores(12).boss / getTideTargetScores(8).boss).toBeGreaterThan(20);
  });
});

describe('scoring cascade', () => {
  it('scores a plain catch from base stats', () => {
    expect(score('bass')).toMatchObject({ finalScore: 22, finalMult: 1, totalPoints: 22 });
  });

  it('applies every stage in order with exact totals', () => {
    const aquariumAuras = {
      ...computeAquariumAuras(createDefaultMeta()),
      scoreFlat: 10, multFlat: 1, familyScore: { shoreline: 6 }, familyMult: { shoreline: 2 }, multX: 2,
    };
    const b = score('bass', [lure('rusty_spoon'), lure('ruby_bobber')], {
      weightKg: 6, edition: 'polychrome', starRank: 3, echoActive: true, aquariumAuras,
      familyLevels: { shoreline: 3, reef: 1, crustacean: 1, deepwater: 1, bog: 1, leviathan: 1 },
      performance: { perfectHook: true, sweetStreak: 4, spotBonus: true, castTier: 3 },
      livewell: [caughtFish('bass', 1)], bossRuleId: 'rust_hook',
    });
    // Score: 44 echo + 24 chart + 30 star + 11 weight + 15 + 8 + 10 skill + 15 pair + 10 + 6 aura + 30 spoon
    expect(b.finalScore).toBe(203);
    // Mult: (1 + 2 + 2 + 1 hook + 2 cast + 1 pair + 1 + 2) x2 + 4, then x1.4 cast, x1.5 poly and x0.75
    expect(b.finalMult).toBe(44.1);
    expect(b.totalPoints).toBe(Math.round(203 * 44.1));
    const order = ['fish', 'family', 'star', 'fish', 'skill', 'combo', 'aquarium', 'lure', 'skill', 'edition', 'boss'];
    const seen = b.steps.map((s) => s.sourceType).filter((t, i, all) => t !== all[i - 1]);
    expect(seen).toEqual(order);
  });

  it('keeps running totals consistent with each step', () => {
    const b = score('choogfish', [lure('choog_idol'), lure('heavy_lead'), lure('power_reel')], {
      weightKg: 333.33, performance: { ...NO_SKILL, sweetStreak: 5 }, edition: 'holo',
    });
    let s = 0;
    let m = 0;
    for (const step of b.steps) {
      s += step.scoreDelta ?? 0;
      m = (m + (step.multDelta ?? 0)) * (step.multFactor ?? 1);
      expect(step.runningScore).toBeCloseTo(s, 3);
      expect(step.runningMult).toBeCloseTo(m, 3);
    }
    expect(b.steps.at(-1)).toMatchObject({ runningScore: b.finalScore, runningMult: b.finalMult });
  });

  it('applies foil and holo editions', () => {
    expect(score('bass', [], { edition: 'foil' }).finalScore).toBe(72);
    expect(score('bass', [], { edition: 'holo' }).finalMult).toBe(11);
  });

  it('multiplies the finished Mult with Water Match, Trophy Cast and Polychrome', () => {
    const over = {
      edition: 'polychrome' as const, waterMatchedBait: true, performance: { ...NO_SKILL, castTier: 3 as const },
      equippedHatId: 'tinfoil_bucket' as const, bossRuleId: 'rust_hook' as const,
    };
    const b = score('bass', [lure('ruby_bobber')], over);
    // 1 base + 2 trophy cast + 4 lure + 10 hat, then every finisher, then the boss.
    expect(b.finalMult).toBeCloseTo(17 * 1.5 * 1.4 * 1.5 * 0.75, 3);
    expect(b.steps.slice(-4).map((s) => s.sourceId)).toEqual(['water_match', 'cast_tier', 'polychrome', 'rust_hook']);
  });

  it('gives ×2 casts +2 Mult and ×3 casts +2 Mult plus ×1.4 Mult', () => {
    const at = (castTier: 1 | 2 | 3) => score('bass', [lure('ruby_bobber')], { performance: { ...NO_SKILL, castTier } });
    expect([at(1).finalMult, at(2).finalMult, at(3).finalMult]).toEqual([5, 7, 9.8]);
    expect(at(2).steps.some((s) => s.label === 'Power Cast ×2')).toBe(true);
    expect(at(3).steps.at(-1)).toMatchObject({ label: 'Trophy Cast ×3', multFactor: 1.4 });
  });

  it('rewards putting +Mult left of xMult', () => {
    const over = { edition: 'foil' as const };
    expect(score('bass', [lure('ruby_bobber'), lure('gilded_scale')], over).finalMult).toBe(7.5);
    expect(score('bass', [lure('gilded_scale'), lure('ruby_bobber')], over).finalMult).toBe(5.5);
  });

  it('applies the editions of lures themselves', () => {
    expect(score('bass', [lure('ruby_bobber', 1, 'polychrome')]).finalMult).toBe(7.5);
    expect(score('bass', [lure('rusty_spoon', 1, 'foil')]).finalScore).toBe(102);
  });
});

describe('lure behaviors', () => {
  const tier2 = { performance: { ...NO_SKILL, castTier: 2 as const } };
  const tier3 = { performance: { ...NO_SKILL, castTier: 3 as const } };
  // [lure, fish, params, expected change against the same catch with no lure]
  it.each<[LureId, FishSpeciesId, Partial<EvaluateCatchParams>, Partial<Record<'score' | 'mult' | 'money' | 'pearls', number>>]>([
    ['rusty_spoon', 'bass', {}, { score: 30 }],
    ['heavy_lead', 'bass', { weightKg: 4 }, { score: 20 }],
    ['heavy_lead', 'void_whale', {}, { score: 150 }],
    ['coral_crown', 'clown_tang', {}, { score: 60 }],
    ['coral_crown', 'bass', {}, {}],
    ['abyssal_bell', 'swordfish', {}, { score: 90 }],
    ['abyssal_bell', 'bass', {}, {}],
    ['depth_charge', 'bass', tier2, { score: 60 }],
    ['depth_charge', 'bass', tier3, { score: 150 }],
    ['depth_charge', 'bass', {}, {}],
    ['ruby_bobber', 'bass', {}, { mult: 4 }],
    ['combo_spinner', 'bass', { livewell: [caughtFish('bass')] }, { mult: 8 }],
    ['combo_spinner', 'bass', {}, {}],
    ['last_cast_hero', 'bass', { castsRemainingAfter: 0 }, { mult: 14 }],
    ['last_cast_hero', 'bass', { castsRemainingAfter: 1 }, {}],
    ['oddity_lens', 'mudskipper', {}, { mult: 10 }],
    ['oddity_lens', 'bass', {}, {}],
    ['power_reel', 'bass', { performance: { ...NO_SKILL, sweetStreak: 3 } }, { mult: 6 }],
    ['power_reel', 'bass', { performance: { ...NO_SKILL, sweetStreak: 40 } }, { mult: 16 }],
    ['bait_hoarder', 'bass', { baits: ['bloodworm', 'clone_jar'] }, { mult: 4 }],
    ['golden_hook', 'bass', {}, { money: 2 }],
    ['greedy_crab_pot', 'tiger_shrimp', {}, { money: 3 }],
    ['greedy_crab_pot', 'bass', {}, {}],
    ['chum_bucket', 'bass', { chumRemaining: 2 }, { money: 2 }],
    ['chum_bucket', 'bass', { chumRemaining: 9 }, { money: 3 }],
    ['tax_collector', 'volt_eel', {}, { money: 4 }],
    ['tax_collector', 'lionfish', {}, {}],
    ['pearl_diver', 'emerald_perch', {}, { pearls: 1 }],
    ['pearl_diver', 'bass', {}, {}],
    ['mythic_magnet', 'lionfish', {}, { pearls: 1 }],
    ['mythic_magnet', 'emerald_perch', {}, {}],
    ['gamblers_dice', 'bass', { rng: () => 0.5 }, { score: 20 }],
    ['schooling_net', 'bass', {}, { score: 22, mult: 1 }],
    ['schooling_net', 'bass', { edition: 'foil' }, { score: 72, mult: 1 }],
    ['schooling_net', 'bass', { edition: 'holo' }, { score: 22, mult: 11 }],
    ['schooling_net', 'bass', { edition: 'polychrome' }, { score: 22, mult: 1.5 }],
    ['schooling_net', 'mudskipper', {}, {}],
    ['snap_insurance', 'bass', {}, {}],
    ['lucky_clover', 'bass', {}, {}],
  ])('%s on %s', (id, fish, over, delta) => {
    const without = score(fish, [], over);
    const withLure = score(fish, [lure(id)], over);
    expect(withLure.finalScore - without.finalScore).toBeCloseTo(delta.score ?? 0);
    expect(withLure.finalMult - without.finalMult).toBeCloseTo(delta.mult ?? 0);
    expect(withLure.moneyEarned - without.moneyEarned).toBe(delta.money ?? 0);
    expect(withLure.pearlsEarned - without.pearlsEarned).toBe(delta.pearls ?? 0);
  });

  it('scales Aquarium Whisperer with displayed fish', () => {
    expect(score('sunfish', [lure('aquarium_whisperer')], { aquariumCount: 5 }).finalMult).toBe(4);
  });

  it('doubles Gambler\'s Dice odds with Lucky Clover', () => {
    const rng = () => 0.5;
    expect(score('bass', [lure('gamblers_dice')], { rng }).finalMult).toBe(1);
    expect(score('bass', [lure('gamblers_dice'), lure('lucky_clover')], { rng }).finalMult).toBe(3);
  });

  it('copies the right-hand lure with Blueprint Jig, including chains', () => {
    expect(score('bass', [lure('blueprint_jig'), lure('ruby_bobber')]).finalMult).toBe(9);
    expect(score('bass', [lure('blueprint_jig'), lure('blueprint_jig'), lure('ruby_bobber')]).finalMult).toBe(13);
  });

  it('does nothing with a rightmost Blueprint Jig', () => {
    expect(score('bass', [lure('ruby_bobber'), lure('blueprint_jig')]).finalMult).toBe(5);
    expect(score('bass', [lure('blueprint_jig'), lure('blueprint_jig')])).toMatchObject({ finalScore: 22, finalMult: 1 });
  });

  it('retriggers Epic or better fish with Choog Idol', () => {
    const { baseScore, baseMult } = FISH_BY_ID.volt_eel;
    expect(score('volt_eel', [lure('choog_idol')])).toMatchObject({ finalScore: baseScore * 2, finalMult: baseMult * 3 });
    const b = score('choogfish', [lure('choog_idol')]);
    expect(b).toMatchObject({ finalScore: 480, finalMult: 30 });
    expect(score('bass', [lure('choog_idol')])).toMatchObject({ finalScore: 22, finalMult: 1.5 });
  });

  it('retriggers the first lure with Echo Lure without ever looping', () => {
    expect(score('bass', [lure('rusty_spoon'), lure('echo_lure')]).finalScore).toBe(82);
    const echoed = score('bass', [lure('ruby_bobber'), lure('echo_lure')], { echoActive: true });
    expect(echoed).toMatchObject({ finalScore: 44, finalMult: 11.25 });
    expect(score('bass', [lure('echo_lure')]).finalMult).toBe(1);
    expect(score('bass', [lure('blueprint_jig'), lure('echo_lure'), lure('ruby_bobber')]).finalMult).toBe(5);
  });

  it('grows scaling lures once per catch, even when copied', () => {
    const feather = score('lionfish', [lure('blueprint_jig'), lure('prism_feather')]);
    expect(feather.updatedLures[1].scalingValue).toBe(1.1);
    expect(feather.finalMult).toBeCloseTo(4 * 1.1 * 1.1, 3);
    expect(score('bass', [lure('prism_feather', 1.3)]).updatedLures[0].scalingValue).toBe(1.3);
    expect(score('bass', [lure('trophy_scale')], { isNewWeightRecord: true }).finalMult).toBe(1.1);
  });

  it('grows Trophy Scale on run records, so an old profile best does not starve it', () => {
    const { run, meta } = fishingRun({ lures: [lure('trophy_scale')], targetScore: 1e9 });
    const veteran = recordCatchInMeta(meta, FISH_BY_ID.bass, 6, 1).nextMeta;
    const scale = (runBestWeights?: Partial<Record<FishSpeciesId, number>>) =>
      applyCatchToRun(run, veteran, cast('bass', 3), NO_SKILL, seeded(5), { runBestWeights }).nextRun.lures[0].scalingValue;
    expect([scale(), scale({}), scale({ bass: 2 }), scale({ bass: 3 })]).toEqual([1, 1.1, 1.1, 1]);
  });

  it('persists scaling between catches and does not mutate its input', () => {
    const original = lure('trophy_scale');
    const { run, meta } = fishingRun({ lures: [original], targetScore: 1e9 });
    const first = applyCatchToRun(run, meta, cast('bass', 2), NO_SKILL, seeded(5));
    const second = applyCatchToRun(first.nextRun, first.nextMeta, cast('bass', 3), NO_SKILL, seeded(6));
    const third = applyCatchToRun(second.nextRun, second.nextMeta, cast('bass', 1), NO_SKILL, seeded(7));
    expect(second.nextRun.lures[0].scalingValue).toBeCloseTo(1.2);
    expect(third.nextRun.lures[0].scalingValue).toBeCloseTo(1.2);
    expect(original.scalingValue).toBe(1);
  });
});

describe('livewell combos', () => {
  const ids = (well: CaughtFish[], id: FishSpeciesId, weightKg = 0.5) => {
    const { family, rarity } = FISH_BY_ID[id];
    return detectCombos(well, { speciesId: id, family, rarity, weightKg }).map((c) => c.id);
  };

  it('finds nothing on the first catch', () => expect(ids([], 'bass')).toEqual([]));
  it('finds pair', () => {
    expect(ids([caughtFish('bass')], 'bass')).toEqual(['pair']);
    expect(ids([caughtFish('bass')], 'sunfish')).toEqual([]);
  });
  it('finds school at 3 of a family', () => {
    expect(ids([caughtFish('bass')], 'harbor_carp')).toEqual([]);
    expect(ids([caughtFish('bass'), caughtFish('sunfish')], 'harbor_carp')).toEqual(['school']);
  });
  it('finds full_cooler at 4 fish', () => {
    const well = [caughtFish('bass'), caughtFish('sunfish'), caughtFish('clown_tang')];
    expect(ids(well.slice(1), 'tiger_shrimp')).not.toContain('full_cooler');
    expect(ids(well, 'tiger_shrimp')).toEqual(['full_cooler']);
  });
  it('finds heavy_chain only on 3 rising weights', () => {
    expect(ids([caughtFish('bass', 1), caughtFish('clown_tang', 2)], 'mudskipper', 3)).toEqual(['heavy_chain']);
    expect(ids([caughtFish('bass', 2), caughtFish('clown_tang', 1)], 'mudskipper', 3)).toEqual([]);
  });
  it('finds rarity_climb', () => {
    expect(ids([caughtFish('bass')], 'lionfish')).toEqual(['rarity_climb']);
    expect(ids([caughtFish('lionfish')], 'bass')).toEqual([]);
  });
  it('finds rainbow_haul at 4 families and multiplies', () => {
    const well = [caughtFish('bass'), caughtFish('clown_tang'), caughtFish('tiger_shrimp')];
    expect(ids(well, 'mudskipper')).toEqual(['full_cooler', 'rainbow_haul']);
    expect(score('mudskipper', [], { livewell: well }).finalMult).toBe((1 + 2) * 1.5);
  });
});

describe('gacha', () => {
  const setup = (meta: Partial<MetaProfile> = {}) => ({
    meta: { ...createDefaultMeta(), pearls: 100, ...meta },
  });

  it('publishes rates that add up to 100% and 6 charms (one per rarity)', () => {
    expect(GACHA_RATES_TEXT.reduce((sum, r) => sum + parseFloat(r.pct), 0)).toBe(100);
    expect(CHARM_LIST).toHaveLength(6);
    expect(CHARM_LIST.map((c) => c.rarity)).toEqual(RARITY_ORDER);
  });

  it('returns null without enough banked Pearls', () => {
    const { meta } = setup({ pearls: GACHA_PULL_COST_1 - 1 });
    expect(pullMetaGacha(meta, 1)).toBeNull();
    expect(pullMetaGacha({ ...meta, pearls: GACHA_PULL_COST_3 - 1 }, 3)).toBeNull();
  });

  it('charges banked Pearls and leaves its inputs alone', () => {
    const { meta } = setup();
    const before = JSON.stringify(meta);
    expect(pullMetaGacha(meta, 1, seeded(1))!.nextMeta.pearls).toBe(97);
    expect(pullMetaGacha(meta, 3, seeded(1))!.nextMeta.pearls).toBe(92);
    expect(JSON.stringify(meta)).toBe(before);
  });

  it('guarantees Epic or better on the 5th dry pull', () => {
    let { meta } = setup();
    for (let i = 1; i <= EPIC_PITY_LIMIT; i++) {
      const pull = pullMetaGacha(meta, 1, () => 0)!;
      meta = pull.nextMeta;
      expect(rank(pull.results[0].rarity) >= rank('epic')).toBe(i === EPIC_PITY_LIMIT);
    }
    expect(meta).toMatchObject({ epicPity: 0, goldPity: 5 });
  });

  it('guarantees Legendary or better on the 12th dry pull', () => {
    let { meta } = setup();
    for (let i = 1; i <= GOLD_PITY_LIMIT; i++) {
      const pull = pullMetaGacha(meta, 1, () => 0)!;
      meta = pull.nextMeta;
      expect(rank(pull.results[0].rarity) >= rank('legendary')).toBe(i === GOLD_PITY_LIMIT);
    }
    expect(meta).toMatchObject({ epicPity: 0, goldPity: 0 });
  });

  it('never exceeds either pity limit over many random pulls', () => {
    const rng = seeded(42);
    let { meta } = setup({ pearls: 1e6 });
    let sinceEpic = 0;
    let sinceGold = 0;
    for (let i = 0; i < 2000; i++) {
      const pull = pullMetaGacha(meta, i % 2 ? 3 : 1, rng)!;
      meta = pull.nextMeta;
      for (const { rarity, kind } of pull.results) {
        expect(kind === 'specimen' || kind === 'charm').toBe(true);
        sinceEpic = rank(rarity) >= rank('epic') ? 0 : sinceEpic + 1;
        sinceGold = rank(rarity) >= rank('legendary') ? 0 : sinceGold + 1;
        expect(sinceEpic).toBeLessThan(EPIC_PITY_LIMIT);
        expect(sinceGold).toBeLessThan(GOLD_PITY_LIMIT);
      }
      if (i % 2) expect(pull.results.some((r) => rank(r.rarity) >= rank('rare'))).toBe(true);
    }
    for (const c of CHARM_LIST) {
      expect(meta.charms[c.id] ?? 0).toBeLessThanOrEqual(CHARM_MAX_RANK);
    }
  });

  it('guarantees Rare or better in a 3-pull at the worst luck', () => {
    const { meta } = setup();
    expect(pullMetaGacha(meta, 3, () => 0)!.results.map((r) => r.rarity)).toEqual(['common', 'common', 'rare']);
  });

  it('spends a Golden Ticket for Legendary+ without resetting Legendary pity', () => {
    const tagged = setup({ goldPity: 7, goldenTickets: 1 });
    const pulled = pullMetaGacha(tagged.meta, 1, () => 0)!;
    expect(pulled.results[0].rarity).toBe('legendary');
    expect(pulled.nextMeta).toMatchObject({ goldPity: 8, goldenTickets: 0 });
    // When pity is due anyway, pity is spent first and the ticket waits.
    const due = setup({ goldPity: GOLD_PITY_LIMIT - 1, goldenTickets: 1 });
    const pullDue = pullMetaGacha(due.meta, 1, () => 0)!;
    expect(pullDue.nextMeta).toMatchObject({ goldPity: 0, goldenTickets: 1 });
  });

  it('rebates Pearls for 5-star duplicate specimens', () => {
    const collection = Object.fromEntries(FISH_LIST.map((f) => [f.id, {
      speciesId: f.id, caughtCount: 20, starRank: 5, bestWeightKg: 1, bestScore: 1, firstCaughtAt: 1,
    }]));
    const charms = Object.fromEntries(CHARM_LIST.map((c) => [c.id, CHARM_MAX_RANK]));
    const rebate: Record<Rarity, number> = { common: 1, uncommon: 1, rare: 2, epic: 2, legendary: 3, mythic: 3 };
    const { meta } = setup({ collection, charms });
    const rng = seeded(12);
    const seen = new Set<Rarity>();
    for (let i = 0; i < 3000; i++) {
      const pull = pullMetaGacha(meta, 1, rng)!;
      const [r] = pull.results;
      expect(r.kind).toBe('specimen');
      seen.add(r.rarity);
      expect(r.pearlRebate).toBe(rebate[r.rarity]);
      expect(pull.nextMeta.pearls - (meta.pearls - GACHA_PULL_COST_1)).toBe(rebate[r.rarity]);
      expect(r.newStarRank).toBeUndefined();
    }
    expect(seen.size).toBe(6);
  });

  it('upgrades Harbor Charms up to Rank 3 and falls back to specimens once maxed', () => {
    let { meta } = setup({ pearls: 1000 });
    // Force mythic + charm branch (0.999 hits the top 0.5% mythic band and the 30% charm band).
    const charmOnlyRng = () => 0.999;
    const r1 = pullMetaGacha(meta, 1, charmOnlyRng)!;
    expect(r1.results[0]).toMatchObject({ kind: 'charm', rarity: 'mythic', isNew: true, itemId: 'astral_compass' });
    expect(r1.results[0].newCharmRank).toBeUndefined();
    meta = r1.nextMeta;
    const r2 = pullMetaGacha(meta, 1, charmOnlyRng)!;
    expect(r2.results[0]).toMatchObject({ kind: 'charm', isNew: false, newCharmRank: 2, itemId: 'astral_compass' });
    meta = r2.nextMeta;
    const r3 = pullMetaGacha(meta, 1, charmOnlyRng)!;
    expect(r3.results[0]).toMatchObject({ kind: 'charm', isNew: false, newCharmRank: 3, itemId: 'astral_compass' });
    meta = r3.nextMeta;
    const r4 = pullMetaGacha(meta, 1, charmOnlyRng)!;
    expect(r4.results[0].kind).toBe('specimen');
    expect(meta.charms.astral_compass).toBe(3);
  });

  it('applies all 6 Harbor Charm bonuses across run setup, scoring, and economy', () => {
    const meta: MetaProfile = {
      ...createDefaultMeta(),
      charms: {
        dock_ledger: 2,
        brass_swivel: 3,
        lucky_charm: 2,
        prism_polish: 2,
        anglers_bankroll: 3,
        astral_compass: 2,
      },
    };
    const bonuses = computeMetaCharmBonuses(meta);
    expect(bonuses).toEqual({
      startingMoney: 2,
      sweetZoneBonus: 0.03,
      rarityLuck: 0.1,
      editionChance: 0.06,
      interestCapBonus: 3,
      multX: 1.1,
    });
    const run = createInitialRun('bamboo', meta, seeded(1));
    expect(run.money).toBe(8);
    expect(run.pearls).toBe(0);
    expect(getTotalSweetZoneBonus(run, meta)).toBeCloseTo(0.05);
    expect(getTotalRarityLuck(run, meta)).toBeCloseTo(0.1);
    expect(editionBonusChance([], meta)).toBeCloseTo(0.06);
    expect(getInterestCap(null, meta)).toBe(8);

    const scored = score('sunfish', [], { charmMultX: bonuses.multX });
    expect(scored.finalMult).toBeCloseTo(2.2, 3);
    expect(scored.steps.some((s) => s.sourceType === 'charm' && s.sourceId === 'astral_compass')).toBe(true);
  });

  it('adds pulled specimens to the collection', () => {
    let { meta } = setup({ pearls: 1e5 });
    const rng = seeded(9);
    let specimens = 0;
    let rankUps = 0;
    for (let i = 0; i < 200; i++) {
      const before = meta;
      const pull = pullMetaGacha(meta, 1, rng)!;
      meta = pull.nextMeta;
      const [r] = pull.results;
      if (r.kind !== 'specimen') continue;
      specimens++;
      const oldRank = before.collection[r.itemId as FishSpeciesId]?.starRank ?? 0;
      const { starRank } = meta.collection[r.itemId as FishSpeciesId]!;
      const rankedUp = oldRank > 0 && starRank > oldRank;
      if (rankedUp) rankUps++;
      expect(r.newStarRank).toBe(rankedUp ? starRank : undefined);
    }
    expect(rankUps).toBeGreaterThan(0);
    expect(Object.values(meta.collection).reduce((n, e) => n + e!.caughtCount, 0)).toBe(specimens);
  });

  it('steps Star Rank at 1, 3, 6, 10 and 15 catches', () => {
    expect([1, 2, 3, 5, 6, 9, 10, 14, 15, 99].map((n) => computeStarRank(n))).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect([1, 3, 6, 10, 15].map((n) => computeStarRank(n, 'rare'))).toEqual([1, 2, 3, 4, 5]);
    for (const rarity of ['epic', 'legendary', 'mythic'] as const) {
      expect([1, 2, 3, 4, 6, 7, 8].map((n) => computeStarRank(n, rarity))).toEqual([1, 2, 2, 3, 4, 4, 5]);
    }
  });

  it('gives rising percentiles between 1 and 99.9', () => {
    const { bass } = FISH_BY_ID;
    const values = [0.1, 0.8, 1.5, 3, 5, 6, 20].map((kg) => computeWeightPercentile(bass, kg));
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(values[0]).toBe(1);
    expect(values.at(-1)).toBe(99.9);
  });
});

describe('aquarium', () => {
  const withFish = (...fish: [FishSpeciesId, number][]): MetaProfile => {
    let meta = createDefaultMeta();
    fish.forEach(([id, catches], i) => {
      for (let n = 0; n < catches; n++) meta = recordCatchInMeta(meta, FISH_BY_ID[id], 1, 1).nextMeta;
      meta = setAquariumSlot(meta, i, id);
    });
    return meta;
  };

  it('aggregates buffs and scales them by Star Rank', () => {
    const auras = computeAquariumAuras(withFish(['bass', 6], ['clown_tang', 1], ['choogfish', 1], ['sun_koi', 1]));
    expect(auras.scoreFlat).toBe(12);
    expect(auras.familyScore.reef).toBe(14);
    expect(auras.multX).toBeCloseTo(1.15 * 1.2);
    expect(auras.activeLabels).toHaveLength(4);
  });

  it('caps the combined Aquarium xMult at 1.5', () => {
    const ids = FISH_LIST.filter((f) => f.aquariumBuff.kind === 'mult_x').map((f) => f.id);
    expect(computeAquariumAuras(withFish(...ids.map((id): [FishSpeciesId, number] => [id, 8]))).multX).toBe(1.5);
  });

  it('only displays caught fish, once each', () => {
    const meta = withFish(['bass', 1]);
    expect(setAquariumSlot(meta, 1, 'void_whale')).toBe(meta);
    expect(setAquariumSlot(meta, 6, 'bass')).toBe(meta);
    expect(setAquariumSlot(meta, 3, 'bass').aquariumSlots).toEqual([null, null, null, 'bass', null, null]);
    expect(setAquariumSlot(meta, 0, null).aquariumSlots[0]).toBeNull();
  });

  it('feeds luck and sweet zone totals', () => {
    const meta = withFish(['glass_catfish', 1], ['silver_trout', 1]);
    const { run } = fishingRun({ lures: [lure('blueprint_jig'), lure('mythic_magnet')] });
    expect(getTotalRarityLuck(run, meta)).toBeCloseTo(1.08);
    expect(getTotalSweetZoneBonus(run, meta)).toBeCloseTo(0.03);
    expect(getTotalRarityLuck(run, meta, 'prismglass_rod')).toBeCloseTo(1.18);
    expect(getTotalSweetZoneBonus(run, meta, 'clockwork_winch')).toBeCloseTo(0.05);
  });
});

describe('boss rules', () => {
  it('rust_hook cuts Mult by 25%', () => {
    expect(score('sunfish', [], { bossRuleId: 'rust_hook' }).finalMult).toBe(1.5);
  });

  it('leviathan halves Mult below Rare only', () => {
    expect(score('sunfish', [], { bossRuleId: 'leviathan' }).finalMult).toBe(1);
    expect(score('lionfish', [], { bossRuleId: 'leviathan' }).finalMult).toBe(4);
  });

  it('kraken_tax charges $1 only while rich', () => {
    const rich = fishingRun({ money: 5 }, 'kraken_tax');
    expect(applyCatchToRun(rich.run, rich.meta, cast('bass'), NO_SKILL, seeded(1)).nextRun.money).toBe(4);
    const poor = fishingRun({ money: 4 }, 'kraken_tax');
    expect(applyCatchToRun(poor.run, poor.meta, cast('bass'), NO_SKILL, seeded(1)).nextRun.money).toBe(4);
  });

  it('heavy_swell narrows the sweet zone', () => {
    const calm = fishingRun();
    const swell = fishingRun({}, 'heavy_swell');
    expect(getTotalSweetZoneBonus(swell.run, swell.meta)).toBeCloseTo(getTotalSweetZoneBonus(calm.run, calm.meta) - 0.06);
  });

  it('famine removes a cast and thins the pond', () => {
    const normal = fishingRun({}, 'murk').run;
    const { run } = fishingRun({}, 'famine');
    expect(run.castsRemaining).toBe(normal.castsRemaining - 1);
    expect(run.pondFish).toHaveLength(normal.pondFish.length / 2);
  });

  it('always ends Tide 8 on the Leviathan', () => {
    expect(generateTideBlinds(8, seeded(3))[2].bossRuleId).toBe('leviathan');
  });
});

describe('fishing', () => {
  it('spawns ponds inside the visible water with distinct species', () => {
    for (let tide = 1; tide <= 10; tide++) {
      const pond = spawnPondFish(tide, 'boss', createDefaultMeta(), true, 1, seeded(tide));
      expect(new Set(pond.map((f) => f.speciesId)).size).toBe(pond.length);
      for (const f of pond) {
        expect(f.x >= 0.1 && f.x <= 0.9 && f.y >= 0.25 && f.y <= 0.85).toBe(true);
        expect(FISH_BY_ID[f.speciesId].minTide).toBeLessThanOrEqual(tide);
        expect(f.glint).toBe(rank(f.rarity) >= rank('rare'));
      }
    }
  });

  it('removes caught fish from the pond pool until Chum or next water', () => {
    const { run, meta } = fishingRun({ targetScore: 1e9, castsRemaining: 5, chumRemaining: 1 });
    const initialCount = run.pondFish.length;
    const firstSpecies = run.pondFish[0].speciesId;
    const afterCatch = applyCatchToRun(run, meta, cast(firstSpecies), NO_SKILL, seeded(5)).nextRun;
    expect(afterCatch.pondFish).toHaveLength(initialCount - 1);
    expect(afterCatch.pondFish.some((f) => f.speciesId === firstSpecies)).toBe(false);
    expect(afterCatch.caughtPondSpecies).toContain(firstSpecies);

    // Neither aiming, pond candidates, nor open-water fallback rolls the caught species.
    const rng = seeded(17);
    for (let i = 0; i < 200; i++) {
      const rolled = rollFishForCast(
        afterCatch,
        meta,
        i % 2 === 0,
        1,
        rng,
        { targetedSpeciesId: firstSpecies, headSweetSpot: true },
      );
      expect(rolled.species.id).not.toBe(firstSpecies);
    }

    // Chum resets the pond pool with fresh unique species and at least one glint.
    const chummed = useChum(afterCatch, meta, () => 0);
    expect(chummed.caughtPondSpecies).toEqual([]);
    expect(chummed.pondFish).toHaveLength(initialCount);
    expect(new Set(chummed.pondFish.map((f) => f.speciesId)).size).toBe(chummed.pondFish.length);
    expect(chummed.pondFish.some((f) => f.glint)).toBe(true);
  });

  it('raises Rare+ odds with luck', () => {
    const rares = (luck: number) => {
      const rng = seeded(7);
      return Array.from({ length: 200 }, () => spawnPondFish(1, 'calm', createDefaultMeta(), false, luck, rng))
        .flat().filter((f) => f.glint).length;
    };
    expect(rares(1)).toBeGreaterThan(rares(0) * 1.3);
  });

  it('spends Chum for at least one glinting fish', () => {
    const { run, meta } = fishingRun({ chumRemaining: 1 });
    const chummed = useChum(run, meta, () => 0);
    expect(chummed.chumRemaining).toBe(0);
    expect(chummed.pondFish.some((f) => f.glint)).toBe(true);
    expect(useChum(chummed, meta)).toBe(chummed);
  });

  it('usually hooks the exact shadow the player aimed at', () => {
    const { run, meta } = fishingRun({ pondFish: [] });
    const hitRate = (spotBonus: boolean, targetedSpeciesId: FishSpeciesId, buffs: Partial<RunState['activeBuffs']> = {}) => {
      const rng = seeded(21);
      const aimed = { ...run, activeBuffs: { ...run.activeBuffs, ...buffs } };
      return Array.from({ length: 2000 }, () => rollFishForCast(aimed, meta, spotBonus, 1, rng, { targetedSpeciesId }))
        .filter((c) => c.species.id === targetedSpeciesId).length / 2000;
    };
    expect(hitRate(true, 'void_whale')).toBeGreaterThan(0.79);
    expect(hitRate(true, 'void_whale')).toBeLessThan(0.85);
    expect(hitRate(false, 'void_whale')).toBeLessThan(0.05);
    // Bloodworm still guarantees Rare or better.
    expect(hitRate(true, 'bass', { nextCastGuaranteedRare: true })).toBe(0);
  });

  it('honours bait buffs for one cast', () => {
    const { run, meta } = fishingRun({
      baits: ['bloodworm', 'prism_scale', 'echo_sonar', 'lead_sinker'], targetScore: 1e9,
    });
    let buffed = run;
    for (let i = 0; i < 4; i++) buffed = activateBait(buffed, meta, 0).nextRun;
    const rng = seeded(8);
    for (let i = 0; i < 50; i++) {
      const fish = rollFishForCast(buffed, meta, i % 2 === 0, 1, rng);
      expect(rank(fish.species.rarity)).toBeGreaterThanOrEqual(rank('rare'));
      expect(fish.edition).toBe('polychrome');
    }
    const { nextRun, breakdown } = applyCatchToRun(buffed, meta, cast('bass'), NO_SKILL, rng);
    expect(breakdown.steps[0].scoreDelta).toBe(44);
    expect(nextRun.activeBuffs).toMatchObject({
      nextCastPoly: false, nextCastGuaranteedRare: false, nextCastEcho: false, nextCastWeightBoost: 1,
    });
  });

  it('handles instant baits, and keeps ones that would be wasted', () => {
    const use = (bait: BaitId, over: Partial<RunState>) => {
      const { run, meta } = fishingRun({ baits: [bait], ...over });
      return activateBait(run, meta, 0, seeded(1)).nextRun;
    };
    expect(use('midas_hook', { money: 7 }).money).toBe(14);
    expect(use('midas_hook', { money: 40 }).money).toBe(55);
    expect(use('midas_hook', { money: 0 }).baits).toEqual(['midas_hook']);
    expect(use('tide_pearl', { pearls: 1 }).pearls).toBe(4);
    const pearlRun = fishingRun({ baits: ['tide_pearl'], pearls: 1 });
    const pearlRes = activateBait(pearlRun.run, pearlRun.meta, 0, seeded(1));
    expect(pearlRes.nextMeta.pearls).toBe(pearlRun.meta.pearls + 3);
    expect(use('lucky_chum', { chumRemaining: 1 }).chumRemaining).toBe(3);
    expect(use('lucky_chum', { phase: 'shop' }).baits).toEqual(['lucky_chum']);
    expect(use('turbo_reel', {}).activeBuffs.nextCastTurboReel).toBe(true);
    expect(use('leviathan_scent', {}).activeBuffs.leviathanScentActive).toBe(true);
    expect(use('bloodworm', { lures: [lure('bait_hoarder')] }).lures[0].scalingValue).toBe(3);
  });

  it('clones a lure with its scaling, or pays $8 when full', () => {
    const { run, meta } = fishingRun({ baits: ['clone_jar'], lures: [lure('prism_feather', 1.9)] });
    const { lures } = activateBait(run, meta, 0).nextRun;
    expect(lures.map((l) => [l.id, l.scalingValue])).toEqual([['prism_feather', 1.9], ['prism_feather', 1.9]]);
    expect(lures[0].instanceId).not.toBe(lures[1].instanceId);
    const full = activateBait({ ...run, lureSlots: 1 }, meta, 0).nextRun;
    expect(full.lures).toHaveLength(1);
    expect(full.money).toBe(run.money + 8);
  });

  it('saves one snap per blind with Snap Insurance', () => {
    const { run } = fishingRun({ lures: [lure('snap_insurance')] });
    const first = applySnapToRun(run);
    expect(first.protectedByLure).toBe(true);
    expect(first.nextRun.castsRemaining).toBe(run.castsRemaining);
    const second = applySnapToRun(first.nextRun);
    expect(second.protectedByLure).toBe(false);
    expect(second.nextRun).toMatchObject({ castsRemaining: run.castsRemaining - 1, snapCount: 1 });
  });

  it('ends the run when a snap or a weak catch spends the last cast', () => {
    const { run, meta } = fishingRun({ castsRemaining: 1, lures: [] });
    expect(applySnapToRun(run).nextRun.phase).toBe('gameover');
    expect(applyCatchToRun(run, meta, cast('bass'), NO_SKILL, seeded(1)).nextRun.phase).toBe('gameover');
  });

  it('tracks records and flags in meta', () => {
    const { run, meta } = fishingRun({ targetScore: 1e9 });
    const a = applyCatchToRun(run, meta, cast('bass', 3), NO_SKILL, seeded(1));
    expect(a.caught).toMatchObject({ isNewSpecies: true, isNewWeightRecord: true, isNewScoreRecord: true });
    const b = applyCatchToRun(a.nextRun, a.nextMeta, cast('bass', 2), NO_SKILL, seeded(1));
    expect(b.caught).toMatchObject({ isNewSpecies: false, isNewWeightRecord: false });
    expect(b.nextMeta).toMatchObject({ totalCatches: 2, runsPlayed: 1, bestRunTide: 1 });
    expect(b.nextMeta.collection.bass).toMatchObject({ caughtCount: 2, bestWeightKg: 3 });
  });
});

describe('head sweet-spot', () => {
  it('raises the hook chance on the aimed fish from 82% to 94%', () => {
    const meta = createDefaultMeta();
    const run = { ...createInitialRun('bamboo', meta, seeded(1)), pondFish: [] };
    // The first roll decides the hook. Later rolls would pick a different species.
    const hooks = (roll: number, spotBonus: boolean, headSweetSpot?: boolean) => {
      let first = true;
      const rng = () => {
        if (!first) return 0;
        first = false;
        return roll;
      };
      return rollFishForCast(run, meta, spotBonus, 1, rng, { targetedSpeciesId: 'harbor_carp', headSweetSpot })
        .species.id === 'harbor_carp';
    };
    expect([hooks(0.81, true), hooks(0.83, true), hooks(0.83, true, false)]).toEqual([true, false, false]);
    expect([hooks(0.93, true, true), hooks(0.95, true, true)]).toEqual([true, false]);
    // Without a spot bonus there is no aimed fish to hook.
    expect(hooks(0.1, false, true)).toBe(false);
  });

  it('adds rarity luck when the aimed fish gets away', () => {
    const meta = createDefaultMeta();
    const run = { ...createInitialRun('bamboo', meta, seeded(1)), pondFish: [] };
    const rarePlus = (headSweetSpot: boolean) => {
      const inner = seeded(9);
      return Array.from({ length: 6000 }, () => {
        let first = true;
        const rng = () => {
          if (!first) return inner();
          first = false;
          return 0.99; // always miss the aimed fish
        };
        return rollFishForCast(run, meta, true, 1, rng, { targetedSpeciesId: 'harbor_carp', headSweetSpot });
      }).filter((fish) => rank(fish.species.rarity) >= rank('rare')).length;
    };
    expect(rarePlus(true)).toBeGreaterThan(rarePlus(false));
  });

  it('scores +20 Score and +1 Mult in place of On Target', () => {
    const skillSteps = (over: Partial<CatchPerformance>) =>
      score('bass', [], { performance: { ...NO_SKILL, ...over } }).steps.filter((s) => s.sourceType === 'skill');
    const head = skillSteps({ spotBonus: true, headSweetSpot: true });
    expect(head).toHaveLength(1);
    expect(head[0]).toMatchObject({
      sourceId: 'head_sweet_spot', label: 'Head Sweet-Spot', scoreDelta: 20, multDelta: 1,
    });
    const plain = skillSteps({ spotBonus: true, headSweetSpot: false });
    expect(plain).toHaveLength(1);
    expect(plain[0]).toMatchObject({ sourceId: 'spot_bonus', label: 'On Target', scoreDelta: 10 });
    expect(skillSteps({})).toEqual([]);
  });
});

describe('blinds, shop and progression', () => {
  it('pays reward, capped interest and unused casts on a clear, banking Pearls', () => {
    const { run, meta } = fishingRun({ money: 60, pearls: 0, castsRemaining: 4, roundScore: 410, lures: [] });
    const { nextRun, nextMeta } = applyCatchToRun(run, meta, cast('bass'), NO_SKILL, seeded(1));
    expect(nextRun.phase).toBe('blind_clear');
    expect(nextRun.blinds[0].cleared).toBe(true);
    expect(nextRun.lastClearSummary).toMatchObject({
      baseReward: 3, interestEarned: 5, unusedCastBonus: 6, totalMoneyEarned: 14, pearlsEarned: 1,
    });
    expect(nextRun).toMatchObject({ money: 74, pearls: 1 });
    expect(nextMeta.pearls).toBe(meta.pearls + 1);
    // A repeated call cannot score or pay again.
    expect(applyCatchToRun(nextRun, meta, cast('bass'), NO_SKILL).nextRun).toBe(nextRun);
  });

  it.each<[TideTagId, (before: RunState, after: RunState) => void]>([
    ['cash_stash', (a, b) => expect(b.money).toBe(a.money + 6)],
    ['pearl_rain', (a, b) => expect(b.pearls).toBe(a.pearls + 4)],
    ['chart_surge', (_, b) => expect(Object.values(b.familyLevels).filter((l) => l === 2)).toHaveLength(2)],
    ['mythic_capsule', (a, b) => {
      expect(b.pearls).toBe(a.pearls + 3);
      expect(b.pendingTags).toEqual([]);
    }],
    ['free_rerolls', (_, b) => expect(b.pendingTags).toEqual(['free_rerolls'])],
    ['poly_next', (_, b) => expect(b.pendingTags).toEqual(['poly_next'])],
  ])('skipping grants %s', (tag, check) => {
    const meta = createDefaultMeta();
    const run = createInitialRun('bamboo', meta, seeded(1));
    run.blinds[0].skipTagId = tag;
    const skipped = skipBlind(run, 0, meta, seeded(2));
    expect(skipped).toMatchObject({ phase: 'blind_select', activeBlindIndex: 1 });
    expect(skipped.blinds[0].skipped).toBe(true);
    check(run, skipped);
  });

  it('banks skip-tag Pearls and Golden Tickets permanently into meta', () => {
    const base = createDefaultMeta();
    expect(applySkipTagToMeta(base, 'pearl_rain').pearls).toBe(4);
    expect(applySkipTagToMeta(base, 'mythic_capsule')).toMatchObject({ pearls: 3, goldenTickets: 1 });
    expect(applySkipTagToMeta(base, 'cash_stash')).toBe(base);
  });

  it('only allows the current blind, and never skips a boss', () => {
    const meta = createDefaultMeta();
    const run = createInitialRun('bamboo', meta, seeded(1));
    expect(startBlind(run, 2, meta)).toBe(run);
    const boss = { ...run, activeBlindIndex: 2 as const };
    expect(skipBlind(boss, 2, meta)).toBe(boss);
  });

  it('refuses purchases without money or room', () => {
    const { run, meta } = shopRun({ money: 100 });
    const item = run.shop!.items.find((i) => i.kind === 'lure')!;
    expect(buyShopItem({ ...run, money: item.price - 1 }, meta, item.itemId).ok).toBe(false);
    expect(buyShopItem({ ...run, lureSlots: 1 }, meta, item.itemId).ok).toBe(false);
    expect(buyShopItem(run, meta, 'nope').ok).toBe(false);
    const bought = buyShopItem(run, meta, item.itemId);
    expect(bought.ok).toBe(true);
    expect(bought.nextRun.lures.at(-1)).toMatchObject({ id: item.refId, edition: item.edition });
    expect(buyShopItem(bought.nextRun, meta, item.itemId).ok).toBe(false);
  });

  it('levels a family with a Tide Chart', () => {
    const { run, meta } = shopRun({ money: 100 });
    const item = run.shop!.items.find((i) => i.kind === 'chart')!;
    const { family } = TIDE_CHART_BY_ID[item.refId];
    expect(buyShopItem(run, meta, item.itemId).nextRun.familyLevels[family]).toBe(2);
  });

  it('spends free rerolls first, then raises the price', () => {
    const { run, meta } = shopRun({ money: 10, pendingTags: ['free_rerolls'] });
    let next = run;
    for (let i = 0; i < 3; i++) next = rerollShop(next, meta, seeded(i));
    expect(next).toMatchObject({ money: 10, pendingTags: [] });
    next = rerollShop(next, meta, seeded(9));
    expect(next.money).toBe(7);
    expect(next.shop!.rerollCost).toBe(4);
    const broke = { ...next, money: 3 };
    expect(rerollShop(broke, meta)).toBe(broke);
  });

  it('upgrades the first Tackle Shop Lure to Polychrome at base price with Prism Tag', () => {
    const { run } = shopRun({ pendingTags: ['poly_next'] });
    expect(run.pendingTags).toEqual([]);
    const firstLure = run.shop!.items[0];
    expect(firstLure.kind).toBe('lure');
    expect(firstLure.edition).toBe('polychrome');
    expect(firstLure.price).toBe(LURE_BY_ID[firstLure.refId as LureId].price);
    expect(advanceFromShop(run).pendingTags).toEqual([]);
  });

  it('sells and reorders lures', () => {
    const lures = [lure('rusty_spoon'), lure('ruby_bobber'), lure('choog_idol')];
    const { run } = fishingRun({ lures, money: 0 });
    expect(reorderLures(run, 0, 2).lures.map((l) => l.id)).toEqual(['ruby_bobber', 'choog_idol', 'rusty_spoon']);
    expect(reorderLures(run, 0, 9)).toBe(run);
    const sold = sellLure(run, lures[2].instanceId);
    expect(sold.money).toBe(LURE_BY_ID.choog_idol.sellValue);
    expect(sold.lures).toHaveLength(2);
  });

  it('wins at the Tide 8 boss, then continues into Endless', () => {
    const { run, meta } = fishingRun({ tide: 8, roundScore: 1e6 }, 'leviathan');
    const won = applyCatchToRun(run, meta, cast('bass'), NO_SKILL, seeded(1));
    expect(won.nextRun.phase).toBe('victory');
    expect(won.nextRun.lastClearSummary).not.toBeNull();
    expect(won.nextMeta.runsWon).toBe(1);
    const endless = enterEndlessMode(won.nextRun, seeded(2));
    expect(endless).toMatchObject({ phase: 'blind_select', tide: 9, endless: true, activeBlindIndex: 0 });
    expect(endless.targetScore).toBe(getTideTargetScores(9).calm);
  });

  it('scales every later tide and Endless by the Daily Challenge multiplier', () => {
    const { run } = shopRun({ activeBlindIndex: 2 });
    const plain = advanceFromShop(run, seeded(2));
    const daily = advanceFromShop(run, seeded(2), 1.3);
    expect(daily.blinds).toEqual(scaleBlindsForDaily(plain.blinds, 1.3));
    expect(daily.blinds.map((b) => b.targetScore)).toEqual([1170, 1820, 2795]);
    expect(daily.targetScore).toBe(1170);
    const won: RunState = { ...run, phase: 'victory', tide: 8 };
    expect(enterEndlessMode(won, seeded(2), 0.9).targetScore).toBe(Math.round(getTideTargetScores(9).calm * 0.9));
  });

  it('plays a whole tide from Calm to Tide 2', () => {
    const rng = seeded(2026);
    let meta = createDefaultMeta();
    let run = createInitialRun('bamboo', meta, rng);
    for (const index of [0, 1, 2] as const) {
      expect(run).toMatchObject({ phase: 'blind_select', activeBlindIndex: index, tide: 1 });
      run = startBlind(run, index, meta, rng);
      expect(run).toMatchObject({ phase: 'fishing', roundScore: 0, livewell: [] });
      expect(run.activeBossRuleId === null).toBe(index !== 2);

      const skilled: CatchPerformance = { perfectHook: true, sweetStreak: 8, spotBonus: true, castTier: 3 };
      while (run.phase === 'fishing') {
        const fish = rollFishForCast(run, meta, true, 3, rng);
        ({ nextRun: run, nextMeta: meta } = applyCatchToRun(run, meta, fish, skilled, rng));
      }
      expect(run.phase).toBe('blind_clear');

      run = openShopAfterClear(run, meta, rng);
      expect(run.phase).toBe('shop');
      expect(run.shop!.items).toHaveLength(6);
      const affordable = run.shop!.items.find((i) => i.kind === 'chart')!;
      const bought = buyShopItem(run, meta, affordable.itemId);
      expect(bought.ok).toBe(true);
      run = rerollShop({ ...bought.nextRun, money: 20 }, meta, rng);
      expect(run.money).toBe(17);
      expect(run.shop!.items.every((i) => !i.sold)).toBe(true);
      run = advanceFromShop(run, rng);
    }
    expect(run).toMatchObject({ phase: 'blind_select', tide: 2, activeBlindIndex: 0, activeBossRuleId: null });
    expect(run.blinds.every((b) => !b.cleared)).toBe(true);
  });
});

describe('storage', () => {
  afterEach(() => vi.unstubAllGlobals());

  const stubStorage = () => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
        removeItem: (k: string) => void data.delete(k),
      },
    });
    return data;
  };

  it('falls back safely without localStorage', () => {
    expect(loadMeta()).toEqual(createDefaultMeta());
    expect(loadRun()).toBeNull();
    expect(() => { saveMeta(createDefaultMeta()); resetAllData(); }).not.toThrow();
  });

  it('round-trips meta and runs', () => {
    stubStorage();
    const { run, meta } = shopRun();
    saveMeta(meta);
    saveRun(run);
    expect(loadMeta()).toEqual(meta);
    expect(loadRun()).toEqual(run);
    clearSavedRun();
    expect(loadRun()).toBeNull();
    expect(loadMeta()).toEqual(meta);
    resetAllData();
    expect(loadMeta()).toEqual(createDefaultMeta());
  });

  it('round-trips a full session and rejects a broken one', () => {
    const data = stubStorage();
    const { run } = shopRun();
    const session: SavedSessionEnvelope = {
      run, seed: 7, rngCalls: 42, dailyTargetMult: 1.2, locationId: 'coral_atoll',
      dailyLocations: ['coral_atoll', 'freshwater_creek', 'misty_bayou'], locationPickedForTide: 1,
      equippedHatId: 'rusty_cap', activeRelicRodId: null, waterMatchedBait: true, bonusChumNextBlind: 1,
      seenEventIds: ['wishing_well'], marketOffers: buildMarketOffers([caughtFish('bass')], 'coral_atoll', null, null),
      gearOffer: { kind: 'relic_rod', id: 'bog_witch_reed', price: 12 }, gearOfferSold: false,
      pendingBossReward: unlockBossReward(createDefaultExpansionMeta(), 'murk').reward, runBestWeights: { bass: 2.5 },
    };
    expect(loadSession()).toBeNull();
    saveSession(session);
    expect(loadSession()).toEqual(session);
    clearSession();
    expect(loadSession()).toBeNull();
    for (const broken of [
      { run: {} }, { locationId: 'toString' }, { equippedHatId: 'fake' }, { dailyLocations: [] },
      { rngCalls: null }, { gearOffer: { kind: 'hat', id: 'bog_witch_reed', price: 1 } }, { runBestWeights: null },
    ]) {
      data.set('baitro_session_v1', JSON.stringify({ ...session, ...broken }));
      expect(loadSession()).toBeNull();
    }
    saveSession(session);
    resetAllData();
    expect(data.size).toBe(0);
  });

  it('survives corrupt saves and upgrades legacy saves missing gacha fields', () => {
    const data = stubStorage();
    data.set('baitro_meta_v1', '{not json');
    data.set('baitro_run_v1', '{"phase":"fishing"}');
    expect(loadMeta()).toEqual(createDefaultMeta());
    expect(loadRun()).toBeNull();

    // Legacy meta without pearls, goldenTickets, charms
    data.set('baitro_meta_v1', JSON.stringify({
      collection: {},
      aquariumSlots: [null, null, null, null, null, null],
      epicPity: 2,
      goldPity: 4,
      totalCatches: 10,
      bestRunTide: 3,
      bestSingleCatchScore: 500,
      runsPlayed: 1,
      runsWon: 0,
    }));
    expect(loadMeta()).toMatchObject({ pearls: 0, goldenTickets: 0, charms: {}, epicPity: 2, goldPity: 4 });
  });
});

describe('expansion wiring', () => {
  const stepOf = (b: { steps: { sourceId: string }[] }, id: string) => b.steps.find((s) => s.sourceId === id);

  it('normalizes raw reel ticks into a 0 to 8 streak', () => {
    expect([-5, 0, 4, 5, 39, 40, 400].map(normalizeSweetStreak)).toEqual([0, 0, 0, 1, 7, 8, 8]);
  });

  it('biases ponds and casts toward the families a location favors', () => {
    const { run, meta } = fishingRun();
    const bogShare = (locationId?: 'misty_bayou' | 'coral_atoll') => {
      const rng = seeded(11);
      const pond = Array.from({ length: 200 }, () => spawnPondFish(3, 'calm', meta, false, 0, rng, { locationId })).flat();
      const casts = Array.from({ length: 1000 }, () => rollFishForCast(run, meta, false, 1, rng, { locationId }));
      return [
        pond.filter((f) => f.family === 'bog').length / pond.length,
        casts.filter((c) => c.species.family === 'bog').length / casts.length,
      ];
    };
    const [bayou, base, atoll] = [bogShare('misty_bayou'), bogShare(), bogShare('coral_atoll')];
    for (const i of [0, 1]) {
      expect(bayou[i]).toBeGreaterThan(base[i] * 1.2);
      expect(atoll[i]).toBeLessThan(base[i]);
    }
  });

  it('scores Water-Matched Bait as a ×1.5 step after the Lures', () => {
    const { run, meta } = fishingRun({ lures: [lure('ruby_bobber')] });
    const plain = applyCatchToRun(run, meta, cast('bass'), NO_SKILL, seeded(5));
    const matched = applyCatchToRun(run, meta, cast('bass'), NO_SKILL, seeded(5), {
      locationId: 'freshwater_creek', waterMatchedBait: true,
    });
    expect(plain.breakdown.steps.some((s) => s.label === 'Water-Matched Bait')).toBe(false);
    expect(matched.breakdown.steps.at(-1)).toMatchObject({
      sourceType: 'skill', label: 'Water-Matched Bait', multFactor: 1.5,
      runningMult: (FISH_BY_ID.bass.baseMult + 4) * 1.5,
    });
  });

  it('choog_crown: mutes Mult bonuses on non-Bog Commons and boosts Bog and Legendary fish', () => {
    const lures = [lure('ruby_bobber'), lure('rusty_spoon'), lure('trophy_scale', 2)];
    const aquariumAuras = { ...computeAquariumAuras(createDefaultMeta()), multFlat: 5, multX: 2 };
    const over = { livewell: [caughtFish('bass')], aquariumAuras };
    const crowned = { ...over, equippedHatId: 'choog_crown' as const };

    const common = score('bass', lures, crowned);
    expect(common.finalMult).toBe(FISH_BY_ID.bass.baseMult);
    expect(common.finalScore).toBe(score('bass', lures, over).finalScore);
    expect(stepOf(common, 'choog_crown')).toMatchObject({ label: 'Choog Crown: no Mult bonus' });

    const bog = FISH_LIST.find((f) => f.family === 'bog')!;
    const legendary = FISH_LIST.find((f) => f.rarity === 'legendary' && f.family !== 'bog')!;
    for (const { id } of [bog, legendary]) {
      const boosted = score(id, lures, crowned);
      expect(boosted.finalMult).toBeCloseTo(score(id, lures, over).finalMult * 1.6);
      expect(stepOf(boosted, 'choog_crown')).toMatchObject({ multFactor: 1.6, moneyDelta: 3 });
    }
  });

  it('keeps running totals at or above 0 Score and 1 Mult under gear penalties', () => {
    const b = score('bass', [], { equippedHatId: 'tinfoil_bucket', activeRelicRodId: 'prismglass_rod', castIndexInBlind: 0 });
    expect(b.finalMult).toBe(1);
    expect(b.totalPoints).toBe(b.finalScore);
    expect(b.steps.slice(-2).map((s) => s.sourceId)).toEqual(['tinfoil_bucket', 'prismglass_rod']);
  });

  it('gilded_tricorne: raises the Blind Clear interest cap from $5 to $10', () => {
    expect([getInterestCap(null), getInterestCap('rusty_cap'), getInterestCap('gilded_tricorne')]).toEqual([5, 5, 10]);
    const { run, meta } = fishingRun({ money: 100, roundScore: 99_999 });
    const interest = (equippedHatId: 'gilded_tricorne' | null) =>
      applyCatchToRun(run, meta, cast('bass'), NO_SKILL, seeded(5), { equippedHatId }).nextRun.lastClearSummary?.interestEarned;
    expect(interest(null)).toBe(5);
    expect(interest('gilded_tricorne')).toBe(10);
  });

  it('clockwork_winch: pays at most $2 per catch and a snap ends the run', () => {
    const { run, meta } = fishingRun({ lures: [] });
    const activeRelicRodId = 'clockwork_winch' as const;
    const pay = (sweetStreak: number) =>
      applyCatchToRun(run, meta, cast('bass'), { ...NO_SKILL, sweetStreak }, seeded(5), { activeRelicRodId }).breakdown.moneyEarned;
    expect([pay(0), pay(3), pay(8), pay(40)]).toEqual([0, 2, 2, 2]);

    expect(applySnapToRun(run).nextRun).toMatchObject({ phase: 'fishing', castsRemaining: run.castsRemaining - 1 });
    expect(applySnapToRun(run, activeRelicRodId).nextRun).toMatchObject({ phase: 'gameover', castsRemaining: 0 });

    const insured = applySnapToRun({ ...run, lures: [lure('snap_insurance')] }, activeRelicRodId);
    expect(insured.protectedByLure).toBe(true);
    expect(insured.nextRun).toMatchObject({ phase: 'fishing', castsRemaining: run.castsRemaining });
  });

  it('prismglass_rod: forces an edition on every 3rd catch of the run, cycling through all three', () => {
    const { run, meta } = fishingRun({ lures: [] });
    const expansion = { activeRelicRodId: 'prismglass_rod' as const };
    const third = { ...run, totalFishCaught: 2 };
    // An rng of 0.99 never rolls a natural edition.
    expect(rollFishForCast(run, meta, false, 1, () => 0.99, expansion).edition).toBe('standard');
    expect(rollFishForCast(third, meta, false, 1, () => 0.99).edition).toBe('standard');
    expect(rollFishForCast(third, meta, false, 1, () => 0.99, expansion).edition).toBe('foil');

    for (const [totalFishCaught, edition] of [[5, 'holo'], [8, 'polychrome'], [11, 'foil']] as const) {
      const later = { ...run, totalFishCaught };
      expect(rollFishForCast(later, meta, false, 1, () => 0.99, expansion).edition).toBe(edition);
      const { caught, breakdown } = applyCatchToRun(later, meta, cast('bass'), NO_SKILL, seeded(5), expansion);
      expect(caught.edition).toBe(edition);
      expect(stepOf(breakdown, edition)).toBeDefined();
    }

    const landed = applyCatchToRun(third, meta, cast('bass'), NO_SKILL, seeded(5), expansion);
    expect(landed.caught.edition).toBe('foil');
    expect(stepOf(landed.breakdown, 'foil')).toMatchObject({ sourceType: 'edition', scoreDelta: 50 });
    expect(stepOf(landed.breakdown, 'prismglass_rod')).toBeUndefined();
  });

  it('applies passive cast and chum changes when a blind starts', () => {
    const meta = createDefaultMeta();
    const run = createInitialRun('bamboo', meta, seeded(1));
    const base = startBlind(run, 0, meta, seeded(2));
    const geared = startBlind(run, 0, meta, seeded(2), {
      equippedHatId: 'storm_souwester', activeRelicRodId: 'bog_witch_reed',
    });
    expect(geared.maxCasts).toBe(base.maxCasts - 1);
    expect(geared.castsRemaining).toBe(geared.maxCasts);
    expect(geared.chumRemaining).toBe(base.chumRemaining + 2);
  });

  it('sells Lures over the Bog Witch Reed limit, without stacking chum', () => {
    const lures = [...Array.from({ length: 4 }, () => lure('rusty_spoon')), lure('choog_idol', 1, 'polychrome')];
    const { run } = fishingRun({ lures });
    const value = LURE_BY_ID.choog_idol.sellValue + 2;
    const spent = { ...run, chumRemaining: run.maxChum - 1 };
    const reed = applyRelicRodSwap(spent, 'bog_witch_reed');
    expect(reed).toMatchObject({ lureSlots: 4, maxChum: run.maxChum + 2, chumRemaining: run.maxChum + 1 });
    expect(reed.lures).toEqual(lures.slice(0, 4));
    expect(reed).toMatchObject({ money: run.money + value, totalMoneyEarned: run.totalMoneyEarned + value });
    expect(applyRelicRodSwap(reed, 'bog_witch_reed')).toEqual(reed);
    expect(applyRelicRodSwap(reed, 'captains_harpoon')).toMatchObject({
      lureSlots: 5, maxChum: spent.maxChum, chumRemaining: spent.chumRemaining, money: reed.money,
    });
  });

  it('scales reel difficulty by location within 1 to 10', () => {
    const at = (reelDifficulty: number, id?: 'storm_shoals' | 'freshwater_creek') =>
      getEffectiveReelDifficulty({ ...FISH_BY_ID.bass, reelDifficulty }, id);
    expect([at(5), at(5, 'storm_shoals'), at(10, 'storm_shoals'), at(1, 'freshwater_creek')]).toEqual([5, 5.9, 10, 1]);
  });

  it('offers unlocked gear in the shop only after bosses are beaten', () => {
    const fresh = createDefaultExpansionMeta();
    expect(rollShopUnlockedGearOffer(fresh, null, null)).toBeNull();

    const { nextMeta } = unlockBossReward(fresh, 'murk');
    expect(rollShopUnlockedGearOffer(nextMeta, null, null, () => 0)).toEqual({
      kind: 'hat', id: 'lantern_beanie', price: HAT_BY_ID.lantern_beanie.price,
    });
    // Equipped gear is never offered again.
    expect(rollShopUnlockedGearOffer(nextMeta, 'lantern_beanie', null, () => 0)).toEqual({
      kind: 'relic_rod', id: 'bog_witch_reed', price: RELIC_ROD_BY_ID.bog_witch_reed.price,
    });
    expect(rollShopUnlockedGearOffer(nextMeta, 'lantern_beanie', 'bog_witch_reed')).toBeNull();
  });
});
