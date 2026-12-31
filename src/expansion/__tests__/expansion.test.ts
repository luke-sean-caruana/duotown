import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BossRuleId, CaughtFish, FishFamily, Rarity } from '../../types/game';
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
import {
  buildMarketOffers,
  gutFishForChum,
  releaseFishForPearls,
  sellAllMarketFish,
  sellMarketFish,
} from '../fishMarket';
import {
  LOCATION_BY_ID,
  LOCATION_LIST,
  WATER_TYPE_LABELS,
  getBaitLocationMultiplier,
  getLocationSpawnWeightMultiplier,
  isBaitMatchedToLocation,
  pickDailyLocationOffers,
} from '../locations';

/** Deterministic PRNG (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALL_RULES: BossRuleId[] = [
  'snag', 'murk', 'undertow', 'famine', 'kraken_tax', 'heavy_swell', 'rust_hook', 'leviathan',
];
const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];

type GearParams = Parameters<typeof evaluateHatAndRodEffects>[0];
/** Neutral catch: a mid-weight uncommon Shoreline fish that triggers few effects. */
const gear = (over: Partial<GearParams>) =>
  evaluateHatAndRodEffects({
    hatId: null, relicRodId: null, family: 'shoreline', rarity: 'uncommon', weightKg: 10,
    edition: 'standard', castIndexInBlind: 3, totalCastsThisBlind: 4, money: 0, sweetStreak: 0,
    ...over,
  });

const fish = (over: Partial<CaughtFish> = {}): CaughtFish => ({
  uid: 'f1', speciesId: 'bass', name: 'Bass', family: 'shoreline', rarity: 'common',
  edition: 'standard', weightKg: 2, percentile: 50, starRank: 1, isNewSpecies: false,
  isNewWeightRecord: false, isNewScoreRecord: false, scoreValue: 10, moneyEarned: 0,
  pearlsEarned: 0, caughtAtTide: 1, ...over,
});

describe('locations', () => {
  it('defines the 6 locations to spec', () => {
    const rows = LOCATION_LIST.map((l) => [
      l.id, l.waterType, l.favoredFamilies, l.matchedBaits, l.marketDemandFamily,
      l.marketPriceMult, l.difficultyMod,
    ]);
    expect(rows).toEqual([
      ['freshwater_creek', 'freshwater', ['shoreline'], ['bloodworm', 'lucky_chum'], 'shoreline', 1.4, 0.92],
      ['coral_atoll', 'saltwater', ['reef', 'crustacean'], ['prism_scale', 'echo_sonar'], 'reef', 1.45, 1.0],
      ['misty_bayou', 'brackish', ['bog', 'crustacean'], ['clone_jar', 'lucky_chum'], 'bog', 1.5, 1.06],
      ['midnight_trench', 'abyssal', ['deepwater', 'leviathan'], ['lead_sinker', 'leviathan_scent'], 'deepwater', 1.55, 1.15],
      ['gilded_wharf', 'saltwater', ['shoreline', 'crustacean'], ['midas_hook', 'tide_pearl'], 'crustacean', 1.5, 0.98],
      ['storm_shoals', 'abyssal', ['deepwater', 'leviathan', 'reef'], ['turbo_reel', 'lead_sinker'], 'leviathan', 1.6, 1.18],
    ]);
    for (const l of LOCATION_LIST) {
      expect(LOCATION_BY_ID[l.id]).toBe(l);
      expect(WATER_TYPE_LABELS[l.waterType]).toBeTruthy();
    }
  });

  it('always offers 3 distinct waters with the right guarantees per tide', () => {
    for (let tide = 1; tide <= 10; tide++) {
      for (let seed = 0; seed < 200; seed++) {
        const offers = pickDailyLocationOffers(tide, seeded(seed));
        const waters = offers.map((id) => LOCATION_BY_ID[id].waterType);
        expect(offers).toHaveLength(3);
        expect(new Set(offers).size).toBe(3);
        if (tide === 1) {
          expect(offers).toContain('freshwater_creek');
          expect(waters).toContain('saltwater');
          expect(waters).not.toContain('abyssal');
        }
        if (tide >= 3) expect(waters).toContain('abyssal');
      }
    }
  });

  it('can offer every location, and survives rng edge values', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      pickDailyLocationOffers(4, seeded(seed)).forEach((id) => seen.add(id));
    }
    expect(seen.size).toBe(6);
    for (const v of [0, 1]) expect(new Set(pickDailyLocationOffers(3, () => v)).size).toBe(3);
    expect(new Set(pickDailyLocationOffers(1)).size).toBe(3);
  });

  it('gives matched baits ×1.5 and others ×1', () => {
    for (const l of LOCATION_LIST) {
      for (const bait of l.matchedBaits) {
        expect(isBaitMatchedToLocation(bait, l.id)).toBe(true);
        expect(getBaitLocationMultiplier(bait, l.id)).toBe(1.5);
      }
    }
    expect(isBaitMatchedToLocation('bloodworm', 'storm_shoals')).toBe(false);
    expect(getBaitLocationMultiplier('bloodworm', 'storm_shoals')).toBe(1);
  });

  it('biases spawns ×2.1 for favored families and ×0.8 otherwise', () => {
    const families: FishFamily[] = ['shoreline', 'reef', 'crustacean', 'deepwater', 'bog', 'leviathan'];
    for (const l of LOCATION_LIST) {
      for (const f of families) {
        expect(getLocationSpawnWeightMultiplier(f, l.id)).toBe(
          l.favoredFamilies.includes(f) ? 2.1 : 0.8,
        );
      }
    }
  });
});

