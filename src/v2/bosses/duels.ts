// First-person boss duels. Each Tide Boss replaces the normal reel with its own short game.
// Pure and serialisable: the engine ticks these, the scene renderer only reads them.

import { V2_FISH_BY_ID, V2_FISH_LIST } from '../content/fish';
import type { V2BossRuleId, V2FishFamily, V2FishId } from '../types/ids';

export type DuelDir = 'left' | 'right' | 'up' | 'down';
/** Index order used by hooks, guards and choir pads. */
export const DUEL_DIRS: readonly DuelDir[] = ['left', 'right', 'up', 'down'];

export interface DuelInput {
  /** Pointer position in scene coordinates, or null while the keyboard is steering. */
  aimX: number | null;
  aimY: number | null;
  steerX: -1 | 0 | 1;
  steerY: -1 | 0 | 1;
  /** Main button or key held down. */
  hold: boolean;
  /** Main button or key pressed this tick. */
  press: boolean;
  /** Direction key pressed this tick. */
  tap: DuelDir | null;
}

export const IDLE_DUEL_INPUT: DuelInput = {
  aimX: null, aimY: null, steerX: 0, steerY: 0, hold: false, press: false, tap: null,
};

export interface DuelActor {
  id: number;
  /** Meaning depends on the duel: a knot number, a lane, a direction, or real (1) versus false (0). */
  n: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds lived, or seconds of focus for things you hold your aim on. */
  t: number;
  /** Seconds until this actor acts. */
  life: number;
  speciesId?: V2FishId;
}

export interface DuelState {
  bossId: V2BossRuleId;
  /** Zero-based boss phase. Later phases add the twist in the boss's phase text. */
  phase: number;
  /** How fast things move. */
  speed: number;
  /** Extra leniency from gear; widens windows and targets. */
  ease: number;
  elapsed: number;
  timeLeft: number;
  goal: number;
  done: number;
  mistakes: number;
  maxMistakes: number;
  streak: number;
  bestStreak: number;
  invuln: number;
  hitSeq: number;
  hurtSeq: number;
  aimX: number;
  aimY: number;
  nextId: number;
  actors: DuelActor[];
  /** Choir verse, as indexes into DUEL_DIRS. */
  verse: number[];
  /** Contraband families on Vane's current decree. */
  families: V2FishFamily[];
  vars: Record<string, number>;
  outcome: 'active' | 'won' | 'lost';
}

export const DUEL_INTRO_SEC = 1.2;
export const DUEL_TIME_LIMIT_SEC = 60;
export const DUEL_MAX_MISTAKES = 3;
/** Largest step the simulation takes at once. */
export const DUEL_STEP_SEC = 1 / 60;
const INVULN_SEC = 0.7;

export const KNOT_RADIUS = 0.065;
export const WISP_RADIUS = 0.06;
export const EYE_RADIUS = 0.06;
export const NET_HALF_WIDTH = 0.09;
export const KRAKEN_LANES: readonly number[] = [0.14, 0.38, 0.62, 0.86];
export const CHOIR_PADS: readonly { x: number; y: number }[] = [
  { x: 0.2, y: 0.6 }, { x: 0.8, y: 0.6 }, { x: 0.5, y: 0.42 }, { x: 0.5, y: 0.76 },
];
const FAMILIES = [...new Set(V2_FISH_LIST.map((f) => f.family))];

const GOALS: Record<V2BossRuleId, readonly number[]> = {
  snag: [8, 8, 10],
  murk: [5, 5, 5],
  undertow: [10, 10, 10],
  famine: [12, 12, 12],
  kraken_tax: [8, 8, 8],
  heavy_swell: [6, 6, 8],
  rust_hook: [12, 12, 12],
  leviathan: [12, 15, 12],
  ledger_audit: [12, 12, 12, 12],
  last_light: [10, 10, 10, 10],
  abyssal_angler: [8, 8, 9, 9],
};

