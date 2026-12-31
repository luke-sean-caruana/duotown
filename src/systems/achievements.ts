import type { AchievementDef, AchievementId, AchievementState } from './types';

const STORAGE_KEY = 'baitro_achievements_v1';

interface AchievementContext {
  totalCatches: number;
  caughtSpeciesIds: string[];
  biggestWeightKg: number;
  bestSingleCatchScore: number;
  totalMoneyEarned: number;
  defeatedBossCount: number;
  aquariumFilledCount: number;
  pulledMythicGacha: boolean;
  highestTide: number;
  wonRun: boolean;
  triggeredRainbowOrFullCooler: boolean;
  caughtPolychrome: boolean;
}

export const ACHIEVEMENT_LIST: AchievementDef[] = [
  { id: 'first_catch', name: 'First Catch', desc: 'Catch a fish', rewardPearls: 1, spriteId: 'bass' },
  { id: 'ten_catches', name: 'Getting Hooked', desc: 'Catch 10 fish', rewardPearls: 2, spriteId: 'ui_hook' },
  { id: 'fifty_catches', name: 'Seasoned Angler', desc: 'Catch 50 fish', rewardPearls: 3, spriteId: 'ui_rod_bamboo' },
  { id: 'big_kahuna', name: 'Big Kahuna', desc: 'Catch a fish of 200 kg or more', rewardPearls: 3, spriteId: 'swordfish' },
  { id: 'choog_believer', name: 'Choog Believer', desc: 'Catch a Choogfish', rewardPearls: 3, spriteId: 'choogfish' },
  { id: 'polychrome_fever', name: 'Polychrome Fever', desc: 'Catch a Polychrome fish', rewardPearls: 2, spriteId: 'prism_scale' },
  { id: 'combo_master', name: 'Combo Master', desc: 'Trigger Rainbow Haul or Brimming Livewell', rewardPearls: 3, spriteId: 'combo_spinner' },
  { id: 'score_5k', name: 'Heavy Hitter', desc: 'Score 5,000 with one catch', rewardPearls: 2, spriteId: 'ui_star' },
  { id: 'score_50k', name: 'Off the Scale', desc: 'Score 50,000 with one catch', rewardPearls: 5, spriteId: 'trophy_scale' },
  { id: 'first_boss', name: 'Boss Beater', desc: 'Defeat a boss', rewardPearls: 2, spriteId: 'ui_trophy' },
  { id: 'four_bosses', name: 'Rival Hunter', desc: 'Defeat 4 different bosses', rewardPearls: 4, spriteId: 'abyssal_bell' },
  { id: 'all_bosses', name: 'Harbor Legend', desc: 'Defeat all 8 bosses', rewardPearls: 6, spriteId: 'prismatic_kraken' },
  { id: 'full_aquarium', name: 'Full Tank', desc: 'Fill all 6 Aquarium slots', rewardPearls: 3, spriteId: 'aquarium_whisperer' },
  { id: 'gacha_mythic', name: 'Mythic Pull', desc: 'Pull a Mythic from Gacha', rewardPearls: 4, spriteId: 'ui_capsule_mythic' },
  { id: 'tide_4', name: 'Rising Tide', desc: 'Reach Tide 4', rewardPearls: 2, spriteId: 'ui_bobber' },
  { id: 'tide_8_win', name: 'Tide Turner', desc: 'Win a run by clearing Tide 8', rewardPearls: 5, spriteId: 'ui_rod_gold' },
  { id: 'endless_10', name: 'Endless Angler', desc: 'Reach Tide 10 in Endless', rewardPearls: 6, spriteId: 'void_whale' },
  { id: 'market_tycoon', name: 'Market Tycoon', desc: 'Earn $150 in one run', rewardPearls: 4, spriteId: 'ui_coin' },
];

export const ACHIEVEMENT_BY_ID = Object.fromEntries(
  ACHIEVEMENT_LIST.map((achievement) => [achievement.id, achievement]),
) as Record<AchievementId, AchievementDef>;

const CONDITIONS: Record<AchievementId, (ctx: AchievementContext) => boolean> = {
  first_catch: (ctx) => ctx.totalCatches >= 1,
  ten_catches: (ctx) => ctx.totalCatches >= 10,
  fifty_catches: (ctx) => ctx.totalCatches >= 50,
  big_kahuna: (ctx) => ctx.biggestWeightKg >= 200,
  choog_believer: (ctx) => ctx.caughtSpeciesIds.includes('choogfish'),
  polychrome_fever: (ctx) => ctx.caughtPolychrome,
  combo_master: (ctx) => ctx.triggeredRainbowOrFullCooler,
  score_5k: (ctx) => ctx.bestSingleCatchScore >= 5_000,
  score_50k: (ctx) => ctx.bestSingleCatchScore >= 50_000,
  first_boss: (ctx) => ctx.defeatedBossCount >= 1,
  four_bosses: (ctx) => ctx.defeatedBossCount >= 4,
  all_bosses: (ctx) => ctx.defeatedBossCount >= 8,
  full_aquarium: (ctx) => ctx.aquariumFilledCount >= 6,
  gacha_mythic: (ctx) => ctx.pulledMythicGacha,
  tide_4: (ctx) => ctx.highestTide >= 4,
  tide_8_win: (ctx) => ctx.wonRun,
  endless_10: (ctx) => ctx.highestTide >= 10,
  market_tycoon: (ctx) => ctx.totalMoneyEarned >= 150,
};

export function createDefaultAchievements(): AchievementState {
  return { unlockedIds: [], unlockedAt: {} };
}

/** Keeps only known IDs. Missing, blocked or corrupt storage gives a fresh state. */
export function loadAchievements(): AchievementState {
  try {
    const saved = JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY) ?? 'null') as {
      unlockedIds?: unknown;
      unlockedAt?: Record<string, unknown> | null;
    } | null;
    const savedIds: unknown[] = Array.isArray(saved?.unlockedIds) ? saved.unlockedIds : [];
    const state = createDefaultAchievements();
    for (const { id } of ACHIEVEMENT_LIST) {
      if (!savedIds.includes(id)) continue;
      state.unlockedIds.push(id);
      const time = saved?.unlockedAt?.[id];
      if (typeof time === 'number' && Number.isFinite(time)) state.unlockedAt[id] = time;
    }
    return state;
  } catch {
    return createDefaultAchievements();
  }
}

export function saveAchievements(state: AchievementState): void {
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage is missing, blocked or full. Progress still lasts for this session.
  }
}

/** Pure. Returns the same state object when nothing new unlocks. */
export function evaluateAchievements(
  current: AchievementState,
  ctx: AchievementContext,
): { nextState: AchievementState; newlyUnlocked: AchievementDef[]; bonusPearls: number } {
  const newlyUnlocked = ACHIEVEMENT_LIST.filter(
    ({ id }) => !current.unlockedIds.includes(id) && CONDITIONS[id](ctx),
  );
  if (newlyUnlocked.length === 0) return { nextState: current, newlyUnlocked, bonusPearls: 0 };

  const now = Date.now();
  const unlockedAt = { ...current.unlockedAt };
  for (const { id } of newlyUnlocked) unlockedAt[id] = now;
  return {
    nextState: { unlockedIds: [...current.unlockedIds, ...newlyUnlocked.map(({ id }) => id)], unlockedAt },
    newlyUnlocked,
    bonusPearls: newlyUnlocked.reduce((sum, { rewardPearls }) => sum + rewardPearls, 0),
  };
}
