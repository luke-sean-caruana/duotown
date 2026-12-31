import { afterEach, describe, expect, it, vi } from 'vitest';
import { BAIT_BY_ID, TIDE_CHART_BY_ID } from '../../data/catalog';
import { FISH_BY_ID } from '../../data/fish';
import { LURE_BY_ID } from '../../data/lures';
import { stubLocalStorage, stubNoLocalStorage } from '../../test/helpers';
import {
  ACHIEVEMENT_BY_ID,
  ACHIEVEMENT_LIST,
  createDefaultAchievements,
  evaluateAchievements,
  loadAchievements,
  saveAchievements,
} from '../achievements';
import type { AchievementId } from '../types';

type EvalCtx = Parameters<typeof evaluateAchievements>[1];

const EMOJI = /\p{Extended_Pictographic}/u;
const isKnownSprite = (id: string): boolean =>
  id in FISH_BY_ID || id in LURE_BY_ID || id in BAIT_BY_ID || id in TIDE_CHART_BY_ID || id.startsWith('ui_');

const EMPTY_CTX: EvalCtx = {
  totalCatches: 0,
  caughtSpeciesIds: [],
  biggestWeightKg: 0,
  bestSingleCatchScore: 0,
  totalMoneyEarned: 0,
  defeatedBossCount: 0,
  aquariumFilledCount: 0,
  pulledMythicGacha: false,
  highestTide: 1,
  wonRun: false,
  triggeredRainbowOrFullCooler: false,
  caughtPolychrome: false,
};

const FULL_CTX: EvalCtx = {
  totalCatches: 50,
  caughtSpeciesIds: ['choogfish'],
  biggestWeightKg: 200,
  bestSingleCatchScore: 50_000,
  totalMoneyEarned: 150,
  defeatedBossCount: 8,
  aquariumFilledCount: 6,
  pulledMythicGacha: true,
  highestTide: 10,
  wonRun: true,
  triggeredRainbowOrFullCooler: true,
  caughtPolychrome: true,
};

const THRESHOLD_CASES: [AchievementId, Partial<EvalCtx>, Partial<EvalCtx>][] = [
  ['first_catch', {}, { totalCatches: 1 }],
  ['ten_catches', { totalCatches: 9 }, { totalCatches: 10 }],
  ['fifty_catches', { totalCatches: 49 }, { totalCatches: 50 }],
  ['big_kahuna', { biggestWeightKg: 199.99 }, { biggestWeightKg: 200 }],
  ['choog_believer', { caughtSpeciesIds: ['bass'] }, { caughtSpeciesIds: ['bass', 'choogfish'] }],
  ['polychrome_fever', {}, { caughtPolychrome: true }],
  ['combo_master', {}, { triggeredRainbowOrFullCooler: true }],
  ['score_5k', { bestSingleCatchScore: 4_999 }, { bestSingleCatchScore: 5_000 }],
  ['score_50k', { bestSingleCatchScore: 49_999 }, { bestSingleCatchScore: 50_000 }],
  ['first_boss', {}, { defeatedBossCount: 1 }],
  ['four_bosses', { defeatedBossCount: 3 }, { defeatedBossCount: 4 }],
  ['all_bosses', { defeatedBossCount: 7 }, { defeatedBossCount: 8 }],
  ['full_aquarium', { aquariumFilledCount: 5 }, { aquariumFilledCount: 6 }],
  ['gacha_mythic', {}, { pulledMythicGacha: true }],
  ['tide_4', { highestTide: 3 }, { highestTide: 4 }],
  ['tide_8_win', { highestTide: 8 }, { wonRun: true }],
  ['endless_10', { highestTide: 9 }, { highestTide: 10 }],
  ['market_tycoon', { totalMoneyEarned: 149 }, { totalMoneyEarned: 150 }],
];

describe('achievements', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('defines all 18 achievements with valid Pearl rewards, sprites, and emoji-free copy', () => {
    expect(ACHIEVEMENT_LIST.map((a) => a.id)).toEqual(THRESHOLD_CASES.map(([id]) => id));
    for (const achievement of ACHIEVEMENT_LIST) {
      expect(ACHIEVEMENT_BY_ID[achievement.id]).toBe(achievement);
      expect(Number.isInteger(achievement.rewardPearls)).toBe(true);
      expect(achievement.rewardPearls).toBeGreaterThanOrEqual(1);
      expect(achievement.rewardPearls).toBeLessThanOrEqual(6);
      expect(isKnownSprite(achievement.spriteId), achievement.spriteId).toBe(true);
      expect(`${achievement.name} ${achievement.desc}`).not.toMatch(EMOJI);
    }
  });

  it.each(THRESHOLD_CASES)('unlocks %s at its exact threshold', (id, below, met) => {
    const evalIds = (patch: Partial<EvalCtx>) =>
      evaluateAchievements(createDefaultAchievements(), { ...EMPTY_CTX, ...patch }).nextState.unlockedIds;

    expect(evalIds(below)).not.toContain(id);
    expect(evalIds(met)).toContain(id);
  });

  it('awards bonus Pearls once per achievement without mutating prior state', () => {
    const start = createDefaultAchievements();
    expect(evaluateAchievements(start, EMPTY_CTX)).toEqual({
      nextState: start,
      newlyUnlocked: [],
      bonusPearls: 0,
    });

    const first = evaluateAchievements(start, { ...EMPTY_CTX, totalCatches: 10 });
    expect(first.newlyUnlocked.map((a) => a.id)).toEqual(['first_catch', 'ten_catches']);
    expect(first.bonusPearls).toBe(3);
    expect(start).toEqual({ unlockedIds: [], unlockedAt: {} });

    const rest = evaluateAchievements(first.nextState, FULL_CTX);
    expect(rest.newlyUnlocked).toHaveLength(16);
    expect(first.bonusPearls + rest.bonusPearls).toBe(
      ACHIEVEMENT_LIST.reduce((sum, a) => sum + a.rewardPearls, 0),
    );
    expect(new Set(rest.nextState.unlockedIds).size).toBe(18);

    expect(evaluateAchievements(rest.nextState, FULL_CTX)).toEqual({
      nextState: rest.nextState,
      newlyUnlocked: [],
      bonusPearls: 0,
    });
  });

  it('persists achievements and recovers from invalid or missing localStorage', () => {
    const store = stubLocalStorage();
    expect(loadAchievements()).toEqual(createDefaultAchievements());

    const { nextState } = evaluateAchievements(createDefaultAchievements(), FULL_CTX);
    saveAchievements(nextState);
    expect([...store.keys()]).toEqual(['baitro_achievements_v1']);
    expect(loadAchievements()).toEqual(nextState);

    store.set(
      'baitro_achievements_v1',
      JSON.stringify({
        unlockedIds: ['tide_4', 'tide_4', 'fake', 7],
        unlockedAt: { tide_4: 'soon', fake: 1 },
      }),
    );
    expect(loadAchievements()).toEqual({ unlockedIds: ['tide_4'], unlockedAt: {} });

    for (const bad of ['{oops', 'null', '5', '[]', '{"unlockedIds":"tide_4","unlockedAt":null}']) {
      store.set('baitro_achievements_v1', bad);
      expect(loadAchievements()).toEqual(createDefaultAchievements());
    }

    stubNoLocalStorage();
    expect(loadAchievements()).toEqual(createDefaultAchievements());
    expect(() => saveAchievements(createDefaultAchievements())).not.toThrow();
  });
});
