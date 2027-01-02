// The angler's view: the cast over the shoulder, the bass in the water, and the fight.
// It acts out what the game reports and decides nothing. The fight happens wherever the fish was hooked.
import { depthOf, EYE_HEIGHT, metresOut, powerFor, TILT } from '../../fishing/casting';
import type { TemptFish } from '../../fishing/tempt';
import { BASS_LENGTH, buildBass, createBassPainter, restPose, type BassMesh } from './bass';
import {
  clamp, createSeaView, DEG, FOAM, INK, lerp, rgb, rnd, smooth, TAU, V, WHITE, type Ramp, type SeaLook, type Vec,
} from './seaView';

export type SceneSound = 'splash' | 'slap' | 'drag';

/** A cast before it lands. Spots are fractions of the scene, as the game keeps them. */
export interface SceneCast {
  phase: 'pull' | 'whip' | 'fly';
  /** Seconds into the throw, on the CAST_TIMES clock. */
  clock: number;
  power: number;
  mark?: { x: number; y: number; onFish: boolean; onSnout: boolean };
  flight?: { x: number; y: number; z: number };
}
export interface SceneFish {
  id: number;
  x: number;
  y: number;
  dir: -1 | 1;
  size: number;
  mode?: TemptFish['mode'];
}
/** The parts of a live fight that show. */
export interface SceneFight {
  fishDir: -1 | 1;
  playerPull: -1 | 0 | 1;
  /** Across the view, 0 to 1. */
  x: number;
  progress: number;
  pumpSeq: number;
  turning: boolean;
  /** Caught in a snag. */
  struggling: boolean;
}
export interface SceneInput {
  fish: readonly SceneFish[];
  fight: SceneFight | null;
  /** The hooked or biting fish, so it keeps its size and place. */
  biterId: number | null;
  /** Paints the fish still in the water as flat shapes of this color, which give away only size and movement. */
  shadow: number;
  /** The bait, once it is on the water. */
  bait: { x: number; y: number } | null;
  /** Time left to strike, 1 to 0, or null when nothing has bitten. */
  biteLeft: number | null;
  cast: SceneCast | null;
  /** The catch is being shown off. */
  landed: boolean;
  lineColor: string;
  /** Reduced motion: no shake, roll, kicks or acrobatics. */
  calm: boolean;
}
export interface Spot { x: number; y: number; scale: number }

/** A value that overshoots and settles, so nothing ever stops dead. */
class Spring {
  d = 0;
  to: number;
  constructor(public v = 0, public k = 160, public c = 13) { this.to = v; }
  step(dt: number) { this.d += ((this.to - this.v) * this.k - this.d * this.c) * dt; this.v += this.d * dt; return this.v; }
  set(v: number) { this.v = this.to = v; this.d = 0; }
}
const near = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
const flip = (rate: number, t: number) => (Math.sin(t * rate * TAU) > 0 ? 1 : -1);
const ramp = (...c: string[]): Ramp => c.map(rgb);

const CORK = ramp('#a87442', '#d9a868', '#f2d3a0'), COAT = ramp('#b9791a', '#f0b42c', '#ffe080');
const SKIN = ramp('#b8714f', '#e0a078', '#f8cfae'), STEEL = ramp('#4d5f78', '#8a9cb4', '#dfe9f2');
const GOLD = rgb('#ffcf3a'), GREEN = rgb('#86dc39'), RED = rgb('#ec3747'), SHADE = rgb('#0f3a52'), TROUGH = rgb('#14465e');

type CastKey = [at: number, up: number, grip: Vec, yaw: number, pitch: number, roll: number, forward: number];
// Over the shoulder and out. Rod angle in degrees, where 180 points straight back.
const CAST: readonly CastKey[] = [
  [0, 36, [0.15, -0.37, 0.8], 0, 0, 0, 0],
  [0.16, 20, [0.13, -0.42, 0.88], -0.02, -0.03, 0, 0.05],
  [0.62, 138, [0.25, -0.02, 0.56], 0.15, 0.1, -0.06, -0.16],
  [0.84, 160, [0.27, 0.05, 0.5], 0.18, 0.13, -0.08, -0.22],
  [0.94, 148, [0.26, 0.05, 0.54], 0.14, 0.11, -0.06, -0.12],
  [1.13, 34, [0.1, -0.13, 0.94], -0.05, -0.07, 0.04, 0.3],
  [1.27, -7, [0.07, -0.33, 1], -0.05, -0.09, 0.03, 0.34],
  [1.55, 14, [0.11, -0.38, 0.9], -0.02, -0.02, 0, 0.12],
  [2.0, 30, [0.15, -0.37, 0.8], 0, 0, 0, 0],
];
/** When the rod is fully back, when it whistles forward, and when the line goes. */
export const CAST_TIMES = { wound: 0.84, whoosh: 0.95, release: 1.07 } as const;
/** How far through the wind-up a pull of this strength has got. */
export const windUp = (power: number) => CAST_TIMES.wound * power ** 0.75;
/** Moves the throw on. However short the pull, the rod goes right back before it comes forward. */
export const swing = (clock: number, dt: number) => clock + dt * (clock < CAST_TIMES.wound ? 3.4 : 1);

function castAt(t: number) {
  let i = 0;
  while (i < CAST.length - 2 && t > CAST[i + 1][0]) i++;
  const a = CAST[i], b = CAST[i + 1], q = clamp((t - a[0]) / (b[0] - a[0]));
  // The throw gathers speed all the way through instead of easing off.
  const k = i === 4 ? q ** 1.7 : i === 5 ? 1 - (1 - q) ** 2 : smooth(q);
  return {
    up: lerp(a[1], b[1], k) * DEG, grip: V.lerp(a[2], b[2], k),
    yaw: lerp(a[3], b[3], k), pitch: lerp(a[4], b[4], k), roll: lerp(a[5], b[5], k), z: lerp(a[6], b[6], k),
  };
}