/** Reticle speed in scene widths per second. Infinity follows the pointer exactly. */
const AIM_SPEED: Partial<Record<V2BossRuleId, number>> = {
  snag: Infinity, murk: 0.75, famine: 1.1, last_light: 1.3, abyssal_angler: 0.9,
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const dist = (d: DuelState, a: { x: number; y: number }) => Math.hypot(a.x - d.aimX, a.y - d.aimY);
const lenient = (d: DuelState, value: number) => value * (1 + d.ease);

export function createDuel(
  params: { bossId: V2BossRuleId; phase: number; speed?: number; ease?: number; wideLamp?: boolean },
  rng: () => number,
): DuelState {
  const goals = GOALS[params.bossId];
  const phase = clamp(Math.floor(params.phase), 0, goals.length - 1);
  const d: DuelState = {
    bossId: params.bossId,
    phase,
    speed: clamp(params.speed ?? 1, 0.7, 1.8),
    ease: clamp(params.ease ?? 0, -0.15, 0.4),
    elapsed: 0,
    timeLeft: DUEL_TIME_LIMIT_SEC,
    goal: goals[phase],
    done: 0,
    mistakes: 0,
    maxMistakes: DUEL_MAX_MISTAKES,
    streak: 0,
    bestStreak: 0,
    invuln: 0,
    hitSeq: 0,
    hurtSeq: 0,
    aimX: 0.5,
    aimY: 0.6,
    nextId: 1,
    actors: [],
    verse: [],
    families: [],
    vars: {},
    outcome: 'active',
  };
  const v = d.vars;
  switch (d.bossId) {
    case 'snag':
      tangle(d, rng);
      break;
    case 'murk':
      v.lamp = lenient(d, 0.15) + (params.wideLamp ? 0.08 : 0);
      wisps(d, rng);
      break;
    case 'undertow':
      Object.assign(v, { boat: 0.5, vel: 0, current: rng() < 0.5 ? -1 : 1, turn: 3.5, spawn: 0, last: 0.5 });
      break;
    case 'famine':
      Object.assign(v, { spawn: 0, hunger: 0, last: 0.5 });
      break;
    case 'kraken_tax':
      Object.assign(v, { spawn: 0, lane: 1, slams: 0 });
      break;
    case 'heavy_swell':
      Object.assign(v, { tilt: 0, vel: 0, gust: 0, turn: 0, spawn: 1, brace: 0, pair: 0 });
      break;
    case 'rust_hook':
      Object.assign(v, { spawn: 0, guard: 2, combo: 0 });
      break;
    case 'leviathan':
      newVerse(d, d.phase === 1 ? 4 : 3, rng);
      break;
    case 'ledger_audit':
      Object.assign(v, { spawn: 0.3, cards: 0, reversed: 0 });
      newDecree(d, rng);
      break;
    case 'last_light':
      Object.assign(v, { oil: 1, gutter: 0, spawn: 0, beam: 0 });
      break;
    case 'abyssal_angler':
      Object.assign(v, { mode: 0, timer: 3, moved: 0 });
      eyes(d, rng);
      break;
  }
  return d;
}

function spawn(d: DuelState, actor: Partial<DuelActor>): DuelActor {
  const a: DuelActor = { id: d.nextId++, n: 0, x: 0.5, y: 0.5, vx: 0, vy: 0, t: 0, life: 0, ...actor };
  d.actors.push(a);
  return a;
}
const drop = (d: DuelState, a: DuelActor) => {
  d.actors = d.actors.filter((x) => x !== a);
};

function hit(d: DuelState) {
  d.done++;
  d.streak++;
  d.bestStreak = Math.max(d.bestStreak, d.streak);
  d.hitSeq++;
  if (d.done >= d.goal) d.outcome = 'won';
}
/** Returns false while the last mistake is still being forgiven. */
function hurt(d: DuelState): boolean {
  if (d.invuln > 0) return false;
  d.mistakes++;
  d.streak = 0;
  d.hurtSeq++;
  d.invuln = INVULN_SEC;
  if (d.mistakes >= d.maxMistakes) d.outcome = 'lost';
  return true;
}

/** A point at least `gap` from everything else in the scene and from the aim. */
function freeSpot(d: DuelState, gap: number, rng: () => number, fromAim = 0) {
  let best = { x: 0.5, y: 0.5 }, bestRoom = -Infinity;
  for (let i = 0; i < 24; i++) {
    const p = { x: 0.14 + rng() * 0.72, y: 0.34 + rng() * 0.42 };
    const room = Math.min(
      ...d.actors.map((a) => Math.hypot(a.x - p.x, a.y - p.y) - gap), dist(d, p) - fromAim,
    );
    if (room >= 0) return p;
    if (room > bestRoom) [best, bestRoom] = [p, room];
  }
  return best;
}
function drift(a: DuelActor, dt: number) {
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  if (a.x < 0.12 || a.x > 0.88) a.vx = Math.abs(a.vx) * (a.x < 0.5 ? 1 : -1);
  if (a.y < 0.34 || a.y > 0.78) a.vy = Math.abs(a.vy) * (a.y < 0.5 ? 1 : -1);
}
function heading(speed: number, rng: () => number) {
  const a = rng() * Math.PI * 2;
  return { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed };
}

// --- Barnacle Pete: cut the numbered knots in order ------------------------

function tangle(d: DuelState, rng: () => number) {
  d.actors = [];
  const count = d.phase === 2 ? 5 : 4;
  for (let n = 1; n <= count; n++) {
    spawn(d, { ...freeSpot(d, 0.17, rng), n, ...(d.phase > 0 ? heading(0.05 * d.speed, rng) : {}) });
  }
  d.vars.fuse = d.vars.fuseMax = lenient(d, 9) / d.speed;
}
/** The knot Pete's tangle lets you cut next. The last phase counts down instead of up. */
export function nextKnot(d: DuelState): DuelActor | undefined {
  return [...d.actors].sort((a, b) => (d.phase === 2 ? b.n - a.n : a.n - b.n))[0];
}
function snag(d: DuelState, dt: number, input: DuelInput, rng: () => number) {
  for (const a of d.actors) drift(a, dt);
  d.vars.fuse -= dt;
  if (d.vars.fuse <= 0) {
    hurt(d);
    tangle(d, rng);
    return;
  }
  if (!input.press) return;
  const knot = [...d.actors].sort((a, b) => dist(d, a) - dist(d, b))[0];
  if (!knot || dist(d, knot) > lenient(d, KNOT_RADIUS)) return;
  if (knot !== nextKnot(d)) {
    hurt(d);
    return;
  }
  drop(d, knot);
  hit(d);
  if (!d.actors.length) tangle(d, rng);
}

// --- Old Foggy: find the gold wisp with a lantern --------------------------

function wisps(d: DuelState, rng: () => number) {
  d.actors = [];
  spawn(d, { ...freeSpot(d, 0.2, rng, 0.25), n: 1 });
  for (let i = d.phase === 0 ? 2 : 4; i > 0; i--) spawn(d, { ...freeSpot(d, 0.16, rng, 0.2), n: 0 });
}
function murk(d: DuelState, dt: number, rng: () => number) {
  for (const a of d.actors) {
    const gap = dist(d, a);
    if (a.n && d.phase === 2 && gap < d.vars.lamp * 0.85) {
      const run = (0.14 * d.speed * dt) / Math.max(0.001, gap);
      a.x = clamp(a.x + (a.x - d.aimX) * run, 0.1, 0.9);
      a.y = clamp(a.y + (a.y - d.aimY) * run, 0.32, 0.8);
    }
    a.t = gap < lenient(d, WISP_RADIUS) ? a.t + dt : Math.max(0, a.t - dt);
    if (a.n && a.t >= FOCUS_SEC.wisp) {
      hit(d);
      wisps(d, rng);
      return;
    }
    if (!a.n && a.t >= lenient(d, FOCUS_SEC.decoy)) {
      hurt(d);
      Object.assign(a, freeSpot(d, 0.16, rng, 0.2), { t: 0 });
    }
  }
}
export const FOCUS_SEC = { wisp: 0.9, decoy: 0.35, eye: 0.95, wraith: 0.75, brute: 0.9 };

// --- Riptide Rita: steer through gates against a reversing current ---------

export const gateHalf = (d: DuelState) => lenient(d, d.phase === 2 ? 0.095 : 0.115);
function undertow(d: DuelState, dt: number, input: DuelInput, rng: () => number) {
  const v = d.vars;
  v.turn -= dt;
  if (v.turn <= 0) {
    v.turn = 3.5;
    v.current *= -1;
  }
  const steer = input.aimX === null ? input.steerX : clamp((input.aimX - 0.5) * 5, -1, 1);
  const pull = v.current * (0.34 + 0.1 * d.phase) * d.speed;
  v.vel += (steer * 1.6 + pull - v.vel * 2.2) * dt;
  v.boat = clamp(v.boat + v.vel * dt, 0.02, 0.98);
  v.spawn -= dt;
  if (v.spawn <= 0) {
    v.spawn = 1.7 / d.speed;
    v.last = clamp(v.last + (rng() < 0.5 ? -1 : 1) * (0.12 + rng() * 0.24), 0.14, 0.86);
    spawn(d, { x: v.last, life: 2.8 / d.speed, vx: d.phase > 0 ? (rng() < 0.5 ? -1 : 1) * 0.055 : 0 });
  }
  for (const a of [...d.actors]) {
    a.t += dt;
    a.x += a.vx * dt;
    if (a.x < 0.12 || a.x > 0.88) a.vx *= -1;
    if (a.t < a.life) continue;
    drop(d, a);
    if (Math.abs(a.x - v.boat) <= gateHalf(d)) hit(d);
    else hurt(d);
  }
}

// --- Famine Jack: net the fish, dodge the bones ----------------------------

/** Where something Jack threw is right now. */
export function thrownAt(a: DuelActor): { x: number; y: number; u: number } {
  const u = clamp(a.t / a.life, 0, 1);
  return {
    x: a.vx + (a.x - a.vx) * u + Math.sin(u * Math.PI) * a.vy,
    y: 0.24 + 0.6 * u * u - 0.16 * Math.sin(u * Math.PI),
    u,
  };
}
function famine(d: DuelState, dt: number, rng: () => number) {
  const v = d.vars;
  v.spawn -= dt;
  if (v.spawn <= 0) {
    v.spawn = (d.phase === 0 ? 1.05 : 0.98) / d.speed;
    const toss = (n: number, x: number) => spawn(d, {
      n, x, vx: 0.5 + (rng() - 0.5) * 0.1, life: 1.8 / d.speed,
      vy: d.phase === 2 ? (rng() < 0.5 ? -1 : 1) * 0.16 : 0,
    });
    const bone = rng() < (d.phase === 0 ? 0.28 : 0.2);
    v.last = clamp(v.last + (rng() - 0.5) * 0.8, 0.12, 0.88);
    toss(bone ? 0 : 1, v.last);
    if (!bone && d.phase > 0 && rng() < 0.45) toss(0, v.last > 0.5 ? v.last - 0.3 : v.last + 0.3);
  }
  for (const a of [...d.actors]) {
    a.t += dt;
    if (a.t < a.life) continue;
    drop(d, a);
    const caught = Math.abs(a.x - d.aimX) <= lenient(d, NET_HALF_WIDTH);
    if (caught && a.n) hit(d);
    else if (caught) hurt(d);
    else if (a.n) {
      d.streak = 0;
      if (++v.hunger >= 3) {
        v.hunger = 0;
        hurt(d);
      }
    }
  }
}

// --- Baron Tentacle: strike each arm in its gold window --------------------

export type ArmStage = 'rising' | 'gold' | 'sinking';
export function armStage(a: DuelActor): ArmStage {
  if (a.t < a.life) return 'rising';
  return a.vx ? 'sinking' : 'gold';
}
const goldWindow = (d: DuelState) => lenient(d, 0.62) / Math.sqrt(d.speed);
function kraken(d: DuelState, dt: number, input: DuelInput, rng: () => number) {
  const v = d.vars;
  if (input.aimX !== null) {
    const x = input.aimX;
    v.lane = KRAKEN_LANES.reduce((best, at, i) => (Math.abs(at - x) < Math.abs(KRAKEN_LANES[best] - x) ? i : best), 0);
  } else if (input.tap === 'left' || input.tap === 'right') {
    v.lane = clamp(v.lane + (input.tap === 'left' ? -1 : 1), 0, 3);
  }
  v.spawn -= dt;
  const free = [0, 1, 2, 3].filter((lane) => !d.actors.some((a) => a.n === lane));
  if (v.spawn <= 0 && d.actors.length < (d.phase === 0 ? 1 : 2) && free.length) {
    v.spawn = (d.phase === 0 ? 1.1 : 0.85) / d.speed;
    spawn(d, {
      n: free[Math.floor(rng() * free.length) % free.length],
      life: (0.75 + rng() * 0.6) / d.speed,
      vx: d.phase === 2 && rng() < 0.35 ? 1 : 0, // a feint never turns gold
    });
  }
  if (input.press) {
    const arm = d.actors.find((a) => a.n === v.lane);
    if (arm && armStage(arm) !== 'sinking') {
      drop(d, arm);
      if (armStage(arm) === 'gold') hit(d);
      else if (hurt(d)) v.slams++;
    }
  }
  for (const a of [...d.actors]) {
    a.t += dt;
    if (a.t < a.life + goldWindow(d)) continue;
    drop(d, a);
    if (!a.vx && hurt(d)) v.slams++;
  }
}

// --- Captain Swellbeard: keep the deck level and brace for waves -----------

function swell(d: DuelState, dt: number, input: DuelInput, rng: () => number) {
  const v = d.vars;
  v.brace = input.hold ? 1 : 0;
  v.turn -= dt;
  if (v.turn <= 0) {
    v.turn = 1.3 + rng() * 0.8;
    v.gust = (rng() < 0.5 ? -1 : 1) * (0.35 + rng() * 0.3 + d.phase * 0.14) * d.speed;
  }
  const steer = input.aimX === null ? input.steerX : clamp((input.aimX - 0.5) * 4, -1, 1);
  const grip = lenient(d, v.brace ? 0.5 : 2.8);
  v.vel += (1.5 * v.tilt + v.gust + steer * grip - v.vel * 1.3) * dt;
  v.tilt += v.vel * dt;
  if (Math.abs(v.tilt) >= 1) {
    hurt(d);
    v.tilt = v.vel = v.gust = 0;
    v.turn = 1;
  }
  v.spawn -= dt;
  if (v.spawn <= 0) {
    spawn(d, { life: 2.4 / d.speed });
    v.pair = d.phase === 2 && !v.pair ? 1 : 0;
    v.spawn = (v.pair ? 0.9 : 2.9) / d.speed;
  }
  for (const a of [...d.actors]) {
    a.t += dt;
    if (a.t < a.life) continue;
    drop(d, a);
    if (v.brace) hit(d);
    else hurt(d);
    v.vel += (rng() < 0.5 ? -1 : 1) * 0.35;
  }
}

// --- Tetanus Ned: guard the side each hook comes from ----------------------

function rust(d: DuelState, dt: number, input: DuelInput, rng: () => number) {
  const v = d.vars;
  if (input.tap) v.guard = DUEL_DIRS.indexOf(input.tap);
  else if (input.aimX !== null && input.aimY !== null) {
    const dx = input.aimX - 0.5, dy = (input.aimY - 0.55) * 0.8;
    if (Math.hypot(dx, dy) > 0.06) v.guard = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 0 : 1) : dy < 0 ? 2 : 3;
  }
  v.spawn -= dt;
  if (v.spawn <= 0) {
    const n = Math.floor(rng() * 4) % 4;
    const life = lenient(d, 1.25) / d.speed;
    // vx is the side a swing switches to, or -1 when it stays honest.
    spawn(d, { n, life, vx: d.phase > 0 && rng() < 0.35 ? (n + 1 + Math.floor(rng() * 3) % 3) % 4 : -1 });
    v.combo = d.phase === 2 ? (v.combo + 1) % 3 : 0;
    v.spawn = (d.phase === 2 && v.combo ? 0.68 : 1.2) / d.speed;
  }
  for (const a of [...d.actors]) {
    a.t += dt;
    if (a.vx >= 0 && a.t > a.life * 0.45) {
      a.n = a.vx;
      a.vx = -1;
      a.vy = 1; // switched, so the scene can flash it
    }
    if (a.t < a.life) continue;
    drop(d, a);
    if (v.guard === a.n) hit(d);
    else hurt(d);
  }
}

