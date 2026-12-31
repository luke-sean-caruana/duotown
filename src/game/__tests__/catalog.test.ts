import { describe, expect, it } from 'vitest';
import {
  BAIT_LIST,
  BOSS_RULE_BY_ID,
  ROD_LIST,
  TIDE_CHART_LIST,
  TIDE_TAG_BY_ID,
  getTideTargetScores,
} from '../../data/catalog';
import { FAMILY_COLORS, FAMILY_LABELS, FISH_BY_ID, FISH_LIST, RARITY_COLORS, RARITY_ORDER } from '../../data/fish';
import { LURE_BY_ID, LURE_LIST } from '../../data/lures';
import type { Rarity } from '../../types/game';

describe('catalog', () => {
  it('defines 30 fish with valid stats inside their rarity bands', () => {
    const bands: Record<Rarity, { score: [number, number]; mult: [number, number]; diff: [number, number] }> = {
      common: { score: [18, 32], mult: [1, 2], diff: [1, 2] },
      uncommon: { score: [35, 55], mult: [2, 3], diff: [2, 4] },
      rare: { score: [60, 95], mult: [3, 5], diff: [3, 5] },
      epic: { score: [105, 160], mult: [5, 8], diff: [5, 7] },
      legendary: { score: [180, 280], mult: [8, 12], diff: [7, 9] },
      mythic: { score: [320, 500], mult: [14, 20], diff: [9, 10] },
    };

    expect(FISH_LIST).toHaveLength(30);
    expect(Object.keys(FISH_BY_ID)).toHaveLength(30);

    for (const fish of FISH_LIST) {
      const band = bands[fish.rarity];
      expect(fish.baseScore, `${fish.id} score`).toBeGreaterThanOrEqual(band.score[0]);
      expect(fish.baseScore, `${fish.id} score`).toBeLessThanOrEqual(band.score[1]);
      expect(fish.baseMult, `${fish.id} mult`).toBeGreaterThanOrEqual(band.mult[0]);
      expect(fish.baseMult, `${fish.id} mult`).toBeLessThanOrEqual(band.mult[1]);
      expect(fish.reelDifficulty, `${fish.id} difficulty`).toBeGreaterThanOrEqual(band.diff[0]);
      expect(fish.reelDifficulty, `${fish.id} difficulty`).toBeLessThanOrEqual(band.diff[1]);
      expect(fish.baseWeightMaxKg).toBeGreaterThan(fish.baseWeightMinKg);
      expect(fish.dropWeight).toBeGreaterThan(0);
      expect(fish.flavor).toBeTruthy();
      expect(fish.aquariumBuff.label).toBeTruthy();
      if (fish.aquariumBuff.kind.startsWith('family')) {
        expect(fish.aquariumBuff.family).toBeDefined();
      }
    }

    expect(Object.keys(RARITY_COLORS)).toEqual(RARITY_ORDER);
    expect(Object.keys(FAMILY_LABELS)).toEqual(Object.keys(FAMILY_COLORS));
  });

  it('defines consistent lures, baits, tide charts, rods, boss rules, and tide tags', () => {
    expect(LURE_LIST).toHaveLength(28);
    expect(Object.keys(LURE_BY_ID)).toHaveLength(28);
    for (const lure of LURE_LIST) {
      expect(lure.sellValue).toBeLessThan(lure.price);
      expect(lure.shortDesc).toBeTruthy();
    }

    expect(new Set(BAIT_LIST.map((b) => b.id)).size).toBe(10);
    expect(new Set(TIDE_CHART_LIST.map((c) => c.family)).size).toBe(6);
    for (const chart of TIDE_CHART_LIST) {
      expect(chart.id).toBe(`ui_chart_${chart.family}`);
    }

    expect(new Set(ROD_LIST.map((r) => r.id)).size).toBe(4);
    for (const rod of ROD_LIST) {
      expect(rod.startingLureIds.every((id) => id in LURE_BY_ID)).toBe(true);
      expect(rod.startingPearls).toBe(0);
    }

    expect(Object.keys(BOSS_RULE_BY_ID)).toHaveLength(8);
    expect(Object.keys(TIDE_TAG_BY_ID)).toHaveLength(6);
  });

  it('scales blind targets upward through Tide 8 and Endless', () => {
    expect(getTideTargetScores(1)).toEqual({ calm: 420, choppy: 680, boss: 1050 });
    expect(getTideTargetScores(8).boss).toBe(68_000);

    for (let tide = 1; tide <= 20; tide++) {
      const current = getTideTargetScores(tide);
      const next = getTideTargetScores(tide + 1);
      expect(current.calm).toBeLessThan(current.choppy);
      expect(current.choppy).toBeLessThan(current.boss);
      expect(next.calm).toBeGreaterThan(current.calm);
      expect(next.boss).toBeGreaterThan(current.boss);
    }

    expect(getTideTargetScores(12).boss / getTideTargetScores(8).boss).toBeGreaterThan(20);
  });
});