type MoveId = 'strike' | 'run' | 'tailwalk' | 'dive' | 'leap' | 'thrash' | 'roll' | 'lift';
interface Springs { yaw: Spring; pitch: Spring; roll: Spring; bend: Spring; arch: Spring; twist: Spring; jaw: Spring; gill: Spring }
interface Act { S: Springs; from: number; wave: number; pace: number; slow: number; hang: number }
interface Move {
  time: number;
  blend: number;
  tension: number;
  /** How far a pump drags its head out of the water. */
  heave?: number;
  /** Height in metres, so a move is the same jump at any distance. */
  y: (k: number, t: number, from: number) => number;
  go: (a: Act, k: number, t: number, D: number) => void;
}
// `k` runs 0 to 1 through a move, `t` is seconds into it and D is the way it is heading, -1 or 1.
const MOVES: Record<MoveId, Move> = {
  strike: { // straight up through the surface, mouth first
    time: 1.15, blend: 0.05, tension: 0.7,
    y: (k) => (k < 0.5 ? lerp(-1.5, 0.95, Math.sin(k * Math.PI)) : lerp(0.95, -0.45, ((k - 0.5) * 2) ** 2)),
    go(a, k, t, D) {
      const { S } = a;
      S.pitch.to = k < 0.55 ? 88 * DEG : lerp(88, -5, (k - 0.55) / 0.45) * DEG; S.yaw.to = Math.PI + D * (0.35 - k * 1.5); S.roll.to = D * k * 1.1;
      S.jaw.to = t < 0.3 ? 1.25 : 0.55; S.gill.to = 1; a.wave = 0.3; S.bend.to = t > 0.3 ? flip(3.4, t) * 1.5 : 0.25; S.arch.to = k > 0.4 ? -0.7 : 0.5;
    },
  },
  run: { // bolting, just under the surface
    time: 1.7, blend: 0.3, tension: 1, heave: 1,
    y: (_, t) => -0.14 + Math.sin(t * 12.7) * 0.07,
    go(a, k, t, D) {
      const { S } = a;
      S.yaw.to = D * lerp(100, 62, k) * DEG + (D < 0 ? TAU : 0); S.pitch.to = Math.sin(t * 9) * 0.14; S.roll.to = D * 0.45 + Math.sin(t * 7) * 0.25;
      S.bend.to = Math.sin(t * 13) * 0.35; S.arch.to = 0.1; S.jaw.to = 0.35; S.gill.to = 0.2; a.wave = 1.05; a.pace = 27;
    },
  },
  tailwalk: { // up on its tail, shaking its head to throw the hook
    time: 2.3, blend: 0.22, tension: 0.8, heave: 0.25,
    y: (_, t) => 0.42 + Math.abs(Math.sin(t * 6.4)) * 0.3,
    go(a, _, t, D) {
      const { S } = a, f = flip(2.7, t);
      S.pitch.to = (76 + 16 * Math.sin(t * 12)) * DEG; S.yaw.to = Math.PI + f * 0.75 + D * 0.25; S.roll.to = -f * 0.45; S.twist.to = f * 0.55;
      S.bend.to = f * 1.95; S.arch.to = Math.sin(t * 8.5) * 0.8; S.jaw.to = 0.75 + f * 0.35; S.gill.to = 1.15; a.wave = 0.55; a.pace = 24;
    },
  },
  dive: { // over it goes: tail in the air, straight down
    time: 1.05, blend: 0.16, tension: 1,
    y: (k, _, from) => (k < 0.3 ? lerp(from, 0.5, k / 0.3) : lerp(0.5, -2, ((k - 0.3) / 0.7) ** 1.3)),
    go(a, k, _, D) {
      const { S } = a;
      S.pitch.to = lerp(20, -88, clamp(k * 2.4)) * DEG; S.yaw.to = D * 100 * DEG + (D < 0 ? TAU : 0); S.roll.to = D * 0.4; S.twist.to = 0;
      S.bend.to = D * 0.7; S.arch.to = k < 0.45 ? 1.5 : -0.3; S.jaw.to = 0.2; S.gill.to = 0; a.wave = 1; a.pace = 26;
    },
  },
  leap: { // the big one
    time: 1.55, blend: 0, tension: 0.45,
    y: (k) => -1.3 + Math.sin(clamp(k * 1.06) * Math.PI) * 2.7,
    go(a, k, _, D) {
      const { S } = a;
      S.pitch.to = lerp(82, -70, smooth(k)) * DEG; S.yaw.to = Math.PI + D * lerp(-55, 35, k) * DEG; S.roll.to = D * smooth((k - 0.16) / 0.62) * TAU; S.twist.to = D * Math.sin(k * 9) * 0.8;
      const snap = k < 0.24 ? 0.4 : k < 0.42 ? -2.25 : k < 0.58 ? 2.35 : k < 0.74 ? -2.1 : 0.6;
      S.bend.to = snap * D; S.arch.to = k < 0.3 ? -0.6 : k < 0.5 ? 1.5 : k < 0.72 ? -1.4 : 0.3; S.jaw.to = 1.15; S.gill.to = 1; a.wave = 0.35; a.pace = 20;
      a.slow = k > 0.34 && k < 0.66 ? 0.5 : 1;
    },
  },
  thrash: { // side on and furious, going nowhere fast
    time: 1.9, blend: 0.25, tension: 1, heave: 1,
    y: (_, t) => -0.04 + Math.sin(t * 15) * 0.1,
    go(a, _, t, D) {
      const { S } = a;
      S.pitch.to = -12 * DEG + Math.sin(t * 8) * 0.3; S.yaw.to = Math.PI - D * 1.35; S.jaw.to = 0.45; S.arch.to = 0.7 * Math.sin(t * 6); S.bend.to = flip(4.4, t) * 1.8; S.roll.to = D * 0.9 * Math.sin(t * 5);
      S.twist.to = Math.sin(t * 11) * 0.7; S.gill.to = 0.5; a.wave = 0.85; a.pace = 25;
    },
  },
  roll: { // wrapping itself up in the line
    time: 1.35, blend: 0.2, tension: 0.9, heave: 0.3,
    y: (_, t) => 0.06 + Math.sin(t * 14) * 0.13,
    go(a, k, t, D) {
      const { S } = a;
      S.pitch.to = 14 * DEG; S.yaw.to = Math.PI - D * (0.95 + Math.sin(t * 6) * 0.25); S.roll.to = -D * smooth(k) * TAU * 2;
      S.bend.to = Math.sin(t * 15) * 1.3; S.arch.to = Math.cos(t * 12) * 0.8; S.twist.to = -D * 0.9; S.jaw.to = 0.7; S.gill.to = 0.7; a.wave = 0.5; a.pace = 22;
    },
  },
  lift: { // out of the water and in your face, still kicking
    time: Infinity, blend: 0.35, tension: 0.75,
    y: (_, __, from) => from,
    go(a, _, t) {
      const { S } = a;
      a.hang = smooth(t / 0.55);
      const fight = Math.max(Math.exp(-t * 0.55), Math.sin(t * 1.9) > 0.35 ? 0.72 : 0.14);
      S.pitch.to = 90 * DEG; S.yaw.to = Math.PI + Math.sin(t * 1.35) * (0.35 + 0.75 * Math.exp(-t * 0.4)); S.roll.to = Math.sin(t * 2.3) * 0.16; S.twist.to = Math.sin(t * 7) * fight * 0.5;
      S.bend.to = flip(2.5, t) * 1.75 * fight; S.arch.to = Math.sin(t * 5.1) * 0.75 * fight; S.jaw.to = 0.5 + 0.35 * Math.sin(t * 5); S.gill.to = 0.3 + 0.7 * Math.max(0, Math.sin(t * 5)); a.wave = 0.35 * fight; a.pace = 14;
    },
  },
};
/** Every move once, in a new order, so no fight repeats itself or leaves one out for long. */
function deal(after: MoveId, calm: boolean): MoveId[] {
  if (calm) return ['run', 'thrash'];
  const moves: MoveId[] = ['tailwalk', 'dive', 'thrash', 'roll', 'run'];
  for (let i = moves.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [moves[i], moves[j]] = [moves[j], moves[i]];
  }
  if (moves[0] === after) moves.push(moves.shift()!);
  return moves;
}

/** Where a beaten fish ends up. */
const AT_BOAT = 3.35;
const ROD_LENGTH = 2.25;
const REST = { grip: [0.15, -0.37, 0.8] as Vec, up: 36 * DEG, az: -4 * DEG };
/** How far to zoom in so that a fish this far away still fills its share of the view. */
const zoomFor = (z: number) => clamp((z / 4.3) ** 0.78, 1, 2.4);

