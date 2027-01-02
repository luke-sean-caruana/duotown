import { describe, expect, it } from 'vitest';
import type { PondFishEntity } from '../../../types/game';
import { makeLocalRng } from '../../core/rng';
import type { V2FishFamily } from '../../types/ids';
import type { TemptState } from '../../types/state';
import { FAR_Y, landingY, launchCast, NEAR_Y, powerFor, pullPower, readLanding, stepCast, waterUnder } from '../casting';
import {
  baitAppeal, BITE_HABITS, createTempt, pondAfterTempt, stepTempt, temptFatigueBonus, yankBait,
  type TemptInput, type TemptOptions, type TemptOutcome,
} from '../tempt';

const throwIt = (power: number, thumbAfterSec = Infinity, dt = 1 / 60) => {
  let flight = launchCast(0.5, power);
  let t = 0;
  for (; !flight.landed && t < 5; t += dt) flight = stepCast(flight, dt, t >= thumbAfterSec);
  return flight;
};

describe('casting', () => {
  it('lands farther out the harder the rod is pulled back', () => {
    const [soft, half, full] = [0.2, 0.5, 1].map((p) => throwIt(p).y);
    expect(soft).toBeGreaterThan(half);
    expect(half).toBeGreaterThan(full);
  });
  it('lands where the pull says, at any frame rate', () => {
    for (const power of [0.15, 0.5, 0.9]) {
      for (const dt of [1 / 144, 1 / 60, 1 / 20]) expect(throwIt(power, Infinity, dt).y).toBeCloseTo(landingY(power), 1);
      expect(powerFor(landingY(power))).toBeCloseTo(power);
    }
  });
  it('drops short when the line is thumbed, and shorter the sooner', () => {
    const free = throwIt(1).y;
    const late = throwIt(1, 0.7).y;
    const early = throwIt(1, 0.3).y;
    expect(late).toBeGreaterThan(free);
    expect(early).toBeGreaterThan(late);
  });
  it('reads farther water higher up the screen, and never beyond a cast', () => {
    const spots = [0, 0.3, 0.4, 0.5, 0.6, 1].map(waterUnder);
    expect(spots).toEqual([...spots].sort((a, b) => a - b));
    expect(spots[0]).toBeCloseTo(FAR_Y);
    expect(spots.at(-1)).toBeCloseTo(NEAR_Y);
  });
  it('pulls back while held, then eases off so an overshoot can be corrected', () => {
    expect([0, 550, 1100, 1650, 2200].map(pullPower)).toEqual([0, 0.5, 1, 0.5, 0]);
  });
  it('tells a landing near a fish from one on its snout', () => {
    const fish = [{ x: 0.5, y: 0.5, dir: 1 as const, speciesId: 'bass' }];
    expect(readLanding(0.555, 0.5, fish)).toEqual({ spotBonus: true, headSweetSpot: true, targetedSpeciesId: 'bass' });
    expect(readLanding(0.43, 0.5, fish)).toMatchObject({ spotBonus: true, headSweetSpot: false });
    expect(readLanding(0.8, 0.8, fish)).toEqual({ spotBonus: false, headSweetSpot: false });
  });
});

const fish = (family: V2FishFamily, extra: Partial<PondFishEntity> = {}): PondFishEntity => ({
  id: 'f', speciesId: 'bass', rarity: 'common', family: family as PondFishEntity['family'],
  x: 0.4, y: 0.5, vx: 0, vy: 0, dir: 1, size: 1, glint: false, phase: 0, ...extra,
});
const tempt = (pond: PondFishEntity[], extra: Partial<TemptOptions> = {}): TemptState => ({
  ...createTempt({ x: 0.5, y: 0.5, pond, baitRank: 0, frenzy: false, onSnout: false, hunters: false, ...extra }, () => 0),
  // No strangers, so each test watches one fish.
  arrivalsLeft: 0,
});
function play(
  state: TemptState, maxMs: number, input: (s: TemptState) => TemptInput = () => ({}), act = (s: TemptState) => s,
) {
  const rng = makeLocalRng(4);
  let outcome: TemptOutcome = null;
  for (let ms = 0; ms < maxMs && !outcome; ms += 16) {
    ({ state, outcome } = stepTempt(act(state), 16, input(state), rng, () => fish('shoreline', { id: 'new' })));
  }
  return { state, outcome };
}
const jiggle = (s: TemptState) => ({ aimX: 0.5 + 0.12 * Math.sin(s.elapsedMs / 150), aimY: 0.5 });