describe('boss gear catalog', () => {
  it('maps 8 bosses to 8 unique hats and portraits', () => {
    expect(HAT_LIST).toHaveLength(8);
    expect(Object.keys(RIVAL_BOSS_BY_RULE).sort()).toEqual([...ALL_RULES].sort());
    expect(new Set(HAT_LIST.map((h) => h.bossRuleId)).size).toBe(8);
    expect(new Set(ALL_RULES.map((r) => RIVAL_BOSS_BY_RULE[r].portraitId)).size).toBe(8);
    for (const rule of ALL_RULES) {
      const boss = RIVAL_BOSS_BY_RULE[rule];
      expect(boss.bossRuleId).toBe(rule);
      expect(HAT_BY_ID[boss.dropHatId].bossRuleId).toBe(rule);
      expect(boss.taunt).toBeTruthy();
    }
  });

  it('maps 4 relic rods to the bosses that drop them', () => {
    expect(RELIC_ROD_LIST).toHaveLength(4);
    for (const rod of RELIC_ROD_LIST) {
      expect(RELIC_ROD_BY_ID[rod.id]).toBe(rod);
      expect(RIVAL_BOSS_BY_RULE[rod.bossRuleId].dropRelicRodId).toBe(rod.id);
    }
    expect(ALL_RULES.filter((r) => RIVAL_BOSS_BY_RULE[r].dropRelicRodId)).toHaveLength(4);
  });

  it('gives every hat and rod both an upside and a trade-off', () => {
    for (const g of [...HAT_LIST, ...RELIC_ROD_LIST]) {
      expect(g.upside).toBeTruthy();
      expect(g.tradeoff).toBeTruthy();
    }
  });
});

