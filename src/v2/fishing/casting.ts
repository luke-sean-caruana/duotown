// Hold to pull back, let go, and thumb the line: how a cast travels over the water.
// Positions are fractions of the scene. Small y is far away, large y is beside the boat.

export const HORIZON = 0.25;
/** Side distances count for this much more than depth, because the scene is wider than it is tall. */
export const ASPECT = 2.2;
export const FAR_Y = 0.29;
export const NEAR_Y = 0.9;
/** Holding this long is a full pull. */
export const FULL_PULL_MS = 1100;
/** Letting go sooner than this is a tap, not a pull. */
export const TAP_MS = 180;
const ROD_Y = 0.98;
const GRAVITY = 2.4;
const THUMB_GRAVITY = 7;
const THUMB_DRAG = 7;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Apparent size on the water plane: small at the horizon, large beside the boat. */
export const waterScale = (y: number) => 0.6 + 0.8 * clamp((y - HORIZON) / (1 - HORIZON), 0, 1);

/** Distance between two points on the water, in scene heights. */
export const waterDistance = (ax: number, ay: number, bx: number, by: number) =>
  Math.hypot((ax - bx) * ASPECT, ay - by);

/** How hard the rod is loaded, 0 to 1. Past a full pull it eases off again, so an overshoot can be corrected. */
export const pullPower = (heldMs: number) => {
  const swing = (Math.max(0, heldMs) / FULL_PULL_MS) % 2;
  return swing <= 1 ? swing : 2 - swing;
};

export const landingY = (power: number) => NEAR_Y + (FAR_Y - NEAR_Y) * clamp(power, 0, 1);
/** The pull that carries exactly to `y`. */
export const powerFor = (y: number) => clamp((NEAR_Y - y) / (NEAR_Y - FAR_Y), 0, 1);

// The same water as the angler sees it, in metres from the boat.
export const EYE_HEIGHT = 1.5;
/** Focal length, in scene heights. */
export const FOCAL = 290 / 270;
/** How far the angler looks down, which is what puts the horizon at HORIZON. */
export const TILT = Math.atan((0.5 - HORIZON) / FOCAL);
const CLOSEST = 3.9;
const FARTHEST = 13;
const REACH_CURVE = 1.15;

/** Distance from the boat of a spot on the water. */
export const metresOut = (y: number) => CLOSEST + (FARTHEST - CLOSEST) * powerFor(y) ** REACH_CURVE;
/** How far in front of the eye that is, which sets its size on screen. */
export const depthOf = (metres: number) => metres * Math.cos(TILT) + EYE_HEIGHT * Math.sin(TILT);

/** The spot on the water under a point on the screen. */
export function waterUnder(screenY: number): number {
  const down = (screenY - 0.5) / FOCAL;
  const drop = Math.sin(TILT) + down * Math.cos(TILT);
  const metres = drop > 0.02 ? EYE_HEIGHT * (Math.cos(TILT) - down * Math.sin(TILT)) / drop : FARTHEST;
  return landingY(((clamp(metres, CLOSEST, FARTHEST) - CLOSEST) / (FARTHEST - CLOSEST)) ** (1 / REACH_CURVE));
}

export interface CastFlight {
  x: number;
  /** The spot on the water directly under the bait. */
  y: number;
  /** Height above that spot, in scene heights. */
  z: number;
  vy: number;
  vz: number;
  landed: boolean;
}

export function launchCast(x: number, power: number): CastFlight {
  const airtime = 0.6 + 0.5 * clamp(power, 0, 1);
  return {
    x: clamp(x, 0.06, 0.94),
    y: ROD_Y,
    z: 0,
    vy: (landingY(power) - ROD_Y) / airtime,
    vz: (GRAVITY * airtime) / 2,
    landed: false,
  };
}

/** Thumbing the line kills its speed, so the bait drops short of where the pull would have put it. */
export function stepCast(flight: CastFlight, dtSec: number, thumb: boolean): CastFlight {
  const next = { ...flight };
  for (let left = Math.min(dtSec, 0.25); left > 1e-9 && !next.landed; left -= 1 / 120) {
    const dt = Math.min(left, 1 / 120);
    if (thumb) next.vy *= Math.exp(-THUMB_DRAG * dt);
    next.y += next.vy * dt;
    const fall = thumb ? THUMB_GRAVITY : GRAVITY;
    next.z += next.vz * dt - (fall * dt * dt) / 2;
    next.vz -= fall * dt;
    if (next.z <= 0 && next.vz < 0) {
      next.z = 0;
      next.landed = true;
    }
  }
  next.y = clamp(next.y, FAR_Y, ROD_Y);
  if (next.landed) next.y = Math.min(next.y, NEAR_Y);
  return next;
}

export interface Landing<Id> {
  spotBonus: boolean;
  headSweetSpot: boolean;
  targetedSpeciesId?: Id;
}

/** What a bait at this spot has landed beside, and whether it is right on a snout. */
export function readLanding<Id>(
  x: number, y: number, fish: readonly { x: number; y: number; dir: -1 | 1; speciesId: Id }[],
): Landing<Id> {
  const result: Landing<Id> = { spotBonus: false, headSweetSpot: false };
  let best = 0.12;
  for (const f of fish) {
    const distance = Math.hypot(x - f.x, y - f.y);
    if (distance >= best) continue;
    best = distance;
    result.spotBonus = true;
    result.targetedSpeciesId = f.speciesId;
    result.headSweetSpot = Math.hypot(x - (f.x + f.dir * 0.055), y - f.y) < 0.06;
  }
  return result;
}
