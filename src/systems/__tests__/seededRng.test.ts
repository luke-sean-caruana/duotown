import { describe, expect, it } from 'vitest';
import { ROD_BY_ID } from '../../data/catalog';
import { LURE_BY_ID } from '../../data/lures';
import {
  createRng,
  formatSeedCode,
  getDailyChallenge,
  getTodayDateKey,
  hashSeedString,
} from '../seededRng';

const consecutiveDates = (count: number): string[] =>
  Array.from({ length: count }, (_, i) => getTodayDateKey(new Date(Date.UTC(2026, 0, 1 + i))));

describe('seeded RNG', () => {
  it('produces deterministic Mulberry32 sequences in [0, 1)', () => {
    const rng = createRng(0);
    expect([rng(), rng(), rng()]).toEqual([
      0.26642920868471265,
      0.0003297457005828619,
      0.2232720274478197,
    ]);

    const sample = (seed: number) => Array.from({ length: 25 }, createRng(seed));
    expect(sample(1234)).toEqual(sample(1234));
    expect(sample(1234)).not.toEqual(sample(1235));

    for (const seed of [0, 1, -1, 0xffffffff]) {
      const gen = createRng(seed);
      let sum = 0;
      for (let i = 0; i < 2000; i++) {
        const value = gen();
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
        sum += value;
      }
      expect(sum / 2000).toBeCloseTo(0.5, 1);
    }
  });

  it('hashes strings with FNV-1a, formats seed codes, and formats UTC dates', () => {
    expect(hashSeedString('')).toBe(0x811c9dc5);
    expect(hashSeedString('a')).toBe(0xe40c292c);
    expect(hashSeedString('foobar')).toBe(0xbf9cf968);

    expect(formatSeedCode(0x4f9a12)).toBe('BT-4F9A12');
    expect(formatSeedCode(0)).toBe('BT-000000');
    expect(formatSeedCode(0x014f9a12)).not.toBe(formatSeedCode(0x4f9a12));

    expect(getTodayDateKey(new Date('2026-03-01T23:30:00-05:00'))).toBe('2026-03-02');
    expect(getTodayDateKey()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('daily challenge', () => {
  it('rotates seed, rod, and twist deterministically across all 28 pairings', () => {
    expect(getDailyChallenge('2026-07-04')).toEqual(getDailyChallenge('2026-07-04'));
    expect(getDailyChallenge().dateKey).toBe(getTodayDateKey());

    const days = consecutiveDates(29).map(getDailyChallenge);
    for (let i = 1; i < days.length; i++) {
      expect(days[i].seed).not.toBe(days[i - 1].seed);
      expect(days[i].rodId).not.toBe(days[i - 1].rodId);
      expect(days[i].title).not.toBe(days[i - 1].title);
    }
    expect(new Set(days.map((d) => `${d.rodId}/${d.title}`)).size).toBe(28);
    expect(new Set(days.map((d) => d.rodId))).toEqual(new Set(Object.keys(ROD_BY_ID)));
  });

  it('matches rule descriptions to applied modifiers and handles edge date keys', () => {
    for (const day of consecutiveDates(7).map(getDailyChallenge)) {
      expect(day.ruleDesc).toContain(`×${day.targetMult} goals`);
      expect(day.ruleDesc.includes('$')).toBe(day.startingMoneyBonus > 0);
      if (day.startingMoneyBonus) expect(day.ruleDesc).toContain(`+$${day.startingMoneyBonus}`);
      expect(day.ruleDesc.includes('Pearls')).toBe(day.startingPearlsBonus > 0);
      if (day.startingPearlsBonus) expect(day.ruleDesc).toContain(`+${day.startingPearlsBonus} Pearls`);
      expect(day.ruleDesc.includes('Start with')).toBe(day.startingLureId !== undefined);
      if (day.startingLureId) expect(day.ruleDesc).toContain(LURE_BY_ID[day.startingLureId].name);
      expect(formatSeedCode(day.seed)).toMatch(/^BT-[0-9A-F]{6}$/);
    }

    for (const key of ['1969-12-30', 'practice']) {
      const day = getDailyChallenge(key);
      expect(day.rodId in ROD_BY_ID).toBe(true);
      expect(day.title).toBeTruthy();
    }
  });
});