// --- Choog Sovereign: repeat the choir -------------------------------------

export const ANSWER_SEC = 4;
function newVerse(d: DuelState, length: number, rng: () => number) {
  d.verse = Array.from({ length }, () => Math.floor(rng() * 4) % 4);
  d.vars.credit = 0;
  sing(d);
}
function sing(d: DuelState) {
  Object.assign(d.vars, { mode: 0, step: 0, timer: 0.5, lit: -1 });
}
function choir(d: DuelState, dt: number, input: DuelInput, rng: () => number) {
  const v = d.vars;
  const note = lenient(d, d.phase === 1 ? 0.48 : 0.58) / d.speed;
  v.timer -= dt;
  if (v.mode === 0) {
    if (v.timer > 0) return;
    if (v.lit >= 0) {
      v.lit = -1;
      v.timer = 0.16;
      v.step++;
    } else if (v.step < d.verse.length) {
      v.lit = d.verse[v.step];
      v.timer = note;
    }
    if (v.step >= d.verse.length) Object.assign(v, { mode: 1, step: 0, timer: ANSWER_SEC, lit: -1 });
    return;
  }
  if (v.timer < ANSWER_SEC - 0.22) v.lit = -1;
  let pad = input.tap ? DUEL_DIRS.indexOf(input.tap) : -1;
  if (pad < 0 && input.press && input.aimX !== null && input.aimY !== null) {
    pad = CHOIR_PADS.findIndex((p) => Math.hypot(p.x - input.aimX!, p.y - input.aimY!) < 0.13);
  }
  if (pad < 0 && v.timer > 0) return;
  const expected = d.phase === 2 ? d.verse[d.verse.length - 1 - v.step] : d.verse[v.step];
  if (pad !== expected) {
    hurt(d);
    sing(d);
    v.timer = 0.9;
    return;
  }
  v.lit = pad;
  v.timer = ANSWER_SEC;
  v.step++;
  // A replayed verse does not pay out twice for the notes already sung.
  if (v.step > v.credit) {
    v.credit = v.step;
    hit(d);
  }
  if (v.step >= d.verse.length) {
    newVerse(d, d.verse.length + 1, rng);
    v.timer = 0.8;
  }
}

