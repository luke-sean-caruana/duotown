import { FISH_BY_ID } from '../../data/fish';
import { ROD_BY_ID, BAIT_BY_ID } from '../../data/catalog';
import { LURE_BY_ID } from '../../data/lures';
import { HAT_BY_ID, RELIC_ROD_BY_ID } from '../../expansion/bossUnlocks';
import { CHARM_BY_ID } from '../../game/gacha';
import { ACHIEVEMENT_BY_ID } from '../../systems/achievements';
import type { CharmId, RunState, FishSpeciesId } from '../../types/game';
import { V2_BOSS_BY_ID } from '../bosses/bosses';
import { getV2TideDebtDue, V2_FAMILY_ORDER } from '../content/registry';
import { makeLocalRng } from '../core/rng';
import { createV2Game, dispatchV2, generateSeaChart, validateV2State } from '../engine';
import { lure } from '../engine/economy';
import { getTideBeat } from '../narrative/campaign';
import type { V2GameState, V2Phase } from '../types/state';

const prefix = 'baitro_save_v2_',
  head = prefix + 'head',
  commitKey = prefix + 'commit';

const NON_CONTINUABLE_PHASES = new Set<V2Phase['kind']>(['title', 'victory', 'gameover']);

export interface SaveV2Options {
  force?: boolean;
}

export interface LoadV2Result {
  state: V2GameState;
  degraded: boolean;
  reason: 'corrupt_v2_buffers' | 'storage_error' | null;
  canContinue: boolean;
}

interface CheckpointIdentity {
  revision: number;
  runId: string | null;
  runsPlayed: number;
  fingerprint: string;
  commitId: string | null;
}

const lastCommittedByStore = new WeakMap<Storage, CheckpointIdentity>();
const degradedByStore = new WeakMap<Storage, boolean>();
let commitSeq = 0;

export function hasContinuableV2Session(state: V2GameState): boolean {
  return Boolean(state.session && !NON_CONTINUABLE_PHASES.has(state.session.phase.kind));
}

function hasPersistedV2Keys(store: Storage): boolean {
  return (
    store.getItem(head) !== null ||
    store.getItem(prefix + 'a') !== null ||
    store.getItem(prefix + 'b') !== null
  );
}

function sessionFingerprint(state: V2GameState): string {
  return state.session
    ? `${state.session.run.runId}:${state.session.run.rodId}:${state.session.rng.seed}`
    : `none:${state.profile.runsPlayed}`;
}

