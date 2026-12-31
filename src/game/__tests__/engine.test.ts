import { describe, expect, it } from 'vitest';
import { TIDE_CHART_BY_ID, getTideTargetScores } from '../../data/catalog';
import { FISH_BY_ID, FISH_LIST } from '../../data/fish';
import { LURE_BY_ID } from '../../data/lures';
import {
  HAT_BY_ID,
  RELIC_ROD_BY_ID,
  createDefaultExpansionMeta,
  unlockBossReward,
} from '../../expansion/bossUnlocks';
import {
  NO_SKILL,
  createRng,
  makeCastFish,
  makeCaughtFish,
  makeFishingRun,
  makeLure,
  makeShopRun,
  rarityRank,
  scoreCatch,
} from '../../test/helpers';
import type { BaitId, CatchPerformance, LureId, RunState, TideTagId } from '../../types/game';
import {
  activateBait,
  advanceFromShop,
  applyCatchToRun,
  applyRelicRodSwap,
  applySkipTagToMeta,
  applySnapToRun,
  buyShopItem,
  createInitialRun,
  enterEndlessMode,
  generateTideBlinds,
  getEffectiveReelDifficulty,
  getInterestCap,
  getTotalSweetZoneBonus,
  normalizeSweetStreak,
  openShopAfterClear,
  reorderLures,
  rerollShop,
  rollFishForCast,
  rollShopUnlockedGearOffer,
  scaleBlindsForDaily,
  sellLure,
  skipBlind,
  spawnPondFish,
  startBlind,
  useChum,
} from '../engine';
import { computeAquariumAuras } from '../gacha';
import { createDefaultMeta } from '../storage';

