import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultExpansionMeta, unlockBossReward } from '../../expansion/bossUnlocks';
import { buildMarketOffers } from '../../expansion/fishMarket';
import { makeCaughtFish, makeShopRun, stubLocalStorage, stubNoLocalStorage } from '../../test/helpers';
import {
  clearSavedRun,
  clearSession,
  createDefaultMeta,
  loadMeta,
  loadRun,
  loadSession,
  resetAllData,
  saveMeta,
  saveRun,
  saveSession,
  type SavedSessionEnvelope,
} from '../storage';

describe('storage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('falls back safely when localStorage is unavailable', () => {
    stubNoLocalStorage();
    expect(loadMeta()).toEqual(createDefaultMeta());
    expect(loadRun()).toBeNull();
    expect(loadSession()).toBeNull();
    expect(() => {
      saveMeta(createDefaultMeta());
      resetAllData();
    }).not.toThrow();
  });

  it('round-trips meta and run saves and clears them independently', () => {
    stubLocalStorage();
    const { run, meta } = makeShopRun();

    saveMeta(meta);
    saveRun(run);
    expect(loadMeta()).toEqual(meta);
    expect(loadRun()).toEqual(run);

    clearSavedRun();
    expect(loadRun()).toBeNull();
    expect(loadMeta()).toEqual(meta);

    resetAllData();
    expect(loadMeta()).toEqual(createDefaultMeta());
  });

  it('round-trips a full session envelope and rejects malformed envelopes', () => {
    const store = stubLocalStorage();
    const { run } = makeShopRun();
    const session: SavedSessionEnvelope = {
      run,
      seed: 7,
      rngCalls: 42,
      dailyTargetMult: 1.2,
      locationId: 'coral_atoll',
      dailyLocations: ['coral_atoll', 'freshwater_creek', 'misty_bayou'],
      locationPickedForTide: 1,
      equippedHatId: 'rusty_cap',
      activeRelicRodId: null,
      waterMatchedBait: true,
      bonusChumNextBlind: 1,
      seenEventIds: ['wishing_well'],
      marketOffers: buildMarketOffers([makeCaughtFish('bass')], 'coral_atoll', null, null),
      gearOffer: { kind: 'relic_rod', id: 'bog_witch_reed', price: 12 },
      gearOfferSold: false,
      pendingBossReward: unlockBossReward(createDefaultExpansionMeta(), 'murk').reward,
      runBestWeights: { bass: 2.5 },
    };

    expect(loadSession()).toBeNull();
    saveSession(session);
    expect(loadSession()).toEqual(session);

    clearSession();
    expect(loadSession()).toBeNull();

    const invalidPatches = [
      { run: {} },
      { locationId: 'toString' },
      { equippedHatId: 'fake' },
      { dailyLocations: [] },
      { rngCalls: null },
      { gearOffer: { kind: 'hat', id: 'bog_witch_reed', price: 1 } },
      { runBestWeights: null },
    ];
    for (const patch of invalidPatches) {
      store.set('baitro_session_v1', JSON.stringify({ ...session, ...patch }));
      expect(loadSession()).toBeNull();
    }

    saveSession(session);
    resetAllData();
    expect(store.size).toBe(0);
  });

  it('recovers from corrupt saves and migrates legacy meta missing gacha fields', () => {
    const store = stubLocalStorage();
    store.set('baitro_meta_v1', '{not json');
    store.set('baitro_run_v1', '{"phase":"fishing"}');
    expect(loadMeta()).toEqual(createDefaultMeta());
    expect(loadRun()).toBeNull();

    store.set(
      'baitro_meta_v1',
      JSON.stringify({
        collection: {},
        aquariumSlots: [null, null, null, null, null, null],
        epicPity: 2,
        goldPity: 4,
        totalCatches: 10,
        bestRunTide: 3,
        bestSingleCatchScore: 500,
        runsPlayed: 1,
        runsWon: 0,
      }),
    );
    expect(loadMeta()).toMatchObject({
      pearls: 0,
      goldenTickets: 0,
      charms: {},
      epicPity: 2,
      goldPity: 4,
    });
  });
});
