import { describe, expect, it } from 'vitest';
import { FISH_LIST, type FishFamily, type FishId, type Rarity } from '../fish';
import { Rng } from '../rng';
import type { PondFish } from '../swimming';
import {
  BITE_HABITS, createTempt, pondAfterTempt, stepTempt, temptFatigue, yankBait,
  type BaitInput, type TemptFish, type TemptState,
} from '../tempt';

const families = Object.keys(BITE_HABITS) as FishFamily[];
const fishOf = (family: FishFamily, rarity?: Rarity): FishId =>
  FISH_LIST.find((f) => f.family === family && (!rarity || f.rarity === rarity))!.id;
const fish = (family: FishFamily, rarity?: Rarity): PondFish =>
  ({ id: 1, fishId: fishOf(family, rarity), weightKg: 1, x: 0.4, y: 0.5, dir: 1, size: 1, phase: 0, ageSec: 0, leavesAtSec: 99 });
const tempt = (pond: PondFish[], beside: { id: number; onSnout: boolean } | null = null): TemptState =>
  createTempt(0.5, 0.5, pond, beside, () => 0);
function play(
  state: TemptState, maxMs: number, input: (s: TemptState) => BaitInput = () => ({}), act = (s: TemptState) => s,
) {
  const rng = new Rng(4);
  let biter: TemptFish | null = null;
  for (let ms = 0; ms < maxMs && !biter; ms += 16) {
    ({ state, biter } = stepTempt(act(state), 16, input(state), rng.next));
  }
  return { state, biter };
}
const jiggle = (s: TemptState) => ({ aim: { x: 0.5 + 0.12 * Math.sin(s.elapsedMs / 150), y: 0.5 } });

describe('tempting', () => {
  it.each(families)('always earns a patient player a bite from %s fish', (family) => {
    expect(play(tempt([fish(family)]), 20000).biter).not.toBeNull();
  });

  it('rewards each family for the movement it likes', () => {
    const biteMs = (family: FishFamily, input?: typeof jiggle) => play(tempt([fish(family)]), 20000, input).state.elapsedMs;
    expect(biteMs('pelagic', jiggle)).toBeLessThan(biteMs('pelagic'));
    expect(biteMs('deepwater')).toBeLessThan(biteMs('deepwater', jiggle));
  });

  it('takes longer to win over a rarer fish, and less if the bait lands on its snout', () => {
    const biteMs = (rarity: Rarity, onSnout = false) =>
      play(tempt([fish('shoreline', rarity)], { id: 1, onSnout }), 20000).state.elapsedMs;
    expect(biteMs('epic')).toBeGreaterThan(biteMs('common'));
    expect(biteMs('epic', true)).toBeLessThan(biteMs('epic'));
  });

  it('brings in the fish the bait landed beside while the rest hold back', () => {
    const rest = [0.45, 0.55].map((x, i) => ({ ...fish('shoreline'), id: 2 + i, x }));
    const start = tempt([...rest, { ...fish('shoreline', 'epic'), x: 0.42 }], { id: 1, onSnout: false });
    const { biter } = play(start, 30000, undefined, (s) => {
      expect(s.fish.filter((f) => f.mode !== 'swim').map((f) => f.id)).toEqual([1]);
      return s;
    });
    expect(biter?.id).toBe(1);
  });

  it('never leaves a cast alone, however far off the only fish is', () => {
    expect(play(tempt([{ ...fish('shoreline'), x: 0.05, y: 0.85, dir: -1 }]), 30000).biter?.id).toBe(1);
  });

  it('tires a fish that nibbles first', () => {
    const { state, biter } = play(tempt([fish('reef')]), 20000);
    expect(biter).not.toBeNull();
    expect(state.nibbled).toBeGreaterThan(0);
    expect(temptFatigue(state)).toBeGreaterThan(0);
  });

  it('scares off a fish that is lining up when you strike too soon, so mashing never earns a bite', () => {
    const { state, biter } = play(tempt([fish('shoreline')]), 15000, undefined, yankBait);
    expect(biter).toBeNull();
    expect(state.noticed).toBeGreaterThan(1);
  });

  it('brings line in but never throws it farther out', () => {
    const out = play(tempt([]), 1500, () => ({ aim: { x: 0.95, y: 0.3 } })).state;
    expect(out.y).toBe(0.5);
    expect(out.x).toBeCloseTo(0.78, 1);
    expect(play(tempt([]), 1500, () => ({ steerY: 1 })).state.y).toBeGreaterThan(0.7);
  });

  it('leaves plain pond fish behind and never changes its input', () => {
    const start = tempt([fish('reef')]);
    const copy = structuredClone(start);
    const { state } = play(start, 800);
    expect(start).toEqual(copy);
    expect(Object.keys(pondAfterTempt(state)[0]).sort()).toEqual(Object.keys(fish('reef')).sort());
  });
});
