import { vi } from 'vitest';
import { FISH_BY_ID, RARITY_ORDER } from '../data/fish';
import {
  applyCatchToRun,
  createInitialRun,
  openShopAfterClear,
  startBlind,
} from '../game/engine';
import { computeAquariumAuras } from '../game/gacha';
import { evaluateCatchScore, type EvaluateCatchParams } from '../game/scoring';
import { createDefaultMeta } from '../game/storage';
import { createRng } from '../systems/seededRng';
import type {
  BossRuleId,
  CastFishResult,
  CatchPerformance,
  CaughtFish,
  Edition,
  FishSpeciesId,
  LureId,
  MetaProfile,
  OwnedLure,
  Rarity,
  RunState,
} from '../types/game';

export { createRng };

export const NO_SKILL: CatchPerformance = {
  perfectHook: false,
  sweetStreak: 0,
  spotBonus: false,
  castTier: 1,
};

export const ALL_BOSS_RULES: BossRuleId[] = [
  'snag',
  'murk',
  'undertow',
  'famine',
  'kraken_tax',
  'heavy_swell',
  'rust_hook',
  'leviathan',
];

export const rarityRank = (rarity: Rarity): number => RARITY_ORDER.indexOf(rarity);

export const minWeight = (speciesId: FishSpeciesId): number => FISH_BY_ID[speciesId].baseWeightMinKg;

let fixtureUid = 0;

export function makeLure(
  id: LureId,
  scalingValue = id === 'bait_hoarder' ? 0 : 1,
  edition: Edition = 'standard',
): OwnedLure {
  fixtureUid += 1;
  return { instanceId: `${id}_${fixtureUid}`, id, edition, scalingValue };
}

export function makeCaughtFish(
  speciesId: FishSpeciesId = 'bass',
  overrides: Partial<CaughtFish> = {},
): CaughtFish {
  fixtureUid += 1;
  const { name, family, rarity } = FISH_BY_ID[speciesId];
  return {
    uid: `fish_${fixtureUid}`,
    speciesId,
    name,
    family,
    rarity,
    edition: 'standard',
    weightKg: 1,
    percentile: 50,
    starRank: 1,
    isNewSpecies: false,
    isNewWeightRecord: false,
    isNewScoreRecord: false,
    scoreValue: 1,
    moneyEarned: 0,
    pearlsEarned: 0,
    caughtAtTide: 1,
    ...overrides,
  };
}

export function makeCastFish(
  speciesId: FishSpeciesId = 'bass',
  overrides: Partial<CastFishResult> = {},
): CastFishResult {
  return {
    species: FISH_BY_ID[speciesId],
    weightKg: minWeight(speciesId),
    edition: 'standard',
    percentile: 50,
    ...overrides,
  };
}

export function makeRun(overrides: Partial<RunState> = {}): RunState {
  return {
    ...createInitialRun('bamboo', createDefaultMeta(), createRng(1)),
    ...overrides,
  };
}

export function makeFishingRun(
  overrides: Partial<RunState> = {},
  bossRuleId?: BossRuleId,
): { run: RunState; meta: MetaProfile } {
  const meta = createDefaultMeta();
  const run = createInitialRun('bamboo', meta, createRng(1));
  if (bossRuleId) {
    run.activeBlindIndex = 2;
    run.blinds[2] = { ...run.blinds[2], bossRuleId };
  }
  return {
    run: { ...startBlind(run, run.activeBlindIndex, meta, createRng(2)), ...overrides },
    meta,
  };
}

export function makeShopRun(
  overrides: Partial<RunState> = {},
): { run: RunState; meta: MetaProfile } {
  const { run, meta } = makeFishingRun({ roundScore: 9999 });
  const cleared = applyCatchToRun(run, meta, makeCastFish('bass'), NO_SKILL, createRng(3));
  return {
    run: openShopAfterClear({ ...cleared.nextRun, ...overrides }, cleared.nextMeta, createRng(4)),
    meta: cleared.nextMeta,
  };
}

/** Scores a minimum-weight, no-skill catch so only base stats and explicit overrides apply. */
export function scoreCatch(
  speciesId: FishSpeciesId,
  lures: OwnedLure[] = [],
  overrides: Partial<EvaluateCatchParams> = {},
) {
  return evaluateCatchScore({
    species: FISH_BY_ID[speciesId],
    weightKg: minWeight(speciesId),
    edition: 'standard',
    starRank: 1,
    performance: NO_SKILL,
    livewell: [],
    lures,
    baits: [],
    familyLevels: { shoreline: 1, reef: 1, crustacean: 1, deepwater: 1, bog: 1, leviathan: 1 },
    aquariumAuras: computeAquariumAuras(createDefaultMeta()),
    aquariumCount: 0,
    bossRuleId: null,
    castsRemainingAfter: 3,
    chumRemaining: 0,
    isNewWeightRecord: false,
    echoActive: false,
    rng: () => 0.99,
    ...overrides,
  });
}

/** Stubs both global `localStorage` and `window.localStorage` with an in-memory Map. */
export function stubLocalStorage(): Map<string, string> {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('window', { localStorage });
  return store;
}

/** Simulates an environment without `localStorage` (e.g. SSR or restricted storage). */
export function stubNoLocalStorage(): void {
  vi.stubGlobal('localStorage', undefined);
  vi.stubGlobal('window', undefined);
}
