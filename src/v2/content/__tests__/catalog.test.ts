import { describe, expect, it } from 'vitest';
import { createBossFightState } from '../../bosses/bosses';
import { createV2Game, dispatchV2 } from '../../engine';
import { lure, useBait } from '../../engine/economy';
import { passive, refreshSlots } from '../../engine/rules';
import { catchContext, scoreCatch, type CatchInput } from '../../engine/scoring';
import { FISH_BY_ID, FISH_LIST, RARITY_ORDER } from '../../../data/fish';
import { LURE_LIST } from '../../../data/lures';
import { BAIT_LIST, ROD_LIST, TIDE_CHART_LIST } from '../../../data/catalog';
import { LOCATION_LIST } from '../../../expansion/locations';
import {
  collectPhysicsMods,
  evalCondition,
  resolveScaledValue,
  type EvalContext,
} from '../../core/modifiers';
import type {
  FishTrait,
  V2FishFamily,
  V2LureId,
} from '../../types/ids';
import type { HookPhase, MetricKey, ModifierRule } from '../../types/state';
import {
  V2_AMENDMENT_BY_ID,
  V2_AMENDMENT_LIST,
  V2_BAIT_BY_ID,
  V2_BAIT_LIST,
  V2_CONTENT,
  V2_CREW_BY_ID,
  V2_CREW_BY_STATION,
  V2_CREW_LIST,
  V2_CURSED_LURES,
  V2_CURSE_BY_ID,
  V2_CURSE_LIST,
  V2_EVOLVED_LURES,
  V2_FAMILY_COLORS,
  V2_FAMILY_LABELS,
  V2_FAMILY_ORDER,
  V2_FISH_BY_FAMILY,
  V2_FISH_BY_ID,
  V2_FISH_LIST,
  V2_LOCATION_BY_ID,
  V2_LOCATION_LIST,
  V2_LURE_BY_ID,
  V2_LURE_LIST,
  V2_ORIGIN_BY_ID,
  V2_ORIGIN_LIST,
  V2_RELIC_BY_ID,
  V2_RELIC_LIST,
  V2_STANDARD_LURES,
  V2_TACKLE_MODS_BY_KIND,
  V2_TACKLE_MOD_BY_ID,
  V2_TACKLE_MOD_LIST,
  V2_TIDE_CHART_BY_FAMILY,
  V2_TIDE_CHART_LIST,
  V2_TIDE_DEBT,
  V2_TIDE_TARGETS,
  V2_TRAIT_LABELS,
  V2_WATER_TYPE_LABELS,
  findMergeRecipe,
  getAmendment,
  getBait,
  getCrew,
  getCrewByStation,
  getCurse,
  getEvolvedLures,
  getFish,
  getFishByFamily,
  getLocation,
  getLure,
  getOrigin,
  getRelic,
  getTackleMod,
  getTackleModsByKind,
  getTideChart,
  getV2TideDebtDue,
  getV2TideTargets,
} from '../registry';

const VALID_PHASES = new Set<HookPhase>([
  'run_passive',
  'spawn_roll',
  'reel_physics',
  'pre_score_mutate',
  'score_fish',
  'score_lure',
  'score_board',
  'score_finisher',
  'score_penalty',
  'post_catch',
  'market_eval',
  'shop_roll',
]);

const VALID_RARITIES = new Set(RARITY_ORDER);

const VALID_TRAITS = new Set<FishTrait>([
  'schooling',
  'armored',
  'electric',
  'biolum',
  'venomous',
  'apex',
  'mimic',
  'tidal',
  'spectral',
]);

function makeSampleEvalContext(): EvalContext {
  const metrics: Record<MetricKey, number> = {
    money: 20,
    pearls: 4,
    chum: 2,
    baitsHeld: 3,
    sweetStreak: 4,
    aquariumCount: 3,
    curseCount: 1,
    cursedLureCount: 1,
    modCount: 4,
    crewCount: 2,
    totalFishCaught: 10,
    rarityDistinctInBlind: 3,
    weightKg: 25,
    lureEmptySlots: 1,
    fishDifficulty: 7,
    scalingValue: 1.5,
    bondLevel: 2,
    dread: 40,
    debtOwed: 50,
  };
  return {
    family: 'deepwater',
    traits: ['biolum', 'apex'],
    rarity: 'epic',
    edition: 'holo',
    weightKg: 25,
    castIndex: 2,
    isLastCast: false,
    castTier: 2,
    waterType: 'abyssal',
    combos: [],
    flags: {
      echoActive: true,
      perfectHook: true,
      headSweetSpot: true,
      waterMatched: true,
      isNewRecord: true,
      snappedSaved: false,
      aberrant: false,
    },
    metrics,
    luckyPower: 1,
    rng: () => 0.1,
  };
}

