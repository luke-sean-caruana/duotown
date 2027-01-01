import { describe, expect, it } from 'vitest';
import { easeRodPose, pointOnRod, rodCurve, targetRodPose } from '../firstPersonRod';

const reel = (fishDir: -1 | 1, extra = {}) => ({ fishDir, fishX: 0.5, lineHeat: 0.2, ...extra });

describe('first-person rod', () => {
  it('points the way the fish pulls, whichever side the fish is on', () => {
    for (const [w, h] of [[508, 292], [320, 160], [960, 270]]) {
      for (const fishX of [0.08, 0.5, 0.92]) {
        for (const dir of [-1, 1] as const) {
          const curve = rodCurve(targetRodPose({ reel: reel(dir, { fishX }) }), w, h);
          expect(Math.sign(curve.tip.x - curve.butt.x)).toBe(dir);
          expect(curve.tip.x).toBeGreaterThan(0);
          expect(curve.tip.x).toBeLessThan(w);
        }
      }
    }
  });

  it('follows the fish rather than the player, who only adds strain', () => {
    const slack = targetRodPose({ reel: reel(-1) });
    const fighting = targetRodPose({ reel: reel(-1, { counterPulling: true }) });
    expect(fighting.lean).toBe(slack.lean);
    expect(fighting.bend).toBeGreaterThan(slack.bend);
  });

  it('stays clear of bait anywhere on the water', () => {
    for (const baitX of [0.06, 0.3, 0.5, 0.7, 0.94]) {
      const curve = rodCurve(targetRodPose({ baitX }), 508, 240);
      for (const u of [0, 0.3, 0.6, 1]) expect(Math.abs(pointOnRod(curve, u).x - baitX * 508)).toBeGreaterThan(18);
    }
  });

  it('draws back overhead for a cast, then whips the tip down at the water', () => {
    const tipY = (load: number) => rodCurve(targetRodPose({ aimX: 0.5, load }), 508, 240).tip.y;
    expect(tipY(1)).toBeLessThan(tipY(0.4));
    expect(tipY(0.4)).toBeLessThan(tipY(0));
    expect(tipY(-1)).toBeGreaterThan(tipY(0));
  });

  it('swings across when the fish turns, at the same rate for any frame rate', () => {
    const left = targetRodPose({ reel: reel(-1) });
    const right = targetRodPose({ reel: reel(1) });
    let fine = left;
    for (let i = 0; i < 10; i++) fine = easeRodPose(fine, right, 0.01);
    expect(fine.lean).toBeGreaterThan(-1);
    expect(fine.lean).toBeCloseTo(easeRodPose(left, right, 0.1).lean, 6);
    for (let i = 0; i < 60; i++) fine = easeRodPose(fine, right, 1 / 60);
    expect(fine.lean).toBeGreaterThan(0.99);
  });

  it('runs from the grip below the canvas to the tip, and dips on a bite', () => {
    const idle = rodCurve(targetRodPose({ aimX: 0.5 }), 400, 200);
    expect(pointOnRod(idle, 0)).toEqual(idle.butt);
    expect(pointOnRod(idle, 1)).toEqual(idle.tip);
    expect(idle.butt.y).toBeGreaterThan(200);
    expect(rodCurve(targetRodPose({ aimX: 0.5, biteActive: true }), 400, 200).tip.y).toBeGreaterThan(idle.tip.y);
  });
});
