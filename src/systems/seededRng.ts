import type { RodId } from '../types/game';
import type { DailyChallengeConfig } from './types';

/** Mulberry32. The same seed always gives the same sequence in [0, 1). */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a, 32-bit unsigned, over the UTF-8 bytes of the input. */
export function hashSeedString(input: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(input)) {
    hash = Math.imul(hash ^ byte, 0x01000193);
  }
  return hash >>> 0;
}

/** UTC, so players in different time zones share the same day. */
export function getTodayDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Six hex digits for daily seeds. Larger seeds get up to eight, so no two seeds share a code. */
export function formatSeedCode(seed: number): string {
  return `BT-${(seed >>> 0).toString(16).toUpperCase().padStart(6, '0')}`;
}

type DailyTwist = Omit<DailyChallengeConfig, 'dateKey' | 'seed' | 'rodId'>;

const DAILY_RODS: readonly RodId[] = ['bamboo', 'gacha_angler', 'deep_carbon', 'high_roller'];

// Keep this length coprime with DAILY_RODS so every rod meets every twist.
const DAILY_TWISTS: readonly DailyTwist[] = [
  {
    title: 'Deep Pockets', ruleDesc: '+$10 start, ×1.15 goals',
    targetMult: 1.15, startingMoneyBonus: 10, startingPearlsBonus: 0,
  },
  {
    title: 'Idol Hands', ruleDesc: 'Start with Choog Idol, ×1.3 goals',
    targetMult: 1.3, startingMoneyBonus: 0, startingPearlsBonus: 0, startingLureId: 'choog_idol',
  },
  {
    title: 'Pearl Rush', ruleDesc: '+6 Pearls start, ×1.2 goals',
    targetMult: 1.2, startingMoneyBonus: 0, startingPearlsBonus: 6,
  },
  {
    title: 'Calm Seas', ruleDesc: 'No bonuses, ×0.9 goals',
    targetMult: 0.9, startingMoneyBonus: 0, startingPearlsBonus: 0,
  },
  {
    title: 'Feather Weight', ruleDesc: 'Start with Prism Feather, ×1.2 goals',
    targetMult: 1.2, startingMoneyBonus: 0, startingPearlsBonus: 0, startingLureId: 'prism_feather',
  },
  {
    title: 'Mixed Haul', ruleDesc: '+$5 and +3 Pearls start, ×1.15 goals',
    targetMult: 1.15, startingMoneyBonus: 5, startingPearlsBonus: 3,
  },
  {
    title: 'Golden Start', ruleDesc: 'Start with Golden Hook, ×1.1 goals',
    targetMult: 1.1, startingMoneyBonus: 0, startingPearlsBonus: 0, startingLureId: 'golden_hook',
  },
];

const MS_PER_DAY = 86_400_000;

/** Rod and twist both change every day. All 28 pairings appear before one repeats. */
export function getDailyChallenge(dateKey: string = getTodayDateKey()): DailyChallengeConfig {
  const hash = hashSeedString(`baitro-daily-${dateKey}`);
  const time = Date.parse(`${dateKey}T00:00:00Z`);
  const day = Number.isNaN(time) ? hash : Math.floor(time / MS_PER_DAY);
  const pick = <T>(list: readonly T[]): T => list[((day % list.length) + list.length) % list.length];
  return {
    ...pick(DAILY_TWISTS),
    dateKey,
    seed: hash & 0xffffff, // 24 bits, so the shared code stays at six digits
    rodId: pick(DAILY_RODS),
  };
}
