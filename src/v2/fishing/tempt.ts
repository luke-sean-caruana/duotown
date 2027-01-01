// The live-bait phase: steer the bait, win a fish over, and strike when it commits.
// Fish swim on the same water plane the player sees. Velocities are in scene heights per second.

import { RARITY_ORDER } from '../../data/fish';
import type { PondFishEntity } from '../../types/game';
import type { V2FishFamily } from '../types/ids';
import type { TemptFish, TemptHunter, TemptState } from '../types/state';
import { ASPECT, FAR_Y, NEAR_Y, waterDistance, waterScale } from './casting';

const MAX_STEP_MS = 33;
/** How far the bait can be swung to either side of where it landed. */
const SWING = 0.28;
const BAIT_SPEED = 1;
const YANK_MS = 500;
/** The bait is out of reach for this long after a yank. */
const YANK_AIR_MS = 380;
const LUNGE_MS = 420;
const SPOOK_RADIUS = 0.34;
const NOTICE_RADIUS = 0.44;
const MAX_FISH = 9;
const FATIGUE_PER_TEASE = 0.06;
const MAX_FATIGUE = 0.24;
export const FRENZY_RADIUS = 0.15;
export const HUNTER_WINDUP_MS = 600;
/** Reacting this fast to a bite counts as a perfect hook. */
export const PERFECT_HOOK_MS = 300;

export interface BiteHabit {
  /** Fewest and most test nibbles before the real bite. */
  nibbles: readonly [number, number];
  likes?: 'moving' | 'still';
  /** Swims a lap around the bait before committing. */
  circles?: boolean;
  tip: string;
}

export const BITE_HABITS: Record<V2FishFamily, BiteHabit> = {
  shoreline: { nibbles: [0, 0], tip: 'Shoreline fish are not fussy. Keep the bait close.' },
  reef: { nibbles: [1, 2], tip: 'Reef fish nibble first. Sit through the taps.' },
  crustacean: { nibbles: [0, 1], likes: 'still', tip: 'Crustaceans want still bait. Hold it steady.' },
  deepwater: { nibbles: [0, 0], likes: 'still', tip: 'Deepwater fish want still bait. Hold it steady.' },
  bog: { nibbles: [0, 1], likes: 'moving', tip: 'Bog fish chase. Keep the bait moving.' },
  leviathan: { nibbles: [1, 2], circles: true, tip: 'Leviathans circle and bump the bait. Do not flinch.' },
  pelagic: { nibbles: [0, 0], likes: 'moving', tip: 'Pelagic fish chase. Keep the bait moving.' },
  phantom: { nibbles: [0, 1], circles: true, tip: 'Phantoms circle before they commit. Let them.' },
};

/** Time to strike, by rarity. */
const BITE_WINDOW_MS = [1100, 1050, 1000, 920, 840, 760];
export const biteWindowMs = (rarity: PondFishEntity['rarity']) => BITE_WINDOW_MS[RARITY_ORDER.indexOf(rarity)];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const ease = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);

/** Body length on the water, in scene heights. Matches how the pond draws it. */
export const fishLength = (f: Pick<PondFishEntity, 'size' | 'y'>) => 0.11 * f.size * waterScale(f.y);

/**
 * How fast a fish is won over by this bait. Small bait barely interests a big fish,
 * and a small fish thinks twice about bait its own size. `baitRank` is -1 for a bare hook.
 */
export function baitAppeal(fishRank: number, baitRank: number): number {
  const gap = fishRank - baitRank;
  if (gap <= 0) return 0.55;
  return [1, 0.62, 0.36, 0.22, 0.15, 0.1][Math.min(gap, 6) - 1];
}

export interface TemptOptions {
  x: number;
  y: number;
  pond: readonly PondFishEntity[];
  /** Rarity rank of the fish on the hook, or -1 for a bare one. */
  baitRank: number;
  frenzy: boolean;
  /** Landed right on a fish's nose, which wins it half over already. */
  onSnout: boolean;
  /** The only fish that will take this cast. */
  onlyFishId?: string;
  /** Fish below this rarity rank ignore the bait, and everything above it is keen. */
  minRank?: number;
  hunters: boolean;
}

