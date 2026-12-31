import { afterEach, describe, expect, it, vi } from 'vitest';
import { RARITY_ORDER } from '../../data/fish';
import {
  ALL_BOSS_RULES,
  createRng,
  stubLocalStorage,
  stubNoLocalStorage,
} from '../../test/helpers';
import {
  HAT_BY_ID,
  HAT_LIST,
  RELIC_ROD_BY_ID,
  RELIC_ROD_LIST,
  RIVAL_BOSS_BY_RULE,
  createDefaultExpansionMeta,
  evaluateHatAndRodEffects,
  isMultBonusSuppressed,
  loadExpansionMeta,
  rollUnlockedDrop,
  saveExpansionMeta,
  unlockBossReward,
} from '../bossUnlocks';

type GearParams = Parameters<typeof evaluateHatAndRodEffects>[0];

/** Neutral baseline catch (mid-weight uncommon Shoreline fish) so only explicit gear rules fire. */
const evalGear = (overrides: Partial<GearParams> = {}) =>
  evaluateHatAndRodEffects({
    hatId: null,
    relicRodId: null,
    family: 'shoreline',
    rarity: 'uncommon',
    weightKg: 10,
    edition: 'standard',
    castIndexInBlind: 3,
    totalCastsThisBlind: 4,
    money: 0,
    sweetStreak: 0,
    ...overrides,
  });

describe('boss gear catalog', () => {
  it('maps all 8 bosses to unique hats, portraits, and 4 relic rods with upsides and trade-offs', () => {
    expect(HAT_LIST).toHaveLength(8);
    expect(RELIC_ROD_LIST).toHaveLength(4);
    expect(Object.keys(RIVAL_BOSS_BY_RULE).sort()).toEqual([...ALL_BOSS_RULES].sort());
    expect(new Set(HAT_LIST.map((h) => h.bossRuleId)).size).toBe(8);
    expect(new Set(ALL_BOSS_RULES.map((r) => RIVAL_BOSS_BY_RULE[r].portraitId)).size).toBe(8);

    for (const rule of ALL_BOSS_RULES) {
      const boss = RIVAL_BOSS_BY_RULE[rule];
      expect(boss.bossRuleId).toBe(rule);
      expect(HAT_BY_ID[boss.dropHatId].bossRuleId).toBe(rule);
      expect(boss.taunt).toBeTruthy();
    }

    for (const rod of RELIC_ROD_LIST) {
      expect(RELIC_ROD_BY_ID[rod.id]).toBe(rod);
      expect(RIVAL_BOSS_BY_RULE[rod.bossRuleId].dropRelicRodId).toBe(rod.id);
    }

    for (const item of [...HAT_LIST, ...RELIC_ROD_LIST]) {
      expect(item.upside).toBeTruthy();
      expect(item.tradeoff).toBeTruthy();
    }
  });
});

