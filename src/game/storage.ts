import { FISH_BY_ID } from '../data/fish';
import { LURE_BY_ID } from '../data/lures';
import { BAIT_BY_ID, BOSS_RULE_BY_ID, ROD_BY_ID } from '../data/catalog';
import { HAT_BY_ID, RELIC_ROD_BY_ID } from '../expansion/bossUnlocks';
import { LOCATION_BY_ID } from '../expansion/locations';
import type { HatId, LocationId, MarketFishOffer, PendingBossReward, RelicRodId } from '../expansion/types';
import { CHARM_BY_ID, CHARM_MAX_RANK } from './gacha';
import type { HarborEventId } from '../systems/types';
import type { CharmId, FishSpeciesId, MetaProfile, RunState } from '../types/game';

const META_KEY = 'baitro_meta_v1';
const RUN_KEY = 'baitro_run_v1';
const SESSION_KEY = 'baitro_session_v1';
const AQUARIUM_SIZE = 6;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Storage can be missing (node), blocked (privacy modes) or full. None of those may crash the game. */
function withStorage<T>(fallback: T, action: (storage: Storage) => T): T {
  try {
    return typeof window === 'undefined' || !window.localStorage ? fallback : action(window.localStorage);
  } catch {
    return fallback;
  }
}

export function createDefaultMeta(): MetaProfile {
  return {
    collection: {},
    aquariumSlots: Array<FishSpeciesId | null>(AQUARIUM_SIZE).fill(null),
    pearls: 0,
    goldenTickets: 0,
    charms: {},
    epicPity: 0,
    goldPity: 0,
    totalCatches: 0,
    bestRunTide: 0,
    bestSingleCatchScore: 0,
    runsPlayed: 0,
    runsWon: 0,
  };
}

export function loadMeta(): MetaProfile {
  return withStorage(createDefaultMeta(), (storage) => {
    const defaults = createDefaultMeta();
    const saved: unknown = JSON.parse(storage.getItem(META_KEY) ?? 'null');
    if (!isRecord(saved)) return defaults;

    const num = (key: keyof MetaProfile): number => {
      const value = saved[key];
      return typeof value === 'number' && Number.isFinite(value) ? value : 0;
    };
    const slots: unknown[] = Array.isArray(saved.aquariumSlots) ? saved.aquariumSlots : [];
    const collection = isRecord(saved.collection)
      ? Object.fromEntries(Object.entries(saved.collection).filter(([id, e]) => id in FISH_BY_ID && isRecord(e)))
      : {};
    const charms: Partial<Record<CharmId, number>> = {};
    if (isRecord(saved.charms)) {
      for (const [id, val] of Object.entries(saved.charms)) {
        if (id in CHARM_BY_ID && typeof val === 'number' && Number.isFinite(val)) {
          const rank = Math.min(CHARM_MAX_RANK, Math.max(0, Math.floor(val)));
          if (rank > 0) charms[id as CharmId] = rank;
        }
      }
    }
    const meta: MetaProfile = {
      collection: collection as MetaProfile['collection'],
      aquariumSlots: defaults.aquariumSlots.map((_, i) => {
        const id = slots[i];
        return typeof id === 'string' && id in collection ? (id as FishSpeciesId) : null;
      }),
      pearls: Math.max(0, Math.floor(num('pearls'))),
      goldenTickets: Math.max(0, Math.floor(num('goldenTickets'))),
      charms,
      epicPity: num('epicPity'),
      goldPity: num('goldPity'),
      totalCatches: num('totalCatches'),
      bestRunTide: num('bestRunTide'),
      bestSingleCatchScore: num('bestSingleCatchScore'),
      runsPlayed: num('runsPlayed'),
      runsWon: num('runsWon'),
    };
    if (typeof saved.claimedDailyDate === 'string') {
      meta.claimedDailyDate = saved.claimedDailyDate;
    }
    return meta;
  });
}

export function saveMeta(meta: MetaProfile): void {
  withStorage(undefined, (storage) => storage.setItem(META_KEY, JSON.stringify(meta)));
}

function isRunState(v: unknown): v is RunState {
  return (
    isRecord(v) &&
    typeof v.phase === 'string' &&
    typeof v.rodId === 'string' && v.rodId in ROD_BY_ID &&
    typeof v.tide === 'number' &&
    typeof v.money === 'number' &&
    typeof v.pearls === 'number' &&
    Array.isArray(v.blinds) && v.blinds.length === 3 &&
    Array.isArray(v.lures) && v.lures.every((l) => isRecord(l) && String(l.id) in LURE_BY_ID) &&
    Array.isArray(v.baits) && v.baits.every((b) => String(b) in BAIT_BY_ID) &&
    Array.isArray(v.livewell) &&
    Array.isArray(v.pondFish) &&
    (v.caughtPondSpecies === undefined ||
      (Array.isArray(v.caughtPondSpecies) &&
        v.caughtPondSpecies.every((id) => typeof id === 'string' && Object.hasOwn(FISH_BY_ID, id)))) &&
    Array.isArray(v.pendingTags) &&
    isRecord(v.familyLevels) &&
    isRecord(v.activeBuffs)
  );
}

