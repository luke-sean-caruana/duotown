import { describe, expect, it } from 'vitest';
import { FISH_BY_ID, FISH_LIST, RARITY_ORDER } from '../../data/fish';
import {
  createRng,
  makeFishingRun,
  makeLure,
  rarityRank,
  scoreCatch,
} from '../../test/helpers';
import type { FishSpeciesId, MetaProfile, Rarity } from '../../types/game';
import {
  createInitialRun,
  getInterestCap,
  getTotalRarityLuck,
  getTotalSweetZoneBonus,
  recordCatchInMeta,
  setAquariumSlot,
} from '../engine';
import {
  CHARM_LIST,
  CHARM_MAX_RANK,
  EPIC_PITY_LIMIT,
  GACHA_PULL_COST_1,
  GACHA_PULL_COST_3,
  GACHA_RATES_TEXT,
  GOLD_PITY_LIMIT,
  computeAquariumAuras,
  computeMetaCharmBonuses,
  computeStarRank,
  computeWeightPercentile,
  editionBonusChance,
  pullMetaGacha,
} from '../gacha';
import { createDefaultMeta } from '../storage';

const makeMeta = (overrides: Partial<MetaProfile> = {}): MetaProfile => ({
  ...createDefaultMeta(),
  pearls: 100,
  ...overrides,
});

function makeAquariumMeta(...entries: [FishSpeciesId, number][]): MetaProfile {
  let meta = createDefaultMeta();
  entries.forEach(([speciesId, catches], slot) => {
    for (let i = 0; i < catches; i++) {
      meta = recordCatchInMeta(meta, FISH_BY_ID[speciesId], 1, 1).nextMeta;
    }
    meta = setAquariumSlot(meta, slot, speciesId);
  });
  return meta;
}