function assertValidRules(ownerId: string, rules: readonly ModifierRule[]): void {
  expect(rules.length, `${ownerId} must declare at least one ModifierRule`).toBeGreaterThan(0);
  const seenIds = new Set<string>();
  const ctx = makeSampleEvalContext();

  for (const rule of rules) {
    expect(rule.id.trim().length, `${ownerId} has empty rule id`).toBeGreaterThan(0);
    expect(seenIds.has(rule.id), `${ownerId} has duplicate rule id ${rule.id}`).toBe(false);
    seenIds.add(rule.id);
    expect(VALID_PHASES.has(rule.phase), `${ownerId}.${rule.id} invalid phase ${rule.phase}`).toBe(true);
    expect(rule.ops.length, `${ownerId}.${rule.id} must have >=1 op`).toBeGreaterThan(0);

    // Must execute cleanly against the frozen modifier evaluator
    expect(() => evalCondition(rule.when, ctx)).not.toThrow();
    for (const op of rule.ops) {
      if (
        op.op === 'score_add' ||
        op.op === 'mult_add' ||
        op.op === 'mult_x' ||
        op.op === 'money_add' ||
        op.op === 'pearl_add'
      ) {
        const resolved = resolveScaledValue(op.value, ctx.metrics);
        expect(Number.isFinite(resolved), `${ownerId}.${rule.id} resolved non-finite value`).toBe(true);
      }
    }
  }

  expect(() => collectPhysicsMods(rules, ctx)).not.toThrow();
}

function assertUniqueNames(items: readonly { id: string; name: string }[], label: string): void {
  const names = new Set<string>();
  for (const item of items) {
    expect(item.name.trim().length, `${label} ${item.id} has blank name`).toBeGreaterThan(0);
    expect(names.has(item.name), `${label} has duplicate name "${item.name}"`).toBe(false);
    names.add(item.name);
  }
}

