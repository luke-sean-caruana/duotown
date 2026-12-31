import { describe, expect, it } from 'vitest';
import { FISH_BY_ID } from '../../data/fish';
import {
  NO_SKILL,
  createRng,
  makeCastFish,
  makeCaughtFish,
  makeFishingRun,
  makeLure,
  scoreCatch,
} from '../../test/helpers';
import type { CatchPerformance, CaughtFish, FishSpeciesId, LureId } from '../../types/game';
import { applyCatchToRun, recordCatchInMeta } from '../engine';
import { computeAquariumAuras } from '../gacha';
import { detectCombos, type EvaluateCatchParams } from '../scoring';
import { createDefaultMeta } from '../storage';

describe('scoring cascade', () => {
  it('scores a plain catch from base fish stats', () => {
    expect(scoreCatch('bass')).toMatchObject({ finalScore: 22, finalMult: 1, totalPoints: 22 });
  });

  it('applies every scoring stage in order with exact totals', () => {
    const aquariumAuras = {
      ...computeAquariumAuras(createDefaultMeta()),
      scoreFlat: 10,
      multFlat: 1,
      familyScore: { shoreline: 6 },
      familyMult: { shoreline: 2 },
      multX: 2,
    };

    const breakdown = scoreCatch('bass', [makeLure('rusty_spoon'), makeLure('ruby_bobber')], {
      weightKg: 6,
      edition: 'polychrome',
      starRank: 3,
      echoActive: true,
      aquariumAuras,
      familyLevels: { shoreline: 3, reef: 1, crustacean: 1, deepwater: 1, bog: 1, leviathan: 1 },
      performance: { perfectHook: true, sweetStreak: 4, spotBonus: true, castTier: 3 },
      livewell: [makeCaughtFish('bass', { weightKg: 1 })],
      bossRuleId: 'rust_hook',
    });

    // Score: 44 echo + 24 chart + 30 star + 11 weight + 15 + 8 + 10 skill + 15 pair + 10 + 6 aura + 30 spoon
    expect(breakdown.finalScore).toBe(203);
    // Mult: (1 + 2 + 2 + 1 hook + 2 cast + 1 pair + 1 + 2) x2 + 4, then x1.4 cast, x1.5 poly, x0.75 boss
    expect(breakdown.finalMult).toBe(44.1);
    expect(breakdown.totalPoints).toBe(Math.round(203 * 44.1));

    const stageOrder = breakdown.steps
      .map((s) => s.sourceType)
      .filter((type, i, all) => type !== all[i - 1]);
    expect(stageOrder).toEqual([
      'fish', 'family', 'star', 'fish', 'skill', 'combo', 'aquarium', 'lure', 'skill', 'edition', 'boss',
    ]);
  });

  it('keeps running score and mult consistent across every step', () => {
    const breakdown = scoreCatch(
      'choogfish',
      [makeLure('choog_idol'), makeLure('heavy_lead'), makeLure('power_reel')],
      { weightKg: 333.33, performance: { ...NO_SKILL, sweetStreak: 5 }, edition: 'holo' },
    );

    let runningScore = 0;
    let runningMult = 0;
    for (const step of breakdown.steps) {
      runningScore += step.scoreDelta ?? 0;
      runningMult = (runningMult + (step.multDelta ?? 0)) * (step.multFactor ?? 1);
      expect(step.runningScore).toBeCloseTo(runningScore, 3);
      expect(step.runningMult).toBeCloseTo(runningMult, 3);
    }
    expect(breakdown.steps.at(-1)).toMatchObject({
      runningScore: breakdown.finalScore,
      runningMult: breakdown.finalMult,
    });
  });

  it('applies foil, holo, and polychrome editions to fish and lures', () => {
    expect(scoreCatch('bass', [], { edition: 'foil' }).finalScore).toBe(72);
    expect(scoreCatch('bass', [], { edition: 'holo' }).finalMult).toBe(11);
    expect(scoreCatch('bass', [makeLure('ruby_bobber', 1, 'polychrome')]).finalMult).toBe(7.5);
    expect(scoreCatch('bass', [makeLure('rusty_spoon', 1, 'foil')]).finalScore).toBe(102);
  });

  it('applies cast tiers, water match, polychrome, and boss finishers in order', () => {
    const tier1 = scoreCatch('bass', [makeLure('ruby_bobber')], { performance: { ...NO_SKILL, castTier: 1 } });
    const tier2 = scoreCatch('bass', [makeLure('ruby_bobber')], { performance: { ...NO_SKILL, castTier: 2 } });
    const tier3 = scoreCatch('bass', [makeLure('ruby_bobber')], { performance: { ...NO_SKILL, castTier: 3 } });

    expect(tier1.finalMult).toBe(5);
    expect(tier2.finalMult).toBe(7);
    expect(tier3.finalMult).toBe(9.8);
    expect(tier2.steps.some((s) => s.label === 'Power Cast ×2')).toBe(true);
    expect(tier3.steps.at(-1)).toMatchObject({ label: 'Trophy Cast ×3', multFactor: 1.4 });

    const stacked = scoreCatch('bass', [makeLure('ruby_bobber')], {
      edition: 'polychrome',
      waterMatchedBait: true,
      performance: { ...NO_SKILL, castTier: 3 },
      equippedHatId: 'tinfoil_bucket',
      bossRuleId: 'rust_hook',
    });
    // 1 base + 2 trophy cast + 4 lure + 10 hat, then all multipliers, then boss penalty
    expect(stacked.finalMult).toBeCloseTo(17 * 1.5 * 1.4 * 1.5 * 0.75, 3);
    expect(stacked.steps.slice(-4).map((s) => s.sourceId)).toEqual([
      'water_match', 'cast_tier', 'polychrome', 'rust_hook',
    ]);
  });

  it('scores Head Sweet-Spot (+20 Score, +1 Mult) in place of On Target', () => {
    const skillSteps = (perf: Partial<CatchPerformance>) =>
      scoreCatch('bass', [], { performance: { ...NO_SKILL, ...perf } })
        .steps.filter((s) => s.sourceType === 'skill');

    expect(skillSteps({ spotBonus: true, headSweetSpot: true })).toEqual([
      expect.objectContaining({
        sourceId: 'head_sweet_spot',
        label: 'Head Sweet-Spot',
        scoreDelta: 20,
        multDelta: 1,
      }),
    ]);
    expect(skillSteps({ spotBonus: true, headSweetSpot: false })).toEqual([
      expect.objectContaining({ sourceId: 'spot_bonus', label: 'On Target', scoreDelta: 10 }),
    ]);
    expect(skillSteps({})).toEqual([]);
  });

  it('rewards placing +Mult lures to the left of xMult lures', () => {
    const leftAdd = scoreCatch('bass', [makeLure('ruby_bobber'), makeLure('gilded_scale')], { edition: 'foil' });
    const rightAdd = scoreCatch('bass', [makeLure('gilded_scale'), makeLure('ruby_bobber')], { edition: 'foil' });
    expect(leftAdd.finalMult).toBe(7.5);
    expect(rightAdd.finalMult).toBe(5.5);
  });

  it('applies boss scoring rules (rust_hook and leviathan)', () => {
    expect(scoreCatch('sunfish', [], { bossRuleId: 'rust_hook' }).finalMult).toBe(1.5);
    expect(scoreCatch('sunfish', [], { bossRuleId: 'leviathan' }).finalMult).toBe(1);
    expect(scoreCatch('lionfish', [], { bossRuleId: 'leviathan' }).finalMult).toBe(4);
  });
});