function recordCheckpoint(store: Storage, state: V2GameState, commitId: string | null) {
  lastCommittedByStore.set(store, {
    revision: state.revision,
    runId: state.session?.run.runId ?? null,
    runsPlayed: state.profile.runsPlayed,
    fingerprint: sessionFingerprint(state),
    commitId,
  });
}
function storage() {
  return typeof window === 'undefined' ? globalThis.localStorage : window.localStorage;
}
function read(store: Storage, key: string): unknown {
  try {
    return JSON.parse(store.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}
function object(x: unknown): Record<string, unknown> {
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
}
function list(x: unknown): unknown[] {
  return Array.isArray(x) ? x : [];
}
function number(x: unknown, fallback = 0) {
  return typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : fallback;
}
function known<T extends object>(map: T, x: unknown): x is keyof T {
  return typeof x === 'string' && Object.hasOwn(map, x);
}
function migrate(store: Storage): V2GameState {
  const state = createV2Game(),
    p = state.profile;
  const meta = object(read(store, 'baitro_meta_v1')),
    expansion = object(read(store, 'baitro_expansion_meta_v1')),
    badges = object(read(store, 'baitro_achievements_v1'));
  const session = object(read(store, 'baitro_session_v1')),
    standalone = object(read(store, 'baitro_run_v1'));
  for (const key of [
    'pearls',
    'goldenTickets',
    'totalCatches',
    'bestRunTide',
    'bestSingleCatchScore',
    'runsPlayed',
    'runsWon',
    'epicPity',
    'goldPity',
  ] as const)
    p[key] = Math.floor(number(meta[key]));
  if (typeof meta.claimedDailyDate === 'string') p.claimedDailyDate = meta.claimedDailyDate;
  for (const [id, x] of Object.entries(object(meta.collection))) {
    if (!known(FISH_BY_ID, id) || !Object.keys(object(x)).length) continue;
    const e = object(x);
    p.collection[id] = {
      speciesId: id,
      caughtCount: Math.max(1, Math.floor(number(e.caughtCount))),
      starRank: Math.min(5, Math.max(1, Math.floor(number(e.starRank)))),
      bestWeightKg: number(e.bestWeightKg),
      bestScore: number(e.bestScore),
      firstCaughtAt: number(e.firstCaughtAt),
    };
  }
  p.v2Collection = { ...p.collection };
  const used = new Set<FishSpeciesId>();
  p.aquariumSlots = p.aquariumSlots.map((_, i) => {
    const id = list(meta.aquariumSlots)[i];
    if (!known(p.collection, id) || used.has(id)) return null;
    used.add(id);
    return id;
  });
  p.v2AquariumSlots = [...p.aquariumSlots];
  for (const [id, value] of Object.entries(object(meta.charms)))
    if (known(CHARM_BY_ID, id) && number(value) >= 1) p.charms[id] = Math.min(3, Math.floor(number(value)));
  p.equippedCharms = (Object.keys(p.charms) as CharmId[]).slice(0, 3);
  for (const [tag, ids, map] of [
    ['achievement', badges.unlockedIds, ACHIEVEMENT_BY_ID],
    ['boss', expansion.defeatedBosses, V2_BOSS_BY_ID],
    ['hat', expansion.unlockedHats, HAT_BY_ID],
    ['rod', expansion.unlockedRelicRods, RELIC_ROD_BY_ID],
  ] as const) {
    for (const id of new Set(list(ids)))
      if (typeof id === 'string' && Object.hasOwn(map, id)) p.seenMechanics.push(tag + ':' + id);
  }
  if (known(HAT_BY_ID, expansion.equippedStartHat)) p.seenMechanics.push('startHat:' + expansion.equippedStartHat);
  // A v1 blind has no equivalent path, physics transaction or RNG streams. Resume
  // at that tide's chart, never inside an incompatible combat or shop.
  const prev = [object(session.run), standalone].find(
    (x) =>
      known(ROD_BY_ID, x.rodId) &&
      Number.isSafeInteger(x.tide) &&
      number(x.tide) >= 1 &&
      number(x.tide) <= 100 &&
      Array.isArray(x.lures) &&
      Array.isArray(x.baits) &&
      typeof x.phase === 'string',
  );
  if (!prev) return state;
  const old = prev as unknown as RunState;
  if (['victory', 'gameover', 'title'].includes(old.phase)) return state;
  const seed = number(session.seed) >>> 0;
  const restored = dispatchV2(state, {
    type: 'run.start',
    rodId: old.rodId,
    seed,
    dailyTargetMult: number(session.dailyTargetMult, 1) || 1,
  }).state;
  if (!restored.session) return state;
  const r = restored.session.run;
  r.tide = old.tide;
  r.endless = old.endless === true;
  r.chart = generateSeaChart(r.tide, makeLocalRng(seed ^ r.tide));
  r.debt.currentTideDue = getV2TideDebtDue(r.tide);
  r.narrative.pendingBeat = getTideBeat(r.tide, 'open', r.narrative);
  for (const key of [
    'money',
    'pearls',
    'totalFishCaught',
    'bestCatchScore',
    'totalMoneyEarned',
    'snapCount',
  ] as const)
    r[key] = Math.floor(number(old[key]));
  r.lures = old.lures
    .filter((x) => x && known(LURE_BY_ID, x.id))
    .slice(0, r.lureSlots)
    .map((x, i) => {
      const l = lure(
        'legacy-' + i,
        x.id,
        ['standard', 'foil', 'holo', 'polychrome'].includes(x.edition) ? x.edition : 'standard',
      );
      l.scalingValue = Math.min(
        number(x.scalingValue, l.scalingValue),
        x.id === 'prism_feather' ? 2.75 : x.id === 'trophy_scale' ? 2.6 : 36,
      );
      return l;
    });
  r.baits = old.baits.filter((x) => known(BAIT_BY_ID, x)).slice(0, r.baitSlots);
  for (const f of V2_FAMILY_ORDER)
    r.familyLevels[f] = Math.max(1, Math.floor(number(object(old.familyLevels)[f])));
  if (known(HAT_BY_ID, session.equippedHatId)) r.equippedHatId = session.equippedHatId;
  if (known(RELIC_ROD_BY_ID, session.activeRelicRodId)) r.activeRelicRodId = session.activeRelicRodId;
  for (const [id, w] of Object.entries(object(session.runBestWeights)))
    if (known(FISH_BY_ID, id)) r.runBestWeights[id] = number(w);
  return { ...state, session: restored.session };
}
/** Brings a save from before live bait up to date. A cast still waiting on a bite is taken back. */
function upgrade(state: V2GameState | null): V2GameState | null {
  const s = state?.session;
  if (!s?.run) return state;
  s.run.hookBait ??= null;
  s.run.feedingSpot ??= null;
  const stage = s.phase?.kind === 'fishing' ? s.phase.stage : null;
  if (s.phase?.kind === 'fishing' && (stage?.kind === 'waiting' || stage?.kind === 'bite') && !stage.tempt) {
    s.run.money += number(stage.tx?.costMoney);
    s.run.line.durability = Math.min(
      s.run.line.maxDurability, s.run.line.durability + number(stage.tx?.costLineWear),
    );
    s.phase.stage = { kind: 'idle' };
  }
  return state;
}
function readSlot(store: Storage, slot: string) {
  try {
    return upgrade(read(store, prefix + slot) as V2GameState | null);
  } catch {
    return null;
  }
}
function current(store: Storage) {
  const first = store.getItem(head);
  const slots = ['a', 'b']
    .map((slot) => ({ slot, state: readSlot(store, slot) as V2GameState }))
    .filter((x) => x.state && !validateV2State(x.state).length);
  return slots.find((x) => x.slot === first) ?? slots.sort((a, b) => b.state.revision - a.state.revision)[0];
}
export function loadV2GameStateWithReport(): LoadV2Result {
  try {
    const store = storage();
    if (!store) {
      const fresh = createV2Game();
      return { state: fresh, degraded: false, reason: 'storage_error', canContinue: false };
    }
    const loaded = current(store);
    if (loaded) {
      degradedByStore.delete(store);
      recordCheckpoint(store, loaded.state, store.getItem(commitKey));
      return {
        state: loaded.state,
        degraded: false,
        reason: null,
        canContinue: hasContinuableV2Session(loaded.state),
      };
    }
    const hadV2Data = hasPersistedV2Keys(store);
    const fallback = migrate(store);
    if (hadV2Data) {
      degradedByStore.set(store, true);
      return {
        state: fallback,
        degraded: true,
        reason: 'corrupt_v2_buffers',
        canContinue: hasContinuableV2Session(fallback),
      };
    }
    degradedByStore.delete(store);
    return {
      state: fallback,
      degraded: false,
      reason: null,
      canContinue: hasContinuableV2Session(fallback),
    };
  } catch {
    return {
      state: createV2Game(),
      degraded: true,
      reason: 'storage_error',
      canContinue: false,
    };
  }
}
export function loadV2GameState(): V2GameState {
  return loadV2GameStateWithReport().state;
}
export function saveV2GameState(state: V2GameState, options?: SaveV2Options): boolean {
  try {
    if (validateV2State(state).length) return false;
    const store = storage();
    if (!store) return false;
    const prev = current(store),
      json = exportV2SaveJson(state),
      force = options?.force === true;
    // After a degraded load where both V2 buffers were corrupt, do not silently clobber
    // storage on passive revision-0 flushes before an explicit user action or forced reset.
    if (!force && degradedByStore.get(store) && state.revision === 0) {
      return false;
    }
    if (prev && !force) {
      if (prev.state.revision >= state.revision) return JSON.stringify(prev.state) === json;
      const prevRunId = prev.state.session?.run.runId ?? null;
      const nextRunId = state.session?.run.runId ?? null;
      const prevFp = sessionFingerprint(prev.state);
      const nextFp = sessionFingerprint(state);
      if (state.profile.runsPlayed < prev.state.profile.runsPlayed) return false;
      if (nextRunId !== null && prevRunId !== nextRunId && state.profile.runsPlayed <= prev.state.profile.runsPlayed)
        return false;
      if (prevRunId !== null && nextRunId === prevRunId && prevFp !== nextFp) return false;
      const last = lastCommittedByStore.get(store);
      const storeCommit = store.getItem(commitKey);
      if (last && storeCommit !== null && last.commitId !== null && storeCommit !== last.commitId) {
        return false;
      }
    }
    const slot = prev?.slot === 'a' ? 'b' : 'a';
    store.setItem(prefix + slot, json);
    if (store.getItem(prefix + slot) !== json) return false;
    store.setItem(head, slot);
    if (store.getItem(head) !== slot) return false;
    const nextCommitId = `${state.revision}:${sessionFingerprint(state)}:${++commitSeq}`;
    try {
      store.setItem(commitKey, nextCommitId);
    } catch {
      /* Commit token is best-effort once head slot is safely persisted. */
    }
    degradedByStore.delete(store);
    recordCheckpoint(store, state, store.getItem(commitKey));
    return true;
  } catch {
    return false;
  }
}
export function resetV2Save(): void {
  try {
    const store = storage();
    if (!store) return;
    // Write and commit the fresh checkpoint FIRST so a failed write never destroys the backup.
    const saved = saveV2GameState(createV2Game(), { force: true });
    if (!saved) return;
    const activeSlot = store.getItem(head);
    const backupSlot = activeSlot === 'a' ? 'b' : 'a';
    store.removeItem(prefix + backupSlot);
    degradedByStore.delete(store);
  } catch {
    /* Private mode can deny storage. */
  }
}
export function exportV2SaveJson(state: V2GameState): string {
  return JSON.stringify(state);
}