describe('BAITRO v2 Content Catalog', () => {
  describe('Fish Catalog (64 species, 8 families x 8)', () => {
    it('covers all 64 species evenly across 8 families', () => {
      expect(V2_FISH_LIST).toHaveLength(64);
      expect(Object.keys(V2_FISH_BY_ID)).toHaveLength(64);
      expect(V2_FAMILY_ORDER).toHaveLength(8);
      expect(Object.keys(V2_FAMILY_LABELS)).toHaveLength(8);
      expect(Object.keys(V2_FAMILY_COLORS)).toHaveLength(8);
      expect(Object.keys(V2_TRAIT_LABELS)).toHaveLength(9);

      for (const fam of V2_FAMILY_ORDER) {
        expect(V2_FISH_BY_FAMILY[fam], `Family ${fam} should have 8 species`).toHaveLength(8);
        expect(getFishByFamily(fam)).toHaveLength(8);
      }
    });

    it('preserves all 30 v1 fish accurately with v2 traits and creatureMoves', () => {
      expect(FISH_LIST).toHaveLength(30);
      for (const v1 of FISH_LIST) {
        const v2 = V2_FISH_BY_ID[v1.id];
        expect(v2, `Missing v1 fish ${v1.id}`).toBeDefined();
        expect(v2.name).toBe(v1.name);
        expect(v2.family).toBe(v1.family);
        expect(v2.rarity).toBe(v1.rarity);
        expect(v2.baseScore).toBe(v1.baseScore);
        expect(v2.baseMult).toBe(v1.baseMult);
        expect(v2.baseWeightMinKg).toBe(v1.baseWeightMinKg);
        expect(v2.baseWeightMaxKg).toBe(v1.baseWeightMaxKg);
        expect(v2.reelDifficulty).toBe(v1.reelDifficulty);
        expect(v2.reelBehavior).toBe(v1.reelBehavior);
        expect(v2.minTide).toBe(v1.minTide);
        expect(v2.dropWeight).toBe(v1.dropWeight);
        expect(v2.aquariumBuff).toEqual(v1.aquariumBuff);
        expect(v2.flavor).toBe(v1.flavor);
        expect(v2.traits.length).toBeGreaterThan(0);
        expect(Array.isArray(v2.creatureMoves)).toBe(true);
      }
    });

    it('has valid stats, traits, unique names, and aquarium buffs for all 64 species', () => {
      assertUniqueNames(V2_FISH_LIST, 'Fish');
      const seenTraits = new Set<FishTrait>();
      const seenBehaviors = new Set<string>();

      for (const fish of V2_FISH_LIST) {
        expect(V2_FISH_BY_ID[fish.id]).toBe(fish);
        expect(getFish(fish.id)).toBe(fish);
        expect(VALID_RARITIES.has(fish.rarity)).toBe(true);
        expect(fish.baseScore).toBeGreaterThan(0);
        expect(fish.baseMult).toBeGreaterThanOrEqual(1);
        expect(fish.baseWeightMinKg).toBeGreaterThan(0);
        expect(fish.baseWeightMaxKg).toBeGreaterThan(fish.baseWeightMinKg);
        expect(fish.reelDifficulty).toBeGreaterThanOrEqual(1);
        expect(fish.reelDifficulty).toBeLessThanOrEqual(10);
        expect(fish.minTide).toBeGreaterThanOrEqual(1);
        expect(fish.minTide).toBeLessThanOrEqual(10);
        expect(fish.dropWeight).toBeGreaterThan(0);
        expect(fish.traits.length).toBeGreaterThan(0);
        expect(fish.flavor.trim().length).toBeGreaterThan(0);
        expect(fish.aquariumBuff.label.trim().length).toBeGreaterThan(0);

        for (const t of fish.traits) {
          expect(VALID_TRAITS.has(t)).toBe(true);
          seenTraits.add(t);
        }
        seenBehaviors.add(fish.reelBehavior);

        if (fish.aquariumBuff.family) {
          expect(V2_FAMILY_ORDER).toContain(fish.aquariumBuff.family);
        }
        if (fish.aquariumBuff.trait) {
          expect(VALID_TRAITS.has(fish.aquariumBuff.trait)).toBe(true);
        }
      }

      // All 9 traits and new reel behaviors are represented in the catalog
      expect(seenTraits.size).toBe(9);
      for (const behavior of ['burst', 'pendulum', 'phase_shift', 'surging', 'sinking']) {
        expect(seenBehaviors.has(behavior), `Reel behavior ${behavior} not used`).toBe(true);
      }
      expect(FISH_BY_ID.bass.name).toBe(V2_FISH_BY_ID.bass.name);
    });
  });

  describe('Lures Catalog (68 lures: 28 v1 + 20 archetype + 10 cursed + 10 evolved)', () => {
    it('covers all 68 lures with exact category splits', () => {
      expect(V2_LURE_LIST).toHaveLength(68);
      expect(Object.keys(V2_LURE_BY_ID)).toHaveLength(68);
      expect(V2_CURSED_LURES).toHaveLength(10);
      expect(V2_EVOLVED_LURES).toHaveLength(10);
      expect(V2_STANDARD_LURES).toHaveLength(48);
      expect(getEvolvedLures()).toHaveLength(10);
    });

    it('preserves all 28 v1 lures and enforces balanced scaling caps', () => {
      expect(LURE_LIST).toHaveLength(28);
      for (const v1 of LURE_LIST) {
        const v2 = V2_LURE_BY_ID[v1.id];
        expect(v2, `Missing v1 lure ${v1.id}`).toBeDefined();
        expect(v2.name).toBe(v1.name);
        expect(v2.rarity).toBe(v1.rarity);
        expect(v2.price).toBe(v1.price);
        expect(v2.sellValue).toBe(v1.sellValue);
        expect(v2.category).toBe(v1.category);
      }

      // prism_feather: +0.05 cap 2.75
      const prismGrow = V2_LURE_BY_ID.prism_feather.rules.find((r) =>
        r.ops.some((o) => o.op === 'scale_inc'),
      );
      expect(prismGrow?.ops[0]).toEqual({ op: 'scale_inc', delta: 0.05, cap: 2.75 });
      const prismMult = V2_LURE_BY_ID.prism_feather.rules.find((r) =>
        r.ops.some((o) => o.op === 'mult_x'),
      );
      const prismOp = prismMult?.ops[0];
      expect(prismOp && prismOp.op === 'mult_x' && typeof prismOp.value !== 'number' ? prismOp.value.cap : null).toBe(2.75);

      // trophy_scale: +0.08 cap 2.60
      const trophyGrow = V2_LURE_BY_ID.trophy_scale.rules.find((r) =>
        r.ops.some((o) => o.op === 'scale_inc'),
      );
      expect(trophyGrow?.ops[0]).toEqual({ op: 'scale_inc', delta: 0.08, cap: 2.6 });
      const trophyMult = V2_LURE_BY_ID.trophy_scale.rules.find((r) =>
        r.ops.some((o) => o.op === 'mult_x'),
      );
      const trophyOp = trophyMult?.ops[0];
      expect(trophyOp && trophyOp.op === 'mult_x' && typeof trophyOp.value !== 'number' ? trophyOp.value.cap : null).toBe(2.6);

      // bait_hoarder: +2/bait cap 36
      const baitGrow = V2_LURE_BY_ID.bait_hoarder.rules.find((r) =>
        r.ops.some((o) => o.op === 'scale_inc'),
      );
      expect(baitGrow?.ops[0]).toEqual({ op: 'scale_inc', delta: 2, cap: 36 });
      const baitHeld = V2_LURE_BY_ID.bait_hoarder.rules.find((r) => r.phase === 'score_lure');
      expect(baitHeld?.ops).toContainEqual({
        op: 'mult_add',
        value: { base: 0, per: 'baitsHeld', factor: 2, floor: 0 },
      });
      expect(baitHeld?.ops).toContainEqual({
        op: 'mult_add',
        value: { base: 0, per: 'scalingValue', factor: 1, floor: 0, cap: 36 },
      });
    });

    it('validates unique names, stats, sockets, and ModifierRules on all 68 lures', () => {
      assertUniqueNames(V2_LURE_LIST, 'Lure');
      for (const lure of V2_LURE_LIST) {
        expect(getLure(lure.id)).toBe(lure);
        expect(VALID_RARITIES.has(lure.rarity)).toBe(true);
        expect(lure.price).toBeGreaterThan(0);
        expect(lure.sellValue).toBeGreaterThan(0);
        expect(lure.sellValue).toBeLessThanOrEqual(lure.price);
        expect(lure.maxSockets).toBeGreaterThanOrEqual(1);
        expect(lure.maxSockets).toBeLessThanOrEqual(3);
        expect(lure.shortDesc.trim().length).toBeGreaterThan(0);
        assertValidRules(`lure:${lure.id}`, lure.rules);
      }
    });

    it('validates all 10 Mythic Evolved merge recipes and order-independent lookup', () => {
      const seenRecipes = new Set<string>();
      for (const evo of V2_EVOLVED_LURES) {
        expect(evo.rarity).toBe('mythic');
        expect(evo.category).toBe('evolved');
        expect(evo.isEvolved).toBe(true);
        expect(evo.mergeRecipe).toBeDefined();
        expect(evo.mergePearlCost).toBeGreaterThan(0);

        const [a, b] = evo.mergeRecipe as [V2LureId, V2LureId];
        expect(a).not.toBe(b);
        expect(V2_LURE_BY_ID[a], `Recipe ingredient ${a} missing`).toBeDefined();
        expect(V2_LURE_BY_ID[b], `Recipe ingredient ${b} missing`).toBeDefined();
        expect(V2_LURE_BY_ID[a].isEvolved).not.toBe(true);
        expect(V2_LURE_BY_ID[b].isEvolved).not.toBe(true);

        const key = [a, b].sort().join('+');
        expect(seenRecipes.has(key), `Duplicate merge recipe ${key}`).toBe(false);
        seenRecipes.add(key);

        expect(findMergeRecipe(a, b)?.id).toBe(evo.id);
        expect(findMergeRecipe(b, a)?.id).toBe(evo.id);
      }

      expect(findMergeRecipe('rusty_spoon', 'rusty_spoon')).toBeNull();
      expect(findMergeRecipe('rusty_spoon', 'ruby_bobber')).toBeNull();
    });
  });

  describe('Baits Catalog (30 baits: 10 v1 + 20 new)', () => {
    it('covers all 30 baits, preserves v1 baits, and validates rules', () => {
      expect(V2_BAIT_LIST).toHaveLength(30);
      expect(Object.keys(V2_BAIT_BY_ID)).toHaveLength(30);
      assertUniqueNames(V2_BAIT_LIST, 'Bait');

      for (const v1 of BAIT_LIST) {
        const v2 = V2_BAIT_BY_ID[v1.id];
        expect(v2, `Missing v1 bait ${v1.id}`).toBeDefined();
        expect(v2.name).toBe(v1.name);
        expect(v2.rarity).toBe(v1.rarity);
        expect(v2.price).toBe(v1.id === 'midas_hook' ? 5 : v1.price);
      }

      for (const bait of V2_BAIT_LIST) {
        expect(getBait(bait.id)).toBe(bait);
        expect(VALID_RARITIES.has(bait.rarity)).toBe(true);
        expect(bait.price).toBeGreaterThan(0);
        expect(['cast', 'lure', 'instant', 'blind', 'market']).toContain(bait.targetable);
        assertValidRules(`bait:${bait.id}`, bait.rules);
      }
    });
  });

  describe('Tackle Mods Catalog (24 mods: 8 hooks, 8 sinkers, 8 coatings)', () => {
    it('covers all 24 mods across 3 kinds and validates rules', () => {
      expect(V2_TACKLE_MOD_LIST).toHaveLength(24);
      expect(Object.keys(V2_TACKLE_MOD_BY_ID)).toHaveLength(24);
      expect(V2_TACKLE_MODS_BY_KIND.hook).toHaveLength(8);
      expect(V2_TACKLE_MODS_BY_KIND.sinker).toHaveLength(8);
      expect(V2_TACKLE_MODS_BY_KIND.coating).toHaveLength(8);
      expect(getTackleModsByKind('hook')).toHaveLength(8);
      expect(getTackleModsByKind('sinker')).toHaveLength(8);
      expect(getTackleModsByKind('coating')).toHaveLength(8);
      assertUniqueNames(V2_TACKLE_MOD_LIST, 'TackleMod');

      for (const mod of V2_TACKLE_MOD_LIST) {
        expect(getTackleMod(mod.id)).toBe(mod);
        expect(VALID_RARITIES.has(mod.rarity)).toBe(true);
        expect(mod.price).toBeGreaterThan(0);
        assertValidRules(`mod:${mod.id}`, mod.rules);
      }
    });
  });

  describe('Crew Catalog (12 deckhands across 4 stations)', () => {
    it('covers all 12 crew evenly across bow/reel/galley/stern with symmetric pairs', () => {
      expect(V2_CREW_LIST).toHaveLength(12);
      expect(Object.keys(V2_CREW_BY_ID)).toHaveLength(12);
      expect(V2_CREW_BY_STATION.bow).toHaveLength(3);
      expect(V2_CREW_BY_STATION.reel).toHaveLength(3);
      expect(V2_CREW_BY_STATION.galley).toHaveLength(3);
      expect(V2_CREW_BY_STATION.stern).toHaveLength(3);
      expect(getCrewByStation('bow')).toHaveLength(3);
      assertUniqueNames(V2_CREW_LIST, 'Crew');

      for (const member of V2_CREW_LIST) {
        expect(getCrew(member.id)).toBe(member);
        expect(member.cost).toBeGreaterThan(0);
        expect(member.activeName.trim().length).toBeGreaterThan(0);
        expect(member.activeDesc.trim().length).toBeGreaterThan(0);
        expect(member.pairBonusDesc.trim().length).toBeGreaterThan(0);

        const partner = V2_CREW_BY_ID[member.pairWithId];
        expect(partner, `Crew ${member.id} partner ${member.pairWithId} missing`).toBeDefined();
        expect(partner.id).not.toBe(member.id);
        expect(partner.pairWithId, `Crew pair ${member.id} <-> ${partner.id} is not symmetric`).toBe(member.id);

        assertValidRules(`crew:${member.id}:passive`, member.passiveRules);
        assertValidRules(`crew:${member.id}:pair`, member.pairRules);
      }
    });
  });

  describe('Relics, Curses, Amendments, Charts, Locations, Origins & Curves', () => {
    it('covers all 16 relics with valid stats and rules', () => {
      expect(V2_RELIC_LIST).toHaveLength(16);
      expect(Object.keys(V2_RELIC_BY_ID)).toHaveLength(16);
      assertUniqueNames(V2_RELIC_LIST, 'Relic');

      for (const relic of V2_RELIC_LIST) {
        expect(getRelic(relic.id)).toBe(relic);
        expect(VALID_RARITIES.has(relic.rarity)).toBe(true);
        expect(relic.price).toBeGreaterThan(0);
        expect(['shop', 'boss', 'pact']).toContain(relic.source);
        assertValidRules(`relic:${relic.id}`, relic.rules);
      }
    });

    it('covers all 10 curses with valid severities and rules', () => {
      expect(V2_CURSE_LIST).toHaveLength(10);
      expect(Object.keys(V2_CURSE_BY_ID)).toHaveLength(10);
      assertUniqueNames(V2_CURSE_LIST, 'Curse');

      for (const curse of V2_CURSE_LIST) {
        expect(getCurse(curse.id)).toBe(curse);
        expect(['mild', 'medium', 'severe']).toContain(curse.severity);
        assertValidRules(`curse:${curse.id}`, curse.rules);
      }
    });

    it('covers all 4 amendments with valid trade-offs and rules', () => {
      expect(V2_AMENDMENT_LIST).toHaveLength(4);
      expect(Object.keys(V2_AMENDMENT_BY_ID)).toHaveLength(4);
      assertUniqueNames(V2_AMENDMENT_LIST, 'Amendment');

      for (const amend of V2_AMENDMENT_LIST) {
        expect(getAmendment(amend.id)).toBe(amend);
        expect(amend.dreadCost).toBeGreaterThan(0);
        expect(amend.debtRelief).toBeGreaterThan(0);
        expect(amend.cashGain).toBeGreaterThan(0);
        assertValidRules(`amendment:${amend.id}`, amend.rules);
      }
    });

    it('covers all 8 Tide Charts (1 per family) preserving v1 values', () => {
      expect(V2_TIDE_CHART_LIST).toHaveLength(8);
      assertUniqueNames(V2_TIDE_CHART_LIST, 'TideChart');

      for (const fam of V2_FAMILY_ORDER) {
        const chart = V2_TIDE_CHART_BY_FAMILY[fam];
        expect(chart, `Missing TideChart for ${fam}`).toBeDefined();
        expect(getTideChart(fam)).toBe(chart);
        expect(chart.price).toBeGreaterThan(0);
        expect(chart.scoreBonus).toBeGreaterThan(0);
        expect(chart.multBonus).toBeGreaterThan(0);
      }

      for (const v1 of TIDE_CHART_LIST) {
        const v2 = V2_TIDE_CHART_BY_FAMILY[v1.family as V2FishFamily];
        expect(v2.scoreBonus).toBe(v1.scoreBonus);
        expect(v2.multBonus).toBe(v1.multBonus);
        expect(v2.price).toBe(v1.price);
      }
    });

    it('covers all 8 locations preserving v1 locations and valid bait/family refs', () => {
      expect(V2_LOCATION_LIST).toHaveLength(8);
      expect(Object.keys(V2_LOCATION_BY_ID)).toHaveLength(8);
      expect(Object.keys(V2_WATER_TYPE_LABELS)).toHaveLength(5);
      assertUniqueNames(V2_LOCATION_LIST, 'Location');

      for (const v1 of LOCATION_LIST) {
        const v2 = V2_LOCATION_BY_ID[v1.id];
        expect(v2, `Missing v1 location ${v1.id}`).toBeDefined();
        expect(v2.name).toBe(v1.name);
        expect(v2.waterType).toBe(v1.waterType);
        expect(v2.marketDemandFamily).toBe(v1.marketDemandFamily);
        expect(v2.marketPriceMult).toBe(v1.marketPriceMult);
        expect(v2.difficultyMod).toBe(v1.difficultyMod);
      }

      for (const loc of V2_LOCATION_LIST) {
        expect(getLocation(loc.id)).toBe(loc);
        expect(loc.favoredFamilies.length).toBeGreaterThan(0);
        expect(loc.matchedBaits.length).toBeGreaterThan(0);
        for (const baitId of loc.matchedBaits) {
          expect(V2_BAIT_BY_ID[baitId], `Location ${loc.id} invalid bait ${baitId}`).toBeDefined();
        }
        expect(loc.marketPriceMult).toBeGreaterThan(1);
        expect(loc.difficultyMod).toBeGreaterThan(0);
        expect(loc.dreadPerNode).toBeGreaterThanOrEqual(0);
      }
    });

    it('covers all 4 Origins mapped 1:1 to RodId', () => {
      expect(V2_ORIGIN_LIST).toHaveLength(4);
      expect(Object.keys(V2_ORIGIN_BY_ID)).toHaveLength(4);

      const seenFlags = new Set<string>();
      for (const rod of ROD_LIST) {
        const origin = V2_ORIGIN_BY_ID[rod.id];
        expect(origin, `Missing Origin for rod ${rod.id}`).toBeDefined();
        expect(getOrigin(rod.id)).toBe(origin);
        expect(origin.startingDebt).toBeGreaterThan(0);
        expect(origin.startingDread).toBeGreaterThanOrEqual(0);
        expect(seenFlags.has(origin.originFlag)).toBe(false);
        seenFlags.add(origin.originFlag);
      }
    });

    it('provides monotonic 10-Tide target and debt curves plus endless scaling', () => {
      expect(V2_TIDE_TARGETS).toHaveLength(10);
      expect(V2_TIDE_DEBT).toHaveLength(10);

      for (let i = 0; i < 10; i++) {
        const row = V2_TIDE_TARGETS[i];
        expect(row.tide).toBe(i + 1);
        expect(row.standard).toBeLessThan(row.choppy);
        expect(row.choppy).toBeLessThan(row.elite);
        expect(row.elite).toBeLessThan(row.boss);
        expect(getV2TideTargets(i + 1)).toEqual(row);
        expect(getV2TideDebtDue(i + 1)).toBe(V2_TIDE_DEBT[i]);

        if (i > 0) {
          expect(row.standard).toBeGreaterThan(V2_TIDE_TARGETS[i - 1].standard);
          expect(row.boss).toBeGreaterThan(V2_TIDE_TARGETS[i - 1].boss);
          expect(V2_TIDE_DEBT[i]).toBeGreaterThan(V2_TIDE_DEBT[i - 1]);
        }
      }

      // Endless scaling for Tide 11+
      const t11 = getV2TideTargets(11);
      expect(t11.tide).toBe(11);
      expect(t11.standard).toBeGreaterThan(V2_TIDE_TARGETS[9].standard);
      expect(t11.boss).toBeGreaterThan(V2_TIDE_TARGETS[9].boss);
      expect(getV2TideDebtDue(11)).toBeGreaterThan(V2_TIDE_DEBT[9]);
    });

    it('exposes unified V2_CONTENT registry maps', () => {
      expect(Object.keys(V2_CONTENT.fish)).toHaveLength(64);
      expect(Object.keys(V2_CONTENT.lures)).toHaveLength(68);
      expect(Object.keys(V2_CONTENT.baits)).toHaveLength(30);
      expect(Object.keys(V2_CONTENT.tackleMods)).toHaveLength(24);
      expect(Object.keys(V2_CONTENT.crew)).toHaveLength(12);
      expect(Object.keys(V2_CONTENT.relics)).toHaveLength(16);
      expect(Object.keys(V2_CONTENT.curses)).toHaveLength(10);
      expect(Object.keys(V2_CONTENT.amendments)).toHaveLength(4);
      expect(Object.keys(V2_CONTENT.tideCharts)).toHaveLength(8);
      expect(Object.keys(V2_CONTENT.locations)).toHaveLength(8);
      expect(Object.keys(V2_CONTENT.origins)).toHaveLength(4);
    });
  });
});