// --- Comptroller Vane: sort the catch against his decree -------------------

function newDecree(d: DuelState, rng: () => number) {
  const pool = FAMILIES.filter((f) => !d.families.includes(f));
  const take = () => pool.splice(Math.floor(rng() * pool.length) % pool.length, 1)[0];
  d.families = d.phase === 1 || d.phase === 3 ? [take(), take()] : [take()];
  d.vars.reversed = d.phase === 2 ? 1 : d.phase === 3 ? 1 - d.vars.reversed : 0;
}
export function shouldSeize(d: DuelState, card: DuelActor): boolean {
  const listed = d.families.includes(V2_FISH_BY_ID[card.speciesId!].family);
  return d.vars.reversed ? !listed : listed;
}
function audit(d: DuelState, dt: number, input: DuelInput, rng: () => number) {
  const v = d.vars;
  const card = d.actors[0];
  if (!card) {
    v.spawn -= dt;
    if (v.spawn > 0) return;
    const listed = rng() < 0.5;
    const pool = V2_FISH_LIST.filter((f) => d.families.includes(f.family) === listed);
    spawn(d, {
      speciesId: pool[Math.floor(rng() * pool.length) % pool.length].id,
      life: lenient(d, d.phase === 0 ? 3 : 2.8) / d.speed,
    });
    return;
  }
  card.t += dt;
  const side = input.tap === 'left' || input.tap === 'right' ? input.tap
    : input.press && input.aimX !== null ? (input.aimX < 0.5 ? 'left' : 'right') : null;
  if (!side && card.t < card.life) return;
  if (side && (side === 'left') === shouldSeize(d, card)) hit(d);
  else hurt(d);
  drop(d, card);
  v.stamp = side === 'left' ? -1 : side === 'right' ? 1 : 0;
  v.spawn = 0.35;
  if (++v.cards % (d.phase === 3 ? 3 : 4) === 0) {
    newDecree(d, rng);
    v.spawn = 1.3;
  }
}

