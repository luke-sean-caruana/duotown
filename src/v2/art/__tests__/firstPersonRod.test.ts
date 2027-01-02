import { expect, it } from 'vitest';
import { pointOnRod, type RodCurve } from '../firstPersonRod';

it('runs the rod from its butt to its tip', () => {
  const curve: RodCurve = { butt: { x: 10, y: 200 }, control: { x: 30, y: 90 }, tip: { x: 80, y: 40 } };
  expect(pointOnRod(curve, 0)).toEqual(curve.butt);
  expect(pointOnRod(curve, 1)).toEqual(curve.tip);
});