describe('Catalog effects in a voyage', () => {
  function voyage() {
    const { state } = dispatchV2(createV2Game(), { type: 'run.start', seed: 491, rodId: 'bamboo' });
    const session = state.session!;
    const input: CatchInput = {
      run: session.run,
      profile: state.profile,
      species: getFish('bass'),
      weightKg: 1,
      edition: 'standard',
      performance: { castTier: 1, perfectHook: false, sweetStreak: 0, spotBonus: false },
    };
    return { session, input, run: session.run };
  }

  it('offers an aquarium multiplier for every trait', () => {
    const traits = V2_FISH_LIST.flatMap(({ aquariumBuff: buff }) =>
      buff.kind === 'trait_mult' ? [buff.trait] : [],
    );
    expect(new Set(traits)).toEqual(VALID_TRAITS);
  });

  it('keeps Ice Pack slots after the Guild Voucher expires and caps the hold at six', () => {
    const { session, run } = voyage();
    run.baits = ['guild_voucher', 'ice_pack'];
    useBait(session, 0, () => 0);
    useBait(session, 0, () => 0);
    expect(passive(run, 'marketPriceMult', 1)).toBe(1.25);
    run.activeEffects = run.activeEffects.filter((buff) => buff.expires !== 'shop');
    refreshSlots(run);
    expect(passive(run, 'marketPriceMult', 1)).toBe(1);
    expect(run.iceHoldSlots).toBe(5);
    run.baits = ['ice_pack', 'ice_pack'];
    useBait(session, 0, () => 0);
    useBait(session, 0, () => 0);
    expect(run.iceHoldSlots).toBe(6);
  });

  it('counts copied Lucky Clover rules and stops at copy cycles', () => {
    const { input, run } = voyage();
    run.lures = [lure('a', 'blueprint_jig'), lure('b', 'lucky_clover'), lure('c', 'mirror_spoon')];
    expect(catchContext(input).luckyPower).toBe(3);
    run.lures.splice(1, 1);
    expect(catchContext(input).luckyPower).toBe(0);
  });

  it('applies the syndicate discount and reserves the clue bonus for Tide 10 bosses', () => {
    const { input, run } = voyage();
    run.narrative.flags.push('syndicate_voucher', 'angler_clues_seen');
    expect(passive(run, 'shopDiscountPct')).toBeCloseTo(0.1);
    expect(passive(run, 'shopDiscountPct', 0.3)).toBe(0.35);
    run.tide = 10;
    const baseline = scoreCatch(input).breakdown.finalMult;
    run.bossFight = createBossFightState({ bossId: 'last_light', maxResolve: 1000, rng: () => 0.5 });
    expect(scoreCatch(input).breakdown.finalMult).toBeCloseTo(baseline * 1.2);
    run.tide = 9;
    expect(scoreCatch(input).breakdown.finalMult).toBe(baseline);
  });

  it.each([
    ['fishing_standard', 6, 10],
    ['fishing_choppy', 5, 8],
  ] as const)('stages quota checkpoints across casts in %s and releases full score on final cast', (kind, cap1, cap2) => {
    const { input, run } = voyage();
    run.activeNodeId = run.chart.nodes.find((node) => node.kind === kind)!.id;
    run.targetScore = 12;
    run.maxCasts = 4;
    run.castsRemaining = 3;
    expect(scoreCatch(input).breakdown.cappedPoints).toBe(cap1);
    run.castsRemaining--;
    expect(scoreCatch(input).breakdown.cappedPoints).toBe(cap2);
    run.castsRemaining = 0;
    const last = scoreCatch(input).breakdown;
    expect(last.cappedPoints).toBe(last.totalPoints);
  });

  it('echoes only the lure and grants the champion reward once', () => {
    const { input, run } = voyage();
    const spoon = lure('spoon', 'rusty_spoon', 'polychrome');
    spoon.corrupted = true;
    spoon.sockets.push('hook_cursed_claw', 'coat_ichor');
    run.lures = [spoon, lure('echo', 'echo_lure')];
    const { breakdown, effects } = scoreCatch({ ...input, isChampion: true });
    expect(breakdown.steps.filter((step) => step.sourceId === 'rusty_spoon')).toHaveLength(2);
    expect(breakdown.steps.filter((step) => step.sourceId === 'spoon').map((step) => step.multFactor))
      .toEqual([1.4, 1.35]);
    expect(effects.filter((op) => op.op === 'dread_add').map((op) => op.value)).toEqual([3, 3]);
    expect(breakdown.pearlsEarned).toBe(1);
    expect(breakdown.finalMult).toBeCloseTo(scoreCatch(input).breakdown.finalMult * 1.35);
  });
});