function swimmer(f: PondFishEntity, rng: () => number): TemptFish {
  return {
    ...f, vx: f.dir * 0.05, vy: 0,
    mode: 'swim', timerMs: 400 + rng() * 1100, want: 0, nibbles: 0, touched: false, lap: 0, seenMs: 0,
  };
}

export function createTempt(o: TemptOptions, rng: () => number): TemptState {
  const fish = o.pond.map((f) => swimmer(f, rng));
  if (o.onSnout) {
    const near = [...fish].sort(
      (a, b) => waterDistance(a.x, a.y, o.x, o.y) - waterDistance(b.x, b.y, o.x, o.y),
    )[0];
    if (near) Object.assign(near, { want: 0.5, timerMs: 0 });
  }
  return {
    elapsedMs: 0,
    landX: o.x,
    landY: clamp(o.y, FAR_Y, NEAR_Y),
    x: o.x,
    y: clamp(o.y, FAR_Y, NEAR_Y),
    vx: 0,
    vy: 0,
    baitRank: o.baitRank,
    frenzy: o.frenzy,
    onlyFishId: o.onlyFishId ?? null,
    minRank: o.minRank ?? 0,
    yankMs: 0,
    arrivalMs: 0,
    arrivalsLeft: o.onlyFishId ? 0 : o.frenzy ? 5 : 3,
    fish,
    hunter: null,
    // Better bait is noticed sooner by things you do not want.
    hunterMs: o.hunters && !o.onlyFishId
      ? (o.baitRank < 0 ? 4000 : 1700 - o.baitRank * 200) + rng() * 3200
      : null,
    teases: 0,
    nibbleSeq: 0,
    noticeSeq: 0,
    spookSeq: 0,
    yankSeq: 0,
    dodgeSeq: 0,
  };
}

export interface TemptInput {
  /** Where the player is pointing, or null to steer with `steerX` and `steerY`. */
  aimX?: number | null;
  aimY?: number | null;
  steerX?: number;
  steerY?: number;
}

export type TemptOutcome = { kind: 'bite'; fish: TemptFish } | { kind: 'stolen' } | null;

/** Jerk the bait toward the boat. It saves the bait from a hunter, and scares off anything lining up. */
export function yankBait(state: TemptState): TemptState {
  if (state.yankMs > 0) return state;
  let spooked = false;
  const fish = state.fish.map((f) => {
    if (f.mode === 'swim' || waterDistance(f.x, f.y, state.x, state.y) > SPOOK_RADIUS) return f;
    spooked = true;
    return { ...f, mode: 'swim' as const, timerMs: 1300, want: 0, lap: 0, dir: (f.x < state.x ? -1 : 1) as -1 | 1 };
  });
  // Yanking any time after it lines up makes it strike where the bait was.
  const { hunter } = state;
  const fooled = hunter?.phase === 'windup' || (hunter?.phase === 'lunge' && !hunter.fooled);
  return {
    ...state,
    hunter: fooled
      ? { ...hunter!, phase: 'lunge', timerMs: LUNGE_MS, targetX: state.x, targetY: state.y, fooled: true }
      : hunter,
    fish, yankMs: YANK_MS, vy: 1.3, vx: state.vx * 0.3,
    yankSeq: state.yankSeq + 1,
    spookSeq: state.spookSeq + Number(spooked),
  };
}

/** Fish that tease and circle before biting are more tired once hooked. */
export const temptFatigueBonus = (state: TemptState) => Math.min(MAX_FATIGUE, state.teases * FATIGUE_PER_TEASE);

/** The fish closest to committing, for hints. */
export function keenestFish(state: TemptState): TemptFish | null {
  const keen = state.fish.filter((f) => f.mode !== 'swim');
  return keen.length ? keen.reduce((a, b) => (b.want > a.want ? b : a)) : null;
}

/** Steps the phase without mutating `state`. `arrive` supplies a fresh fish when one swims in. */
export function stepTempt(
  state: TemptState,
  dtMs: number,
  input: TemptInput,
  rng: () => number,
  arrive: () => PondFishEntity,
): { state: TemptState; outcome: TemptOutcome } {
  const next: TemptState = {
    ...state,
    fish: state.fish.map((f) => ({ ...f })),
    hunter: state.hunter && { ...state.hunter },
  };
  let outcome: TemptOutcome = null;
  for (let left = dtMs; left > 1e-6 && !outcome; left -= MAX_STEP_MS) {
    outcome = tick(next, Math.min(left, MAX_STEP_MS), input, rng, arrive);
  }
  return { state: next, outcome };
}