// --- The Drowned Ledger: burn back the wraiths before the oil runs dry -----

/** Where a wraith appears in the scene. Shared by the beam test and the renderer. */
export function wraithAt(d: DuelState, a: DuelActor): { x: number; y: number; z: number } {
  const z = clamp(a.t / a.life, 0, 1);
  const weave = d.phase === 1 || d.phase === 3 ? Math.sin(a.t * 2 + a.id) * 0.1 : 0;
  return { x: 0.5 + (a.x + weave - 0.5) * (0.6 + 0.4 * z), y: 0.28 + 0.5 * z ** 1.5, z };
}
export const needsBurn = (a: DuelActor) => (a.n === 2 ? FOCUS_SEC.brute : FOCUS_SEC.wraith);
function lastLight(d: DuelState, dt: number, input: DuelInput, rng: () => number) {
  const v = d.vars;
  v.gutter = Math.max(0, v.gutter - dt);
  v.beam = input.hold && v.gutter <= 0 && v.oil > 0 ? 1 : 0;
  v.oil = clamp(v.oil + (v.beam ? -0.3 : 0.24) * dt, 0, 1);
  if (v.beam && v.oil <= 0) v.gutter = 1.6;
  v.spawn -= dt;
  if (v.spawn <= 0) {
    v.spawn = (d.phase < 2 ? 1.55 : 1.9) / d.speed;
    spawn(d, { x: 0.12 + rng() * 0.76, life: 5.6 / d.speed, n: d.phase >= 2 && rng() < 0.3 ? 2 : 1 });
  }
  for (const a of [...d.actors]) {
    a.t += dt;
    const at = wraithAt(d, a);
    if (v.beam && Math.abs(at.x - d.aimX) < lenient(d, 0.08) && Math.abs(at.y - d.aimY) < lenient(d, 0.14)) {
      a.vy += dt; // seconds burned
    }
    if (a.vy >= needsBurn(a)) {
      drop(d, a);
      if (a.n === 2) {
        for (const side of [-0.13, 0.13]) spawn(d, { n: 1, x: clamp(a.x + side, 0.08, 0.92), t: a.t * 0.55, life: a.life });
      }
      hit(d);
    } else if (a.t >= a.life) {
      drop(d, a);
      hurt(d);
    }
  }
}

