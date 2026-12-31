// Frozen engine + persistence entrypoint types shared between engine (Wave 2D) and UI (Wave 2F).

import type { AquariumAuraSummary, CastTier, GachaPullResult, MetaCharmBonuses, RodId } from '../../types/game';
import type { V2Command, V2Event, V2GameState, V2MetaProfile, V2RunState } from '../types/state';

export interface V2TransitionResult {
  ok: boolean;
  state: V2GameState;
  events: V2Event[];
  reason?: string;
}

export interface V2EngineAPI {
  createGame(initialProfile?: V2MetaProfile): V2GameState;
  dispatch(state: V2GameState, command: V2Command): V2TransitionResult;
  legalActions(state: V2GameState): V2Command['type'][];
  validateState(state: V2GameState): string[];
}

export function getV2CastTierCost(tier: CastTier, rodId: RodId): { money: number; lineWear: number } {
  if (tier === 1) return { money: 0, lineWear: 0 };
  if (tier === 2) return { money: rodId === 'high_roller' ? 0 : 3, lineWear: 2 };
  return { money: rodId === 'high_roller' ? 3 : 6, lineWear: 5 };
}

export type ComputeAurasFn = (run: V2RunState, profile: V2MetaProfile) => AquariumAuraSummary;
export type ComputeCharmBonusesFn = (profile: V2MetaProfile) => MetaCharmBonuses;
export type PullGachaFn = (
  profile: V2MetaProfile,
  count: 1 | 3,
  rng?: () => number,
) => { results: GachaPullResult[]; nextProfile: V2MetaProfile } | null;