interface Swimmer { at: Vec; yaw: number; pose: ReturnType<typeof restPose>; size: number; mesh: BassMesh; due: number; seen: boolean; ph: number }
type Mode = 'idle' | 'cast' | 'wait' | 'fight' | 'lift' | 'release' | 'lost';

export function createAnglerScene(W: number, H: number) {
  const view = createSeaView(W, H);
  let { K, HAND_F, buf } = view;
  const { cam, px, disc, stroke, toCam, flat, flatHand, handToWorld, worldToHand, project, ring, spray, splash } = view;
  let paintBass = createBassPainter(view);
  /** The rod, reel and hands are close up, so they get a finer picture of their own. */
  const hands = createSeaView(W, H);
  const sounds: [SceneSound, number][] = [];
  const play = (sound: SceneSound, volume = 1) => { if (sounds.length < 8) sounds.push([sound, volume]); };

  let input: SceneInput | null = null, mode: Mode = 'idle';
  let time = 0, clock = 0, scale = 1, hitStop = 0, shake = 0;
  let lens: { x: number; y: number; r: number; life: number; v: number }[] = [];
  const jolt = (n: number) => { shake = Math.max(shake, n); };

  /** A spot on the game's water, in metres. It lies exactly under that part of a resting view. */
  const water = (x: number, y: number): Vec => { const z = metresOut(y); return [(x - 0.5) * (W / HAND_F) * depthOf(z), 0, z]; };
  /** Where to stand so that something `z` metres out shows at `x` across the view. */
  const acrossAt = (x: number, z: number) => {
    const ahead = z - cam.at[2];
    return cam.at[0] + ahead * Math.tan(cam.yaw + Math.atan((x - 0.5) * W / cam.f));
  };

  // ---------- the others in the water ----------
  const pool = new Map<number, Swimmer>();
  const sizeOf = (f: SceneFish) => f.size * (0.7 + 0.22 * powerFor(f.y));
  function stepPool(dt: number, scene: SceneInput) {
    for (const s of pool.values()) s.seen = false;
    for (const f of scene.fish) {
      const biting = scene.biteLeft !== null && f.id === scene.biterId, to = water(f.x, f.y);
      let s = pool.get(f.id);
      if (!s) {
        const pose = restPose();
        s = { at: [to[0], -0.34, to[2]], yaw: f.dir * Math.PI / 2, pose, size: sizeOf(f), mesh: buildBass(pose, sizeOf(f)), due: 0, seen: true, ph: rnd(TAU) };
        pool.set(f.id, s);
      }
      s.seen = true;
      const e = 1 - Math.exp(-9 * dt), vx = (to[0] - s.at[0]) * e, vz = (to[2] - s.at[2]) * e, quick = Math.hypot(vx, vz) / Math.max(dt, 1e-4);
      const mode = f.mode ?? 'swim';
      // The rest keep their heads down while one of them is fighting.
      const deep = scene.fight ? -1.15 : biting ? -0.85 : mode === 'windup' ? -1.05 : mode === 'lunge' ? -0.5 : mode === 'nibble' ? -0.2 : -0.34 + Math.sin(time + s.ph) * 0.05;
      s.at[0] += vx; s.at[2] += vz; s.at[1] += (deep - s.at[1]) * (1 - Math.exp((mode === 'windup' || biting ? -7 : -2.5) * dt));
      const heading = quick > 0.5 ? Math.atan2(vx, vz) : f.dir * (Math.PI / 2 + Math.sin(time * 0.5 + s.ph) * 0.35);
      s.yaw += (near(s.yaw, heading) - s.yaw) * (1 - Math.exp(-5 * dt));
      s.size = sizeOf(f);
      s.due -= dt;
      if (s.due > 0) continue;
      const wound = mode === 'windup' || mode === 'lunge' || biting, ease = (from: number, v: number) => lerp(from, v, 0.4);
      s.due = mode === 'swim' ? 1 / 12 : 1 / 20;
      Object.assign(s.pose, {
        yaw: s.yaw, phase: time * (quick > 1 || wound ? 17 : 7) + s.ph, flap: time * 4,
        wave: ease(s.pose.wave, wound || quick > 1 ? 0.85 : 0.4), roll: Math.sin(time * 0.8 + s.ph) * 0.1,
        pitch: ease(s.pose.pitch, wound ? 60 * DEG : mode === 'swim' ? 0 : 0.22), jaw: ease(s.pose.jaw, wound ? 0.7 : mode === 'nibble' ? 0.45 : 0.1),
        bend: biting ? flip(5, time) * 1.4 : ease(s.pose.bend, mode === 'stalk' ? Math.sin(time * 2.5) * 0.4 : 0),
      });
      s.mesh = buildBass(s.pose, s.size);
      if (biting) spray([s.at[0], 0.02, s.at[2]], [0, 1.6, 0], 0.8, 2, 2.2);
    }
    for (const [id, s] of pool) if (!s.seen) pool.delete(id);
  }

  // ---------- the one on the line ----------
  const S: Springs = {
    yaw: new Spring(0, 130, 15), pitch: new Spring(0, 150, 15), roll: new Spring(0, 120, 13), bend: new Spring(0, 420, 17),
    arch: new Spring(0, 260, 16), twist: new Spring(0, 200, 14), jaw: new Spring(0, 500, 26), gill: new Spring(0, 400, 22),
  };
  const act: Act = { S, from: 0, wave: 0.35, pace: 5, slow: 1, hang: 0 };
  const pose = restPose(), at: Vec = [0, -2, 6];
  let hero = false, heroSize = 1, mesh = buildBass(pose), heldAt = -1, tailWas: Vec | null = null, lastY = -1, splashWait = 0;
  let start: Vec = [0, 0, 5];
  const hooked = () => V.add(at, mesh.mouth);
  const fight = {
    move: 'strike' as MoveId, dir: 1 as -1 | 1, t: 0, z: 5, far: 6, x: 0.5, age: 0, pumps: 0, good: 0, tug: 0, tugAt: -9, progress: 22, next: [] as MoveId[],
  };
  const leaning = () => input?.fight?.playerPull ?? 0;
  const strain = () => clamp(MOVES[fight.move].tension + (fight.good > 0 ? 0.08 : leaning() === -fight.dir ? 0 : -0.12));

  function enter(move: MoveId, dir = fight.dir) {
    act.from = at[1]; act.slow = 1;
    Object.assign(fight, { move, dir, t: 0 });
    // Whole turns are dropped so the next roll starts from where this one ended up.
    for (const s of [S.roll, S.yaw]) {
      const n = Math.round((s.v - (s === S.yaw ? Math.PI : 0)) / TAU) * TAU;
      s.v -= n; s.to -= n;
    }
    S.twist.to = 0;
    if (move === 'leap') { at[1] = lastY = -1.3; S.pitch.set(80 * DEG); S.yaw.set(Math.PI - dir * 55 * DEG); S.roll.set(0); }
    if (move === 'strike') { S.pitch.set(85 * DEG); S.yaw.set(Math.PI + dir * 0.35); S.roll.set(0); S.bend.set(0); S.jaw.set(1); }
  }
  function hookIt(scene: SceneInput, live: SceneFight) {
    const biter = scene.biterId === null ? undefined : pool.get(scene.biterId), resumed = time === 0;
    // A fight already under way when the view opens carries on without the strike.
    const from = resumed && scene.bait ? water(scene.bait.x, scene.bait.y) : bait.p, z = Math.max(AT_BOAT + 0.4, from[2]);
    const won = clamp(live.progress / 100, 0, 0.9);
    heroSize = biter?.size ?? 0.95;
    hero = true; heldAt = -1; tailWas = null; act.hang = 0;
    Object.assign(fight, {
      z, far: (z - won * AT_BOAT) / (1 - won), x: clamp(project(from)[0] / W), age: 0, pumps: live.pumpSeq, good: 0, tug: 0, tugAt: -9, progress: live.progress, next: [],
    });
    at[0] = from[0]; at[1] = lastY = -1.5; at[2] = z;
    for (const s of Object.values(S) as Spring[]) s.set(0);
    if (resumed) return enter('run', live.fishDir);
    enter('strike', live.fishDir);
    if (!scene.calm) { hitStop = 0.09; jolt(9); eye.zoom.d += 2.4; }
    rod.up.d += 9;
    splash(from[0], z, 0.8); play('splash', 0.9);
  }
  function stepFight(dt: number, scene: SceneInput, live: SceneFight) {
    const d = fight;
    d.t += dt; d.age += dt;
    d.good = Math.max(0, d.good - dt); d.tug = Math.max(0, d.tug - dt / 0.42);
    const airborne = d.move === 'leap' || d.move === 'dive' || d.move === 'strike';
    if (live.struggling && d.move !== 'thrash') enter('thrash', live.fishDir);
    else if (d.t >= MOVES[d.move].time || live.fishDir !== d.dir && !airborne) {
      if (d.move === 'strike') enter('run', live.fishDir);
      else if (d.move === 'dive' && !scene.calm) enter('leap', live.fishDir);
      else {
        if (!d.next.length) d.next = deal(d.move, scene.calm);
        enter(d.next.shift()!, live.fishDir);
      }
    }
    const m = MOVES[d.move], D = d.dir, k = clamp(d.t / m.time);
    m.go(act, k, d.t, D);

    if (live.pumpSeq > d.pumps) {
      d.good = 0.2;
      rod.up.d += 3.4; rod.crank += 2.2; eye.z.d += 0.25;
      S.bend.d += flip(3, time) * 9;
      if (m.heave && time - d.tugAt > 0.55) {
        // Every so often a pump drags its head right up out of the water.
        d.tug = m.heave; d.tugAt = time;
        if (Math.abs(at[1]) < 0.5) { splash(at[0], at[2], 0.4 * heroSize); play('splash', 0.35); jolt(3); }
      }
    }
    d.pumps = live.pumpSeq; d.progress = live.progress;
    d.z += (lerp(d.far, AT_BOAT, clamp(live.progress / 100)) - d.z) * (1 - Math.exp(-5 * dt));
    d.x += (clamp(live.x, 0.15, 0.85) - d.x) * (1 - Math.exp(-(d.age < 1 ? 3 : 10) * dt));
    const h = Math.sin(d.tug * Math.PI) ** 0.7 * (m.heave ?? 0);
    if (h > 0.01) {
      S.pitch.to = lerp(S.pitch.to, 52 * DEG, h); S.yaw.to = lerp(S.yaw.to, Math.PI - D * 0.45, h * 0.8);
      S.jaw.to = lerp(S.jaw.to, 1.1, h); S.arch.to = lerp(S.arch.to, -0.9, h); S.gill.to = Math.max(S.gill.to, h);
    }
    const e = m.blend ? smooth(d.t / m.blend) : 1;
    at[0] = acrossAt(d.x, d.z); at[2] = d.z;
    at[1] = lerp(act.from, m.y(k, d.t, act.from) * (d.move === 'dive' ? 1 : lerp(1, heroSize, 0.6)), e) + h * 0.3;

    if (d.move === 'run' && Math.random() < dt * 40) { ring(at[0], at[2], 0.55, 0.7, 0.7); spray([at[0], 0.02, at[2]], [-D * 1.2, 1.9, 0], 0.7, 2, 2.4); }
    if (live.playerPull !== -D && d.age > 1.2 && Math.random() < dt * 30) play('drag');
  }
  /** Hanging by the lip, swinging like a weight on a string. */
  function stepLift(dt: number) {
    fight.t += dt;
    const t = fight.t, side = Math.sign(fight.x - 0.5) || 1;
    MOVES.lift.go(act, 0, t, fight.dir);
    const hook: Vec = [
      Math.sin(t * 2.1) * 0.34 * Math.exp(-t * 0.25) + side * 0.22 - pose.bend * 0.04,
      1.88 + Math.sin(t * 9) * 0.05 * Math.exp(-t * 0.6) + Math.abs(pose.bend) * 0.03, 3.05,
    ];
    const p = V.sub(hook, mesh.mouth);
    for (let i = 0; i < 3; i++) at[i] = lerp(start[i], p[i], act.hang);
  }
  function stepRelease(dt: number) {
    clock += dt;
    const k = clock / 0.95, side = Math.sign(fight.x - 0.5) || 1;
    at[0] = lerp(start[0], side * 1.1, k); at[2] = lerp(start[2], 5.4, k); at[1] = start[1] + 2.2 * k - 4.2 * k * k;
    S.pitch.to = lerp(90, -60, clamp(k * 1.3)) * DEG; S.yaw.to = Math.PI - side * 120 * DEG * k; S.roll.to = side * 2.2 * k;
    S.bend.to = flip(3, clock) * 1.7; S.jaw.to = 0.2; S.arch.to = 0.8;
    if (k > 1.1) { hero = false; mode = 'idle'; }
  }
  function stepLost(dt: number) {
    clock += dt;
    at[0] += fight.dir * 2.2 * dt; at[2] += 1.2 * dt; at[1] = Math.min(at[1], act.from) - clock * 2.4 * dt; act.wave = 1.1; act.pace = 28;
    S.pitch.to = -0.5; S.yaw.to = near(S.yaw.v, fight.dir * 70 * DEG); S.arch.to = 0.3; S.jaw.to = 0.2;
    for (const s of [S.roll, S.bend, S.twist]) s.to = 0;
    if (clock > 1.5) { hero = false; mode = 'idle'; }
  }
  function stepHero(dt: number) {
    for (const key of Object.keys(S) as (keyof Springs)[]) pose[key] = S[key].step(dt);
    pose.jaw = Math.max(0, pose.jaw); pose.gill = clamp(pose.gill, 0, 1.4); pose.fins = 1;
    pose.wave += (act.wave - pose.wave) * (1 - Math.exp(-8 * dt));
    pose.phase += act.pace * dt; pose.flap += act.pace * 0.7 * dt;
    const wild = mode !== 'lost';

    // Drawn at 24 frames a second, like hand animation, while it travels smoothly.
    const frame = Math.floor(time * 24);
    if (frame !== heldAt) {
      const gap = clamp((frame - heldAt) / 24, 1 / 24, 0.2);
      heldAt = frame;
      mesh = buildBass(pose, heroSize);
      const tail = V.add(at, mesh.tail), tv = (tailWas ? V.sub(tail, tailWas).map((v) => clamp(v / gap, -7, 7)) : [0, 0, 0]) as Vec;
      tailWas = tail;
      if (wild) {
        const fast = V.len(tv);
        for (const p of [tail, V.add(at, mesh.head), at]) {
          if (Math.abs(p[1]) < 0.3 && fast > 1.6) {
            spray([p[0], 0.04, p[2]], [tv[0] * 0.3, 1.2 + fast * 0.42, tv[2] * 0.2], 0.9, Math.min(7, Math.round(fast * 0.9)), 3);
            if (Math.random() < 0.35) ring(p[0], p[2], 0.8, 0.7);
          } else if (p[1] > 0.3 && Math.random() < 0.75) spray(p, V.add([0, 0, 0], tv, 0.35), 0.5, 1 + Math.round(fast * 0.35), 1.9);
        }
        if (fast > 4.5 && Math.abs(tail[1]) < 0.35 && Math.random() < 0.3) play('slap');
      }
    }
    // Anything that breaks the surface pays for it in water.
    splashWait -= dt;
    const vy = (at[1] - lastY) / Math.max(dt, 1e-4);
    if (wild && lastY * at[1] < 0 && Math.abs(vy) > 1.4 && splashWait < 0) {
      const p = clamp(Math.abs(vy) / 4.5, 0.45, 1.45), close = clamp(1.5 - at[2] / 12, 0.45, 1);
      splash(at[0], at[2], p * lerp(1, heroSize, 0.5)); play('splash', p * 0.7 * close); jolt(p * 7 * close); splashWait = 0.16;
      if (at[2] < 4.1 && p > 0.7) {
        for (let i = 0; i < 9; i++) lens.push({ x: rnd(W), y: rnd(H * 0.8), r: rnd(2, 7) * K, life: rnd(0.5, 1.1), v: rnd(10, 50) * K });
      }
    }
    lastY = at[1];
  }

  // ---------- bait and rod ----------
  const bait = { p: [0, 1, 2] as Vec, v: [0, 0, 0] as Vec, from: [0, 1, 2] as Vec, age: 0, k: 1, out: false, bob: new Spring(0, 130, 7), pull: 0 };
  function stepBait(dt: number, scene: SceneInput) {
    const { flight } = scene.cast ?? {};
    if (flight) {
      if (!bait.out) Object.assign(bait, { out: true, from: [...rod.tip], age: 0 });
      bait.age += dt;
      const to = water(flight.x, flight.y), k = smooth(bait.age / 0.3);
      bait.k = clamp(bait.age / 0.8);
      bait.p = [lerp(bait.from[0], to[0], k), lerp(bait.from[1], 0, smooth(bait.age / 0.6)) * clamp(flight.z * 8) + flight.z * 2.6, lerp(bait.from[2], to[2], k)];
    } else if (mode === 'wait' && scene.bait) {
      const to = water(scene.bait.x, scene.bait.y), moved = Math.hypot(to[0] - bait.p[0], to[2] - bait.p[2]);
      if (!bait.out || bait.k < 2) { bait.k = 2; splash(to[0], to[2], 0.35); play('splash', 0.3); }
      bait.out = true;
      const nibble = scene.fish.some((f) => f.mode === 'nibble' && Math.hypot(f.x - scene.bait!.x, f.y - scene.bait!.y) < 0.05);
      if (nibble && bait.pull < 0.05) { bait.bob.d -= 7; bait.pull = 0.25; ring(to[0], to[2], 0.45, 0.6); }
      bait.pull = scene.biteLeft !== null ? 0.75 : Math.max(0, bait.pull - dt * 0.6);
      if (moved > dt * 0.3 && Math.random() < dt * 9) ring(to[0], to[2], 0.3, 0.5, 0.5);
      bait.p = [to[0], scene.biteLeft !== null ? -0.12 : 0.03 + Math.sin(time * 4) * 0.02 + bait.bob.step(dt) * 0.12, to[2]];
    } else if (mode !== 'fight' && mode !== 'lift') {
      // Between casts it swings from the rod tip.
      bait.out = false; bait.pull = 0;
      const want = V.add(rod.tip, [0, -0.5, 0]);
      for (let i = 0; i < 3; i++) { bait.v[i] += ((want[i] - bait.p[i]) * 90 - bait.v[i] * 5) * dt; bait.p[i] += bait.v[i] * dt; }
      const d = V.sub(bait.p, rod.tip), l = V.len(d);
      if (l > 0.65 && mode !== 'lost') bait.p = V.add(rod.tip, d, 0.65 / l);
    }
  }

  const rod = {
    grip: [...REST.grip] as Vec, up: new Spring(REST.up, 210, 15), az: new Spring(REST.az, 150, 14),
    sag: [new Spring(0, 300, 15), new Spring(0, 300, 15), new Spring(0, 300, 15)], crank: 0, side: new Spring(1, 70, 11), hand: 1,
    pts: [] as Vec[], ghosts: [] as Vec[][], tip: [0, 2, 2] as Vec, butt: [0, 0, 1] as Vec,
  };
  let wasUp = REST.up;
  function stepRod(dt: number, scene: SceneInput) {
    let pull: Vec = [0, 0, 0];
    if (scene.cast) {
      const c = castAt(clock), jitter = scene.cast.phase === 'pull' && scene.cast.power > 0.85 && !scene.calm ? Math.sin(time * 70) * 0.014 : 0;
      rod.up.set(c.up + jitter); rod.grip = [...c.grip];
      rod.az.to = lerp(REST.az, 7 * DEG, clamp(clock / 0.6) * (clock < 1 ? 1 : 0)); rod.az.step(dt);
      // The blank lags behind the hands, loading up and then springing through.
      const load = clamp(-(c.up - wasUp) / Math.max(dt, 1e-3) * 0.045, -0.95, 0.95);
      pull = [0, Math.cos(c.up) * load, -Math.sin(c.up) * load];
    } else if (mode === 'fight' || mode === 'lift' || mode === 'release' || mode === 'wait') {
      const fighting = mode === 'fight' || mode === 'lift', lifted = mode === 'lift' || mode === 'release';
      const target = worldToHand(mode === 'wait' ? bait.p : at), lean = clamp(target[0] / target[2], -0.7, 0.7);
      const power = mode === 'lift' ? MOVES.lift.tension : fighting ? strain() : mode === 'wait' ? bait.pull : 0;
      // The rod goes the way you lean on it. Left alone, it keeps clear of the fish.
      const push = mode === 'fight' ? leaning() : 0;
      if (push) rod.hand = push; else if (Math.abs(lean) > 0.14) rod.hand = -Math.sign(lean);
      rod.side.to = rod.hand * (push ? 1.15 : 0.9); rod.side.step(dt);
      rod.up.to = (lifted ? 66 : mode === 'wait' ? 42 : fight.move === 'dive' ? 30 : fight.good > 0 ? 70 : 55) * DEG;
      rod.az.to = rod.side.v * 0.3 - lean * 0.35;
      const heave = rod.up.v / DEG - 50;
      const g: Vec = [0.04 + rod.side.v * 0.2, -0.34 + heave * 0.0035 + Math.sin(time * 33) * 0.006 * power, 0.78 - heave * 0.003];
      rod.grip = V.lerp(rod.grip, g, 1 - Math.exp(-10 * dt));
      rod.up.step(dt); rod.az.step(dt);
      const line = V.norm(V.sub(worldToHand(fighting ? hooked() : bait.p), rod.pts.at(-1) ?? [0, 0, 2]));
      const load = fighting || power ? 0.34 + 0.52 * power + Math.sin(time * 41) * 0.035 * power : 0.06;
      pull = [line[0] * load, line[1] * load, line[2] * load];
      if (fighting) rod.crank += dt * (lifted ? 2 : leaning() === -fight.dir ? 3 : -30);
    } else {
      rod.up.to = REST.up + Math.sin(time * 1.5) * 0.02; rod.az.to = REST.az;
      rod.grip = V.lerp(rod.grip, [REST.grip[0], REST.grip[1] + Math.sin(time * 1.5) * 0.008, REST.grip[2]], 1 - Math.exp(-7 * dt));
      rod.up.step(dt); rod.az.step(dt);
    }
    wasUp = rod.up.v;
    const up = rod.up.v, az = rod.az.v, D: Vec = [Math.sin(az) * Math.cos(up), Math.sin(up), Math.cos(az) * Math.cos(up)];
    const s = rod.sag.map((q, i) => { q.to = pull[i]; return q.step(dt); }) as Vec, bent = V.len(s);
    const curve = (a: number) => V.add(V.add(rod.grip, D, a * ROD_LENGTH * (1 - 0.2 * bent * Math.max(0, a))), s, Math.max(0, a) ** 2.3 * ROD_LENGTH * 0.6);
    rod.pts = Array.from({ length: 41 }, (_, i) => curve(-0.13 + i / 40 * 1.13));
    rod.butt = rod.pts[0];
    rod.tip = handToWorld(rod.pts[40]);
    rod.ghosts.unshift(rod.pts);
    rod.ghosts.length = Math.min(rod.ghosts.length, 9);
  }

  // ---------- camera ----------
  const eye = { yaw: new Spring(0, 60, 13), pitch: new Spring(0, 60, 13), roll: new Spring(0, 90, 13), z: new Spring(0, 90, 15), zoom: new Spring(0, 120, 13) };
  let focus = 1;
  function stepCamera(dt: number, scene: SceneInput) {
    const c = scene.cast ? castAt(clock) : null, busy = mode === 'fight', look = busy || mode === 'lost' ? at : bait.p, side = Math.atan2(look[0], look[2]);
    const watching = busy || mode === 'wait' || mode === 'lost', flying = scene.cast?.phase === 'fly';
    const want = watching ? zoomFor(busy ? fight.z / heroSize ** 0.7 : look[2]) : flying ? lerp(1, zoomFor(bait.p[2]), 0.5) : 1;
    focus += (want - focus) * (1 - Math.exp(-(busy ? 5 : 3.2) * dt));
    eye.yaw.to = c ? c.yaw + (flying ? side * 0.35 : 0) : busy ? (fight.x - 0.5) * 0.4 : watching ? side * (1 - 0.5 / focus) : 0;
    eye.pitch.to = c ? c.pitch : busy ? clamp(at[1], -0.4, 1.3) * 0.42 / fight.z : 0;
    eye.roll.to = c ? c.roll : busy ? -rod.az.v * 0.07 : 0;
    eye.z.to = c ? c.z : busy ? 0.2 : 0;
    eye.zoom.to = busy ? (fight.move === 'leap' ? 0.14 : 0.05) : 0;
    for (const s of [eye.yaw, eye.pitch, eye.roll, eye.z]) { s.k = c ? 240 : 50; s.c = c ? 24 : 11; }
    for (const s of Object.values(eye)) s.step(dt);
    shake *= Math.exp(-7 * dt);
    const moves = scene.calm ? 0 : 1;
    cam.sx = Math.round(Math.sin(time * 83) * shake * K * moves); cam.sy = Math.round(Math.cos(time * 71) * shake * K * moves);
    cam.f = HAND_F * focus * (1 + eye.zoom.v * moves);
    cam.yaw = eye.yaw.v;
    // The horizon stays put as the view closes in.
    cam.pitch = -Math.atan(Math.tan(TILT) * HAND_F / cam.f) + eye.pitch.v * moves;
    cam.roll = eye.roll.v * moves;
    cam.at = [0, EYE_HEIGHT + Math.sin(time * 1.1) * 0.02 * moves, eye.z.v * moves];
    view.aim();
  }

  function changeMode(scene: SceneInput) {
    const { fight: live } = scene;
    if (live) {
      if (mode !== 'fight') { hookIt(scene, live); mode = 'fight'; }
    } else if (scene.cast || scene.bait) {
      mode = scene.cast ? 'cast' : 'wait'; hero = false;
    } else if (scene.landed) {
      if (mode === 'fight') { start = [...at]; enter('lift'); mode = 'lift'; }
    } else if (mode === 'fight') {
      mode = 'lost'; clock = 0; act.slow = 1; act.from = at[1];
      jolt(5); rod.up.d += 14; bait.p = hooked(); bait.v = [0, 4, -6];
    } else if (mode === 'lift') {
      mode = 'release'; clock = 0; start = [...at]; act.hang = 0;
    } else if (mode === 'cast' || mode === 'wait') mode = 'idle';
    if (scene.cast) clock = scene.cast.clock;
  }
  function tick(real: number, scene: SceneInput) {
    if (hitStop > 0) { hitStop -= real; return; }
    scale += ((scene.calm ? 1 : act.slow) - scale) * (1 - Math.exp(-14 * real));
    const dt = real * scale;
    time += dt;
    if (mode === 'fight' && scene.fight) stepFight(dt, scene, scene.fight);
    else if (mode === 'lift') stepLift(dt);
    else if (mode === 'release') stepRelease(dt);
    else if (mode === 'lost') stepLost(dt);
    if (mode !== 'fight') act.slow = 1;
    stepPool(dt, scene);
    if (hero) stepHero(dt);
    stepBait(dt, scene);
    stepCamera(dt, scene);
    stepRod(dt, scene);
    view.stepWater(dt);
    for (const l of lens) { l.life -= dt; l.y += l.v * dt; }
    lens = lens.filter((l) => l.life > 0);
  }

  // ---------- picture ----------
  /** A limb or rod drawn as overlapping discs that grow as they near your eye. */
  function tube(pts: readonly Vec[], radius: (u: number) => number, colors: Ramp) {
    const { K, HAND_F, disc, flatHand } = hands;
    const show: Vec[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (a[2] < 0.16 && b[2] < 0.16) continue;
      const A = a[2] > 0.16 ? flatHand(a) : null, B = b[2] > 0.16 ? flatHand(b) : null;
      const n = A && B ? clamp(Math.ceil(Math.hypot(A[0] - B[0], A[1] - B[1]) / 1.5), 1, 120) : 48;
      for (let j = 0; j < n; j++) {
        const c = V.lerp(a, b, j / n);
        if (c[2] <= 0.16) continue;
        const p = flatHand(c);
        show.push([p[0], p[1], Math.min(70 * K, radius((i + j / n) / (pts.length - 1)) * HAND_F / c[2])]);
      }
    }
    for (const [x, y, r] of show) disc(x, y, r + 1.1, INK);
    for (const [x, y, r] of show) disc(x, y, r, colors[1]);
    for (const [x, y, r] of show) if (r > 1) disc(x + r * 0.32, y + r * 0.3, r * 0.62, colors[0]);
    for (const [x, y, r] of show) if (r > 0.9) disc(x - r * 0.34, y - r * 0.34, r * 0.4, colors[2]);
  }
  function fist(p: Vec, r: number) {
    if (p[2] < 0.2) return;
    const { HAND_F, disc, flatHand } = hands;
    const q = flatHand(p), k = r * HAND_F / p[2];
    disc(q[0], q[1], k + 1.2, INK); disc(q[0], q[1], k, SKIN[1]); disc(q[0] + k * 0.25, q[1] + k * 0.3, k * 0.66, SKIN[0]); disc(q[0] - k * 0.2, q[1] - k * 0.22, k * 0.66, SKIN[1]);
    for (let i = 0; i < 4; i++) {
      const x = q[0] - k * 0.72 + i * k * 0.44, y = q[1] - k * 0.42 + Math.abs(i - 1.5) * k * 0.12;
      disc(x, y, k * 0.3, INK); disc(x, y, k * 0.3 - 1, SKIN[2]);
    }
  }
  function drawSwish() {
    const { ghosts } = rod;
    const quick = ghosts.length > 2 ? Math.abs(ghosts[0][40][1] - ghosts[2][40][1]) + Math.abs(ghosts[0][30][2] - ghosts[2][30][2]) : 0;
    if (quick > 0.25) {
      // The swing is faster than a frame, so sweep a pale fan through it.
      for (let g = 0; g < ghosts.length - 1; g++) for (let j = 0; j < 5; j++) for (let i = 14; i <= 40; i++) {
        const c = V.lerp(ghosts[g][i], ghosts[g + 1][i], j / 5);
        if (c[2] > 0.2) { const p = flatHand(c); disc(p[0], p[1], clamp(1.6 * K / c[2], 0.8, 6), FOAM, 0.26 - g * 0.028); }
      }
    }
  }
  function drawRod(blank: Ramp, wrap: number) {
    const { pts } = rod, { HAND_F, disc, stroke, flatHand } = hands;
    const back = rod.up.v > 95 * DEG;
    // Both hands on the butt for the throw, then the left goes back to the reel.
    const both = input?.cast ? smooth(clock / 0.28) * (1 - smooth((clock - 1.3) / 0.35)) : 0;
    const seat = V.add(pts[9], [0.02, -0.055, 0.01]), knob = V.add(seat, [Math.cos(rod.crank) * 0.075, Math.sin(rod.crank) * 0.075, 0]);
    const left = V.lerp(knob, rod.butt, both);
    tube([left, V.lerp(left, [-0.3, -0.62, 0.42], 0.5), [-0.3, -0.62, 0.42]], (u) => 0.046 + u * 0.02, COAT);
    tube(pts.slice(0, 8), () => 0.017, CORK);
    tube(pts.slice(7), (u) => 0.0125 * (1 - u) ** 0.8 + 0.0032, blank);
    for (const i of [9, 14, 20, 26, 32, 37, 40]) {
      if (pts[i][2] <= 0.2) continue;
      const p = flatHand(pts[i]), r = Math.max(1, 0.011 * HAND_F / pts[i][2] * (1 - i / 55));
      disc(p[0], p[1], r, wrap); disc(p[0], p[1] + r + 1, Math.max(0.8, r * 0.5), STEEL[2]);
    }
    if (seat[2] > 0.25) {
      const p = flatHand(seat), r = 0.042 * HAND_F / seat[2], k = flatHand(knob);
      disc(p[0], p[1], r + 1.2, INK); disc(p[0], p[1], r, STEEL[1]); disc(p[0], p[1], r * 0.66, STEEL[0]); disc(p[0] - r * 0.2, p[1] - r * 0.2, r * 0.3, STEEL[2]);
      for (let i = -2; i < 3; i++) stroke(p[0] + i, p[1], k[0] + i, k[1], INK);
    }
    fist(left, 0.043);
    const elbow: Vec = back ? [0.5, -0.42, 0.34] : [0.42, -0.62, 0.42];
    tube([rod.grip, V.lerp(rod.grip, elbow, 0.5), elbow], (u) => 0.047 + u * 0.022, COAT);
    fist(rod.grip, 0.049);
  }
  function drawBait(scene: SceneInput) {
    const q = project(bait.p);
    if (q[2] < 0.3) return;
    const flying = scene.cast?.phase === 'fly';
    const k = clamp(0.085 * cam.f / q[2], 2, 15 * K), a = flying ? time * 24 : Math.sin(time * 3) * 0.3, c = Math.cos(a), s = Math.sin(a);
    for (const [d, r, color] of [[0, 1, INK], [0, 0.72, WHITE], [-0.55, 0.66, RED]]) disc(q[0] + d * k * c, q[1] + d * k * s, k * r, color);
  }
  function drawLine(scene: SceneInput) {
    const fighting = mode === 'fight' || mode === 'lift', end = fighting ? hooked() : bait.p, flying = scene.cast?.phase === 'fly';
    const loose = mode === 'fight' ? 1 - strain() : mode === 'lift' ? 0.25 : flying ? 0.7 : bait.out ? 1 : 0;
    const color = rgb(scene.lineColor), hum = mode === 'fight' ? Math.sin(time * 90) * 0.012 : 0;
    let last: Vec | null = null;
    for (let i = 0; i <= 44; i++) {
      const u = i / 44, p = V.lerp(rod.tip, end, u), belly = 4 * u * (1 - u);
      p[1] -= belly * loose * 0.45 - belly * hum;
      if (flying) {
        const loop = (1 - bait.k) * belly * 0.55;
        p[0] += Math.sin(u * 17 - time * 30) * loop * 0.7; p[1] += Math.cos(u * 17 - time * 30) * loop + belly * 0.35;
      }
      if (p[1] < 0 && !flying && u < 0.97) { if (last && end[1] < -0.1) break; p[1] = 0; }
      const c = toCam(p);
      if (c[2] < 0.2) { last = null; continue; }
      const q = flat(c);
      if (last) { stroke(last[0], last[1] + 1, q[0], q[1] + 1, INK, 0.5); stroke(last[0], last[1], q[0], q[1], color); }
      last = q;
    }
  }
  function drawAim({ x, y, onFish, onSnout }: NonNullable<SceneCast['mark']>, arc: boolean) {
    const to = water(x, y), z = to[2], c = onSnout ? GREEN : onFish ? GOLD : WHITE, r = 0.35 + z * 0.045;
    if (arc) for (let i = 1; i < 12; i += 2) {
      const k = i / 12, p = project([to[0] * k, Math.sin(k * Math.PI) * (0.3 + z * 0.08), lerp(2.2, z, k)]);
      px(p[0], p[1] + 1, INK, 0.6); px(p[0], p[1], c);
    }
    for (let i = 0; i < 42; i++) {
      if (i % 3 === 0) continue;
      const q = i / 42 * TAU + time, p = project([to[0] + Math.cos(q) * r, 0, z + Math.sin(q) * r]);
      if (p[2] > 0.3) { px(p[0], p[1] + 1, INK, 0.6); px(p[0], p[1], c); }
    }
    const p = project(to);
    for (let i = -1; i < 2; i++) px(p[0] + i, p[1], c);
  }
  /** Closes on the bait as the time to strike runs out. */
  function drawBite(left: number, perfect: boolean) {
    const q = project([bait.p[0], 0, bait.p[2]]), r = lerp(7, 30, left) * K * 2, c = perfect ? GREEN : GOLD;
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * TAU, x = q[0] + Math.cos(a) * r, y = q[1] + Math.sin(a) * r * 0.55;
      px(x, y, c); px(x, y + 1, INK, 0.6);
    }
    const y = Math.max(2, q[1] - 26 - Math.abs(Math.sin(time * 16)) * 3);
    for (let j = -1; j < 11; j++) for (let i = -1; i < 4; i++) px(q[0] - 1 + i, y + j, INK);
    for (let j = 0; j < 10; j++) if (j !== 6 && j !== 7) for (let i = 0; i < 3; i++) px(q[0] - 1 + i, y + j, c);
  }
  /** Arrows point the way to lean. The bar on top is the line: empty and it is gone, full and it is yours. */
  function drawTug(live: SceneFight) {
    if (fight.move === 'strike') return;
    const p = project([at[0], 0.3, at[2]]), way = -live.fishDir, long = BASS_LENGTH * heroSize * cam.f / at[2] * 0.5;
    const c = live.turning && flip(8, time) > 0 ? WHITE : live.playerPull === way ? GREEN : RED;
    const x0 = clamp(p[0] + way * (long + 9), 14, W - 14), y0 = clamp(p[1], 22, H - 26);
    for (let n = 0; n < 3; n++) {
      const o = (n * 6 + time * 14 % 6) * way;
      for (let j = -4; j <= 4; j++) for (let w = 0; w < 2; w++) {
        const x = x0 + o - way * Math.abs(j) + w;
        px(x, y0 + j + 1, INK, 0.8); px(x, y0 + j, c);
      }
    }
    const w = Math.round(H * 0.62), x = Math.round((W - w) / 2), y = 5, full = Math.round(w * clamp(live.progress / 100));
    for (let j = -1; j < 5; j++) for (let i = -1; i <= w; i++) px(x + i, y + j, INK);
    const fill = live.progress < 18 ? (flip(4, time) > 0 ? RED : GOLD) : live.progress > 75 ? GREEN : GOLD;
    for (let j = 0; j < 4; j++) for (let i = 0; i < w; i++) px(x + i, y + j, i < full ? (j === 0 ? WHITE : fill) : TROUGH);
  }

  let backdrop = new Uint32Array(W * H);
  /** Leaves only what was drawn since the backdrop was kept, so that other art can go beneath. */
  const lift = () => { for (let i = 0; i < buf.length; i++) if (buf[i] === backdrop[i]) buf[i] = 0; };
  const spotOf = (p: Vec): Spot => { const q = project(p); return { x: q[0], y: q[1], scale: cam.f / Math.max(0.3, q[2]) }; };
  return {
    get W() { return W; }, get H() { return H; }, get bytes() { return view.bytes; },
    sounds,
    /** The panels around the scene change size as it plays, and nothing in it should notice. */
    resize(w: number, h: number) {
      view.resize(w, h);
      W = w; H = h;
      ({ K, HAND_F, buf } = view);
      paintBass = createBassPainter(view);
      backdrop = new Uint32Array(W * H);
      lens = [];
    },
    step(scene: SceneInput, dt: number) {
      input = scene;
      changeMode(scene);
      for (let left = Math.max(dt, 1e-3); left > 1e-6; left -= 1 / 120) tick(Math.min(left, 1 / 120), scene);
    },
    /** Draws the empty sea and sky. */
    drawSea(look: SeaLook, t = time) {
      view.drawWorld(t, look);
      backdrop.set(buf);
    },
    /** Draws the fish, the bait and the line, and leaves the rest clear. */
    drawActors() {
      const scene = input!;
      view.drawRings();
      const split = hero ? at[2] : 5;
      for (const s of [...pool.values()].sort((a, b) => b.at[2] - a.at[2])) paintBass(s.mesh, s.at, time, scene.shadow);
      view.drawDrops(false, split);
      if (hero) {
        if (at[1] > 0.3) {
          // Its shadow on the water, tighter the higher it gets.
          const q = project([at[0], 0, at[2]]), r = cam.f / q[2] * heroSize * lerp(0.62, 0.42, clamp(at[1]));
          for (let y = -r * 0.24; y <= r * 0.24; y++) {
            const w = r * Math.sqrt(Math.max(0, 1 - (y / (r * 0.24 + 0.01)) ** 2));
            for (let x = -w; x < w; x++) px(q[0] + x, q[1] + y, SHADE, 0.55);
          }
        }
        paintBass(mesh, at, time);
      }
      if (mode !== 'release' && mode !== 'lost') drawLine(scene);
      const fighting = mode === 'fight' || mode === 'lift';
      if (!fighting && mode !== 'release') drawBait(scene);
      if (fighting && hooked()[1] > 0) { const q = project(hooked()); disc(q[0], q[1], 1.6 + K, INK); disc(q[0], q[1], 0.6 + K, RED); }
      view.drawDrops(true, split);
      drawSwish();
      const whole = buf.slice();
      lift();
      backdrop = whole;
    },
    /** Draws the rod, reel and hands `detail` times as finely as the rest, and returns that picture. */
    drawHands(blank: Ramp, wrap: number, detail: number) {
      const w = W * detail, h = H * detail;
      if (hands.W !== w || hands.H !== h) hands.resize(w, h);
      hands.buf.fill(0);
      hands.cam.sx = cam.sx * detail; hands.cam.sy = cam.sy * detail;
      drawRod(blank, wrap);
      return { bytes: hands.bytes, W: w, H: h };
    },
    /** Draws the marks that go over everything, once the actors are done. */
    drawMarks(perfect: boolean) {
      const scene = input!;
      buf.set(backdrop);
      if (scene.cast?.mark) drawAim(scene.cast.mark, scene.cast.phase === 'pull');
      if (scene.biteLeft !== null) drawBite(scene.biteLeft, perfect);
      if (mode === 'fight' && scene.fight) drawTug(scene.fight);
      for (const l of lens) { disc(l.x, l.y, l.r, rgb('#8fe3ff'), 0.3); disc(l.x - l.r * 0.3, l.y - l.r * 0.3, l.r * 0.35, WHITE, 0.7); }
      lift();
    },
    /** Where a spot on the game's water shows right now, in view pixels, and how many pixels a metre takes up there. */
    locate: (x: number, y: number) => spotOf(water(x, y)),
    /** The hooked fish, and its length in view pixels. */
    fishAt() {
      const body = spotOf(at), mouth = spotOf(hooked());
      return { x: body.x, y: body.y, mouth, size: BASS_LENGTH * heroSize * body.scale };
    },
    lineAt: () => ({ tip: spotOf(rod.tip), end: spotOf(mode === 'fight' || mode === 'lift' ? hooked() : bait.p) }),
    /** How far the view has turned, in view pixels at the horizon. */
    panned: () => Math.tan(cam.yaw) * cam.f,
    state: () => ({ mode, move: fight.move, z: fight.z }),
  };
}
export type AnglerScene = ReturnType<typeof createAnglerScene>;