describe('lure behaviors', () => {
  const tier2 = { performance: { ...NO_SKILL, castTier: 2 as const } };
  const tier3 = { performance: { ...NO_SKILL, castTier: 3 as const } };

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
    ['combo_spinner', 'bass', { livewell: [makeCaughtFish('bass')] }, { mult: 8 }],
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
  ])('applies %s on %s', (id, fish, overrides, delta) => {
    const baseline = scoreCatch(fish, [], overrides);
    const withLure = scoreCatch(fish, [makeLure(id)], overrides);

    expect(withLure.finalScore - baseline.finalScore).toBeCloseTo(delta.score ?? 0);
    expect(withLure.finalMult - baseline.finalMult).toBeCloseTo(delta.mult ?? 0);
    expect(withLure.moneyEarned - baseline.moneyEarned).toBe(delta.money ?? 0);
    expect(withLure.pearlsEarned - baseline.pearlsEarned).toBe(delta.pearls ?? 0);
  });

  it('scales Aquarium Whisperer with displayed fish count', () => {
    expect(scoreCatch('sunfish', [makeLure('aquarium_whisperer')], { aquariumCount: 5 }).finalMult).toBe(4);
  });

  it('doubles Gambler\'s Dice odds with Lucky Clover', () => {
    const rng = () => 0.5;
    expect(scoreCatch('bass', [makeLure('gamblers_dice')], { rng }).finalMult).toBe(1);
    expect(scoreCatch('bass', [makeLure('gamblers_dice'), makeLure('lucky_clover')], { rng }).finalMult).toBe(3);
  });

  it('copies the right-hand lure with Blueprint Jig (including chains, no-op at rightmost)', () => {
    expect(scoreCatch('bass', [makeLure('blueprint_jig'), makeLure('ruby_bobber')]).finalMult).toBe(9);
    expect(
      scoreCatch('bass', [makeLure('blueprint_jig'), makeLure('blueprint_jig'), makeLure('ruby_bobber')]).finalMult,
    ).toBe(13);
    expect(scoreCatch('bass', [makeLure('ruby_bobber'), makeLure('blueprint_jig')]).finalMult).toBe(5);
    expect(scoreCatch('bass', [makeLure('blueprint_jig'), makeLure('blueprint_jig')])).toMatchObject({
      finalScore: 22,
      finalMult: 1,
    });
  });

  it('retriggers Epic or better fish with Choog Idol', () => {
    const { baseScore, baseMult } = FISH_BY_ID.volt_eel;
    expect(scoreCatch('volt_eel', [makeLure('choog_idol')])).toMatchObject({
      finalScore: baseScore * 2,
      finalMult: baseMult * 3,
    });
    expect(scoreCatch('choogfish', [makeLure('choog_idol')])).toMatchObject({ finalScore: 480, finalMult: 30 });
    expect(scoreCatch('bass', [makeLure('choog_idol')])).toMatchObject({ finalScore: 22, finalMult: 1.5 });
  });

  it('retriggers the first lure with Echo Lure without infinite recursion', () => {
    expect(scoreCatch('bass', [makeLure('rusty_spoon'), makeLure('echo_lure')]).finalScore).toBe(82);
    expect(scoreCatch('bass', [makeLure('ruby_bobber'), makeLure('echo_lure')], { echoActive: true })).toMatchObject({
      finalScore: 44,
      finalMult: 11.25,
    });
    expect(scoreCatch('bass', [makeLure('echo_lure')]).finalMult).toBe(1);
    expect(
      scoreCatch('bass', [makeLure('blueprint_jig'), makeLure('echo_lure'), makeLure('ruby_bobber')]).finalMult,
    ).toBe(5);
  });

  it('grows scaling lures once per catch (even when copied) without mutating inputs', () => {
    const copied = scoreCatch('lionfish', [makeLure('blueprint_jig'), makeLure('prism_feather')]);
    expect(copied.updatedLures[1].scalingValue).toBe(1.1);
    expect(copied.finalMult).toBeCloseTo(4 * 1.1 * 1.1, 3);
    expect(scoreCatch('bass', [makeLure('prism_feather', 1.3)]).updatedLures[0].scalingValue).toBe(1.3);
    expect(scoreCatch('bass', [makeLure('trophy_scale')], { isNewWeightRecord: true }).finalMult).toBe(1.1);

    const original = makeLure('trophy_scale');
    const { run, meta } = makeFishingRun({ lures: [original], targetScore: 1e9 });
    const first = applyCatchToRun(run, meta, makeCastFish('bass', { weightKg: 2 }), NO_SKILL, createRng(5));
    const second = applyCatchToRun(first.nextRun, first.nextMeta, makeCastFish('bass', { weightKg: 3 }), NO_SKILL, createRng(6));
    const third = applyCatchToRun(second.nextRun, second.nextMeta, makeCastFish('bass', { weightKg: 1 }), NO_SKILL, createRng(7));

    expect(second.nextRun.lures[0].scalingValue).toBeCloseTo(1.2);
    expect(third.nextRun.lures[0].scalingValue).toBeCloseTo(1.2);
    expect(original.scalingValue).toBe(1);
  });

  it('scales Trophy Scale from run records rather than all-time profile bests', () => {
    const { run, meta } = makeFishingRun({ lures: [makeLure('trophy_scale')], targetScore: 1e9 });
    const veteranMeta = recordCatchInMeta(meta, FISH_BY_ID.bass, 6, 1).nextMeta;
    const scaleAfter = (runBestWeights?: Partial<Record<FishSpeciesId, number>>) =>
      applyCatchToRun(run, veteranMeta, makeCastFish('bass', { weightKg: 3 }), NO_SKILL, createRng(5), {
        runBestWeights,
      }).nextRun.lures[0].scalingValue;

    expect(scaleAfter()).toBe(1);
    expect(scaleAfter({})).toBe(1.1);
    expect(scaleAfter({ bass: 2 })).toBe(1.1);
    expect(scaleAfter({ bass: 3 })).toBe(1);
  });
});