describe('pond spawning and casting', () => {
  it('spawns distinct species inside the visible water and scales Rare+ odds with luck', () => {
    for (let tide = 1; tide <= 10; tide++) {
      const pond = spawnPondFish(tide, 'boss', createDefaultMeta(), true, 1, createRng(tide));
      expect(new Set(pond.map((f) => f.speciesId)).size).toBe(pond.length);
      for (const fish of pond) {
        expect(fish.x).toBeGreaterThanOrEqual(0.1);
        expect(fish.x).toBeLessThanOrEqual(0.9);
        expect(fish.y).toBeGreaterThanOrEqual(0.25);
        expect(fish.y).toBeLessThanOrEqual(0.85);
        expect(FISH_BY_ID[fish.speciesId].minTide).toBeLessThanOrEqual(tide);
        expect(fish.glint).toBe(rarityRank(fish.rarity) >= rarityRank('rare'));
      }
    }

    const countGlints = (luck: number) => {
      const rng = createRng(7);
      return Array.from({ length: 100 }, () => spawnPondFish(1, 'calm', createDefaultMeta(), false, luck, rng))
        .flat()
        .filter((f) => f.glint).length;
    };
    expect(countGlints(1)).toBeGreaterThan(countGlints(0) * 1.3);
  });

  it('removes caught fish from the pond pool until Chum refreshes it', () => {
    const { run, meta } = makeFishingRun({ targetScore: 1e9, castsRemaining: 5, chumRemaining: 1 });
    const initialCount = run.pondFish.length;
    const firstSpecies = run.pondFish[0].speciesId;

    const afterCatch = applyCatchToRun(run, meta, makeCastFish(firstSpecies), NO_SKILL, createRng(5)).nextRun;
    expect(afterCatch.pondFish).toHaveLength(initialCount - 1);
    expect(afterCatch.pondFish.some((f) => f.speciesId === firstSpecies)).toBe(false);
    expect(afterCatch.caughtPondSpecies).toContain(firstSpecies);

    // Aiming, pond candidates, and open-water fallback all respect caughtPondSpecies
    const rng = createRng(17);
    for (let i = 0; i < 100; i++) {
      const rolled = rollFishForCast(afterCatch, meta, i % 2 === 0, 1, rng, {
        targetedSpeciesId: firstSpecies,
        headSweetSpot: true,
      });
      expect(rolled.species.id).not.toBe(firstSpecies);
    }

    const chummed = useChum(afterCatch, meta, () => 0);
    expect(chummed.chumRemaining).toBe(0);
    expect(chummed.caughtPondSpecies).toEqual([]);
    expect(chummed.pondFish).toHaveLength(initialCount);
    expect(new Set(chummed.pondFish.map((f) => f.speciesId)).size).toBe(initialCount);
    expect(chummed.pondFish.some((f) => f.glint)).toBe(true);
    expect(useChum(chummed, meta)).toBe(chummed);
  });

  it('hooks aimed shadows at 82% (94% on head sweet-spot) while honoring guaranteed-rare bait', () => {
    const { run, meta } = makeFishingRun({ pondFish: [] });
    const hooksTarget = (firstRoll: number, spotBonus: boolean, headSweetSpot?: boolean) => {
      let usedFirst = false;
      const rng = () => {
        if (usedFirst) return 0;
        usedFirst = true;
        return firstRoll;
      };
      return (
        rollFishForCast(run, meta, spotBonus, 1, rng, { targetedSpeciesId: 'harbor_carp', headSweetSpot })
          .species.id === 'harbor_carp'
      );
    };

    expect(hooksTarget(0.81, true)).toBe(true);
    expect(hooksTarget(0.83, true)).toBe(false);
    expect(hooksTarget(0.93, true, true)).toBe(true);
    expect(hooksTarget(0.95, true, true)).toBe(false);
    expect(hooksTarget(0.1, false, true)).toBe(false);

    // Bloodworm overrides common targeted fish
    const rareBuffed = { ...run, activeBuffs: { ...run.activeBuffs, nextCastGuaranteedRare: true } };
    const rolled = rollFishForCast(rareBuffed, meta, true, 1, () => 0, { targetedSpeciesId: 'bass' });
    expect(rarityRank(rolled.species.rarity)).toBeGreaterThanOrEqual(rarityRank('rare'));

    // Head sweet-spot adds rarity luck even when the aimed fish gets away
    const rareRateWhenMissed = (headSweetSpot: boolean) => {
      const inner = createRng(9);
      let rares = 0;
      for (let i = 0; i < 1500; i++) {
        let first = true;
        const rng = () => (first ? ((first = false), 0.99) : inner());
        const fish = rollFishForCast(run, meta, true, 1, rng, { targetedSpeciesId: 'harbor_carp', headSweetSpot });
        if (rarityRank(fish.species.rarity) >= rarityRank('rare')) rares += 1;
      }
      return rares;
    };
    expect(rareRateWhenMissed(true)).toBeGreaterThan(rareRateWhenMissed(false));
  });
});