/** Returns the saved run, or null when there is none or it cannot be trusted. */
export function loadRun(): RunState | null {
  return withStorage<RunState | null>(null, (storage) => {
    const saved: unknown = JSON.parse(storage.getItem(RUN_KEY) ?? 'null');
    return isRunState(saved) ? saved : null;
  });
}

export function saveRun(run: RunState): void {
  withStorage(undefined, (storage) => storage.setItem(RUN_KEY, JSON.stringify(run)));
}

export function clearSavedRun(): void {
  withStorage(undefined, (storage) => storage.removeItem(RUN_KEY));
}

/** Everything needed to resume a run exactly, including the state kept outside `RunState`. */
export interface SavedSessionEnvelope {
  run: RunState;
  seed: number;
  /** Rng calls made so far, so a seeded run resumes at the same point. */
  rngCalls: number;
  dailyTargetMult: number;
  locationId: LocationId;
  dailyLocations: [LocationId, LocationId, LocationId];
  locationPickedForTide: number;
  equippedHatId: HatId | null;
  activeRelicRodId: RelicRodId | null;
  waterMatchedBait: boolean;
  bonusChumNextBlind: number;
  seenEventIds: HarborEventId[];
  marketOffers: MarketFishOffer[];
  gearOffer:
    | { kind: 'hat'; id: HatId; price: number }
    | { kind: 'relic_rod'; id: RelicRodId; price: number }
    | null;
  gearOfferSold: boolean;
  pendingBossReward: PendingBossReward | null;
  runBestWeights: Partial<Record<FishSpeciesId, number>>;
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isKnown = (v: unknown, known: object): boolean => typeof v === 'string' && Object.hasOwn(known, v);

const isGearOffer = (v: unknown): boolean =>
  isRecord(v) &&
  isNumber(v.price) &&
  ((v.kind === 'hat' && isKnown(v.id, HAT_BY_ID)) ||
    (v.kind === 'relic_rod' && isKnown(v.id, RELIC_ROD_BY_ID)));

const isBossReward = (v: unknown): boolean =>
  isRecord(v) &&
  isKnown(v.bossRuleId, BOSS_RULE_BY_ID) &&
  isKnown(v.hatId, HAT_BY_ID) &&
  (v.relicRodId === undefined || isKnown(v.relicRodId, RELIC_ROD_BY_ID));

function isSession(v: unknown): v is SavedSessionEnvelope {
  return (
    isRecord(v) &&
    isRunState(v.run) &&
    [v.seed, v.rngCalls, v.dailyTargetMult, v.locationPickedForTide, v.bonusChumNextBlind].every(isNumber) &&
    isKnown(v.locationId, LOCATION_BY_ID) &&
    Array.isArray(v.dailyLocations) && v.dailyLocations.length === 3 &&
    v.dailyLocations.every((id) => isKnown(id, LOCATION_BY_ID)) &&
    (v.equippedHatId === null || isKnown(v.equippedHatId, HAT_BY_ID)) &&
    (v.activeRelicRodId === null || isKnown(v.activeRelicRodId, RELIC_ROD_BY_ID)) &&
    typeof v.waterMatchedBait === 'boolean' &&
    typeof v.gearOfferSold === 'boolean' &&
    Array.isArray(v.seenEventIds) && v.seenEventIds.every((id) => typeof id === 'string') &&
    Array.isArray(v.marketOffers) &&
    v.marketOffers.every((o) => isRecord(o) && isKnown(o.speciesId, FISH_BY_ID) && isNumber(o.sellPrice)) &&
    (v.gearOffer === null || isGearOffer(v.gearOffer)) &&
    (v.pendingBossReward === null || isBossReward(v.pendingBossReward)) &&
    isRecord(v.runBestWeights) && Object.values(v.runBestWeights).every(isNumber)
  );
}

/** Returns the saved session, or null when there is none or it cannot be trusted. */
export function loadSession(): SavedSessionEnvelope | null {
  return withStorage<SavedSessionEnvelope | null>(null, (storage) => {
    const saved: unknown = JSON.parse(storage.getItem(SESSION_KEY) ?? 'null');
    return isSession(saved) ? saved : null;
  });
}

export function saveSession(session: SavedSessionEnvelope): void {
  withStorage(undefined, (storage) => storage.setItem(SESSION_KEY, JSON.stringify(session)));
}

export function clearSession(): void {
  withStorage(undefined, (storage) => storage.removeItem(SESSION_KEY));
}

export function resetAllData(): void {
  clearSavedRun();
  clearSession();
  withStorage(undefined, (storage) => storage.removeItem(META_KEY));
}
