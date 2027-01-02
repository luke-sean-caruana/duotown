// Tempting: steer the bait, win a fish over, and strike when it takes it.
// Fish swim on the same water plane the player sees. Velocities are in scene heights per second.
import { ASPECT, FAR_Y, NEAR_Y, waterDistance, waterScale } from './casting';
import { FISH, rarityRank, type FishFamily, type FishId } from './fish';
import { swimSpeed, type PondFish } from './swimming';

const MAX_STEP_MS = 33;
/** How far the bait can be swung to either side of where it landed. */
const SWING = 0.28;
const BAIT_SPEED = 1;
const YANK_MS = 500;
/** The bait is out of reach for this long after an early strike. */
const YANK_AIR_MS = 380;
const SPOOK_RADIUS = 0.34;
const NOTICE_RADIUS = 0.44;
const FATIGUE_PER_TEASE = 0.06;
const MAX_FATIGUE = 0.24;
/** Striking this soon after the bite is a perfect hook. */
export const PERFECT_HOOK_MS = 300;

export interface TemptFish extends PondFish {
  vx: number;
  vy: number;
  mode: 'swim' | 'stalk' | 'nibble' | 'windup' | 'lunge';
  timerMs: number;
  /** How won over it is, 0 to 1. It commits at 1. */
  want: number;
  /** Test nibbles left before the real bite. */
  nibbles: number;
  touched: boolean;
  /** Progress of its lap around the bait, for fish that circle. */
  lap: number;
  /** Time left on the "it noticed" mark. */
  seenMs: number;
}

export interface TemptState {
  elapsedMs: number;
  /** Where the cast landed. The bait never goes farther out than this. */
  landX: number;
  landY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  yankMs: number;
  fish: TemptFish[];
  teases: number;
  /** These go up each time a fish notices the bait, or nibbles it. */
  noticed: number;
  nibbled: number;
}

export interface BiteHabit {
  /** Fewest and most test nibbles before the real bite. */
  nibbles: readonly [number, number];
  likes?: 'moving' | 'still';
  /** Swims a lap around the bait before committing. */
  circles?: boolean;
  tip: string;
}

export const BITE_HABITS: Record<FishFamily, BiteHabit> = {
  shoreline: { nibbles: [0, 0], tip: 'Shoreline fish are not fussy. Keep the bait close.' },
  reef: { nibbles: [1, 2], tip: 'Reef fish nibble first. Sit through the taps.' },
  deepwater: { nibbles: [0, 0], likes: 'still', tip: 'Deepwater fish want still bait. Hold it steady.' },
  bog: { nibbles: [0, 1], likes: 'moving', tip: 'Bog fish chase. Keep the bait moving.' },
  pelagic: { nibbles: [0, 0], likes: 'moving', tip: 'Pelagic fish chase. Keep the bait moving.' },
  phantom: { nibbles: [0, 1], circles: true, tip: 'Phantoms circle before they commit. Let them.' },
};

/** By rarity: how quickly a fish is won over, and how long it holds the bait. */
const APPEAL = [1, 0.8, 0.62, 0.48, 0.38, 0.3];
const BITE_WINDOW_MS = [1100, 1050, 1000, 920, 840, 760];
const rankOf = (fishId: FishId) => rarityRank(FISH[fishId].rarity);
export const biteWindowMs = (fishId: FishId) => BITE_WINDOW_MS[rankOf(fishId)];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const ease = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);

/** Body length on the water, in scene heights. */
const fishLength = (f: Pick<PondFish, 'size' | 'y'>) => 0.11 * f.size * waterScale(f.y);

const swimmer = (f: PondFish, rng: () => number): TemptFish => ({
  ...f, vx: f.dir * 0.05, vy: 0,
  mode: 'swim', timerMs: 400 + rng() * 1100, want: 0, nibbles: 0, touched: false, lap: 0, seenMs: 0,
});

/** It has seen the bait, and starts to close in. */
function takeInterest(f: TemptFish, rng: () => number) {
  const [least, most] = BITE_HABITS[FISH[f.fishId].family].nibbles;
  Object.assign(f, {
    mode: 'stalk', timerMs: 7000, seenMs: 500, touched: false, lap: 0,
    nibbles: least + Math.floor(rng() * (most - least + 1)),
  });
}

/**
 * The fish the bait landed beside comes for it at once, and the rest hold back.
 * Landing right on its snout wins it half over already.
 */
export function createTempt(
  x: number, y: number, pond: readonly PondFish[], beside: { id: number; onSnout: boolean } | null, rng: () => number,
): TemptState {
  const landY = clamp(y, FAR_Y, NEAR_Y);
  const fish = pond.map((f) => swimmer(f, rng));
  const chosen = fish.find((f) => f.id === beside?.id);
  if (chosen) {
    takeInterest(chosen, rng);
    if (beside?.onSnout) chosen.want = 0.5;
  }
  return {
    elapsedMs: 0,
    landX: x,
    landY,
    x,
    y: landY,
    vx: 0,
    vy: 0,
    yankMs: 0,
    fish,
    teases: 0,
    noticed: 0,
    nibbled: 0,
  };
}

