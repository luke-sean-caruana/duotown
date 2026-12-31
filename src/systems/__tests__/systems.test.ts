import { afterEach, describe, expect, it, vi } from 'vitest';
import { BAIT_BY_ID, ROD_BY_ID, TIDE_CHART_BY_ID } from '../../data/catalog';
import { FISH_BY_ID } from '../../data/fish';
import { LURE_BY_ID } from '../../data/lures';
import { createInitialRun } from '../../game/engine';
import { createDefaultMeta } from '../../game/storage';
import type { OwnedLure, RunState } from '../../types/game';
import {
  ACHIEVEMENT_BY_ID,
  ACHIEVEMENT_LIST,
  createDefaultAchievements,
  evaluateAchievements,
  loadAchievements,
  saveAchievements,
} from '../achievements';
import { HARBOR_EVENT_BY_ID, HARBOR_EVENT_LIST, pickHarborEvent } from '../events';
import {
  createRng,
  formatSeedCode,
  getDailyChallenge,
  getTodayDateKey,
  hashSeedString,
} from '../seededRng';
import type { AchievementId, EventChoiceOutcome, HarborEventId } from '../types';

const EMOJI = /\p{Extended_Pictographic}/u;
const isKnownSprite = (id: string): boolean =>
  id in FISH_BY_ID || id in LURE_BY_ID || id in BAIT_BY_ID || id in TIDE_CHART_BY_ID || id.startsWith('ui_');

const makeRun = (patch: Partial<RunState> = {}): RunState => ({
  ...createInitialRun('bamboo', createDefaultMeta(), createRng(1)),
  money: 50,
  lures: [],
  baits: [],
  ...patch,
});
const spoon: OwnedLure = { instanceId: 'a', id: 'rusty_spoon', edition: 'standard', scalingValue: 0 };
const dates = (count: number): string[] =>
  Array.from({ length: count }, (_, i) => getTodayDateKey(new Date(Date.UTC(2026, 0, 1 + i))));

