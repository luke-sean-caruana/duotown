import { describe, expect, it } from 'vitest';
import { FISH_LIST, RARITIES, sellValue } from '../fish';
import { WATERS } from '../waters';

describe('fish', () => {
  it('can all be caught somewhere', () => {
    const families = new Set(WATERS.flatMap((water) => water.families));
    expect(FISH_LIST).toHaveLength(22);
    for (const fish of FISH_LIST) expect(families, fish.name).toContain(fish.family);
  });

  it('are worth more the heavier and rarer they are', () => {
    for (const fish of FISH_LIST) {
      const light = sellValue(fish, fish.minKg);
      const heavy = sellValue(fish, fish.maxKg);
      expect(Number.isInteger(light) && light > 0, fish.name).toBe(true);
      expect(heavy, fish.name).toBeGreaterThan(light);
    }
    const found = RARITIES.filter((rarity) => FISH_LIST.some((fish) => fish.rarity === rarity));
    const typical = found.map((rarity) => {
      const fish = FISH_LIST.find((f) => f.rarity === rarity)!;
      return sellValue(fish, (fish.minKg + fish.maxKg) / 2);
    });
    expect(typical).toEqual([...typical].sort((a, b) => a - b));
    expect(new Set(typical).size).toBe(found.length);
  });
});