describe('hat and relic rod effects', () => {
  it('returns neutral effects when no gear is equipped', () => {
    expect(evalGear()).toEqual({
      scoreDelta: 0,
      multDelta: 0,
      multFactor: 1,
      moneyDelta: 0,
      pearlDelta: 0,
      interestCapBonus: 0,
      sellValueMult: 1,
      maxCastDelta: 0,
      snapEndsBlind: false,
      notes: [],
    });
  });

  it('evaluates each hat upside and trade-off accurately', () => {
    // Rusty Cap: +25 Score on casts 1–2, Commons sell at 85%
    expect(evalGear({ hatId: 'rusty_cap', castIndexInBlind: 0 }).scoreDelta).toBe(25);
    expect(evalGear({ hatId: 'rusty_cap', castIndexInBlind: 1 }).scoreDelta).toBe(25);
    expect(evalGear({ hatId: 'rusty_cap', castIndexInBlind: 2 }).scoreDelta).toBe(0);
    expect(evalGear({ hatId: 'rusty_cap', rarity: 'common' }).sellValueMult).toBe(0.85);

    // Lantern Beanie: +1 Pearl on Deepwater/Bog, -15 Score on Shoreline
    expect(evalGear({ hatId: 'lantern_beanie', family: 'deepwater' })).toMatchObject({ pearlDelta: 1, scoreDelta: 0 });
    expect(evalGear({ hatId: 'lantern_beanie', family: 'bog' }).pearlDelta).toBe(1);
    expect(evalGear({ hatId: 'lantern_beanie', family: 'shoreline' })).toMatchObject({ pearlDelta: 0, scoreDelta: -15 });

    // Storm Souwester: ×1.35 on Reef/Leviathan, always -1 max cast
    expect(evalGear({ hatId: 'storm_souwester', family: 'reef' })).toMatchObject({ multFactor: 1.35, maxCastDelta: -1 });
    expect(evalGear({ hatId: 'storm_souwester', family: 'leviathan' }).multFactor).toBe(1.35);
    expect(evalGear({ hatId: 'storm_souwester', family: 'bog' })).toMatchObject({ multFactor: 1, maxCastDelta: -1 });

    // Straw Sunhat: Commons sell 2× with +4 Mult, Rare+ sell at 75%
    expect(evalGear({ hatId: 'straw_sunhat', rarity: 'common' })).toMatchObject({ sellValueMult: 2, multDelta: 4 });
    expect(evalGear({ hatId: 'straw_sunhat', rarity: 'uncommon' })).toMatchObject({ sellValueMult: 1, multDelta: 0 });
    expect(evalGear({ hatId: 'straw_sunhat', rarity: 'rare' })).toMatchObject({ sellValueMult: 0.75, multDelta: 0 });

    // Gilded Tricorne: +1 Mult per $5 and +$5 interest cap, -$1 per catch
    expect(evalGear({ hatId: 'gilded_tricorne', money: 23 })).toMatchObject({
      multDelta: 4,
      interestCapBonus: 5,
      moneyDelta: -1,
    });
    expect(evalGear({ hatId: 'gilded_tricorne', money: -8 }).multDelta).toBe(0);

    // Diving Helm: ×2 at 20 kg+, ×0.6 under 5 kg
    expect(evalGear({ hatId: 'diving_helm', weightKg: 4.9 }).multFactor).toBe(0.6);
    expect(evalGear({ hatId: 'diving_helm', weightKg: 5 }).multFactor).toBe(1);
    expect(evalGear({ hatId: 'diving_helm', weightKg: 20 }).multFactor).toBe(2);

    // Tinfoil Bucket: special editions +10 Mult & +$2, standard -2 Mult
    for (const edition of ['foil', 'holo', 'polychrome'] as const) {
      expect(evalGear({ hatId: 'tinfoil_bucket', edition })).toMatchObject({ multDelta: 10, moneyDelta: 2 });
    }
    expect(evalGear({ hatId: 'tinfoil_bucket' })).toMatchObject({ multDelta: -2, moneyDelta: 0 });
  });

  it('choog_crown boosts Bog/Legendary/Mythic and suppresses positive Mult on non-Bog Commons', () => {
    const hatId = 'choog_crown';
    expect(evalGear({ hatId, family: 'bog', rarity: 'common' })).toMatchObject({ multFactor: 1.6, moneyDelta: 3 });
    expect(evalGear({ hatId, rarity: 'legendary' })).toMatchObject({ multFactor: 1.6, moneyDelta: 3 });
    expect(evalGear({ hatId, rarity: 'mythic' })).toMatchObject({ multFactor: 1.6, moneyDelta: 3 });
    expect(evalGear({ hatId, rarity: 'rare' })).toMatchObject({ multFactor: 1, moneyDelta: 0 });

    // Suppresses positive Mult from rod, while preserving rod penalties
    const suppressed = evalGear({ hatId, relicRodId: 'bog_witch_reed', family: 'crustacean', rarity: 'common' });
    expect(suppressed.multDelta).toBe(0);
    expect(suppressed.notes.map((n) => n.sourceId)).toEqual(['choog_crown']);
    expect(evalGear({ hatId, relicRodId: 'captains_harpoon', rarity: 'common', weightKg: 2 }).multFactor).toBe(0.5);

    expect(isMultBonusSuppressed('choog_crown', 'reef', 'common')).toBe(true);
    expect(isMultBonusSuppressed('choog_crown', 'bog', 'common')).toBe(false);
    expect(isMultBonusSuppressed('choog_crown', 'reef', 'uncommon')).toBe(false);
  });

  it('evaluates each relic rod upside and trade-off accurately', () => {
    // Captain's Harpoon: ×1.75 on Deepwater or 15 kg+, ×0.5 under 5 kg
    expect(evalGear({ relicRodId: 'captains_harpoon', family: 'deepwater' }).multFactor).toBe(1.75);
    expect(evalGear({ relicRodId: 'captains_harpoon', weightKg: 15 }).multFactor).toBe(1.75);
    expect(evalGear({ relicRodId: 'captains_harpoon', weightKg: 4.9 }).multFactor).toBe(0.5);
    expect(evalGear({ relicRodId: 'captains_harpoon', family: 'deepwater', weightKg: 2 }).multFactor).toBe(0.875);

    // Bog Witch Reed: +12 Mult on Bog/Crustacean, +2 Chum, 4 Lure slots
    expect(evalGear({ relicRodId: 'bog_witch_reed', family: 'bog' }).multDelta).toBe(12);
    expect(evalGear({ relicRodId: 'bog_witch_reed', family: 'crustacean' }).multDelta).toBe(12);
    expect(evalGear({ relicRodId: 'bog_witch_reed', family: 'reef' }).multDelta).toBe(0);
    expect(RELIC_ROD_BY_ID.bog_witch_reed.lureSlots).toBe(4);
    expect(RELIC_ROD_BY_ID.bog_witch_reed.startingChum).toBe(RELIC_ROD_BY_ID.captains_harpoon.startingChum + 2);

    // Clockwork Winch: +2 Score per Sweet Streak (cap 6), up to $2, snap ends blind
    expect(evalGear({ relicRodId: 'clockwork_winch', sweetStreak: 1 })).toMatchObject({ moneyDelta: 1, scoreDelta: 2 });
    expect(evalGear({ relicRodId: 'clockwork_winch', sweetStreak: 4 })).toMatchObject({
      moneyDelta: 2,
      scoreDelta: 8,
      snapEndsBlind: true,
    });
    expect(evalGear({ relicRodId: 'clockwork_winch', sweetStreak: 40 })).toMatchObject({ moneyDelta: 2, scoreDelta: 12 });

    // Prismglass Rod: forces foil/holo/polychrome every 3rd catch, standard -3 Mult
    const sequence = Array.from({ length: 9 }, (_, i) => evalGear({ relicRodId: 'prismglass_rod', castIndexInBlind: i }));
    expect(sequence.map((r) => r.forceEdition)).toEqual([
      undefined, undefined, 'foil', undefined, undefined, 'holo', undefined, undefined, 'polychrome',
    ]);
    expect(sequence.map((r) => r.multDelta)).toEqual([-3, -3, 0, -3, -3, 0, -3, -3, 0]);
    expect(evalGear({ relicRodId: 'prismglass_rod', castIndexInBlind: 0, totalFishCaught: 5 }).forceEdition).toBe('holo');
    expect(evalGear({ relicRodId: 'prismglass_rod', castIndexInBlind: 2, edition: 'polychrome' }).forceEdition).toBe('polychrome');
    expect(evalGear({ relicRodId: 'prismglass_rod', castIndexInBlind: 2, hatId: 'tinfoil_bucket' }).multDelta).toBe(10);
  });

  it('keeps breakdown notes consistent with aggregate totals for every hat and rod pairing', () => {
    for (const hat of [null, ...HAT_LIST]) {
      for (const rod of [null, ...RELIC_ROD_LIST]) {
        for (const rarity of [RARITY_ORDER[0], RARITY_ORDER[5]] as const) {
          const result = evalGear({
            hatId: hat?.id ?? null,
            relicRodId: rod?.id ?? null,
            family: 'bog',
            rarity,
            weightKg: 25,
            money: 30,
            sweetStreak: 3,
            castIndexInBlind: 0,
          });
          const sum = (key: 'scoreDelta' | 'multDelta' | 'moneyDelta' | 'pearlDelta') =>
            result.notes.reduce((total, note) => total + (note[key] ?? 0), 0);

          expect(sum('scoreDelta')).toBe(result.scoreDelta);
          expect(sum('multDelta')).toBe(result.multDelta);
          expect(sum('moneyDelta')).toBe(result.moneyDelta);
          expect(sum('pearlDelta')).toBe(result.pearlDelta);
          expect(result.notes.reduce((prod, note) => prod * (note.multFactor ?? 1), 1)).toBeCloseTo(result.multFactor);
        }
      }
    }
  });
});