describe('baits, snaps, and boss rules', () => {
  it('applies cast-buff baits for one cast then clears them', () => {
    const { run, meta } = makeFishingRun({
      baits: ['bloodworm', 'prism_scale', 'echo_sonar', 'lead_sinker'],
      targetScore: 1e9,
    });
    let buffed = run;
    for (let i = 0; i < 4; i++) {
      buffed = activateBait(buffed, meta, 0).nextRun;
    }

    const rng = createRng(8);
    for (let i = 0; i < 30; i++) {
      const fish = rollFishForCast(buffed, meta, i % 2 === 0, 1, rng);
      expect(rarityRank(fish.species.rarity)).toBeGreaterThanOrEqual(rarityRank('rare'));
      expect(fish.edition).toBe('polychrome');
    }

    const { nextRun, breakdown } = applyCatchToRun(buffed, meta, makeCastFish('bass'), NO_SKILL, rng);
    expect(breakdown.steps[0].scoreDelta).toBe(44);
    expect(nextRun.activeBuffs).toMatchObject({
      nextCastPoly: false,
      nextCastGuaranteedRare: false,
      nextCastEcho: false,
      nextCastWeightBoost: 1,
    });
  });

  it('handles instant baits, preserves wasted ones, and clones lures with scaling', () => {
    const useBait = (bait: BaitId, overrides: Partial<RunState> = {}) => {
      const { run, meta } = makeFishingRun({ baits: [bait], ...overrides });
      return activateBait(run, meta, 0, createRng(1));
    };

    expect(useBait('midas_hook', { money: 7 }).nextRun.money).toBe(14);
    expect(useBait('midas_hook', { money: 40 }).nextRun.money).toBe(55);
    expect(useBait('midas_hook', { money: 0 }).nextRun.baits).toEqual(['midas_hook']);

    const pearl = useBait('tide_pearl', { pearls: 1 });
    expect(pearl.nextRun.pearls).toBe(4);
    expect(pearl.nextMeta.pearls).toBe(3);

    expect(useBait('lucky_chum', { chumRemaining: 1 }).nextRun.chumRemaining).toBe(3);
    expect(useBait('lucky_chum', { phase: 'shop' }).nextRun.baits).toEqual(['lucky_chum']);
    expect(useBait('turbo_reel').nextRun.activeBuffs.nextCastTurboReel).toBe(true);
    expect(useBait('leviathan_scent').nextRun.activeBuffs.leviathanScentActive).toBe(true);
    expect(useBait('bloodworm', { lures: [makeLure('bait_hoarder')] }).nextRun.lures[0].scalingValue).toBe(3);

    const cloned = useBait('clone_jar', { lures: [makeLure('prism_feather', 1.9)] }).nextRun;
    expect(cloned.lures.map((l) => [l.id, l.scalingValue])).toEqual([
      ['prism_feather', 1.9],
      ['prism_feather', 1.9],
    ]);
    expect(cloned.lures[0].instanceId).not.toBe(cloned.lures[1].instanceId);

    const fullClone = useBait('clone_jar', { lures: [makeLure('prism_feather')], lureSlots: 1, money: 5 }).nextRun;
    expect(fullClone.lures).toHaveLength(1);
    expect(fullClone.money).toBe(13);
  });

  it('protects one snap per blind with Snap Insurance and ends the run on the last cast', () => {
    const { run, meta } = makeFishingRun({ lures: [makeLure('snap_insurance')] });
    const firstSnap = applySnapToRun(run);
    expect(firstSnap.protectedByLure).toBe(true);
    expect(firstSnap.nextRun.castsRemaining).toBe(run.castsRemaining);

    const secondSnap = applySnapToRun(firstSnap.nextRun);
    expect(secondSnap.protectedByLure).toBe(false);
    expect(secondSnap.nextRun).toMatchObject({ castsRemaining: run.castsRemaining - 1, snapCount: 1 });

    const lastCast = { ...run, castsRemaining: 1, lures: [] };
    expect(applySnapToRun(lastCast).nextRun.phase).toBe('gameover');
    expect(applyCatchToRun(lastCast, meta, makeCastFish('bass'), NO_SKILL, createRng(1)).nextRun.phase).toBe('gameover');
  });

  it('tracks collection records and run stats in meta', () => {
    const { run, meta } = makeFishingRun({ targetScore: 1e9 });
    const first = applyCatchToRun(run, meta, makeCastFish('bass', { weightKg: 3 }), NO_SKILL, createRng(1));
    expect(first.caught).toMatchObject({ isNewSpecies: true, isNewWeightRecord: true, isNewScoreRecord: true });

    const second = applyCatchToRun(first.nextRun, first.nextMeta, makeCastFish('bass', { weightKg: 2 }), NO_SKILL, createRng(1));
    expect(second.caught).toMatchObject({ isNewSpecies: false, isNewWeightRecord: false });
    expect(second.nextMeta).toMatchObject({ totalCatches: 2, runsPlayed: 1, bestRunTide: 1 });
    expect(second.nextMeta.collection.bass).toMatchObject({ caughtCount: 2, bestWeightKg: 3 });
  });

  it('applies boss run rules (kraken_tax, heavy_swell, famine, Tide 8 Leviathan)', () => {
    const rich = makeFishingRun({ money: 5 }, 'kraken_tax');
    const poor = makeFishingRun({ money: 4 }, 'kraken_tax');
    expect(applyCatchToRun(rich.run, rich.meta, makeCastFish('bass'), NO_SKILL, createRng(1)).nextRun.money).toBe(4);
    expect(applyCatchToRun(poor.run, poor.meta, makeCastFish('bass'), NO_SKILL, createRng(1)).nextRun.money).toBe(4);

    const calm = makeFishingRun();
    const swell = makeFishingRun({}, 'heavy_swell');
    expect(getTotalSweetZoneBonus(swell.run, swell.meta)).toBeCloseTo(
      getTotalSweetZoneBonus(calm.run, calm.meta) - 0.06,
    );

    const normal = makeFishingRun({}, 'murk').run;
    const famine = makeFishingRun({}, 'famine').run;
    expect(famine.castsRemaining).toBe(normal.castsRemaining - 1);
    expect(famine.pondFish).toHaveLength(normal.pondFish.length / 2);

    expect(generateTideBlinds(8, createRng(3))[2].bossRuleId).toBe('leviathan');
  });
});

