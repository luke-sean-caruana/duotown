// Public v2 engine facade — implemented in full by Wave 2D.

import type { AquariumAuraSummary, GachaPullResult, MetaCharmBonuses } from '../../types/game';
import type { V2FishId } from '../types/ids';
import type { V2Command, V2GameState, V2MetaProfile, V2RunState } from '../types/state';
import type { V2TransitionResult } from './contracts';

export function createDefaultV2Profile(): V2MetaProfile {
  return {
    collection: {},
    aquariumSlots: Array(6).fill(null),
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
    v2Collection: {},
    v2AquariumSlots: Array<V2FishId | null>(6).fill(null),
    equippedCharms: [],
    unlockedEndings: [],
    highestHeatCleared: 0,
    seenMechanics: [],
    lastRunSummary: null,
    totalSimTimeSec: 0,
  };
}

export function createV2Game(initialProfile: V2MetaProfile = createDefaultV2Profile()): V2GameState {
  return {
    schemaVersion: 2,
    rulesVersion: '2.0.0',
    revision: 0,
    profile: initialProfile,
    session: null,
  };
}

export function dispatchV2(state: V2GameState, _command: V2Command): V2TransitionResult {
  return { ok: false, state, events: [], reason: 'Engine stub' };
}

export function legalV2Actions(_state: V2GameState): V2Command['type'][] {
  return [];
}

export function validateV2State(_state: V2GameState): string[] {
  return [];
}

export function computeV2ShipboardAuras(
  _run: V2RunState,
  _profile: V2MetaProfile,
): AquariumAuraSummary {
  return {
    scoreFlat: 0,
    multFlat: 0,
    multX: 1,
    familyScore: {},
    familyMult: {},
    rarityLuck: 0,
    sweetZoneBonus: 0,
    cashPerCatch: 0,
    pearlBonus: 0,
    weightBonus: 0,
    activeLabels: [],
  };
}

export function getV2InterestCap(_run: V2RunState, _profile: V2MetaProfile): number {
  return 4;
}

export function computeV2MetaCharmBonuses(_profile: V2MetaProfile): MetaCharmBonuses {
  return {
    startingMoney: 0,
    sweetZoneBonus: 0,
    rarityLuck: 0,
    editionChance: 0,
    interestCapBonus: 0,
    multX: 1,
  };
}

export function pullV2MetaGacha(
  _profile: V2MetaProfile,
  _count: 1 | 3,
  _rng?: () => number,
): { results: GachaPullResult[]; nextProfile: V2MetaProfile } | null {
  return null;
}

export { getV2CastTierCost } from './contracts';
export type { V2TransitionResult, V2EngineAPI } from './contracts';