describe('evaluateHatAndRodEffects', () => {
  it('is neutral with no gear', () => {
    expect(gear({})).toEqual({
      scoreDelta: 0, multDelta: 0, multFactor: 1, moneyDelta: 0, pearlDelta: 0,
      interestCapBonus: 0, sellValueMult: 1, maxCastDelta: 0, snapEndsBlind: false, notes: [],
    });
  });

  it('rusty_cap: +25 Score on casts 1-2, Commons sell at 85%', () => {
    const hatId = 'rusty_cap';
    expect([0, 1, 2].map((castIndexInBlind) => gear({ hatId, castIndexInBlind }).scoreDelta)).toEqual([25, 25, 0]);
    expect(gear({ hatId, rarity: 'common' }).sellValueMult).toBe(0.85);
    expect(gear({ hatId, rarity: 'rare' }).sellValueMult).toBe(1);
  });

  it('lantern_beanie: +1 Pearl on Deepwater/Bog, -15 Score on Shoreline', () => {
    const hatId = 'lantern_beanie';
    expect(gear({ hatId, family: 'deepwater' })).toMatchObject({ pearlDelta: 1, scoreDelta: 0 });
    expect(gear({ hatId, family: 'bog' }).pearlDelta).toBe(1);
    expect(gear({ hatId, family: 'shoreline' })).toMatchObject({ pearlDelta: 0, scoreDelta: -15 });
  });

  it('storm_souwester: ×1.35 on Reef/Leviathan, always -1 max cast', () => {
    const hatId = 'storm_souwester';
    expect(gear({ hatId, family: 'reef' })).toMatchObject({ multFactor: 1.35, maxCastDelta: -1 });
    expect(gear({ hatId, family: 'leviathan' }).multFactor).toBe(1.35);
    expect(gear({ hatId, family: 'bog' })).toMatchObject({ multFactor: 1, maxCastDelta: -1 });
  });

  it('straw_sunhat: Commons sell 2× with +4 Mult, Rare+ sell at 75%', () => {
    const got = RARITIES.map((rarity) => {
      const r = gear({ hatId: 'straw_sunhat', rarity });
      return [r.sellValueMult, r.multDelta];
    });
    expect(got).toEqual([[2, 4], [1, 0], [0.75, 0], [0.75, 0], [0.75, 0], [0.75, 0]]);
  });

  it('gilded_tricorne: +1 Mult per $5 and higher interest cap, -$1 per catch', () => {
    const hatId = 'gilded_tricorne';
    expect(gear({ hatId, money: 23 })).toMatchObject({ multDelta: 4, interestCapBonus: 5, moneyDelta: -1 });
    expect(gear({ hatId, money: 4 })).toMatchObject({ multDelta: 0, moneyDelta: -1 });
    expect(gear({ hatId, money: -8 }).multDelta).toBe(0);
  });

  it('diving_helm: ×2 at 20 kg and up, ×0.6 under 5 kg', () => {
    const at = (weightKg: number) => gear({ hatId: 'diving_helm', weightKg }).multFactor;
    expect([4.9, 5, 19.9, 20].map(at)).toEqual([0.6, 1, 1, 2]);
  });

  it('tinfoil_bucket: special editions +10 Mult & +$2, standard -2 Mult', () => {
    const hatId = 'tinfoil_bucket';
    for (const edition of ['foil', 'holo', 'polychrome'] as const) {
      expect(gear({ hatId, edition })).toMatchObject({ multDelta: 10, moneyDelta: 2 });
    }
    expect(gear({ hatId })).toMatchObject({ multDelta: -2, moneyDelta: 0 });
  });

  it('choog_crown: ×1.6 & +$3 on Bog/Legendary/Mythic, no Mult bonus on non-Bog Commons', () => {
    const hatId = 'choog_crown';
    const boosted = { multFactor: 1.6, moneyDelta: 3 };
    expect(gear({ hatId, family: 'bog', rarity: 'common' })).toMatchObject(boosted);
    expect(gear({ hatId, rarity: 'legendary' })).toMatchObject(boosted);
    expect(gear({ hatId, rarity: 'mythic' })).toMatchObject(boosted);
    expect(gear({ hatId, rarity: 'rare' })).toMatchObject({ multFactor: 1, moneyDelta: 0 });

    // The crown cancels the rod's Mult bonuses on a non-Bog Common...
    const crab = { family: 'crustacean', rarity: 'common' } as const;
    expect(gear({ relicRodId: 'bog_witch_reed', ...crab }).multDelta).toBe(12);
    const crowned = gear({ hatId, relicRodId: 'bog_witch_reed', ...crab });
    expect(crowned.multDelta).toBe(0);
    expect(crowned.notes.map((n) => n.sourceId)).toEqual(['choog_crown']);
    // ...but keeps its penalties.
    expect(gear({ hatId, relicRodId: 'captains_harpoon', rarity: 'common', weightKg: 2 }).multFactor).toBe(0.5);

    expect(isMultBonusSuppressed('choog_crown', 'reef', 'common')).toBe(true);
    expect(isMultBonusSuppressed('choog_crown', 'bog', 'common')).toBe(false);
    expect(isMultBonusSuppressed('choog_crown', 'reef', 'uncommon')).toBe(false);
    expect(isMultBonusSuppressed('rusty_cap', 'reef', 'common')).toBe(false);
  });

  it('captains_harpoon: ×1.75 on Deepwater or 15 kg+, ×0.5 under 5 kg', () => {
    const relicRodId = 'captains_harpoon';
    expect(gear({ relicRodId, family: 'deepwater' }).multFactor).toBe(1.75);
    expect(gear({ relicRodId, weightKg: 15 }).multFactor).toBe(1.75);
    expect(gear({ relicRodId, weightKg: 14.9 }).multFactor).toBe(1);
    expect(gear({ relicRodId, weightKg: 4.9 }).multFactor).toBe(0.5);
    expect(gear({ relicRodId, family: 'deepwater', weightKg: 2 }).multFactor).toBe(0.875);
  });

  it('bog_witch_reed: +12 Mult on Bog/Crustacean, extra Chum, 4 Lure slots', () => {
    const relicRodId = 'bog_witch_reed';
    expect(gear({ relicRodId, family: 'bog' }).multDelta).toBe(12);
    expect(gear({ relicRodId, family: 'crustacean' }).multDelta).toBe(12);
    expect(gear({ relicRodId, family: 'reef' }).multDelta).toBe(0);
    const { startingChum, lureSlots } = RELIC_ROD_BY_ID.bog_witch_reed;
    expect(startingChum).toBe(RELIC_ROD_BY_ID.captains_harpoon.startingChum + 2);
    expect(lureSlots).toBe(4);
    expect(RELIC_ROD_BY_ID.captains_harpoon.lureSlots).toBe(5);
  });

  it('clockwork_winch: +2 Score per Sweet Streak up to 6, at most $2, snapping ends the Blind', () => {
    const relicRodId = 'clockwork_winch';
    expect(gear({ relicRodId, sweetStreak: 1 })).toMatchObject({ moneyDelta: 1, scoreDelta: 2 });
    expect(gear({ relicRodId, sweetStreak: 4 })).toMatchObject({ moneyDelta: 2, scoreDelta: 8, snapEndsBlind: true });
    expect(gear({ relicRodId, sweetStreak: 40 })).toMatchObject({ moneyDelta: 2, scoreDelta: 12 });
    expect(gear({ relicRodId })).toMatchObject({ moneyDelta: 0, scoreDelta: 0, snapEndsBlind: true });
    expect(gear({ relicRodId: 'captains_harpoon' }).snapEndsBlind).toBe(false);
  });

  it('prismglass_rod: forces a special edition every 3rd cast, standard fish -3 Mult', () => {
    const relicRodId = 'prismglass_rod';
    const casts = Array.from({ length: 9 }, (_, castIndexInBlind) => gear({ relicRodId, castIndexInBlind }));
    expect(casts.map((c) => c.forceEdition)).toEqual([
      undefined, undefined, 'foil', undefined, undefined, 'holo', undefined, undefined, 'polychrome',
    ]);
    expect(casts.map((c) => c.multDelta)).toEqual([-3, -3, 0, -3, -3, 0, -3, -3, 0]);
    // The run's catch count wins over the cast index, which restarts every blind.
    expect(gear({ relicRodId, castIndexInBlind: 0, totalFishCaught: 5 }).forceEdition).toBe('holo');
    expect(gear({ relicRodId, castIndexInBlind: 2, totalFishCaught: 6 }).forceEdition).toBeUndefined();
    // A natural Polychrome is never downgraded.
    expect(gear({ relicRodId, castIndexInBlind: 2, edition: 'polychrome' }).forceEdition).toBe('polychrome');
    // Hats see the forced edition.
    expect(gear({ relicRodId, castIndexInBlind: 2, hatId: 'tinfoil_bucket' }).multDelta).toBe(10);
    expect(gear({ relicRodId, castIndexInBlind: 0, hatId: 'tinfoil_bucket' }).multDelta).toBe(-5);
  });

  it('emits notes that add up to the totals for every hat and rod pairing', () => {
    for (const hat of [null, ...HAT_LIST]) {
      for (const rod of [null, ...RELIC_ROD_LIST]) {
        for (const family of ['bog', 'deepwater', 'shoreline', 'crustacean'] as const) {
          for (const rarity of RARITIES) {
            const r = gear({
              hatId: hat?.id ?? null, relicRodId: rod?.id ?? null, family, rarity,
              weightKg: 25, money: 30, sweetStreak: 3, castIndexInBlind: 0,
            });
            const sum = (k: 'scoreDelta' | 'multDelta' | 'moneyDelta' | 'pearlDelta') =>
              r.notes.reduce((t, n) => t + (n[k] ?? 0), 0);
            expect(sum('scoreDelta')).toBe(r.scoreDelta);
            expect(sum('multDelta')).toBe(r.multDelta);
            expect(sum('moneyDelta')).toBe(r.moneyDelta);
            expect(sum('pearlDelta')).toBe(r.pearlDelta);
            expect(r.notes.reduce((t, n) => t * (n.multFactor ?? 1), 1)).toBeCloseTo(r.multFactor);
          }
        }
      }
    }
  });
});