describe('blinds, shop, and progression', () => {
  it('pays reward, capped interest, and unused casts on blind clear without double-paying', () => {
    const { run, meta } = makeFishingRun({ money: 60, pearls: 0, castsRemaining: 4, roundScore: 410, lures: [] });
    const { nextRun, nextMeta } = applyCatchToRun(run, meta, makeCastFish('bass'), NO_SKILL, createRng(1));

    expect(nextRun.phase).toBe('blind_clear');
    expect(nextRun.blinds[0].cleared).toBe(true);
    expect(nextRun.lastClearSummary).toMatchObject({
      baseReward: 3,
      interestEarned: 5,
      unusedCastBonus: 6,
      totalMoneyEarned: 14,
      pearlsEarned: 1,
    });
    expect(nextRun).toMatchObject({ money: 74, pearls: 1 });
    expect(nextMeta.pearls).toBe(meta.pearls + 1);
    expect(applyCatchToRun(nextRun, meta, makeCastFish('bass'), NO_SKILL).nextRun).toBe(nextRun);
  });

  it.each<[TideTagId, (before: RunState, after: RunState) => void]>([
    ['cash_stash', (before, after) => expect(after.money).toBe(before.money + 6)],
    ['pearl_rain', (before, after) => expect(after.pearls).toBe(before.pearls + 4)],
    ['chart_surge', (_, after) => expect(Object.values(after.familyLevels).filter((lvl) => lvl === 2)).toHaveLength(2)],
    ['mythic_capsule', (before, after) => {
      expect(after.pearls).toBe(before.pearls + 3);
      expect(after.pendingTags).toEqual([]);
    }],
    ['free_rerolls', (_, after) => expect(after.pendingTags).toEqual(['free_rerolls'])],
    ['poly_next', (_, after) => expect(after.pendingTags).toEqual(['poly_next'])],
  ])('grants %s when skipping a blind', (tag, assertEffect) => {
    const meta = createDefaultMeta();
    const run = createInitialRun('bamboo', meta, createRng(1));
    run.blinds[0].skipTagId = tag;

    const skipped = skipBlind(run, 0, meta, createRng(2));
    expect(skipped).toMatchObject({ phase: 'blind_select', activeBlindIndex: 1 });
    expect(skipped.blinds[0].skipped).toBe(true);
    assertEffect(run, skipped);
  });

  it('banks meta skip tags and rejects out-of-order starts or boss skips', () => {
    const base = createDefaultMeta();
    expect(applySkipTagToMeta(base, 'pearl_rain').pearls).toBe(4);
    expect(applySkipTagToMeta(base, 'mythic_capsule')).toMatchObject({ pearls: 3, goldenTickets: 1 });
    expect(applySkipTagToMeta(base, 'cash_stash')).toBe(base);

    const run = createInitialRun('bamboo', base, createRng(1));
    expect(startBlind(run, 2, base)).toBe(run);
    const bossSelect = { ...run, activeBlindIndex: 2 as const };
    expect(skipBlind(bossSelect, 2, base)).toBe(bossSelect);
  });

  it('handles shop purchases, Tide Charts, free rerolls, Prism Tag, and lure management', () => {
    const { run, meta } = makeShopRun({ money: 100 });
    const lureItem = run.shop!.items.find((i) => i.kind === 'lure')!;
    expect(buyShopItem({ ...run, money: lureItem.price - 1 }, meta, lureItem.itemId).ok).toBe(false);
    expect(buyShopItem({ ...run, lureSlots: 1 }, meta, lureItem.itemId).ok).toBe(false);
    expect(buyShopItem(run, meta, 'nonexistent').ok).toBe(false);

    const bought = buyShopItem(run, meta, lureItem.itemId);
    expect(bought.ok).toBe(true);
    expect(bought.nextRun.lures.at(-1)).toMatchObject({ id: lureItem.refId, edition: lureItem.edition });
    expect(buyShopItem(bought.nextRun, meta, lureItem.itemId).ok).toBe(false);

    const chartItem = run.shop!.items.find((i) => i.kind === 'chart')!;
    const { family } = TIDE_CHART_BY_ID[chartItem.refId];
    expect(buyShopItem(run, meta, chartItem.itemId).nextRun.familyLevels[family]).toBe(2);

    // Free rerolls spend tag before charging money
    let rerolling = makeShopRun({ money: 10, pendingTags: ['free_rerolls'] }).run;
    for (let i = 0; i < 3; i++) rerolling = rerollShop(rerolling, meta, createRng(i));
    expect(rerolling).toMatchObject({ money: 10, pendingTags: [] });
    rerolling = rerollShop(rerolling, meta, createRng(9));
    expect(rerolling.money).toBe(7);
    expect(rerolling.shop!.rerollCost).toBe(4);
    expect(rerollShop({ ...rerolling, money: 3 }, meta)).toEqual({ ...rerolling, money: 3 });

    // Prism Tag turns the first shop lure Polychrome at base price
    const prismShop = makeShopRun({ pendingTags: ['poly_next'] }).run;
    expect(prismShop.pendingTags).toEqual([]);
    const firstLure = prismShop.shop!.items[0];
    expect(firstLure).toMatchObject({
      kind: 'lure',
      edition: 'polychrome',
      price: LURE_BY_ID[firstLure.refId as LureId].price,
    });

    // Reorder and sell lures
    const lures = [makeLure('rusty_spoon'), makeLure('ruby_bobber'), makeLure('choog_idol')];
    const fishing = makeFishingRun({ lures, money: 0 }).run;
    expect(reorderLures(fishing, 0, 2).lures.map((l) => l.id)).toEqual(['ruby_bobber', 'choog_idol', 'rusty_spoon']);
    expect(reorderLures(fishing, 0, 9)).toBe(fishing);
    const sold = sellLure(fishing, lures[2].instanceId);
    expect(sold.money).toBe(LURE_BY_ID.choog_idol.sellValue);
    expect(sold.lures).toHaveLength(2);
  });

  it('wins at Tide 8 Boss, enters Endless, and scales Daily Challenge targets', () => {
    const { run, meta } = makeFishingRun({ tide: 8, roundScore: 1e6 }, 'leviathan');
    const won = applyCatchToRun(run, meta, makeCastFish('bass'), NO_SKILL, createRng(1));
    expect(won.nextRun.phase).toBe('victory');
    expect(won.nextMeta.runsWon).toBe(1);

    const endless = enterEndlessMode(won.nextRun, createRng(2));
    expect(endless).toMatchObject({ phase: 'blind_select', tide: 9, endless: true, activeBlindIndex: 0 });
    expect(endless.targetScore).toBe(getTideTargetScores(9).calm);

    const bossShop = makeShopRun({ activeBlindIndex: 2 }).run;
    const normalNext = advanceFromShop(bossShop, createRng(2));
    const dailyNext = advanceFromShop(bossShop, createRng(2), 1.3);
    expect(dailyNext.blinds).toEqual(scaleBlindsForDaily(normalNext.blinds, 1.3));
    expect(enterEndlessMode({ ...bossShop, phase: 'victory', tide: 8 }, createRng(2), 0.9).targetScore).toBe(
      Math.round(getTideTargetScores(9).calm * 0.9),
    );
  });

  it('completes a full tide from Calm Waters through Tide 2', () => {
    const rng = createRng(2026);
    let meta = createDefaultMeta();
    let run = createInitialRun('bamboo', meta, rng);
    const skilled: CatchPerformance = { perfectHook: true, sweetStreak: 8, spotBonus: true, castTier: 3 };

    for (const index of [0, 1, 2] as const) {
      expect(run).toMatchObject({ phase: 'blind_select', activeBlindIndex: index, tide: 1 });
      run = startBlind(run, index, meta, rng);
      expect(run.activeBossRuleId === null).toBe(index !== 2);

      while (run.phase === 'fishing') {
        const fish = rollFishForCast(run, meta, true, 3, rng);
        ({ nextRun: run, nextMeta: meta } = applyCatchToRun(run, meta, fish, skilled, rng));
      }
      expect(run.phase).toBe('blind_clear');

      run = openShopAfterClear(run, meta, rng);
      const chart = run.shop!.items.find((i) => i.kind === 'chart')!;
      run = buyShopItem(run, meta, chart.itemId).nextRun;
      run = rerollShop({ ...run, money: 20 }, meta, rng);
      expect(run.money).toBe(17);
      run = advanceFromShop(run, rng);
    }

    expect(run).toMatchObject({ phase: 'blind_select', tide: 2, activeBlindIndex: 0, activeBossRuleId: null });
    expect(run.blinds.every((b) => !b.cleared)).toBe(true);
  });
});