describe('gacha', () => {
  it('publishes rates totaling 100% and 6 charms (one per rarity)', () => {
    expect(GACHA_RATES_TEXT.reduce((sum, row) => sum + parseFloat(row.pct), 0)).toBe(100);
    expect(CHARM_LIST).toHaveLength(6);
    expect(CHARM_LIST.map((c) => c.rarity)).toEqual(RARITY_ORDER);
  });

  it('rejects pulls without enough banked Pearls and deducts cost without mutating inputs', () => {
    expect(pullMetaGacha(makeMeta({ pearls: GACHA_PULL_COST_1 - 1 }), 1)).toBeNull();
    expect(pullMetaGacha(makeMeta({ pearls: GACHA_PULL_COST_3 - 1 }), 3)).toBeNull();

    const meta = makeMeta({ pearls: 100 });
    const snapshot = structuredClone(meta);
    expect(pullMetaGacha(meta, 1, createRng(1))!.nextMeta.pearls).toBe(100 - GACHA_PULL_COST_1);
    expect(pullMetaGacha(meta, 3, createRng(1))!.nextMeta.pearls).toBe(100 - GACHA_PULL_COST_3);
    expect(meta).toEqual(snapshot);
  });

  it('enforces Epic pity on the 5th pull, Legendary pity on the 12th, and Rare+ on 3-pulls', () => {
    let meta = makeMeta();
    for (let i = 1; i <= GOLD_PITY_LIMIT; i++) {
      const pull = pullMetaGacha(meta, 1, () => 0)!;
      meta = pull.nextMeta;
      if (i === EPIC_PITY_LIMIT) {
        expect(rarityRank(pull.results[0].rarity)).toBeGreaterThanOrEqual(rarityRank('epic'));
        expect(meta).toMatchObject({ epicPity: 0, goldPity: 5 });
      }
      if (i === GOLD_PITY_LIMIT) {
        expect(rarityRank(pull.results[0].rarity)).toBeGreaterThanOrEqual(rarityRank('legendary'));
        expect(meta).toMatchObject({ epicPity: 0, goldPity: 0 });
      }
    }

    const multi = pullMetaGacha(makeMeta(), 3, () => 0)!;
    expect(multi.results.map((r) => r.rarity)).toEqual(['common', 'common', 'rare']);
  });

  it('never exceeds either pity limit across random pulls', () => {
    const rng = createRng(42);
    let meta = makeMeta({ pearls: 1e5 });
    let sinceEpic = 0;
    let sinceGold = 0;

    for (let i = 0; i < 400; i++) {
      const count = i % 2 === 0 ? 1 : 3;
      const pull = pullMetaGacha(meta, count, rng)!;
      meta = pull.nextMeta;

      for (const item of pull.results) {
        sinceEpic = rarityRank(item.rarity) >= rarityRank('epic') ? 0 : sinceEpic + 1;
        sinceGold = rarityRank(item.rarity) >= rarityRank('legendary') ? 0 : sinceGold + 1;
        expect(sinceEpic).toBeLessThan(EPIC_PITY_LIMIT);
        expect(sinceGold).toBeLessThan(GOLD_PITY_LIMIT);
      }
      if (count === 3) {
        expect(pull.results.some((r) => rarityRank(r.rarity) >= rarityRank('rare'))).toBe(true);
      }
    }

    for (const charm of CHARM_LIST) {
      expect(meta.charms[charm.id] ?? 0).toBeLessThanOrEqual(CHARM_MAX_RANK);
    }
  });

  it('spends Golden Tickets for Legendary+ without resetting pity, and defers when pity is already due', () => {
    const withTicket = pullMetaGacha(makeMeta({ goldPity: 7, goldenTickets: 1 }), 1, () => 0)!;
    expect(withTicket.results[0].rarity).toBe('legendary');
    expect(withTicket.nextMeta).toMatchObject({ goldPity: 8, goldenTickets: 0 });

    const pityDue = pullMetaGacha(makeMeta({ goldPity: GOLD_PITY_LIMIT - 1, goldenTickets: 1 }), 1, () => 0)!;
    expect(pityDue.nextMeta).toMatchObject({ goldPity: 0, goldenTickets: 1 });
  });

  it('rebates Pearls when pulling 5-star duplicate specimens', () => {
    const maxedCollection = Object.fromEntries(
      FISH_LIST.map((f) => [
        f.id,
        { speciesId: f.id, caughtCount: 20, starRank: 5, bestWeightKg: 1, bestScore: 1, firstCaughtAt: 1 },
      ]),
    );
    const maxedCharms = Object.fromEntries(CHARM_LIST.map((c) => [c.id, CHARM_MAX_RANK]));
    const expectedRebate: Record<Rarity, number> = {
      common: 1,
      uncommon: 1,
      rare: 2,
      epic: 2,
      legendary: 3,
      mythic: 3,
    };

    const meta = makeMeta({ collection: maxedCollection, charms: maxedCharms });
    const rng = createRng(12);
    const seen = new Set<Rarity>();

    for (let i = 0; i < 600; i++) {
      const pull = pullMetaGacha(meta, 1, rng)!;
      const [item] = pull.results;
      expect(item.kind).toBe('specimen');
      expect(item.pearlRebate).toBe(expectedRebate[item.rarity]);
      expect(item.newStarRank).toBeUndefined();
      expect(pull.nextMeta.pearls).toBe(meta.pearls - GACHA_PULL_COST_1 + expectedRebate[item.rarity]);
      seen.add(item.rarity);
    }
    expect(seen.size).toBe(6);
  });

  it('upgrades Harbor Charms to Rank 3 then falls back to specimens, and records specimens in collection', () => {
    let meta = makeMeta({ pearls: 1000 });
    const charmRoll = () => 0.999;

    const r1 = pullMetaGacha(meta, 1, charmRoll)!;
    expect(r1.results[0]).toMatchObject({ kind: 'charm', rarity: 'mythic', isNew: true, itemId: 'astral_compass' });
    expect(r1.results[0].newCharmRank).toBeUndefined();
    meta = r1.nextMeta;

    const r2 = pullMetaGacha(meta, 1, charmRoll)!;
    expect(r2.results[0]).toMatchObject({ kind: 'charm', isNew: false, newCharmRank: 2, itemId: 'astral_compass' });
    meta = r2.nextMeta;

    const r3 = pullMetaGacha(meta, 1, charmRoll)!;
    expect(r3.results[0]).toMatchObject({ kind: 'charm', isNew: false, newCharmRank: 3, itemId: 'astral_compass' });
    meta = r3.nextMeta;

    const r4 = pullMetaGacha(meta, 1, charmRoll)!;
    expect(r4.results[0].kind).toBe('specimen');
    expect(meta.charms.astral_compass).toBe(3);

    // Random pulls record specimens and report star rank-ups accurately
    let collectionMeta = makeMeta({ pearls: 1e4 });
    const rng = createRng(9);
    let specimens = 0;
    let rankUps = 0;

    for (let i = 0; i < 150; i++) {
      const before = collectionMeta;
      const pull = pullMetaGacha(collectionMeta, 1, rng)!;
      collectionMeta = pull.nextMeta;
      const [item] = pull.results;
      if (item.kind !== 'specimen') continue;
      specimens += 1;
      const oldRank = before.collection[item.itemId as FishSpeciesId]?.starRank ?? 0;
      const newRank = collectionMeta.collection[item.itemId as FishSpeciesId]!.starRank;
      const rankedUp = oldRank > 0 && newRank > oldRank;
      if (rankedUp) rankUps += 1;
      expect(item.newStarRank).toBe(rankedUp ? newRank : undefined);
    }

    expect(rankUps).toBeGreaterThan(0);
    const totalCount = Object.values(collectionMeta.collection).reduce((sum, e) => sum + e!.caughtCount, 0);
    expect(totalCount).toBe(specimens);
  });

  it('applies all 6 Harbor Charm bonuses to run setup, scoring, and economy', () => {
    const meta = makeMeta({
      charms: {
        dock_ledger: 2,
        brass_swivel: 3,
        lucky_charm: 2,
        prism_polish: 2,
        anglers_bankroll: 3,
        astral_compass: 2,
      },
    });

    const bonuses = computeMetaCharmBonuses(meta);
    expect(bonuses).toEqual({
      startingMoney: 2,
      sweetZoneBonus: 0.03,
      rarityLuck: 0.1,
      editionChance: 0.06,
      interestCapBonus: 3,
      multX: 1.1,
    });

    const run = createInitialRun('bamboo', meta, createRng(1));
    expect(run.money).toBe(8);
    expect(getTotalSweetZoneBonus(run, meta)).toBeCloseTo(0.05);
    expect(getTotalRarityLuck(run, meta)).toBeCloseTo(0.1);
    expect(editionBonusChance([], meta)).toBeCloseTo(0.06);
    expect(getInterestCap(null, meta)).toBe(8);

    const scored = scoreCatch('sunfish', [], { charmMultX: bonuses.multX });
    expect(scored.finalMult).toBeCloseTo(2.2, 3);
    expect(scored.steps.some((s) => s.sourceType === 'charm' && s.sourceId === 'astral_compass')).toBe(true);
  });

  it('computes Star Ranks by rarity tier and monotonic weight percentiles', () => {
    expect([1, 2, 3, 5, 6, 9, 10, 14, 15, 99].map((n) => computeStarRank(n))).toEqual([
      1, 1, 2, 2, 3, 3, 4, 4, 5, 5,
    ]);
    for (const rarity of ['epic', 'legendary', 'mythic'] as const) {
      expect([1, 2, 3, 4, 6, 7, 8].map((n) => computeStarRank(n, rarity))).toEqual([1, 2, 2, 3, 4, 4, 5]);
    }

    const percentiles = [0.1, 0.8, 1.5, 3, 5, 6, 20].map((kg) => computeWeightPercentile(FISH_BY_ID.bass, kg));
    expect(percentiles).toEqual([...percentiles].sort((a, b) => a - b));
    expect(percentiles[0]).toBe(1);
    expect(percentiles.at(-1)).toBe(99.9);
  });
});