describe('boss unlocks', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('unlocks permanently, without duplicates or mutation', () => {
    const start = createDefaultExpansionMeta();
    const first = unlockBossReward(start, 'murk');
    expect(first.reward).toEqual({
      bossRuleId: 'murk', hatId: 'lantern_beanie', relicRodId: 'bog_witch_reed',
      isNewHatUnlock: true, isNewRodUnlock: true,
    });
    expect(start).toEqual(createDefaultExpansionMeta());

    const again = unlockBossReward(first.nextMeta, 'murk');
    expect(again.reward).toMatchObject({ isNewHatUnlock: false, isNewRodUnlock: false });
    expect(again.nextMeta).toEqual(first.nextMeta);

    const hatOnly = unlockBossReward(again.nextMeta, 'snag');
    expect(hatOnly.reward).toEqual({
      bossRuleId: 'snag', hatId: 'rusty_cap', isNewHatUnlock: true, isNewRodUnlock: false,
    });
    expect(hatOnly.nextMeta).toMatchObject({
      unlockedHats: ['lantern_beanie', 'rusty_cap'],
      unlockedRelicRods: ['bog_witch_reed'],
      defeatedBosses: ['murk', 'snag'],
    });
  });

  it('rolls null before unlocks, then only unlocked gear', () => {
    let meta = createDefaultExpansionMeta();
    expect(rollUnlockedDrop(meta)).toBeNull();

    meta = unlockBossReward(meta, 'leviathan').nextMeta;
    expect(rollUnlockedDrop(meta, () => 0)).toEqual({ kind: 'hat', id: 'choog_crown' });
    expect(rollUnlockedDrop(meta, () => 0.99)).toEqual({ kind: 'relic_rod', id: 'prismglass_rod' });
    expect(rollUnlockedDrop(meta, () => 1)).not.toBeNull();

    for (const rule of ALL_RULES) meta = unlockBossReward(meta, rule).nextMeta;
    const rng = seeded(7);
    const seen = new Set(Array.from({ length: 500 }, () => rollUnlockedDrop(meta, rng)!.id));
    expect(seen.size).toBe(12);
  });

  it('saves and loads, and falls back safely', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
    const key = 'baitro_expansion_meta_v1';
    expect(loadExpansionMeta()).toEqual(createDefaultExpansionMeta());

    const meta = {
      ...unlockBossReward(createDefaultExpansionMeta(), 'undertow').nextMeta,
      equippedStartHat: 'storm_souwester' as const,
    };
    saveExpansionMeta(meta);
    expect(store.has(key)).toBe(true);
    expect(loadExpansionMeta()).toEqual(meta);

    for (const bad of ['{not json', 'null', '[]', '{"unlockedHats":5}']) {
      store.set(key, bad);
      expect(loadExpansionMeta()).toEqual(createDefaultExpansionMeta());
    }
    store.set(key, JSON.stringify({
      unlockedHats: ['rusty_cap', 'rusty_cap', 'fake_hat', 'toString'],
      equippedStartHat: 'choog_crown',
    }));
    expect(loadExpansionMeta()).toEqual({
      ...createDefaultExpansionMeta(), unlockedHats: ['rusty_cap'],
    });

    vi.stubGlobal('localStorage', undefined);
    expect(loadExpansionMeta()).toEqual(createDefaultExpansionMeta());
    expect(() => saveExpansionMeta(meta)).not.toThrow();
  });
});

