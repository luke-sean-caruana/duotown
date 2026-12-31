// Unified BAITRO v2 content registry: re-exports all lookup maps, lists, and helper getters.

import type {
  AmendmentId,
  CrewId,
  CurseId,
  RelicId,
  RodId,
  TackleModId,
  TackleModKind,
  V2BaitId,
  V2FishFamily,
  V2FishId,
  V2LocationId,
  V2LureId,
} from '../types/ids';
import type {
  AmendmentDef,
  CrewDef,
  CrewStation,
  CurseDef,
  OriginDef,
  RelicDef,
  TackleModDef,
  V2BaitDef,
  V2FishSpecies,
  V2LocationDef,
  V2LureDef,
} from '../types/state';

import {
  V2_FAMILY_COLORS,
  V2_FAMILY_LABELS,
  V2_FAMILY_ORDER,
  V2_FISH_BY_FAMILY,
  V2_FISH_BY_ID,
  V2_FISH_LIST,
  V2_TRAIT_LABELS,
} from './fish';
import { V2_LURE_BY_ID, V2_LURE_LIST } from './lures';
import { V2_BAIT_BY_ID, V2_BAIT_LIST } from './baits';
import {
  V2_TACKLE_MODS_BY_KIND,
  V2_TACKLE_MOD_BY_ID,
  V2_TACKLE_MOD_LIST,
} from './tackleMods';
import { V2_CREW_BY_ID, V2_CREW_BY_STATION, V2_CREW_LIST } from './crew';
import {
  V2_AMENDMENT_BY_ID,
  V2_AMENDMENT_LIST,
  V2_CURSE_BY_ID,
  V2_CURSE_LIST,
  V2_LOCATION_BY_ID,
  V2_LOCATION_LIST,
  V2_ORIGIN_BY_ID,
  V2_ORIGIN_LIST,
  V2_RELIC_BY_ID,
  V2_RELIC_LIST,
  V2_TIDE_CHART_BY_FAMILY,
  V2_TIDE_CHART_BY_ID,
  V2_TIDE_CHART_LIST,
  V2_TIDE_DEBT,
  V2_TIDE_TARGETS,
  V2_WATER_TYPE_LABELS,
  getV2TideDebtDue,
  getV2TideTargets,
  type V2TideChartDef,
  type V2TideTargetRow,
} from './relicsAndCurses';

export {
  V2_FAMILY_COLORS,
  V2_FAMILY_LABELS,
  V2_FAMILY_ORDER,
  V2_FISH_BY_FAMILY,
  V2_FISH_BY_ID,
  V2_FISH_LIST,
  V2_TRAIT_LABELS,
  V2_LURE_BY_ID,
  V2_LURE_LIST,
  V2_BAIT_BY_ID,
  V2_BAIT_LIST,
  V2_TACKLE_MODS_BY_KIND,
  V2_TACKLE_MOD_BY_ID,
  V2_TACKLE_MOD_LIST,
  V2_CREW_BY_ID,
  V2_CREW_BY_STATION,
  V2_CREW_LIST,
  V2_AMENDMENT_BY_ID,
  V2_AMENDMENT_LIST,
  V2_CURSE_BY_ID,
  V2_CURSE_LIST,
  V2_LOCATION_BY_ID,
  V2_LOCATION_LIST,
  V2_ORIGIN_BY_ID,
  V2_ORIGIN_LIST,
  V2_RELIC_BY_ID,
  V2_RELIC_LIST,
  V2_TIDE_CHART_BY_FAMILY,
  V2_TIDE_CHART_BY_ID,
  V2_TIDE_CHART_LIST,
  V2_TIDE_DEBT,
  V2_TIDE_TARGETS,
  V2_WATER_TYPE_LABELS,
  getV2TideDebtDue,
  getV2TideTargets,
  type V2TideChartDef,
  type V2TideTargetRow,
};

export const V2_EVOLVED_LURES: V2LureDef[] = V2_LURE_LIST.filter((l) => l.isEvolved);
export const V2_CURSED_LURES: V2LureDef[] = V2_LURE_LIST.filter((l) => l.isCursed);
export const V2_STANDARD_LURES: V2LureDef[] = V2_LURE_LIST.filter((l) => !l.isEvolved && !l.isCursed);

export const V2_CONTENT = {
  fish: V2_FISH_BY_ID,
  lures: V2_LURE_BY_ID,
  baits: V2_BAIT_BY_ID,
  tackleMods: V2_TACKLE_MOD_BY_ID,
  crew: V2_CREW_BY_ID,
  relics: V2_RELIC_BY_ID,
  curses: V2_CURSE_BY_ID,
  amendments: V2_AMENDMENT_BY_ID,
  tideCharts: V2_TIDE_CHART_BY_FAMILY,
  locations: V2_LOCATION_BY_ID,
  origins: V2_ORIGIN_BY_ID,
  tideTargets: V2_TIDE_TARGETS,
  tideDebt: V2_TIDE_DEBT,
} as const;

export function getFish(id: V2FishId): V2FishSpecies {
  return V2_FISH_BY_ID[id];
}

export function getFishByFamily(family: V2FishFamily): V2FishSpecies[] {
  return V2_FISH_BY_FAMILY[family];
}

export function getLure(id: V2LureId): V2LureDef {
  return V2_LURE_BY_ID[id];
}

export function getEvolvedLures(): V2LureDef[] {
  return V2_EVOLVED_LURES;
}

/** Order-independent lookup for a 2-lure Mythic merge recipe. */
export function findMergeRecipe(a: V2LureId, b: V2LureId): V2LureDef | null {
  if (a === b) return null;
  return (
    V2_EVOLVED_LURES.find((lure) => {
      if (!lure.mergeRecipe) return false;
      const [r0, r1] = lure.mergeRecipe;
      return (r0 === a && r1 === b) || (r0 === b && r1 === a);
    }) ?? null
  );
}

export function getBait(id: V2BaitId): V2BaitDef {
  return V2_BAIT_BY_ID[id];
}

export function getTackleMod(id: TackleModId): TackleModDef {
  return V2_TACKLE_MOD_BY_ID[id];
}

export function getTackleModsByKind(kind: TackleModKind): TackleModDef[] {
  return V2_TACKLE_MODS_BY_KIND[kind];
}

export function getCrew(id: CrewId): CrewDef {
  return V2_CREW_BY_ID[id];
}

export function getCrewByStation(station: CrewStation): CrewDef[] {
  return V2_CREW_BY_STATION[station];
}

export function getRelic(id: RelicId): RelicDef {
  return V2_RELIC_BY_ID[id];
}

export function getCurse(id: CurseId): CurseDef {
  return V2_CURSE_BY_ID[id];
}

export function getAmendment(id: AmendmentId): AmendmentDef {
  return V2_AMENDMENT_BY_ID[id];
}

export function getTideChart(family: V2FishFamily): V2TideChartDef {
  return V2_TIDE_CHART_BY_FAMILY[family];
}

export function getLocation(id: V2LocationId): V2LocationDef {
  return V2_LOCATION_BY_ID[id];
}

export function getOrigin(rodId: RodId): OriginDef {
  return V2_ORIGIN_BY_ID[rodId];
}