export interface BaitInput {
  /** Where the player is pointing, or null to steer with `steerX` and `steerY`. */
  aim?: { x: number; y: number } | null;
  steerX?: number;
  steerY?: number;
}

/** Striking at nothing jerks the bait toward the boat, and scares off anything lining up for it. */
export function yankBait(state: TemptState): TemptState {
  if (state.yankMs > 0) return state;
  const fish = state.fish.map((f) => {
    if (f.mode === 'swim' || waterDistance(f.x, f.y, state.x, state.y) > SPOOK_RADIUS) return f;
    const dir: -1 | 1 = f.x < state.x ? -1 : 1;
    return { ...f, mode: 'swim' as const, timerMs: 1300, want: 0, lap: 0, dir };
  });
  return { ...state, fish, yankMs: YANK_MS, vy: 1.3, vx: state.vx * 0.3 };
}

/** Fish that tease and circle before biting are more tired once hooked. */
export const temptFatigue = (state: TemptState) => Math.min(MAX_FATIGUE, state.teases * FATIGUE_PER_TEASE);

/** The fish closest to committing, for hints. */
export function keenestFish(state: TemptState): TemptFish | null {
  const keen = state.fish.filter((f) => f.mode !== 'swim');
  return keen.length ? keen.reduce((a, b) => (b.want > a.want ? b : a)) : null;
}

/** Steps the bait and the fish without changing `state`. */
export function stepTempt(
  state: TemptState,
  dtMs: number,
  input: BaitInput,
  rng: () => number,
): { state: TemptState; biter: TemptFish | null } {
  const next: TemptState = { ...state, fish: state.fish.map((f) => ({ ...f })) };
  let biter: TemptFish | null = null;
  for (let left = dtMs; left > 1e-6 && !biter; left -= MAX_STEP_MS) {
    biter = tick(next, Math.min(left, MAX_STEP_MS), input, rng);
  }
  return { state: next, biter };
}

function tick(s: TemptState, ms: number, input: BaitInput, rng: () => number): TemptFish | null {
  const dt = ms / 1000;
  s.elapsedMs += ms;
  s.yankMs = Math.max(0, s.yankMs - ms);
  moveBait(s, input, dt);

  return s.fish.find((f) => stepFish(s, f, dt, rng)) ?? null;
}

function moveBait(s: TemptState, input: BaitInput, dt: number) {
  if (s.yankMs < YANK_MS - 160) {
    let vx = (input.steerX ?? 0) * 0.55;
    let vy = (input.steerY ?? 0) * 0.4;
    if (input.aim) {
      vx = (clamp(input.aim.x, s.landX - SWING, s.landX + SWING) - s.x) * ASPECT * 9;
      vy = (input.aim.y - s.y) * 9;
    }
    const speed = Math.hypot(vx, vy);
    const limit = speed > BAIT_SPEED ? BAIT_SPEED / speed : 1;
    s.vx = ease(s.vx, vx * limit, 12, dt);
    s.vy = ease(s.vy, vy * limit, 12, dt);
  }
  s.x = clamp(s.x + (s.vx / ASPECT) * dt, Math.max(0.05, s.landX - SWING), Math.min(0.95, s.landX + SWING));
  // You can bring line in, but never throw it farther than it landed.
  s.y = clamp(s.y + s.vy * dt, s.landY, NEAR_Y);
}

