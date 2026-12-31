import { describe, expect, it } from 'vitest';
import { createRng } from '../../test/helpers';
import type { FishFamily } from '../../types/game';
import {
  LOCATION_BY_ID,
  LOCATION_LIST,
  WATER_TYPE_LABELS,
  getBaitLocationMultiplier,
  getLocationSpawnWeightMultiplier,
  isBaitMatchedToLocation,
  pickDailyLocationOffers,
} from '../locations';

const ALL_FAMILIES: FishFamily[] = ['shoreline', 'reef', 'crustacean', 'deepwater', 'bog', 'leviathan'];

describe('locations', () => {
  it('defines 6 well-formed locations with water types, matched baits, and positive modifiers', () => {
    expect(LOCATION_LIST).toHaveLength(6);
    expect(new Set(LOCATION_LIST.map((l) => l.id)).size).toBe(6);

    for (const loc of LOCATION_LIST) {
      expect(LOCATION_BY_ID[loc.id]).toBe(loc);
      expect(WATER_TYPE_LABELS[loc.waterType]).toBeTruthy();
      expect(loc.favoredFamilies.length).toBeGreaterThan(0);
      expect(loc.matchedBaits.length).toBeGreaterThan(0);
      expect(loc.marketPriceMult).toBeGreaterThan(1);
      expect(loc.difficultyMod).toBeGreaterThan(0);
    }
  });

  it('offers 3 distinct waters per tide with Tide 1 starter guarantees and Tide 3+ abyssal water', () => {
    const seenAtTide4 = new Set<string>();

    for (let tide = 1; tide <= 6; tide++) {
      for (let seed = 0; seed < 50; seed++) {
        const offers = pickDailyLocationOffers(tide, createRng(seed));
        const waterTypes = offers.map((id) => LOCATION_BY_ID[id].waterType);

        expect(offers).toHaveLength(3);
        expect(new Set(offers).size).toBe(3);

        if (tide === 1) {
          expect(offers).toContain('freshwater_creek');
          expect(waterTypes).toContain('saltwater');
          expect(waterTypes).not.toContain('abyssal');
        }
        if (tide >= 3) {
          expect(waterTypes).toContain('abyssal');
        }
        if (tide === 4) {
          offers.forEach((id) => seenAtTide4.add(id));
        }
      }
    }

    expect(seenAtTide4.size).toBe(6);
    expect(new Set(pickDailyLocationOffers(3, () => 0)).size).toBe(3);
    expect(new Set(pickDailyLocationOffers(3, () => 1)).size).toBe(3);
  });

  it('gives matched baits ×1.5 and biases spawns ×2.1 for favored families (×0.8 otherwise)', () => {
    for (const loc of LOCATION_LIST) {
      for (const bait of loc.matchedBaits) {
        expect(isBaitMatchedToLocation(bait, loc.id)).toBe(true);
        expect(getBaitLocationMultiplier(bait, loc.id)).toBe(1.5);
      }
      for (const family of ALL_FAMILIES) {
        expect(getLocationSpawnWeightMultiplier(family, loc.id)).toBe(
          loc.favoredFamilies.includes(family) ? 2.1 : 0.8,
        );
      }
    }

    expect(isBaitMatchedToLocation('bloodworm', 'storm_shoals')).toBe(false);
    expect(getBaitLocationMultiplier('bloodworm', 'storm_shoals')).toBe(1);
  });
});