// --- The Angler Below: strike open eyes, freeze when the false sun flares --

function eyes(d: DuelState, rng: () => number) {
  const top = (n: number, want: number) => {
    while (d.actors.filter((a) => a.n === n).length < want) {
      spawn(d, { ...freeSpot(d, 0.17, rng, 0.18), n, ...(d.phase === 3 ? heading(0.045 * d.speed, rng) : {}) });
    }
  };
  top(1, 2);
  if (d.phase > 0) top(0, 2);
}
export const SUN = { dark: 0, warning: 1, flare: 2 } as const;
function angler(d: DuelState, dt: number, input: DuelInput, travelled: number, rng: () => number) {
  const v = d.vars;
  v.timer -= dt;
  if (v.timer <= 0) {
    v.mode = (v.mode + 1) % 3;
    v.moved = 0;
    v.timer = v.mode === SUN.warning ? lenient(d, d.phase >= 2 ? 0.55 : 0.8)
      : v.mode === SUN.flare ? 1.3 : 1.7 + rng() * 1.5;
  }
  if (v.mode === SUN.flare) {
    // A beat of grace lets a hand settle; after that the sun sees every twitch.
    if (v.timer < 1.15) v.moved += travelled;
    if (v.moved > 0.025 || (v.timer < 1.15 && input.press)) {
      hurt(d);
      Object.assign(v, { mode: SUN.dark, moved: 0, timer: 2.4 });
    }
    return;
  }
  for (const a of [...d.actors]) {
    drift(a, dt);
    a.t = dist(d, a) < lenient(d, EYE_RADIUS) ? a.t + dt : Math.max(0, a.t - dt);
    if (a.n && a.t >= FOCUS_SEC.eye) {
      drop(d, a);
      hit(d);
      eyes(d, rng);
    } else if (!a.n && a.t >= lenient(d, FOCUS_SEC.decoy)) {
      drop(d, a);
      hurt(d);
      eyes(d, rng);
    }
  }
}