describe('aquarium', () => {
  it('aggregates buffs scaled by Star Rank and caps combined xMult at 1.5', () => {
    const auras = computeAquariumAuras(
      makeAquariumMeta(['bass', 6], ['clown_tang', 1], ['choogfish', 1], ['sun_koi', 1]),
    );
    expect(auras.scoreFlat).toBe(12);
    expect(auras.familyScore.reef).toBe(14);
    expect(auras.multX).toBeCloseTo(1.15 * 1.2);
    expect(auras.activeLabels).toHaveLength(4);

    const multFish = FISH_LIST.filter((f) => f.aquariumBuff.kind === 'mult_x').map(
      (f): [FishSpeciesId, number] => [f.id, 8],
    );
    expect(computeAquariumAuras(makeAquariumMeta(...multFish)).multX).toBe(1.5);
  });

  it('only displays caught species once each and feeds luck and sweet-zone totals', () => {
    const meta = makeAquariumMeta(['bass', 1]);
    expect(setAquariumSlot(meta, 1, 'void_whale')).toBe(meta);
    expect(setAquariumSlot(meta, 6, 'bass')).toBe(meta);
    expect(setAquariumSlot(meta, 3, 'bass').aquariumSlots).toEqual([null, null, null, 'bass', null, null]);
    expect(setAquariumSlot(meta, 0, null).aquariumSlots[0]).toBeNull();

    const auraMeta = makeAquariumMeta(['glass_catfish', 1], ['silver_trout', 1]);
    const { run } = makeFishingRun({ lures: [makeLure('blueprint_jig'), makeLure('mythic_magnet')] });
    expect(getTotalRarityLuck(run, auraMeta)).toBeCloseTo(1.08);
    expect(getTotalSweetZoneBonus(run, auraMeta)).toBeCloseTo(0.03);
    expect(getTotalRarityLuck(run, auraMeta, 'prismglass_rod')).toBeCloseTo(1.18);
    expect(getTotalSweetZoneBonus(run, auraMeta, 'clockwork_winch')).toBeCloseTo(0.05);
  });
});