function tick(
  s: TemptState, ms: number, input: TemptInput, rng: () => number, arrive: () => PondFishEntity,
): TemptOutcome {
  const dt = ms / 1000;
  s.elapsedMs += ms;
  s.yankMs = Math.max(0, s.yankMs - ms);
  moveBait(s, input, dt);

  s.arrivalMs -= ms;
  if (s.arrivalMs <= 0 && s.arrivalsLeft > 0) {
    s.arrivalMs = s.frenzy ? 900 : 2400;
    s.arrivalsLeft--;
    if (s.fish.length < MAX_FISH) {
      const side = rng() < 0.5 ? -1 : 1;
      s.fish.push({
        ...swimmer(arrive(), rng),
        x: clamp(s.x + side * (0.2 + rng() * 0.08), 0.04, 0.96),
        y: clamp(s.y + (rng() - 0.5) * 0.2, FAR_Y, NEAR_Y),
        dir: side < 0 ? 1 : -1,
        want: 0.2,
      });
    }
  }
  // A quiet cast still pays off: once everything has had its look, more keep coming.
  if (s.arrivalsLeft === 0 && !s.onlyFishId && s.elapsedMs > 8000) s.arrivalsLeft = 1;

  for (const f of s.fish) {
    if (stepFish(s, f, dt, rng)) return { kind: 'bite', fish: f };
  }
  return stepHunter(s, ms, rng) ? { kind: 'stolen' } : null;
}

function moveBait(s: TemptState, input: TemptInput, dt: number) {
  if (s.yankMs < YANK_MS - 160) {
    let vx = (input.steerX ?? 0) * 0.55;
    let vy = (input.steerY ?? 0) * 0.4;
    if (input.aimX != null && input.aimY != null) {
      vx = (clamp(input.aimX, s.landX - SWING, s.landX + SWING) - s.x) * ASPECT * 9;
      vy = (input.aimY - s.y) * 9;
    }
    const speed = Math.hypot(vx, vy);
    const limit = speed > BAIT_SPEED ? BAIT_SPEED / speed : 1;
    s.vx = ease(s.vx, vx * limit, 12, dt);
    s.vy = ease(s.vy, vy * limit, 12, dt);
  }
  s.x = clamp(s.x + (s.vx / ASPECT) * dt, Math.max(0.05, s.landX - SWING), Math.min(0.95, s.landX + SWING));
  // You can bring line in, but never throw it farther than it landed.
  s.y = clamp(s.y + s.vy * dt, s.landY, Math.max(s.landY, NEAR_Y));
}