describe('fish market', () => {
  const priceOf = (
    over: Partial<CaughtFish>,
    hat: Parameters<typeof buildMarketOffers>[2] = null,
    location: Parameters<typeof buildMarketOffers>[1] = 'gilded_wharf',
  ) => buildMarketOffers([fish(over)], location, hat, null)[0].sellPrice;

  it('prices by rarity, edition and capped weight', () => {
    expect(RARITIES.map((rarity) => priceOf({ rarity }))).toEqual([2, 4, 7, 12, 22, 40]);
    expect((['foil', 'holo', 'polychrome'] as const).map((edition) => priceOf({ edition }))).toEqual([4, 6, 9]);
    expect(priceOf({ rarity: 'rare', weightKg: 35 })).toBe(10);
    expect(priceOf({ rarity: 'mythic', weightKg: 60000 })).toBe(80);
  });

  it('applies each location demand multiplier to its family only, plus flat hazard pay', () => {
    for (const l of LOCATION_LIST) {
      const hazard = { midnight_trench: 1, storm_shoals: 2 }[l.id as string] ?? 0;
      const [hot, cold] = buildMarketOffers(
        [
          fish({ rarity: 'mythic', family: l.marketDemandFamily }),
          fish({ uid: 'f2', rarity: 'mythic', family: l.marketDemandFamily === 'bog' ? 'reef' : 'bog' }),
        ],
        l.id, null, null,
      );
      expect(hot).toMatchObject({ demandBoosted: true, sellPrice: Math.round(40 * l.marketPriceMult) + hazard });
      expect(cold).toMatchObject({ demandBoosted: false, sellPrice: 40 + hazard });
    }
  });

  it('applies hat upsides and trade-offs to prices', () => {
    expect(priceOf({}, 'straw_sunhat')).toBe(4);
    expect(priceOf({}, 'straw_sunhat', 'freshwater_creek')).toBe(6); // 2 × 1.4 × 2
    expect(priceOf({ rarity: 'rare' }, 'straw_sunhat')).toBe(5);
    expect(priceOf({ rarity: 'epic' }, 'straw_sunhat')).toBe(9);
    expect(priceOf({ rarity: 'mythic' }, 'straw_sunhat')).toBe(30);
    // The penalty must still bite on the cheapest fish.
    expect(priceOf({}, 'rusty_cap')).toBe(1);
    expect(priceOf({ rarity: 'uncommon' }, 'rusty_cap')).toBe(4);
  });

  const haul = () =>
    buildMarketOffers(RARITIES.map((rarity) => fish({ uid: rarity, rarity })), 'gilded_wharf', null, null);

  it('sells one fish, then the rest', () => {
    const offers = haul();
    const one = sellMarketFish(offers, 'epic');
    expect(one.moneyEarned).toBe(12);
    expect(offers.some((o) => o.sold)).toBe(false);

    const rest = sellAllMarketFish(one.nextOffers);
    expect(rest).toMatchObject({ moneyEarned: 75, soldCount: 5 });
    expect(rest.nextOffers.every((o) => o.sold)).toBe(true);
    expect(sellAllMarketFish(rest.nextOffers)).toMatchObject({ moneyEarned: 0, soldCount: 0 });
    expect(sellMarketFish(offers, 'nope')).toEqual({ nextOffers: offers, moneyEarned: 0 });
  });

  it('releases for Pearls and guts for Chum by rarity', () => {
    const offers = haul();
    expect(RARITIES.map((r) => releaseFishForPearls(offers, r).pearlsEarned)).toEqual([0, 1, 1, 2, 4, 6]);
    expect(RARITIES.map((r) => gutFishForChum(offers, r).chumEarned)).toEqual([1, 1, 1, 2, 2, 2]);
    // Releasing a worthless Common does not use it up.
    expect(sellMarketFish(releaseFishForPearls(offers, 'common').nextOffers, 'common').moneyEarned).toBe(2);
  });

  it('guts heavy fish for extra Chum', () => {
    const chum = (weightKg: number, rarity: Rarity = 'common') =>
      gutFishForChum(buildMarketOffers([fish({ weightKg, rarity })], 'gilded_wharf', null, null), 'f1').chumEarned;
    expect([0.2, 49.9, 50, 499, 500].map((kg) => chum(kg))).toEqual([1, 1, 2, 2, 3]);
    expect(chum(60_000, 'mythic')).toBe(4);
  });

  it('never lets one fish be used twice', () => {
    const offers = haul();
    const used = [
      sellMarketFish(offers, 'epic').nextOffers,
      releaseFishForPearls(offers, 'epic').nextOffers,
      gutFishForChum(offers, 'epic').nextOffers,
    ];
    for (const next of used) {
      expect(sellMarketFish(next, 'epic').moneyEarned).toBe(0);
      expect(releaseFishForPearls(next, 'epic').pearlsEarned).toBe(0);
      expect(gutFishForChum(next, 'epic').chumEarned).toBe(0);
      expect(sellAllMarketFish(next)).toMatchObject({ moneyEarned: 75, soldCount: 5 });
    }
  });
});