describe('boss unlocks and persistence', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('unlocks boss rewards permanently without duplicates or input mutation', () => {
    const start = createDefaultExpansionMeta();
    const first = unlockBossReward(start, 'murk');
    expect(first.reward).toEqual({
      bossRuleId: 'murk',
      hatId: 'lantern_beanie',
      relicRodId: 'bog_witch_reed',
      isNewHatUnlock: true,
      isNewRodUnlock: true,
    });
    expect(start).toEqual(createDefaultExpansionMeta());

    const repeat = unlockBossReward(first.nextMeta, 'murk');
    expect(repeat.reward).toMatchObject({ isNewHatUnlock: false, isNewRodUnlock: false });
    expect(repeat.nextMeta).toEqual(first.nextMeta);

    const hatOnly = unlockBossReward(repeat.nextMeta, 'snag');
    expect(hatOnly.nextMeta).toMatchObject({
      unlockedHats: ['lantern_beanie', 'rusty_cap'],
      unlockedRelicRods: ['bog_witch_reed'],
      defeatedBosses: ['murk', 'snag'],
    });
  });

  it('rolls only unlocked gear drops and covers all 12 items once unlocked', () => {
    let meta = createDefaultExpansionMeta();
    expect(rollUnlockedDrop(meta)).toBeNull();

    meta = unlockBossReward(meta, 'leviathan').nextMeta;
    expect(rollUnlockedDrop(meta, () => 0)).toEqual({ kind: 'hat', id: 'choog_crown' });
    expect(rollUnlockedDrop(meta, () => 0.99)).toEqual({ kind: 'relic_rod', id: 'prismglass_rod' });
    expect(rollUnlockedDrop(meta, () => 1)).not.toBeNull();

    for (const rule of ALL_BOSS_RULES) {
      meta = unlockBossReward(meta, rule).nextMeta;
    }
    const rng = createRng(7);
    const seen = new Set(Array.from({ length: 200 }, () => rollUnlockedDrop(meta, rng)!.id));
    expect(seen.size).toBe(12);
  });

  it('persists expansion meta and recovers from corrupt or missing localStorage', () => {
    const store = stubLocalStorage();
    const key = 'baitro_expansion_meta_v1';
    expect(loadExpansionMeta()).toEqual(createDefaultExpansionMeta());

    const saved = {
      ...unlockBossReward(createDefaultExpansionMeta(), 'undertow').nextMeta,
      equippedStartHat: 'storm_souwester' as const,
    };
    saveExpansionMeta(saved);
    expect(loadExpansionMeta()).toEqual(saved);

    for (const bad of ['{not json', 'null', '[]', '{"unlockedHats":5}']) {
      store.set(key, bad);
      expect(loadExpansionMeta()).toEqual(createDefaultExpansionMeta());
    }

    store.set(
      key,
      JSON.stringify({
        unlockedHats: ['rusty_cap', 'rusty_cap', 'fake_hat', 'toString'],
        equippedStartHat: 'choog_crown',
      }),
    );
    expect(loadExpansionMeta()).toEqual({
      ...createDefaultExpansionMeta(),
      unlockedHats: ['rusty_cap'],
    });

    stubNoLocalStorage();
    expect(loadExpansionMeta()).toEqual(createDefaultExpansionMeta());
    expect(() => saveExpansionMeta(saved)).not.toThrow();
  });
});