/** Moves one fish. True when it has taken the bait. */
function stepFish(s: TemptState, f: TemptFish, dt: number, rng: () => number): boolean {
  const { family, behavior } = FISH[f.fishId];
  const habit = BITE_HABITS[family];
  const length = fishLength(f);
  const side = s.x >= f.x ? 1 : -1;
  // Steer the mouth, not the middle of the body, onto the bait.
  const mouthGap = (s.x - f.x) * ASPECT - side * length * 0.42;
  const dy = s.y - f.y;
  const distance = Math.hypot(mouthGap, dy);
  const inAir = s.yankMs > YANK_MS - YANK_AIR_MS;
  f.timerMs -= dt * 1000;
  f.seenMs = Math.max(0, f.seenMs - dt * 1000);
  f.ageSec += dt;

  // Until something catches its eye, it swims the way its kind always does.
  let goX = f.dir * swimSpeed(behavior, f.ageSec) * ASPECT;
  let goY = Math.sin(s.elapsedMs / 900 + f.phase) * 0.02;
  const toward = (speed: number, stopAt = 0) => {
    const reach = Math.max(distance, 1e-4);
    const pace = clamp((distance - stopAt) * 6, -speed, speed);
    goX = (mouthGap / reach) * pace;
    goY = (dy / reach) * pace;
    if (Math.abs(s.x - f.x) * ASPECT > length * 0.2) f.dir = side;
  };
  const lapse = (timerMs: number, want = 0) => Object.assign(f, { mode: 'swim', timerMs, want, lap: 0 });

  switch (f.mode) {
    case 'swim': {
      if (f.x < 0.06) f.dir = 1;
      if (f.x > 0.94) f.dir = -1;
      // One at a time. The longer the bait is left alone, the farther off a fish will spot it.
      const quiet = Math.max(0, s.elapsedMs - 5000) / 5000;
      const waits = s.fish.some((other) => other.mode !== 'swim');
      if (
        !waits && f.timerMs <= 0 && distance < NOTICE_RADIUS * (1 + quiet) &&
        (f.dir === side || distance < 0.16 || quiet > 0.5)
      ) {
        takeInterest(f, rng);
        s.noticed++;
      }
      break;
    }
    case 'stalk': {
      const speed = Math.hypot(s.vx, s.vy);
      // After a long quiet spell even fussy fish give in.
      const patience = 1 + Math.max(0, s.elapsedMs - 7000) / 5000;
      let mood = 1;
      if (habit.likes === 'moving') mood = speed > 0.16 ? 1.3 : s.elapsedMs > 7000 ? 0.4 : -0.1;
      else if (habit.likes === 'still') mood = speed < 0.07 ? 1.2 : speed < 0.25 ? 0 : -0.6;
      if (distance < 0.3) {
        const gain = mood > 0 ? mood * APPEAL[rankOf(f.fishId)] * patience * 0.8 : mood;
        f.want = clamp(f.want + gain * dt, 0, 1);
      }
      if (habit.circles && f.lap < 1) {
        // One lap around the bait, then it faces up.
        const angle = Math.atan2(f.y - s.y, (f.x - s.x) * ASPECT) + 0.5;
        const ring = 0.13 + length * 0.4;
        const gx = (s.x - f.x) * ASPECT + Math.cos(angle) * ring;
        const gy = dy + Math.sin(angle) * ring * 0.7;
        const reach = Math.max(Math.hypot(gx, gy), 1e-4);
        const pace = Math.min(0.42, reach * 6);
        goX = (gx / reach) * pace;
        goY = (gy / reach) * pace;
        if (Math.abs(goX) > 0.05) f.dir = goX > 0 ? 1 : -1;
        if (distance < 0.34) f.lap += dt / 1.5;
        if (f.lap >= 1) s.teases++;
        break;
      }
      toward(habit.likes === 'moving' ? 0.34 : 0.26, 0.07);
      if (f.want >= 1 && distance < 0.13) {
        f.mode = f.nibbles > 0 ? 'nibble' : 'windup';
        f.timerMs = f.nibbles > 0 ? 500 : 320;
        f.touched = false;
      }
      break;
    }
    case 'nibble':
      // A tap: in, touch, back off. Nothing to strike at yet.
      if (!f.touched) {
        toward(0.5);
        if (distance < 0.025 && !inAir) {
          f.touched = true;
          f.timerMs = 380;
          s.vx += f.dir * 0.25;
          s.nibbled++;
          s.teases++;
        }
      } else toward(0.3, 0.1);
      if (f.timerMs <= 0) {
        f.nibbles--;
        f.mode = 'stalk';
        f.timerMs = 7000;
        f.want = 0.5;
      }
      break;
    case 'windup':
      toward(0.1, 0.09);
      if (f.timerMs <= 0) {
        f.mode = 'lunge';
        f.timerMs = 380;
      }
      break;
    case 'lunge':
      toward(0.95);
      if (distance < 0.03 && !inAir) return true;
      if (f.timerMs <= 0) lapse(900, 0.3);
      break;
  }
  const rate = f.mode === 'lunge' ? 18 : 7;
  f.vx = ease(f.vx, goX, rate, dt);
  f.vy = ease(f.vy, goY, rate, dt);
  f.x = clamp(f.x + (f.vx / ASPECT) * dt, 0.04, 0.96);
  f.y = clamp(f.y + f.vy * dt, FAR_Y, NEAR_Y);
  return false;
}

/** The swimmers as ordinary pond fish, so the water stays as the cast left it. */
export const pondAfterTempt = (state: TemptState): PondFish[] =>
  state.fish.map(({ mode, timerMs, want, nibbles, touched, lap, seenMs, vx, vy, ...fish }) => ({
    ...fish, x: clamp(fish.x, 0.1, 0.9), y: clamp(fish.y, 0.3, 0.85),
  }));