describe('seeded RNG', () => {
  it('matches the Mulberry32 reference sequence', () => {
    const rng = createRng(0);
    expect([rng(), rng(), rng()]).toEqual([0.26642920868471265, 0.0003297457005828619, 0.2232720274478197]);
  });

  it('is deterministic per seed and differs between seeds', () => {
    const take = (seed: number) => Array.from({ length: 50 }, createRng(seed));
    expect(take(1234)).toEqual(take(1234));
    expect(take(1234)).not.toEqual(take(1235));
  });

  it('stays in [0, 1) and is evenly spread', () => {
    for (const seed of [0, 1, -1, 0xffffffff]) {
      const rng = createRng(seed);
      let sum = 0;
      for (let i = 0; i < 20_000; i++) {
        const value = rng();
        if (value < 0 || value >= 1) throw new Error(`out of range: ${value}`);
        sum += value;
      }
      expect(sum / 20_000).toBeCloseTo(0.5, 1);
    }
  });

  it('hashes with FNV-1a', () => {
    expect(hashSeedString('')).toBe(0x811c9dc5);
    expect(hashSeedString('a')).toBe(0xe40c292c);
    expect(hashSeedString('foobar')).toBe(0xbf9cf968);
  });

  it('formats seed codes without collisions', () => {
    expect(formatSeedCode(0x4f9a12)).toBe('BT-4F9A12');
    expect(formatSeedCode(0)).toBe('BT-000000');
    expect(formatSeedCode(0x014f9a12)).not.toBe(formatSeedCode(0x4f9a12));
  });

  it('uses the UTC date', () => {
    expect(getTodayDateKey(new Date('2026-03-01T23:30:00-05:00'))).toBe('2026-03-02');
    expect(getTodayDateKey()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('daily challenge', () => {
  it('is deterministic per date and defaults to today', () => {
    expect(getDailyChallenge('2026-07-04')).toEqual(getDailyChallenge('2026-07-04'));
    expect(getDailyChallenge().dateKey).toBe(getTodayDateKey());
  });

  it('changes seed, rod and twist every day and covers all 28 pairings', () => {
    const days = dates(29).map(getDailyChallenge);
    for (let i = 1; i < days.length; i++) {
      expect(days[i].seed).not.toBe(days[i - 1].seed);
      expect(days[i].rodId).not.toBe(days[i - 1].rodId);
      expect(days[i].title).not.toBe(days[i - 1].title);
    }
    expect(new Set(days.map((d) => `${d.rodId}/${d.title}`)).size).toBe(28);
    expect(new Set(days.map((d) => d.rodId))).toEqual(new Set(Object.keys(ROD_BY_ID)));
  });

  it('describes exactly the modifiers it applies', () => {
    for (const day of dates(7).map(getDailyChallenge)) {
      expect(day.ruleDesc).toContain(`×${day.targetMult} goals`);
      expect(day.ruleDesc.includes('$')).toBe(day.startingMoneyBonus > 0);
      if (day.startingMoneyBonus) expect(day.ruleDesc).toContain(`+$${day.startingMoneyBonus}`);
      expect(day.ruleDesc.includes('Pearls')).toBe(day.startingPearlsBonus > 0);
      if (day.startingPearlsBonus) expect(day.ruleDesc).toContain(`+${day.startingPearlsBonus} Pearls`);
      expect(day.ruleDesc.includes('Start with')).toBe(day.startingLureId !== undefined);
      if (day.startingLureId) expect(day.ruleDesc).toContain(LURE_BY_ID[day.startingLureId].name);
      expect(formatSeedCode(day.seed)).toMatch(/^BT-[0-9A-F]{6}$/);
    }
  });

  it('handles pre-1970 and malformed keys', () => {
    for (const key of ['1969-12-30', 'practice']) {
      const day = getDailyChallenge(key);
      expect(day.rodId in ROD_BY_ID).toBe(true);
      expect(day.title).toBeTruthy();
    }
  });
});

describe('harbor events', () => {
  const ids: HarborEventId[] = [
    'shady_smuggler', 'driftwood_bottle', 'old_mans_wager', 'wishing_well', 'sunken_crate', 'bio_bloom',
    'harbor_inspector', 'barnacle_shrine', 'tide_cartographer', 'golden_pelican', 'deep_peddler', 'ghost_wreck',
  ];
  const choice = (eventId: HarborEventId, choiceId: string) => {
    const found = HARBOR_EVENT_BY_ID[eventId].choices.find((c) => c.id === choiceId);
    if (!found) throw new Error(`${eventId}/${choiceId} is missing`);
    return found;
  };
  const allChoices = HARBOR_EVENT_LIST.flatMap((event) => event.choices.map((c) => ({ event, c })));

  it('has all 12 events with valid choices, sprites and copy', () => {
    expect(HARBOR_EVENT_LIST.map((e) => e.id)).toEqual(ids);
    for (const event of HARBOR_EVENT_LIST) {
      expect(HARBOR_EVENT_BY_ID[event.id]).toBe(event);
      expect(event.choices.length).toBeGreaterThanOrEqual(2);
      expect(new Set(event.choices.map((c) => c.id)).size).toBe(event.choices.length);
      expect(isKnownSprite(event.spriteId), event.spriteId).toBe(true);
      const copy = [event.title, event.prompt, ...event.choices.flatMap((c) => [c.label, c.costText, c.riskText, c.rewardText])];
      expect(copy.join(' ')).not.toMatch(EMOJI);
    }
  });

  it('always leaves a choice for a broke player with full slots or an empty box', () => {
    const full = makeRun({ money: 0, lures: Array(5).fill(spoon), baits: ['bloodworm', 'bloodworm'] });
    for (const run of [full, makeRun({ money: 0 })]) {
      for (const event of HARBOR_EVENT_LIST) {
        expect(event.choices.some((c) => c.canAfford(run)), event.id).toBe(true);
      }
    }
  });

  it('enforces every dollar cost at the exact boundary', () => {
    const priced = allChoices.filter(({ c }) => c.costText?.startsWith('$'));
    expect(priced.length).toBeGreaterThan(0);
    for (const { event, c } of priced) {
      const cost = Number(c.costText?.slice(1));
      expect(c.canAfford(makeRun({ money: cost })), `${event.id}/${c.id}`).toBe(true);
      expect(c.canAfford(makeRun({ money: cost - 1 })), `${event.id}/${c.id}`).toBe(false);
    }
  });

  it('requires free slots, a Lure to sell and an unused Polychrome buff', () => {
    const fullLures = makeRun({ lures: Array(5).fill(spoon) });
    const fullBaits = makeRun({ baits: ['bloodworm', 'bloodworm'] });
    expect(choice('shady_smuggler', 'buy').canAfford(fullLures)).toBe(false);
    expect(choice('ghost_wreck', 'dive').canAfford(fullLures)).toBe(false);
    expect(choice('sunken_crate', 'pry').canAfford(fullLures)).toBe(false);
    expect(choice('sunken_crate', 'pry').canAfford(fullBaits)).toBe(false);
    expect(choice('shady_smuggler', 'steal').canAfford(fullBaits)).toBe(false);
    expect(choice('deep_peddler', 'trade').canAfford(fullBaits)).toBe(false);
    expect(choice('harbor_inspector', 'sell').canAfford(makeRun())).toBe(false);
    expect(choice('harbor_inspector', 'sell').canAfford(makeRun({ lures: [spoon] }))).toBe(true);
    const buffed = makeRun();
    buffed.activeBuffs = { ...buffed.activeBuffs, nextCastPoly: true };
    expect(choice('barnacle_shrine', 'prism').canAfford(buffed)).toBe(false);
    expect(choice('wishing_well', 'toss').resolve(buffed, () => 0)).toMatchObject({ pearlDelta: 3 });
  });

  it('resolves deterministically, without mutating the run or overdrawing money', () => {
    for (const { event, c } of allChoices) {
      for (let money = 0; money <= 10; money++) {
        const run = makeRun({ money, lures: [spoon] });
        if (!c.canAfford(run)) continue;
        const before = structuredClone(run);
        for (let seed = 0; seed < 20; seed++) {
          const outcome = c.resolve(run, createRng(seed));
          expect(c.resolve(run, createRng(seed))).toEqual(outcome);
          expect(outcome.summary).toBeTruthy();
          expect(outcome.summary).not.toMatch(EMOJI);
          expect(money + (outcome.moneyDelta ?? 0), `${event.id}/${c.id}`).toBeGreaterThanOrEqual(0);
        }
        expect(run).toEqual(before);
      }
    }
  });

  it.each<[HarborEventId, string, number, Partial<EventChoiceOutcome>]>([
    ['shady_smuggler', 'buy', 0, { moneyDelta: -9, grantPolychromeLure: true }],
    ['shady_smuggler', 'steal', 0.59, { grantRandomBait: true }],
    ['shady_smuggler', 'steal', 0.6, { moneyDelta: -4 }],
    ['driftwood_bottle', 'map', 0, { upgradeRandomFamilies: 2 }],
    ['driftwood_bottle', 'coins', 0, { moneyDelta: 6 }],
    ['old_mans_wager', 'bet', 0.49, { moneyDelta: 9 }],
    ['old_mans_wager', 'bet', 0.5, { moneyDelta: -6 }],
    ['wishing_well', 'toss', 0.19, { moneyDelta: -3, grantNextCastPoly: true }],
    ['wishing_well', 'toss', 0.2, { moneyDelta: -3, pearlDelta: 3 }],
    ['wishing_well', 'toss', 0.6, { moneyDelta: -3, chumDelta: 3 }],
    ['sunken_crate', 'pry', 0.49, { moneyDelta: -3, grantRandomLure: true }],
    ['sunken_crate', 'pry', 0.5, { moneyDelta: 1, grantRandomBait: true }],
    ['sunken_crate', 'sell', 0, { moneyDelta: 4 }],
    ['bio_bloom', 'study', 0, { upgradeRandomFamilies: 2 }],
    ['bio_bloom', 'scoop', 0, { chumDelta: 3 }],
    ['harbor_inspector', 'sell', 0, { sellLeftmostLureDouble: true }],
    ['harbor_inspector', 'fine', 0, { moneyDelta: -4, pearlDelta: 3 }],
    ['barnacle_shrine', 'prism', 0, { moneyDelta: -5, grantNextCastPoly: true }],
    ['barnacle_shrine', 'capsule', 0, { moneyDelta: -5, freeGachaPulls: 1 }],
    ['tide_cartographer', 'survey', 0, { moneyDelta: -5, upgradeRandomFamilies: 2 }],
    ['tide_cartographer', 'discount', 0, { moneyDelta: -2, upgradeRandomFamilies: 1 }],
    ['golden_pelican', 'grab', 0, { moneyDelta: 8 }],
    ['golden_pelican', 'feed', 0, { pearlDelta: 3 }],
    ['deep_peddler', 'trade', 0, { moneyDelta: -7, pearlDelta: 2, grantRandomBait: true }],
    ['deep_peddler', 'sample', 0, { chumDelta: 2 }],
    ['ghost_wreck', 'dive', 0.59, { moneyDelta: -5, grantPolychromeLure: true }],
    ['ghost_wreck', 'dive', 0.6, { moneyDelta: -5 }],
    ['ghost_wreck', 'salvage', 0, { moneyDelta: 4 }],
  ])('%s/%s at roll %d', (eventId, choiceId, roll, expected) => {
    const outcome = choice(eventId, choiceId).resolve(makeRun({ lures: [spoon] }), () => roll);
    expect(outcome).toEqual({ ...expected, summary: outcome.summary });
  });

  it('gives nothing for walking away', () => {
    for (const { c } of allChoices.filter(({ c }) => c.id === 'leave')) {
      expect(Object.keys(c.resolve(makeRun(), () => 0))).toEqual(['summary']);
    }
  });

  it('avoids repeats until all 12 are seen, in every cycle', () => {
    for (const tide of [1, 5]) {
      for (let seed = 0; seed < 50; seed++) {
        const rng = createRng(seed);
        const seen: HarborEventId[] = [];
        for (let i = 0; i < 36; i++) seen.push(pickHarborEvent(tide, seen, rng).id);
        for (const start of [0, 12, 24]) expect(new Set(seen.slice(start, start + 12)).size).toBe(12);
        for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
      }
    }
  });

  it('is deterministic, works without an rng and does not change seenIds', () => {
    const seen: HarborEventId[] = ['bio_bloom'];
    expect(pickHarborEvent(3, seen, createRng(9))).toBe(pickHarborEvent(3, seen, createRng(9)));
    expect(pickHarborEvent(3, seen).id).not.toBe('bio_bloom');
    expect(seen).toEqual(['bio_bloom']);
  });

  it('holds back Polychrome Lure sellers on Tide 1', () => {
    const picks = (tide: number) =>
      new Set(Array.from({ length: 100 }, (_, i) => pickHarborEvent(tide, [], () => i / 100).id));
    expect(picks(1).size).toBe(10);
    expect(picks(1).has('shady_smuggler')).toBe(false);
    expect(picks(1).has('ghost_wreck')).toBe(false);
    expect(picks(2).size).toBe(12);
  });
});

describe('achievements', () => {
  type Ctx = Parameters<typeof evaluateAchievements>[1];
  const none: Ctx = {
    totalCatches: 0, caughtSpeciesIds: [], biggestWeightKg: 0, bestSingleCatchScore: 0, totalMoneyEarned: 0,
    defeatedBossCount: 0, aquariumFilledCount: 0, pulledMythicGacha: false, highestTide: 1, wonRun: false,
    triggeredRainbowOrFullCooler: false, caughtPolychrome: false,
  };
  const everything: Ctx = {
    totalCatches: 50, caughtSpeciesIds: ['choogfish'], biggestWeightKg: 200, bestSingleCatchScore: 50_000,
    totalMoneyEarned: 150, defeatedBossCount: 8, aquariumFilledCount: 6, pulledMythicGacha: true, highestTide: 10,
    wonRun: true, triggeredRainbowOrFullCooler: true, caughtPolychrome: true,
  };
  // [id, just short of the goal, exactly at the goal]
  const cases: [AchievementId, Partial<Ctx>, Partial<Ctx>][] = [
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
  const unlocks = (patch: Partial<Ctx>) =>
    evaluateAchievements(createDefaultAchievements(), { ...none, ...patch }).nextState.unlockedIds;

  afterEach(() => vi.unstubAllGlobals());

  it('defines all 18 with valid rewards and sprites', () => {
    expect(ACHIEVEMENT_LIST.map((a) => a.id)).toEqual(cases.map(([id]) => id));
    expect(ACHIEVEMENT_LIST).toHaveLength(18);
    for (const a of ACHIEVEMENT_LIST) {
      expect(ACHIEVEMENT_BY_ID[a.id]).toBe(a);
      expect(Number.isInteger(a.rewardPearls) && a.rewardPearls >= 1 && a.rewardPearls <= 6).toBe(true);
      expect(isKnownSprite(a.spriteId), a.spriteId).toBe(true);
      expect(`${a.name} ${a.desc}`).not.toMatch(EMOJI);
    }
  });

  it.each(cases)('%s unlocks exactly at its goal', (id, short, met) => {
    expect(unlocks(short)).not.toContain(id);
    expect(unlocks(met)).toContain(id);
  });

  it('unlocks nothing on a fresh profile', () => {
    const state = createDefaultAchievements();
    expect(evaluateAchievements(state, none)).toEqual({ nextState: state, newlyUnlocked: [], bonusPearls: 0 });
  });

  it('sums Pearls once and never unlocks twice', () => {
    const start = createDefaultAchievements();
    const first = evaluateAchievements(start, { ...none, totalCatches: 10 });
    expect(first.newlyUnlocked.map((a) => a.id)).toEqual(['first_catch', 'ten_catches']);
    expect(first.bonusPearls).toBe(3);
    expect(start).toEqual({ unlockedIds: [], unlockedAt: {} });

    const rest = evaluateAchievements(first.nextState, everything);
    expect(rest.newlyUnlocked).toHaveLength(16);
    expect(first.bonusPearls + rest.bonusPearls).toBe(ACHIEVEMENT_LIST.reduce((n, a) => n + a.rewardPearls, 0));
    expect(new Set(rest.nextState.unlockedIds).size).toBe(18);
    expect(Object.keys(rest.nextState.unlockedAt)).toHaveLength(18);

    const again = evaluateAchievements(rest.nextState, everything);
    expect(again).toEqual({ nextState: rest.nextState, newlyUnlocked: [], bonusPearls: 0 });
  });

  it('saves, reloads and cleans up stored data', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    });
    expect(loadAchievements()).toEqual(createDefaultAchievements());

    const { nextState } = evaluateAchievements(createDefaultAchievements(), everything);
    saveAchievements(nextState);
    expect([...data.keys()]).toEqual(['baitro_achievements_v1']);
    expect(loadAchievements()).toEqual(nextState);
    expect(evaluateAchievements(loadAchievements(), everything).bonusPearls).toBe(0);

    data.set('baitro_achievements_v1', JSON.stringify({
      unlockedIds: ['tide_4', 'tide_4', 'fake', 7], unlockedAt: { tide_4: 'soon', fake: 1 },
    }));
    expect(loadAchievements()).toEqual({ unlockedIds: ['tide_4'], unlockedAt: {} });

    for (const bad of ['{oops', 'null', '5', '[]', '{"unlockedIds":"tide_4","unlockedAt":null}']) {
      data.set('baitro_achievements_v1', bad);
      expect(loadAchievements()).toEqual(createDefaultAchievements());
    }
  });

  it('survives missing storage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadAchievements()).toEqual(createDefaultAchievements());
    expect(() => saveAchievements(createDefaultAchievements())).not.toThrow();
  });
});
