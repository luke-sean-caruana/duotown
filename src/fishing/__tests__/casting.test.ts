import { describe, expect, it } from 'vitest';
import { FAR_Y, landingY, launchCast, NEAR_Y, powerFor, pullPower, readLanding, stepCast, waterUnder } from '../casting';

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
    const fish = { x: 0.5, y: 0.5, dir: 1 as const };
    expect(readLanding(0.555, 0.5, [fish])).toEqual({ fish, onSnout: true });
    expect(readLanding(0.43, 0.5, [fish])).toEqual({ fish, onSnout: false });
    expect(readLanding(0.8, 0.8, [fish])).toEqual({ fish: null, onSnout: false });
  });
});