describe('tempting', () => {
  it('always earns a patient player a bite, whatever swims by', () => {
    for (const family of Object.keys(BITE_HABITS) as V2FishFamily[]) {
      const { outcome } = play(tempt([fish(family)]), 20000);
      expect(outcome?.kind, family).toBe('bite');
    }
  });
  it('rewards each species for the movement it likes', () => {
    const biteMs = (family: V2FishFamily, input?: typeof jiggle) => play(tempt([fish(family)]), 20000, input).state.elapsedMs;
    expect(biteMs('pelagic', jiggle)).toBeLessThan(biteMs('pelagic'));
    expect(biteMs('crustacean')).toBeLessThan(biteMs('crustacean', jiggle));
  });
  it('wins fish over faster with better bait, up to one step above it', () => {
    expect(baitAppeal(3, 2)).toBe(1);
    expect(baitAppeal(3, 0)).toBeGreaterThan(baitAppeal(3, -1));
    expect(baitAppeal(0, 4)).toBeLessThan(baitAppeal(0, -1));
  });
  it('tires a fish that nibbles first', () => {
    const { state, outcome } = play(tempt([fish('reef')]), 20000);
    expect(outcome?.kind).toBe('bite');
    expect(state.nibbleSeq).toBeGreaterThan(0);
    expect(temptFatigueBonus(state)).toBeGreaterThan(0);
  });
  it('scares off a fish that is lining up when the bait is yanked, so mashing never earns a bite', () => {
    const { state, outcome } = play(tempt([fish('shoreline')]), 15000, undefined, yankBait);
    expect(outcome).toBeNull();
    expect(state.spookSeq).toBeGreaterThan(0);
  });
  it('lets a hunter steal bait that stays put, but not bait that is yanked clear', () => {
    const hunted = () => ({ ...tempt([], { hunters: true }), hunterMs: 1 });
    expect(play(hunted(), 6000).outcome?.kind).toBe('stolen');
    // Anyone who reacts while it is lined up is safe, early or late.
    for (const left of [600, 400, 200, 30]) {
      const saved = play(hunted(), 4500, undefined, (s) =>
        s.hunter?.phase === 'windup' && s.hunter.timerMs <= left ? yankBait(s) : s);
      expect(saved.outcome).toBeNull();
      expect(saved.state.dodgeSeq).toBe(1);
    }
  });
  it('brings line in but never throws it farther out', () => {
    const out = play(tempt([]), 1500, () => ({ aimX: 0.95, aimY: 0.3 })).state;
    expect(out.y).toBe(0.5);
    expect(out.x).toBeCloseTo(0.78, 1);
    expect(play(tempt([]), 1500, () => ({ steerY: 1 })).state.y).toBeGreaterThan(0.7);
  });
  it('only tempts the chosen fish when one is chosen', () => {
    const { outcome } = play(
      tempt([fish('shoreline', { id: 'a' }), fish('leviathan', { id: 'b', rarity: 'mythic', x: 0.9 })], { onlyFishId: 'b' }),
      20000,
    );
    expect(outcome).toMatchObject({ kind: 'bite', fish: { id: 'b' } });
  });
  it('leaves plain pond fish behind and never mutates its input', () => {
    const start = tempt([fish('reef')]);
    const copy = structuredClone(start);
    const { state } = play(start, 800);
    expect(start).toEqual(copy);
    expect(Object.keys(pondAfterTempt(state)[0]).sort()).toEqual(Object.keys(fish('reef')).sort());
  });
});
