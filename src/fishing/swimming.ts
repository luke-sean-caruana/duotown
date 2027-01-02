// The fish you can see in the water, and how they move while nothing has caught their eye.
// The way one swims is the clue to how it will fight.
import { FAR_Y, NEAR_Y } from './casting';
import { FISH, type FishId } from './fish';
import type { ReelBehavior } from './reelPhysics';

export interface PondFish {
  id: number;
  fishId: FishId;
  /** What it weighs, from the moment it shows itself to the moment it is sold. */
  weightKg: number;
  /** Shares of the scene's width and height. */
  x: number;
  y: number;
  dir: -1 | 1;
  /** Follows from its weight. */
  size: number;
  /** Sets its wobble apart from the others'. */
  phase: number;
  ageSec: number;
  leavesAtSec: number;
}

/** Past this far outside the scene, a fish has gone. */
const OFFSCREEN = 0.1;

const SWIM = {
  /** An even glide. */
  calm: () => 0.045,
  /** Barely moving. */
  heavy: () => 0.017,
  /** A quick flick every second or so. */
  darting: (age: number) => (age % 1.1 < 0.22 ? 0.2 : 0.012),
  /** Hangs still, then lunges. */
  burst: (age: number) => (age % 3.4 < 0.4 ? 0.34 : 0.006),
  /** Sways back and forth, drifting slowly onwards. */
  pendulum: (age: number) => 0.022 + 0.085 * Math.sin(age * 2.2),
} satisfies Partial<Record<ReelBehavior, (age: number) => number>>;

const LIKE: Record<ReelBehavior, keyof typeof SWIM> = {
  calm: 'calm', heavy: 'heavy', darting: 'darting', burst: 'burst', pendulum: 'pendulum',
  sinking: 'heavy', thrashing: 'darting', erratic: 'darting', surging: 'burst', phase_shift: 'pendulum',
};

/** Speed along its heading, in scene widths a second. Negative is backwards. */
export const swimSpeed = (behavior: ReelBehavior, ageSec: number): number => SWIM[LIKE[behavior]](ageSec);

/** Body size on screen. Only weight counts, never rarity. */
export const sizeForWeight = (kg: number): number => Math.max(0.42, Math.min(1.5, 0.7 * kg ** 0.27));

/** Turns back at the edges until it is time to go. Returns null once it has gone. */
export function swim(fish: PondFish, dtSec: number): PondFish | null {
  const ageSec = fish.ageSec + dtSec;
  const leaving = ageSec >= fish.leavesAtSec;
  let { dir } = fish;
  const x = fish.x + dir * swimSpeed(FISH[fish.fishId].behavior, ageSec) * (leaving ? 2 : 1) * dtSec;
  if (leaving && (x < -OFFSCREEN || x > 1 + OFFSCREEN)) return null;
  if (!leaving && ((x > 0.92 && dir === 1) || (x < 0.08 && dir === -1))) dir = dir === 1 ? -1 : 1;
  const y = Math.max(FAR_Y, Math.min(NEAR_Y, fish.y + Math.sin(ageSec * 1.1 + fish.phase) * 0.008 * dtSec));
  return { ...fish, x, y, dir, ageSec };
}