describe('livewell combos', () => {
  const comboIds = (livewell: CaughtFish[], speciesId: FishSpeciesId, weightKg = 0.5) => {
    const { family, rarity } = FISH_BY_ID[speciesId];
    return detectCombos(livewell, { speciesId, family, rarity, weightKg }).map((c) => c.id);
  };

  it('detects pair, school, full_cooler, heavy_chain, rarity_climb, and rainbow_haul', () => {
    expect(comboIds([], 'bass')).toEqual([]);

    expect(comboIds([makeCaughtFish('bass')], 'bass')).toEqual(['pair']);
    expect(comboIds([makeCaughtFish('bass')], 'sunfish')).toEqual([]);

    expect(comboIds([makeCaughtFish('bass')], 'harbor_carp')).toEqual([]);
    expect(comboIds([makeCaughtFish('bass'), makeCaughtFish('sunfish')], 'harbor_carp')).toEqual(['school']);

    const threeFish = [makeCaughtFish('bass'), makeCaughtFish('sunfish'), makeCaughtFish('clown_tang')];
    expect(comboIds(threeFish.slice(1), 'tiger_shrimp')).not.toContain('full_cooler');
    expect(comboIds(threeFish, 'tiger_shrimp')).toEqual(['full_cooler']);

    expect(
      comboIds([makeCaughtFish('bass', { weightKg: 1 }), makeCaughtFish('clown_tang', { weightKg: 2 })], 'mudskipper', 3),
    ).toEqual(['heavy_chain']);
    expect(
      comboIds([makeCaughtFish('bass', { weightKg: 2 }), makeCaughtFish('clown_tang', { weightKg: 1 })], 'mudskipper', 3),
    ).toEqual([]);

    expect(comboIds([makeCaughtFish('bass')], 'lionfish')).toEqual(['rarity_climb']);
    expect(comboIds([makeCaughtFish('lionfish')], 'bass')).toEqual([]);

    const threeFamilies = [makeCaughtFish('bass'), makeCaughtFish('clown_tang'), makeCaughtFish('tiger_shrimp')];
    expect(comboIds(threeFamilies, 'mudskipper')).toEqual(['full_cooler', 'rainbow_haul']);
    expect(scoreCatch('mudskipper', [], { livewell: threeFamilies }).finalMult).toBe((1 + 2) * 1.5);
  });
});