/** Moves one fish. True when it has taken the bait. */
function stepFish(s: TemptState, f: TemptFish, dt: number, rng: () => number): boolean {
  const habit = BITE_HABITS[f.family as V2FishFamily];
  const chosen = s.onlyFishId === f.id;
  const rank = RARITY_ORDER.indexOf(f.rarity);
  const hungry = s.onlyFishId ? chosen : rank >= s.minRank;
  const length = fishLength(f);
  const side = s.x >= f.x ? 1 : -1;
  // Steer the mouth, not the middle of the body, onto the bait.
  const mouthGap = (s.x - f.x) * ASPECT - side * length * 0.42;
  const dy = s.y - f.y;
  const distance = Math.hypot(mouthGap, dy);
  const inAir = s.yankMs > YANK_MS - YANK_AIR_MS;
  f.timerMs -= dt * 1000;
  f.seenMs = Math.max(0, f.seenMs - dt * 1000);

  let goX = f.dir * 0.09;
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
      const radius = chosen ? 9 : NOTICE_RADIUS * (s.frenzy ? 1.35 : 1);
      if (hungry && f.timerMs <= 0 && distance < radius && (f.dir === side || distance < 0.16 || chosen)) {
        f.mode = 'stalk';
        f.timerMs = 7000;
        f.seenMs = 500;
        f.touched = false;
        f.lap = 0;
        const [least, most] = habit.nibbles;
        f.nibbles = chosen || s.frenzy ? 0 : least + Math.floor(rng() * (most - least + 1));
        s.noticeSeq++;
      }
      break;
    }
    case 'stalk': {
      const speed = Math.hypot(s.vx, s.vy);
      // After a long quiet spell even fussy fish give in.
      const patience = 1 + Math.max(0, s.elapsedMs - 7000) / 5000;
      let mood = 1;
      if (chosen) mood = 1;
      else if (habit.likes === 'moving') mood = speed > 0.16 ? 1.3 : s.elapsedMs > 7000 ? 0.4 : -0.1;
      else if (habit.likes === 'still') mood = speed < 0.07 ? 1.2 : speed < 0.25 ? 0 : -0.6;
      const appeal = chosen ? 3 : s.minRank > 0 ? 1 : baitAppeal(rank, s.baitRank);
      if (distance < 0.3) {
        const gain = mood > 0 ? mood * appeal * patience * (s.frenzy ? 1.5 : 0.8) : mood;
        f.want = clamp(f.want + gain * dt, 0, 1);
      }
      if (habit.circles && !chosen && f.lap < 1) {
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
      } else if (f.timerMs <= 0 && !chosen) lapse(1200);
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
          s.nibbleSeq++;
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

/** Something bigger that wants the bait. True when it gets it. */
function stepHunter(s: TemptState, ms: number, rng: () => number): boolean {
  if (s.hunterMs === null) return false;
  if (!s.hunter) {
    s.hunterMs -= ms;
    if (s.hunterMs > 0) return false;
    const dir = s.x < 0.5 ? -1 : 1;
    s.hunter = { phase: 'prowl', x: dir < 0 ? 1.08 : -0.08, y: s.y, dir, timerMs: 4000, targetX: s.x, targetY: s.y, fooled: false };
  }
  const h: TemptHunter = s.hunter;
  const dt = ms / 1000;
  h.timerMs -= ms;
  const leave = () => Object.assign(h, { phase: 'leave', timerMs: 1200 });
  switch (h.phase) {
    case 'prowl':
      h.x += (h.dir * 0.6 * dt) / ASPECT;
      h.y = ease(h.y, s.y, 3, dt);
      if (waterDistance(h.x, h.y, s.x, s.y) < 0.42) Object.assign(h, { phase: 'windup', timerMs: HUNTER_WINDUP_MS });
      else if (h.timerMs <= 0 || h.x < -0.15 || h.x > 1.15) leave();
      break;
    case 'windup':
      h.dir = s.x >= h.x ? 1 : -1;
      h.y = ease(h.y, s.y, 6, dt);
      if (h.timerMs <= 0) Object.assign(h, { phase: 'lunge', timerMs: LUNGE_MS, targetX: s.x, targetY: s.y });
      break;
    case 'lunge': {
      // It goes for where the bait was, so a yank or a hard swerve beats it.
      const gx = (h.targetX - h.x) * ASPECT;
      const gy = h.targetY - h.y;
      const reach = Math.max(Math.hypot(gx, gy), 1e-4);
      const move = Math.min(reach, 1.5 * dt);
      h.x += (gx / reach) * move / ASPECT;
      h.y += (gy / reach) * move;
      if (!h.fooled && waterDistance(h.x, h.y, s.x, s.y) < 0.07) return true;
      if (h.timerMs <= 0) {
        s.dodgeSeq++;
        leave();
      }
      break;
    }
    case 'leave':
      h.x += (h.dir * 0.9 * dt) / ASPECT;
      if (h.timerMs <= 0) {
        s.hunter = null;
        s.hunterMs = 5000 + rng() * 3000;
      }
      break;
  }
  return false;
}

/** The swimmers as ordinary pond fish, so the water stays as the last cast left it. */
export const pondAfterTempt = (state: TemptState): PondFishEntity[] =>
  state.fish.map(({ mode, timerMs, want, nibbles, touched, lap, seenMs, ...f }) => ({
    ...f, x: clamp(f.x, 0.1, 0.9), y: clamp(f.y, 0.3, 0.85),
  }));