/** Advances a duel by `dt` seconds, at most DUEL_STEP_SEC at a time. Returns a new state. */
export function stepDuel(state: DuelState, dt: number, input: DuelInput, rng: () => number): DuelState {
  if (state.outcome !== 'active') return state;
  const d: DuelState = {
    ...state, actors: state.actors.map((a) => ({ ...a })), vars: { ...state.vars },
  };
  d.elapsed += dt;
  d.invuln = Math.max(0, d.invuln - dt);

  const speed = AIM_SPEED[d.bossId];
  const from = { x: d.aimX, y: d.aimY };
  if (speed !== undefined) {
    if (input.aimX !== null && input.aimY !== null) {
      const dx = input.aimX - d.aimX, dy = input.aimY - d.aimY;
      const k = Math.min(1, (speed * dt) / Math.max(1e-6, Math.hypot(dx, dy)));
      d.aimX += dx * k;
      d.aimY += dy * k;
    } else {
      const step = Math.min(speed, 0.85) * dt;
      d.aimX += input.steerX * step;
      d.aimY += input.steerY * step;
    }
    d.aimX = clamp(d.aimX, 0.04, 0.96);
    d.aimY = clamp(d.aimY, 0.27, 0.92);
  }
  if (d.elapsed < DUEL_INTRO_SEC) return d;
  d.timeLeft = Math.max(0, d.timeLeft - dt);
  if (d.timeLeft === 0) {
    d.outcome = 'lost';
    return d;
  }
  switch (d.bossId) {
    case 'snag': snag(d, dt, input, rng); break;
    case 'murk': murk(d, dt, rng); break;
    case 'undertow': undertow(d, dt, input, rng); break;
    case 'famine': famine(d, dt, rng); break;
    case 'kraken_tax': kraken(d, dt, input, rng); break;
    case 'heavy_swell': swell(d, dt, input, rng); break;
    case 'rust_hook': rust(d, dt, input, rng); break;
    case 'leviathan': choir(d, dt, input, rng); break;
    case 'ledger_audit': audit(d, dt, input, rng); break;
    case 'last_light': lastLight(d, dt, input, rng); break;
    case 'abyssal_angler':
      angler(d, dt, input, Math.hypot(d.aimX - from.x, d.aimY - from.y), rng);
      break;
  }
  return d;
}

/** What a won round does to the catch, by mistakes made. */
export const DUEL_RESULTS = [
  { label: 'Flawless Round', factor: 1.25 },
  { label: 'Clean Round', factor: 1.1 },
  { label: 'Scrappy Round', factor: 1 },
] as const;
export const duelResult = (mistakes: number) =>
  DUEL_RESULTS[clamp(mistakes, 0, DUEL_RESULTS.length - 1)];

export function validateDuel(d: DuelState): boolean {
  return (
    Object.hasOwn(GOALS, d.bossId) && Array.isArray(d.actors) && Array.isArray(d.verse) &&
    d.actors.every((a) => a.speciesId === undefined || Object.hasOwn(V2_FISH_BY_ID, a.speciesId)) &&
    (d.bossId !== 'ledger_audit' || d.families.length > 0) &&
    [d.phase, d.speed, d.ease, d.elapsed, d.timeLeft, d.goal, d.done, d.mistakes, d.maxMistakes, d.aimX, d.aimY,
      ...Object.values(d.vars)].every(Number.isFinite)
  );
}