describe('expansion wiring', () => {
  it('normalizes raw reel ticks into a 0..8 streak and scales reel difficulty by location', () => {
    expect([-5, 0, 4, 5, 39, 40, 400].map(normalizeSweetStreak)).toEqual([0, 0, 0, 1, 7, 8, 8]);
    expect(getEffectiveReelDifficulty({ ...FISH_BY_ID.bass, reelDifficulty: 5 })).toBe(5);
    expect(getEffectiveReelDifficulty({ ...FISH_BY_ID.bass, reelDifficulty: 5 }, 'storm_shoals')).toBe(5.9);
    expect(getEffectiveReelDifficulty({ ...FISH_BY_ID.bass, reelDifficulty: 10 }, 'storm_shoals')).toBe(10);
    expect(getEffectiveReelDifficulty({ ...FISH_BY_ID.bass, reelDifficulty: 1 }, 'freshwater_creek')).toBe(1);
  });

  it('biases spawns toward favored families and scores Water-Matched Bait as ×1.5', () => {
    const { run, meta } = makeFishingRun({ lures: [makeLure('ruby_bobber')] });
    const bogShare = (locationId?: 'misty_bayou' | 'coral_atoll') => {
      const rng = createRng(11);
      const casts = Array.from({ length: 400 }, () => rollFishForCast(run, meta, false, 1, rng, { locationId }));
      return casts.filter((c) => c.species.family === 'bog').length / casts.length;
    };
    expect(bogShare('misty_bayou')).toBeGreaterThan(bogShare() * 1.2);
    expect(bogShare('coral_atoll')).toBeLessThan(bogShare());

    const matched = applyCatchToRun(run, meta, makeCastFish('bass'), NO_SKILL, createRng(5), {
      locationId: 'freshwater_creek',
      waterMatchedBait: true,
    });
    expect(matched.breakdown.steps.at(-1)).toMatchObject({
      sourceType: 'skill',
      label: 'Water-Matched Bait',
      multFactor: 1.5,
      runningMult: (FISH_BY_ID.bass.baseMult + 4) * 1.5,
    });
  });

  it('wires hat and relic rod rules into scoring, blind start, snaps, interest, and shop drops', () => {
    // Choog Crown mutes non-Bog Common Mult bonuses and boosts Bog/Legendary
    const lures = [makeLure('ruby_bobber'), makeLure('rusty_spoon')];
    const aquariumAuras = { ...computeAquariumAuras(createDefaultMeta()), multFlat: 5, multX: 2 };
    const baseCommon = scoreCatch('bass', lures, { livewell: [makeCaughtFish('bass')], aquariumAuras });
    const crownedCommon = scoreCatch('bass', lures, {
      livewell: [makeCaughtFish('bass')],
      aquariumAuras,
      equippedHatId: 'choog_crown',
    });
    expect(crownedCommon.finalMult).toBe(FISH_BY_ID.bass.baseMult);
    expect(crownedCommon.finalScore).toBe(baseCommon.finalScore);

    const bogFish = FISH_LIST.find((f) => f.family === 'bog')!;
    const crownedBog = scoreCatch(bogFish.id, lures, { equippedHatId: 'choog_crown' });
    expect(crownedBog.finalMult).toBeCloseTo(scoreCatch(bogFish.id, lures).finalMult * 1.6);

    // Gear penalties never drop Mult below 1
    const penalized = scoreCatch('bass', [], {
      equippedHatId: 'tinfoil_bucket',
      activeRelicRodId: 'prismglass_rod',
      castIndexInBlind: 0,
    });
    expect(penalized.finalMult).toBe(1);

    // Gilded Tricorne raises interest cap to $10
    expect(getInterestCap(null)).toBe(5);
    expect(getInterestCap('gilded_tricorne')).toBe(10);
    const richClear = makeFishingRun({ money: 100, roundScore: 99_999 });
    const clearSummary = applyCatchToRun(richClear.run, richClear.meta, makeCastFish('bass'), NO_SKILL, createRng(5), {
      equippedHatId: 'gilded_tricorne',
    }).nextRun.lastClearSummary;
    expect(clearSummary?.interestEarned).toBe(10);

    // Clockwork Winch ends blind on snap unless Snap Insurance saves it
    const { run, meta } = makeFishingRun({ lures: [] });
    expect(applySnapToRun(run, 'clockwork_winch').nextRun).toMatchObject({ phase: 'gameover', castsRemaining: 0 });
    expect(applySnapToRun({ ...run, lures: [makeLure('snap_insurance')] }, 'clockwork_winch').protectedByLure).toBe(true);

    // Prismglass Rod forces foil/holo/polychrome every 3rd catch
    const prism = { activeRelicRodId: 'prismglass_rod' as const };
    for (const [totalFishCaught, edition] of [[2, 'foil'], [5, 'holo'], [8, 'polychrome']] as const) {
      const rolled = rollFishForCast({ ...run, totalFishCaught }, meta, false, 1, () => 0.99, prism);
      expect(rolled.edition).toBe(edition);
      const landed = applyCatchToRun({ ...run, totalFishCaught }, meta, makeCastFish('bass'), NO_SKILL, createRng(5), prism);
      expect(landed.caught.edition).toBe(edition);
    }

    // Blind start applies hat cast delta & Bog Witch Reed chum, and swapping sells overflow lures
    const start = createInitialRun('bamboo', meta, createRng(1));
    const plainBlind = startBlind(start, 0, meta, createRng(2));
    const gearedBlind = startBlind(start, 0, meta, createRng(2), {
      equippedHatId: 'storm_souwester',
      activeRelicRodId: 'bog_witch_reed',
    });
    expect(gearedBlind.maxCasts).toBe(plainBlind.maxCasts - 1);
    expect(gearedBlind.chumRemaining).toBe(plainBlind.chumRemaining + 2);

    const fullLures = [...Array.from({ length: 4 }, () => makeLure('rusty_spoon')), makeLure('choog_idol', 1, 'polychrome')];
    const swapped = applyRelicRodSwap({ ...run, lures: fullLures, chumRemaining: run.maxChum - 1 }, 'bog_witch_reed');
    expect(swapped.lureSlots).toBe(4);
    expect(swapped.lures).toHaveLength(4);
    expect(swapped.money).toBe(run.money + LURE_BY_ID.choog_idol.sellValue + 2);

    // Shop only offers unlocked, unequipped boss gear
    const freshExp = createDefaultExpansionMeta();
    expect(rollShopUnlockedGearOffer(freshExp, null, null)).toBeNull();
    const unlocked = unlockBossReward(freshExp, 'murk').nextMeta;
    expect(rollShopUnlockedGearOffer(unlocked, null, null, () => 0)).toEqual({
      kind: 'hat',
      id: 'lantern_beanie',
      price: HAT_BY_ID.lantern_beanie.price,
    });
    expect(rollShopUnlockedGearOffer(unlocked, 'lantern_beanie', null, () => 0)).toEqual({
      kind: 'relic_rod',
      id: 'bog_witch_reed',
      price: RELIC_ROD_BY_ID.bog_witch_reed.price,
    });
    expect(rollShopUnlockedGearOffer(unlocked, 'lantern_beanie', 'bog_witch_reed')).toBeNull();
  });
});
