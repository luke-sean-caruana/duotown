import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createV2Game, dispatchV2, validateV2State } from '../../engine';
import { loadV2GameState, saveV2GameState, resetV2Save, exportV2SaveJson } from '../saveManager';

const data = new Map<string, string>();
const storage = {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => data.set(k, v),
  removeItem: (k: string) => data.delete(k),
};
beforeEach(() => {
  data.clear();
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('save journal', () => {
  it('preserves all v1 keys, migrating a session to a chart checkpoint', () => {
    const old = {
      phase: 'fishing',
      tide: 4,
      rodId: 'bamboo',
      money: 21,
      pearls: 5,
      lures: [{ id: 'prism_feather', edition: 'foil', scalingValue: 7 }],
      baits: ['bloodworm'],
      familyLevels: { shoreline: 3 },
    };
    const entries = {
      baitro_meta_v1: {
        pearls: 17,
        collection: { bass: { caughtCount: 2, starRank: 1 }, fake: {} },
        aquariumSlots: ['bass', 'fake'],
        charms: { brass_swivel: 8 },
      },
      baitro_expansion_meta_v1: { unlockedHats: ['rusty_cap'], defeatedBosses: ['snag'] },
      baitro_achievements_v1: { unlockedIds: ['first_catch', 'fake'] },
      baitro_session_v1: { run: old, seed: 143 },
      baitro_run_v1: { ...old, tide: 2 },
    };
    for (const [key, x] of Object.entries(entries)) data.set(key, JSON.stringify(x));
    const original = new Map(data),
      g = loadV2GameState();
    expect(data).toEqual(original);
    expect(g.profile.pearls).toBe(17);
    expect(g.profile.charms.brass_swivel).toBe(3);
    expect(g.profile.v2AquariumSlots).toEqual(['bass', null, null, null, null, null]);
    expect(g.profile.seenMechanics).toEqual(
      expect.arrayContaining(['hat:rusty_cap', 'boss:snag', 'achievement:first_catch']),
    );
    expect(g.session?.rng.seed).toBe(143);
    expect(g.session?.phase.kind).toBe('chart');
    expect(g.session?.run.tide).toBe(4);
    expect(g.session?.run.lures[0].scalingValue).toBe(2.75);
    expect(validateV2State(g)).toEqual([]);
    expect(saveV2GameState(g)).toBe(true);
    resetV2Save();
    expect(loadV2GameState()).toEqual(createV2Game());
    for (const [k, v] of original) expect(data.get(k)).toBe(v);
  });
  it('ignores malformed legacy data and tries standalone run after session corruption', () => {
    data.set('baitro_meta_v1', '{');
    data.set('baitro_session_v1', 'false');
    data.set(
      'baitro_run_v1',
      JSON.stringify({ phase: 'shop', rodId: 'deep_carbon', tide: 2, lures: [], baits: [] }),
    );
    expect(loadV2GameState().session?.run.tide).toBe(2);
  });
  it('rejects stale and conflicting writers, then recovers the previous complete buffer', () => {
    const first = createV2Game(),
      second = dispatchV2(first, { type: 'run.start', seed: 9, rodId: 'bamboo' }).state;
    expect(saveV2GameState(first)).toBe(true);
    expect(saveV2GameState(second)).toBe(true);
    expect(saveV2GameState(first)).toBe(false);
    expect(saveV2GameState({ ...first, revision: 1 })).toBe(false);
    expect(exportV2SaveJson(loadV2GameState())).toBe(exportV2SaveJson(second));
    data.set('baitro_save_v2_' + data.get('baitro_save_v2_head'), '{');
    expect(loadV2GameState()).toEqual(first);
  });
  it('keeps the committed head when a quota error interrupts a save', () => {
    const g = createV2Game();
    saveV2GameState(g);
    vi.spyOn(storage, 'setItem').mockImplementation((key, value) => {
      if (key.endsWith('_head')) throw Error('quota');
      return data.set(key, value);
    });
    expect(saveV2GameState({ ...g, revision: 1 })).toBe(false);
    expect(loadV2GameState()).toEqual(g);
  });
  it('survives missing storage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadV2GameState()).toEqual(createV2Game());
    expect(saveV2GameState(createV2Game())).toBe(false);
  });
});
