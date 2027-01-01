// The hooked fish from every angle. Each species is described once, as a body along a bendable
// spine, and drawn belly up, from behind, head-on, leaping, diving and thrashing.
import { brush, type Matrix } from '../../art/palette';
import type { V2FishId } from '../types/ids';
import { bossChampions, type ChampionId, type ChampionLook } from './fishMatrices';

export const ANGLED_POSES = ['belly', 'back', 'front', 'rise', 'dive', 'bend'] as const;
export type AngledPose = (typeof ANGLED_POSES)[number];
export type FishPose = 'side' | AngledPose;

export interface PoseSprite {
  matrix: Matrix;
  /** Where the line is hooked, in sprite pixels. */
  mouth: { x: number; y: number };
}

type Brush = ReturnType<typeof brush>;
type View = 'side' | 'belly' | 'back' | 'front';

/** Draws on the body: `u` runs from mouth to tail, `v` from the back (negative) to the belly. */
interface BodyPen {
  b: Brush;
  view: View;
  /** -1 or 1, for anything that flaps. */
  wag: number;
  length: number;
  girth: number;
  poly(color: string, ...uv: number[]): void;
  line(color: string, ...uv: number[]): void;
  dot(color: string, ...uv: number[]): void;
  oval(color: string, u: number, v: number, r: number): void;
  /** Hands over the pixel, for anything that must not turn with the body. */
  at(u: number, v: number, draw: (x: number, y: number) => void): void;
}

type Detail = (pen: BodyPen) => void;
/** Colour at `t` along the body (0 to 1) and `s` across it (-1 to 1), or nothing. */
type Marks = (t: number, s: number, u: number, view: View) => string | false | undefined;

interface Look {
  back: string;
  body: string;
  belly: string;
  fin: string;
  shine: string;
  iris: string;
  length: number;
  girth: number;
  shape: readonly number[];
  eye: 'big' | 'small' | 'none';
  tail: number;
  tailKind: 'fork' | 'fan' | 'whip' | 'none';
  dorsal: number;
  fins: number;
  /** How far anything reaches past the mouth. */
  nose: number;
  /** How far the body snakes, in radians. */
  wave: number;
  /** How much of the pose's curve the body takes on. Shells stay stiff. */
  supple: number;
  marks?: Marks;
  under?: Detail;
  over?: Detail;
  /** Ragged teeth in an open mouth. */
  teeth?: boolean;
}

const SHAPES = {
  slim: [0.34, 0.76, 1, 0.95, 0.66, 0.3],
  round: [0.42, 0.9, 1, 1, 0.8, 0.34],
  bighead: [0.72, 1, 1, 0.82, 0.5, 0.25],
  disc: [0.3, 0.84, 1, 1, 0.84, 0.3],
  eel: [0.9, 1.15, 0.9, 0.85, 0.7, 0.3],
  box: [0.95, 1, 1, 1, 1, 0.95],
  cone: [0.6, 0.72, 0.84, 0.94, 1, 1],
  shrimp: [0.55, 1, 1, 0.86, 0.66, 0.5],
} as const;

const DEG = Math.PI / 180;
/** Heading of the spine at the mouth and at the tail, for each frame. Everything faces left. */
const STANCES: Record<Exclude<AngledPose, 'front'>, { view: View; turn: readonly [number, number, number, number]; squash: number }> = {
  belly: { view: 'belly', turn: [68, 48, 64, 108], squash: 1 },
  back: { view: 'back', turn: [58, 24, 54, 96], squash: 0.84 },
  rise: { view: 'side', turn: [30, 100, 58, 44], squash: 1 },
  dive: { view: 'side', turn: [-38, -96, -58, -34], squash: 1 },
  bend: { view: 'side', turn: [-48, 56, 48, -56], squash: 1 },
};

const across = (shape: readonly number[], t: number) => {
  const at = Math.max(0, Math.min(1, t)) * (shape.length - 1);
  const i = Math.min(shape.length - 2, Math.floor(at));
  return shape[i] + (shape[i + 1] - shape[i]) * (at - i);
};

function makePen(
  b: Brush, view: View, wag: number, length: number, girth: number, at: (u: number, v: number) => [number, number],
): BodyPen {
  const place = (uv: number[]) => {
    const xy: number[] = [];
    for (let i = 0; i < uv.length; i += 2) {
      const [x, y] = at(uv[i], uv[i + 1]);
      xy.push(Math.round(x), Math.round(y));
    }
    return xy;
  };
  return {
    b, view, wag, length, girth,
    poly: (color, ...uv) => b.poly(color, ...place(uv)),
    line: (color, ...uv) => b.line(color, ...place(uv)),
    dot: (color, ...uv) => b.dot(color, ...place(uv)),
    oval: (color, u, v, r) => {
      const [x, y] = place([u, v]);
      b.oval(color, x, y, r);
    },
    at: (u, v, draw) => {
      const [x, y] = place([u, v]);
      draw(x, y);
    },
  };
}

function eyeball(pen: BodyPen, look: Look, u: number, v: number, big: boolean) {
  pen.at(u, v, (x, y) => (big ? bigEye(pen.b, look, x, y) : (pen.b.oval(look.iris, x, y, 1), pen.b.dot('k', x, y))));
}

function bigEye(b: Brush, look: Look, x: number, y: number) {
  const r = look.girth > 8 ? 2 : 1;
  b.oval(look.iris, x, y, r + 1);
  b.poly('k', x - r, y - r, x + r, y - r, x + r, y + r, x - r, y + r);
  b.dot(look.iris, x + r, y + r);
  b.dot('w', x - r, y - r);
}

/** A fin on each side, or only the near one when seen from the side. */
function pectorals(pen: BodyPen, look: Look) {
  if (!look.fins) return;
  const { length: l, girth: g, wag } = pen;
  const reach = look.fins + wag;
  if (pen.view === 'side') {
    pen.poly(look.fin, l * 0.34, g * 0.25, l * 0.34 + 3, g * 0.5 + reach, l * 0.34 + 5, g * 0.3 + reach * 0.5);
    return;
  }
  for (const side of [-1, 1]) {
    pen.poly(look.fin, l * 0.26, side * g * 0.7, l * 0.26 + 3 - wag, side * (g + reach), l * 0.26 + 5, side * (g + reach * 0.5), l * 0.26 + 5, side * g * 0.6);
  }
}

function tailFin(pen: BodyPen, look: Look) {
  const { length: l, view } = pen;
  const t = look.tail;
  const spread = view === 'side' ? 1 : 0.7;
  if (look.tailKind === 'fork') {
    pen.poly(look.fin, l - 2, 0, l + t, -t * spread, l + t * 0.55, 0, l + t, t * spread);
    pen.line(look.shine, l, 0, l + t - 1, -t * spread + 1);
  } else if (look.tailKind === 'fan') {
    pen.poly(look.fin, l - 2, 0, l + t * 0.7, -t * 0.8 * spread, l + t, 0, l + t * 0.7, t * 0.8 * spread);
    pen.line(look.shine, l, 0, l + t - 1, 0);
  } else if (look.tailKind === 'whip') {
    pen.line(look.fin, l - 1, 0, l + t * 0.5, pen.wag, l + t, -pen.wag * 2);
  }
}

function paintBody(b: Brush, size: number, look: Look, view: View, tilt: number, length: number, spine: [number, number][], from: number) {
  const flat = look.shape === SHAPES.box || look.shape === SHAPES.cone;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let best = Infinity;
      let u = 0;
      for (let i = 0; i < spine.length; i++) {
        const d = (x - spine[i][0]) ** 2 + (y - spine[i][1]) ** 2;
        if (d < best) { best = d; u = i; }
      }
      const along = u / 2 + from;
      if (along < 0 || along > length) continue;
      const r = Math.max(0.6, across(look.shape, along / length) * look.girth);
      if (Math.sqrt(best) > r + 0.25) continue;
      const a = spine[Math.max(0, u - 1)];
      const c = spine[Math.min(spine.length - 1, u + 1)];
      const run = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const s = ((y - spine[u][1]) * (c[0] - a[0]) - (x - spine[u][0]) * (c[1] - a[1])) / run / r;
      const over = ((x - spine[u][0]) * (c[0] - a[0]) + (y - spine[u][1]) * (c[1] - a[1])) / run;
      if (flat && Math.abs(over) > 0.8) continue;
      const t = along / length;
      const mark = look.marks?.(t, s, along, view);
      let color = look.body;
      if (view === 'belly') {
        // Lit down the middle, with the flanks curling round the edge.
        color = Math.abs(s) > 0.74 ? look.body : look.belly;
        if (mark && Math.abs(s) > 0.55) color = mark;
      } else if (view === 'back') {
        color = Math.abs(s) < 0.42 ? look.back : look.body;
        if (mark) color = mark;
      } else {
        if (s < -0.5 + tilt) color = look.back;
        else if (s > 0.42 + tilt) color = look.belly;
        if (mark && s < 0.55 + tilt) color = mark;
        else if (!mark && Math.abs(s + 0.3 - tilt) < 0.16 && t > 0.24 && t < 0.72) color = look.shine;
      }
      b.dot(color, x, y);
    }
  }
}

function drawSpinePose(look: Look, pose: Exclude<AngledPose, 'front'>, frame: 0 | 1, size: number): PoseSprite {
  const stance = STANCES[pose];
  const { view } = stance;
  const wag = frame ? 1 : -1;
  const length = look.length * stance.squash;
  const from = -look.nose;
  const to = length + look.tail;
  const [a0, a1] = [stance.turn[frame * 2], stance.turn[frame * 2 + 1]];
  const mid = (a0 + a1) / 2;

  // Two steps to the pixel, from the tip of the nose to the end of the tail.
  const spine: [number, number][] = [];
  const count = Math.ceil((to - from) * 2);
  let x = 0;
  let y = 0;
  const box = [0, 0, 0, 0];
  for (let i = 0; i <= count; i++) {
    const s = i / count;
    const plain = mid + (a0 + (a1 - a0) * s - mid) * look.supple;
    const angle = plain * DEG + look.wave * Math.sin(s * Math.PI * 2.3 + (frame ? 1.5 : 0.2) + (pose === 'bend' ? 1 : 0));
    spine.push([x, y]);
    box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x);
    box[2] = Math.min(box[2], y); box[3] = Math.max(box[3], y);
    x += Math.cos(angle) / 2;
    y += Math.sin(angle) / 2;
  }
  const dx = (size - 1) / 2 - (box[0] + box[1]) / 2;
  const dy = (size - 1) / 2 - (box[2] + box[3]) / 2;
  for (const p of spine) { p[0] += dx; p[1] += dy; }

  const at = (u: number, v: number): [number, number] => {
    const i = Math.max(0, Math.min(spine.length - 1, Math.round((u - from) * 2)));
    const a = spine[Math.max(0, i - 2)];
    const c = spine[Math.min(spine.length - 1, i + 2)];
    const run = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    return [spine[i][0] - (c[1] - a[1]) / run * v, spine[i][1] + (c[0] - a[0]) / run * v];
  };

  const b = brush(size);
  const g = look.girth;
  const pen = makePen(b, view, wag, length, g, at);
  tailFin(pen, look);
  if (view === 'side' && look.dorsal) {
    const r = g * 0.7;
    pen.poly(look.fin, length * 0.28, -r, length * 0.42, -g - look.dorsal, length * 0.6, -g - look.dorsal * 0.5, length * 0.76, -r);
    pen.poly(look.fin, length * 0.62, r * 0.8, length * 0.78, g + look.dorsal * 0.4, length * 0.86, r * 0.5);
  }
  if (view !== 'side') pectorals(pen, look);
  look.under?.(pen);
  // Leaping shows more belly; diving shows more back.
  const tilt = pose === 'rise' ? -0.3 : pose === 'dive' ? 0.25 : 0;
  paintBody(b, size, look, view, tilt, length, spine, from);
  if (view === 'side') pectorals(pen, look);
  if (view === 'back' && look.dorsal) {
    pen.line(look.fin, length * 0.3, 0, length * 0.8, 0);
    pen.line(look.shine, length * 0.34, 1, length * 0.6, 1);
  }

  const big = look.eye === 'big';
  if (view === 'belly') {
    const gape = Math.max(1, Math.round(g / 4));
    if (look.eye !== 'none') {
      for (const side of [-1, 1]) {
        eyeball(pen, look, length * 0.17, side * across(look.shape, 0.17) * g * 0.95, false);
        pen.line(look.back, length * 0.3, side * g * 0.25, length * 0.34, side * g * 0.62);
      }
    }
    pen.oval(look.body, gape, 0, gape + 1);
    pen.oval('k', gape, 0, gape);
    pen.dot('r', gape + 1, 0);
    if (look.teeth) pen.dot('w', gape * 2, -1, gape * 2, 1, 0, -gape, 0, gape);
  } else if (view === 'back') {
    if (look.eye !== 'none') {
      for (const side of [-1, 1]) eyeball(pen, look, length * 0.18, side * across(look.shape, 0.18) * g * 0.92, false);
    }
  } else {
    const m = Math.max(2, g * 0.55);
    pen.poly('k', 0, 0, m, g * 0.12 + 1, 0.5, 2 + g * 0.1);
    if (look.teeth) pen.dot('w', 1, 1, m, g * 0.2 + 1);
    if (look.eye !== 'none') eyeball(pen, look, length * (big ? 0.24 : 0.2), -g * 0.26, big);
  }
  look.over?.(pen);
  const [mx, my] = at(0, 0);
  return { matrix: b.finish(), mouth: { x: Math.round(mx), y: Math.round(my) } };
}

/** Straight down the throat, as it turns to run the other way. */
function drawFront(look: Look, frame: 0 | 1, size: number): PoseSprite {
  const b = brush(size);
  const c = Math.floor(size / 2);
  const wag = frame ? 1 : -1;
  const g = Math.max(look.wave ? 4.6 : 4, look.girth);
  const rx = Math.round(Math.max(4, g * (look.shape === SHAPES.slim ? 0.85 : 1)));
  const ry = Math.round(g);
  // u runs up and down the face here, and v across it.
  const pen = makePen(b, 'front', wag, g * 2, g, (u, v) => [c + v, c - ry + u]);
  if (look.wave) {
    // The rest of a long body coils behind the head.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const x = Math.round(c + wag * Math.sin(u * Math.PI * 2.4) * (10 - u * 3));
        const y = Math.round(c + 2 + u * 11);
        // The far side of each coil is dark, so the loops read apart.
        b.oval(pass ? look.body : look.back, x, y - pass, Math.max(1, Math.round(look.girth * (1 - u * 0.5)) - pass));
      }
    }
  } else if (look.tailKind !== 'none') {
    const t = look.tail;
    b.poly(look.fin, c, c, c + wag * (rx + t), c - t, c + wag * (rx + t - 2), c, c + wag * (rx + t), c + t - 1);
  }
  if (look.dorsal) b.poly(look.fin, c - 2, c - ry + 1, c + wag, c - ry - look.dorsal, c + 2, c - ry + 1);
  if (look.fins) {
    for (const side of [-1, 1]) {
      const tip = c + side * (rx + look.fins + 1);
      b.poly(look.fin, c + side * (rx - 1), c, tip, c + 1 + side * wag * 2, tip - side, c + 4, c + side * (rx - 1), c + 3);
    }
  }
  look.under?.(pen);
  b.oval(look.back, c, c, rx, ry);
  b.oval(look.body, c, c + 1, rx, ry - 1);
  b.oval(look.belly, c, c + Math.ceil(ry * 0.5), rx - 1, Math.max(1, Math.floor(ry * 0.5)));
  if (look.marks) {
    for (let y = -ry; y < 0; y++) {
      for (let x = -rx; x <= rx; x++) {
        const mark = look.marks(0.3 + (y + ry) / ry * 0.25, x / rx, (y + ry) * 1.3, 'front');
        if (mark && (x / (rx + 0.35)) ** 2 + (y / (ry + 0.35)) ** 2 <= 1) b.dot(mark, c + x, c + y);
      }
    }
  }
  const mouthY = c + Math.max(1, Math.round(ry * 0.35));
  const gape = Math.max(1, Math.round(g * 0.3));
  b.oval(look.body, c, mouthY, gape + 2, gape + 1);
  b.oval('k', c, mouthY, gape + 1, frame ? gape : Math.max(1, gape - 1));
  b.line('r', c - gape + 1, mouthY + gape - 1, c + gape - 1, mouthY + gape - 1);
  if (look.teeth) for (let x = -gape; x <= gape; x += 2) b.dot('w', c + x, mouthY - gape + (frame ? 0 : 1));
  if (look.eye !== 'none') {
    const big = look.eye === 'big';
    const ey = c - Math.round(ry * 0.25);
    for (const side of [-1, 1]) {
      const ex = c + side * (rx - (big ? 1 : 0));
      if (big) bigEye(b, look, ex, ey);
      else { b.oval(look.iris, ex, ey, 1); b.dot('k', ex, ey); }
    }
  }
  look.over?.(pen);
  return { matrix: b.finish(), mouth: { x: c, y: mouthY } };
}

// Markings.
const bars = (color: string, ...at: number[]): Marks => (t) => at.some((p) => Math.abs(t - p) < 0.045) && color;
const band = (color: string, s0: number, half = 0.14): Marks => (t, s, _u, view) =>
  view !== 'front' && t > 0.2 && Math.abs(s - s0) < half && color;
const spots = (color: string, every = 3): Marks => (t, s, u) => {
  const row = Math.round(s * 2.4);
  return t > 0.25 && t < 0.92 && Math.round(u + row * 1.5) % every === 0 && Math.abs(s * 2.4 - row) < 0.3 && color;
};
const patches = (color: string, ...at: [t: number, s: number, r: number][]): Marks => (t, s) =>
  at.some(([pt, ps, r]) => ((t - pt) * 2.4) ** 2 + (s - ps) ** 2 < r * r) && color;
const all = (...marks: Marks[]): Marks => (...args) => {
  for (const mark of marks) {
    const color = mark(...args);
    if (color) return color;
  }
  return undefined;
};

// Parts shared by several species.
const both = (pen: BodyPen, draw: (side: 1 | -1) => void) => {
  if (pen.view !== 'side') draw(-1);
  draw(1);
};
const each = (draw: (side: 1 | -1) => void) => { draw(-1); draw(1); };
const detail = (...parts: Detail[]): Detail => (pen) => parts.forEach((part) => part(pen));
const whiskers = (color: string, reach = 4): Detail => (pen) =>
  both(pen, (side) => pen.line(color, 1, side * pen.girth * 0.4, 0, side * (pen.girth * 0.5 + 2), 2 + pen.wag, side * (pen.girth * 0.5 + reach)));
const bill = (color: string, light: string, reach: number): Detail => (pen) => {
  if (pen.view === 'front') pen.line(light, pen.girth + 1, 0, pen.girth + 3, 0);
  else { pen.line(color, 1, 1, -reach + 1, 0); pen.line(light, 1, 0, -reach, 0); }
};
const spines = (color: string, tip: string, n: number, reach: number): Detail => (pen) => {
  const { length: l, girth: g } = pen;
  if (pen.view === 'front') {
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2.6;
      const at = [g - Math.cos(a) * (g + reach), Math.sin(a) * (g + reach)];
      pen.line(color, g, 0, ...at); pen.dot(tip, ...at);
    }
    return;
  }
  for (let i = 0; i < n; i++) {
    const u = l * (0.22 + i / n * 0.6);
    if (pen.view === 'side') { pen.line(color, u, -g * 0.6, u + 2, -g - reach + i % 2); pen.dot(tip, u + 2, -g - reach + i % 2); }
    else each((side) => { pen.line(color, u, 0, u + 3, side * (g + reach - 1 - i % 2)); pen.dot(tip, u + 3, side * (g + reach - 1 - i % 2)); });
  }
};
const sail = (color: string, light: string, reach: number): Detail => (pen) => {
  const { length: l, girth: g } = pen;
  if (pen.view === 'side') {
    pen.poly(color, l * 0.22, -g * 0.5, l * 0.34, -g - reach, l * 0.66, -g - reach + 1, l * 0.84, -g * 0.3);
    pen.line(light, l * 0.34, -g - reach + 1, l * 0.66, -g - reach + 2);
  } else if (pen.view === 'back') pen.poly(color, l * 0.2, 0, l * 0.5, pen.wag * (g + 3), l * 0.85, 0);
  else if (pen.view === 'front') pen.poly(color, 2, -1, -reach, pen.wag * 2, 2, 1);
};
const lure = (stalk: string, glow: string): Detail => (pen) => {
  const { girth: g, wag } = pen;
  if (pen.view === 'front') { pen.line(stalk, 1, 0, -3, wag, -4, wag * 4); pen.oval(glow, -4, wag * 4, 1); pen.dot('w', -4, wag * 4); return; }
  const v = pen.view === 'side' ? -g - 2 : wag * (g + 1);
  pen.line(stalk, pen.length * 0.3, pen.view === 'side' ? -g * 0.7 : 0, 3, v, -1, v + 1);
  pen.oval(glow, -2, v + 1, 1); pen.dot('w', -2, v + 1);
};
const claws = (color: string, light: string, r = 2): Detail => (pen) => {
  const { girth: g, wag } = pen;
  const nose = pen.view === 'front' ? 1 : -3;
  each((side) => {
    const v = side * (g + (pen.view === 'side' ? 0 : 2)) + side * wag;
    pen.line(color, pen.view === 'front' ? g : 3, side * g * 0.6, 1, v, nose, v);
    pen.oval(color, nose, v, r);
    pen.dot(light, nose, v, nose - 1, v);
    pen.dot('.', nose - r, v);
  });
};
const legs = (color: string, n: number, reach: number): Detail => (pen) => {
  const { length: l, girth: g, wag } = pen;
  if (pen.view === 'front') {
    each((side) => { for (let i = 0; i < 3; i++) pen.line(color, g + i, side * g * 0.7, g - 1 + i * 2, side * (g + reach), g + 2 + i * 2 + (i % 2) * wag, side * (g + reach + 1)); });
    return;
  }
  for (let i = 0; i < n; i++) {
    const u = l * (0.25 + i / n * 0.5);
    both(pen, (side) => pen.line(color, u, side * g * 0.6, u + 1, side * (g + reach - 1), u + 2 + (i % 2 ? wag : -wag), side * (g + reach)));
  }
};
const feelers = (color: string, reach: number): Detail => (pen) => each((side) => {
  const start = pen.view === 'front' ? 1 : 2;
  pen.line(color, start, side, start - reach * 0.7, side * 2, start - reach, side * (4 + pen.wag));
});
const arms = (color: string, tip: string, n: number, reach: number): Detail => (pen) => {
  const { girth: g, wag } = pen;
  for (let i = 0; i < n; i++) {
    const v = (i / (n - 1) - 0.5) * 2;
    const sway = (i % 2 ? wag : -wag) * 1.5;
    if (pen.view === 'front') {
      const a = i / n * Math.PI * 2 + wag * 0.15;
      const end = [g - Math.cos(a) * (g + reach), Math.sin(a) * (g + reach)];
      pen.line(color, g, 0, ...end); pen.dot(tip, ...end);
      continue;
    }
    pen.line(color, 2, v * g * 0.6, -reach * 0.5, v * g + sway, -reach, v * (g + 1) - sway);
    pen.line(color, 2, v * g * 0.6 + 1, -reach * 0.5, v * g + sway + 1);
    pen.dot(tip, -reach, v * (g + 1) - sway, -reach * 0.5, v * g + sway);
  }
};
const wings = (color: string, light: string, span: number): Detail => (pen) => {
  const { length: l, girth: g, wag } = pen;
  if (pen.view === 'front') {
    each((side) => {
      pen.poly(color, g - 1, 0, g - 1 - wag * 4, side * (span + 1), g + 3, side * 2);
      pen.line(light, g - 1, side * 2, g - 1 - wag * 4, side * span);
    });
    return;
  }
  each((side) => {
    // Edge-on, the far wing folds up behind the body.
    const reach = pen.view === 'side' ? span * (side * wag > 0 ? 0.95 : 0.6) : span;
    pen.poly(color, l * 0.08, 0, l * 0.42 + wag, side * (reach + 1), l * 0.6, side * reach * 0.6, l * 0.95, 0);
    pen.line(light, l * 0.16, side * 2, l * 0.42 + wag, side * reach);
  });
};
/** A ray keeps its real face on its back and a smile underneath. */
const rayFace: Detail = (pen) => {
  if (pen.view !== 'belly') return;
  pen.line('k', 3, -2, 4, 0, 3, 2);
  each((side) => { pen.dot('k', 1, side * 2); pen.line('s', 6, side * 2, 8, side * 2); });
};
const spiral = (color: string): Detail => (pen) => {
  const { length: l, girth: g } = pen;
  const uv: number[] = [];
  for (let i = 0; i <= 26; i++) {
    const a = i * 0.46;
    const r = g * (0.8 - i * 0.027);
    uv.push((pen.view === 'front' ? g : l / 2) + Math.cos(a) * r, Math.sin(a) * r);
  }
  if (pen.view !== 'belly') pen.line(color, ...uv);
};
const gills = (stem: string, tip: string): Detail => (pen) => each((side) => {
  for (let i = 0; i < 3; i++) {
    const u = (pen.view === 'front' ? 2 : 3) + i * 2;
    pen.line(stem, u, side * pen.girth * 0.7, u - 1 + i, side * (pen.girth + 3 + (i % 2 ? pen.wag : 0)));
    pen.dot(tip, u - 1 + i, side * (pen.girth + 3 + (i % 2 ? pen.wag : 0)));
  }
});

type Colors = readonly [back: string, body: string, belly: string, fin: string, shine: string, iris: string];
function make([back, body, belly, fin, shine, iris]: Colors, rest: Partial<Look>): Look {
  return {
    back, body, belly, fin, shine, iris, length: 18, girth: 5, shape: SHAPES.round, eye: 'big',
    tail: 5, tailKind: 'fork', dorsal: 3, fins: 3, nose: 0, wave: 0, supple: 1, ...rest,
  };
}
const slim = (colors: Colors, rest: Partial<Look> = {}) =>
  make(colors, { length: 20, girth: 3.6, shape: SHAPES.slim, eye: 'small', dorsal: 2, ...rest });
const eel = (colors: Colors, rest: Partial<Look> = {}) =>
  make(colors, { length: 33, girth: 2.5, shape: SHAPES.eel, eye: 'small', dorsal: 0, fins: 0, tail: 2, tailKind: 'fan', wave: 1.05, supple: 0.5, ...rest });
const shell = (colors: Colors, rest: Partial<Look>) =>
  make(colors, { length: 13, girth: 6.5, shape: SHAPES.disc, tail: 0, tailKind: 'none', dorsal: 0, fins: 0, supple: 0.2, ...rest });
const ray = (colors: Colors, rest: Partial<Look> = {}) =>
  make(colors, { length: 15, girth: 3.4, shape: SHAPES.slim, eye: 'small', dorsal: 0, fins: 0, tail: 8, tailKind: 'whip', under: wings(colors[1], colors[4], 10), over: rayFace, ...rest });

const LOOKS: Record<V2FishId, Look> = {
  bass: make(['G', 'g', 'c', 'G', 'j', 'c'], { marks: spots('G', 4) }),
  emerald_perch: make(['g', 'G', 'J', 'o', 'j', 'Y'], { marks: bars('g', 0.35, 0.5, 0.65, 0.8), under: spines('g', 'J', 5, 4) }),
  crimson_koi: make(['r', 'p', 'c', 'r', 'Y', 'y'], { marks: patches('r', [0.3, -0.4, 0.45], [0.66, -0.1, 0.5]), over: whiskers('d'), fins: 4 }),
  sunfish: make(['t', 'e', 'y', 'B', 'C', 'c'], { length: 15, girth: 7, tail: 4, tailKind: 'fan', marks: patches('o', [0.6, 0.5, 0.45]), under: sail('B', 'u', 4) }),
  harbor_carp: make(['d', 'h', 'y', 'd', 'c', 'c'], { girth: 5.5, marks: spots('d'), over: whiskers('b') }),
  silver_trout: slim(['i', 's', 'a', 's', 'w', 'c'], { eye: 'big', marks: band('P', 0) }),
  striped_reef_bass: make(['T', 'e', 'C', 'o', 'A', 'Y'], { marks: bars('o', 0.34, 0.55, 0.76) }),
  clown_tang: make(['R', 'o', 'c', 'y', 'Y', 'c'], { length: 15, girth: 6.5, marks: all(bars('w', 0.33, 0.66), bars('k', 0.42, 0.75)) }),
  lionfish: make(['R', 'o', 'p', 'R', 'c', 'Y'], { marks: bars('c', 0.35, 0.52, 0.69), under: spines('R', 'c', 6, 6), fins: 5 }),
  parrotfish: make(['B', 'e', 'j', 'P', 'u', 'p'], { marks: all(patches('j', [0.14, 0.2, 0.5]), spots('u', 4)) }),
  volt_eel: eel(['B', 'B', 'U', 'B', 'U', 'Y'], { eye: 'small', marks: spots('Y', 5), over: (pen) => pen.line('Y', 14, -5, 16, -3, 14, -2) }),
  tiger_shrimp: make(['R', 'r', 'p', 'R', 'Y', 'c'], { length: 19, girth: 4.6, shape: SHAPES.shrimp, dorsal: 0, fins: 0, nose: 5, tailKind: 'fan', supple: 1.5, marks: bars('b', 0.4, 0.58, 0.76), under: detail(legs('p', 4, 3), feelers('o', 6)) }),
  king_crab: shell(['R', 'r', 'o', 'R', 'p', 'c'], { length: 11, nose: 4, girth: 7, marks: spots('o', 5), under: detail(legs('R', 3, 5), claws('r', 'p', 3)) }),
  opal_lobster: make(['B', 'u', 'U', 'v', 'A', 'A'], { length: 17, girth: 4, shape: SHAPES.shrimp, dorsal: 0, fins: 0, nose: 7, tailKind: 'fan', marks: bars('A', 0.45, 0.6, 0.75), under: detail(legs('v', 4, 3), feelers('l', 7), claws('v', 'l', 2)) }),
  mantis_prawn: make(['G', 'g', 'j', 'g', 'J', 'P'], { length: 19, girth: 4.2, shape: SHAPES.shrimp, dorsal: 0, fins: 0, nose: 5, tailKind: 'fan', supple: 1.4, marks: all(bars('A', 0.5), bars('o', 0.62), bars('P', 0.74)), under: detail(legs('e', 4, 3), feelers('C', 5), claws('R', 'o', 2)) }),
  abyssal_nautilus: shell(['m', 'p', 'c', 'm', 'c', 'A'], { length: 15, girth: 7, nose: 6, eye: 'small', marks: (t) => t < 0.22 && 'v', under: arms('v', 'l', 5, 6), over: spiral('R') }),
  lantern_angler: make(['V', 'i', 'n', 'v', 'v', 'Y'], { length: 17, girth: 6.4, shape: SHAPES.bighead, nose: 2, teeth: true, over: lure('t', 'A') }),
  swordfish: slim(['B', 'u', 'a', 'B', 'C', 'w'], { length: 17, nose: 8, dorsal: 4, over: bill('u', 'C', 8) }),
  coelacanth: make(['n', 'B', 'i', 'i', 's', 'U'], { marks: spots('U', 4), fins: 4 }),
  oarfish: eel(['r', 'a', 'w', 'r', 'w', 'c'], { length: 34, girth: 2.2, under: spines('r', 'r', 7, 3) }),
  ghost_shark: make(['i', 's', 'a', 's', 'C', 'A'], { length: 20, girth: 4.6, shape: SHAPES.slim, dorsal: 5, fins: 4, teeth: true, marks: bars('i', 0.3) }),
  choogfish: make(['V', 'e', 'A', 'v', 'A', 'c'], { length: 16, girth: 7, fins: 2, tail: 4, teeth: true, marks: all(patches('v', [0.7, -0.5, 0.35]), spots('V', 6)), under: spines('v', 'l', 4, 4), over: (pen) => { const l = pen.view === 'front' ? pen.girth * 1.7 : pen.length * 0.62; pen.line('G', l, -pen.girth, l + 1, 0, l, pen.girth + 2); pen.line('j', l + 1, -pen.girth + 1, l + 2, 0, l + 1, pen.girth + 1); } }),
  mudskipper: make(['d', 'h', 'p', 'h', 'c', 'c'], { shape: SHAPES.bighead, girth: 4.4, marks: spots('A', 5), dorsal: 4, under: legs('o', 2, 3) }),
  frogfish: make(['o', 'y', 'c', 'o', 'Y', 'j'], { length: 15, girth: 6.4, tailKind: 'fan', marks: patches('R', [0.62, -0.4, 0.22], [0.45, 0.2, 0.2]), under: legs('h', 2, 4), over: lure('h', 'r'), nose: 2 }),
  glass_catfish: slim(['T', 't', 'A', 't', 'C', 'C'], { eye: 'big', marks: all(bars('U', 0.4, 0.52, 0.64, 0.76), band('w', 0)), over: whiskers('A', 6) }),
  barreleye: make(['n', 't', 'n', 'n', 'C', 'J'], { shape: SHAPES.bighead, girth: 5.4, marks: (t, s, _u, view) => t < 0.4 && view !== 'belly' && (Math.abs(Math.abs(s) - 0.45) < 0.22 ? 'J' : 'T') }),
  sun_koi: make(['o', 'Y', 'c', 'r', 'w', 'y'], { girth: 5.6, fins: 5, tail: 6, marks: patches('r', [0.3, -0.5, 0.35], [0.7, -0.1, 0.4]), under: spines('o', 'Y', 6, 5), over: whiskers('y', 5) }),
  void_whale: make(['n', 'V', 'v', 'V', 'l', 'P'], { length: 19, girth: 6.2, shape: SHAPES.bighead, dorsal: 0, fins: 4, marks: spots('w', 7), over: (pen) => { if (pen.view !== 'belly') pen.line('P', pen.view === 'front' ? 0 : 5, -pen.girth * 0.6, pen.view === 'front' ? -3 : 4, -pen.girth - 2, pen.view === 'front' ? -2 : 7, -pen.girth - 3); } }),
  prismatic_kraken: shell(['V', 'v', 'l', 'V', 'l', 'Y'], { length: 13, girth: 6, nose: 11, shape: SHAPES.disc, supple: 0.7, marks: patches('A', [0.75, 0, 0.3]), under: detail(arms('V', 'P', 7, 10), arms('v', 'A', 4, 8)) }),
  astral_sturgeon: slim(['V', 'B', 'U', 'V', 'l', 'l'], { girth: 4.2, eye: 'big', marks: all(band('y', -0.75, 0.16), spots('w', 6)), over: whiskers('y', 3) }),
  reed_pike: slim(['G', 'g', 'J', 'G', 'j', 'c'], { shape: SHAPES.slim, teeth: true, marks: spots('J', 4) }),
  lantern_dace: make(['B', 'u', 'U', 'B', 'C', 'c'], { nose: 2, eye: 'small', marks: band('C', 0), over: lure('t', 'y') }),
  sunburst_anemone: shell(['R', 'o', 'y', 'R', 'y', 'c'], { length: 11, girth: 6.5, nose: 7, eye: 'small', shape: SHAPES.cone, under: detail(arms('r', 'Y', 7, 7), arms('o', 'Y', 4, 5)) }),
  coral_moray: eel(['R', 'o', 'p', 'R', 'p', 'c'], { teeth: true, marks: spots('C', 4) }),
  storm_manta: ray(['B', 'i', 'a', 'i', 'U', 'U'], { marks: band('Y', 0, 0.3) }),
  hermit_galleon: shell(['b', 'd', 'h', 'd', 'h', 'c'], { nose: 5, eye: 'small', over: detail(spiral('c'), (pen) => { if (pen.view === 'belly') return; const u = pen.view === 'front' ? 0 : 6; pen.line('b', u, -pen.girth, pen.view === 'front' ? -4 : 6, pen.view === 'front' ? 0 : -pen.girth - 4); pen.poly('r', ...(pen.view === 'front' ? [-4, 0, -3, 4, -1, 0] : [6, -pen.girth - 4, 10, -pen.girth - 3, 6, -pen.girth - 1])); }), under: detail(legs('d', 3, 3), claws('o', 'h', 2)) }),
  glass_scyllarid: make(['t', 'T', 'U', 's', 'C', 'c'], { length: 18, girth: 4.6, shape: SHAPES.shrimp, dorsal: 0, fins: 0, eye: 'small', nose: 3, tailKind: 'fan', marks: bars('C', 0.38, 0.54, 0.7), under: detail(legs('s', 4, 3), (pen) => each((side) => pen.poly('U', 4, side * 2, -3, side * (4 + pen.wag), 0, side * 7, 5, side * 5))) }),
  titan_barnacle: shell(['i', 's', 'a', 'i', 'a', 'c'], { length: 10, girth: 7.5, nose: 5, eye: 'none', shape: SHAPES.cone, marks: bars('i', 0.45, 0.8), under: detail(arms('t', 'e', 5, 5), (pen) => each((side) => { pen.oval('i', 2, side * 5, 3); pen.oval('n', 1, side * 5, 1); })) }),
  trench_goblin: slim(['V', 'm', 'f', 'V', 'l', 'c'], { teeth: true, nose: 3, over: (pen) => { if (pen.view === 'front') pen.poly('l', 1, -2, 4, 0, 1, 2); else pen.poly('l', 4, -2, -3, -1, 3, 0); } }),
  vampire_squid: shell(['R', 'm', 'p', 'R', 'r', 'C'], { length: 13, girth: 5.5, nose: 9, supple: 0.7, under: (pen) => { if (pen.view === 'front') for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; pen.poly('R', pen.girth, 0, pen.girth - Math.cos(a) * 11, Math.sin(a) * 11, pen.girth - Math.cos(a + 0.78) * 8, Math.sin(a + 0.78) * 8); } else pen.poly('R', 3, -4, -8, -7 - pen.wag, -6, -3, -9, 0, -6, 3, -8, 7 + pen.wag, 3, 4); arms('r', 'p', 5, 8)(pen); } }),
  hadal_gulper: make(['n', 'V', 'i', 'i', 'l', 'P'], { length: 17, girth: 6, shape: SHAPES.bighead, tail: 8, tailKind: 'whip', dorsal: 0, fins: 1, eye: 'small', teeth: true, over: (pen) => { if (pen.view === 'side') { pen.poly('k', 0, -1, 9, 1, 0, 4); pen.dot('c', 1, 0, 4, 0, 2, 3, 5, 3); } } }),
  leech_violin: eel(['b', 'm', 'p', 'R', 'p', 'c'], { length: 32, girth: 2.8, marks: (t, s) => t > 0.3 && t < 0.72 && (Math.abs(s) < 0.2 ? 'c' : 'h') }),
  bog_axolotl: make(['P', 'p', 'f', 'P', 'f', 'w'], { shape: SHAPES.bighead, girth: 4.6, eye: 'small', dorsal: 1, fins: 0, tail: 6, tailKind: 'fan', under: detail(gills('m', 'r'), legs('m', 2, 3)) }),
  moss_coffer: shell(['G', 'd', 'h', 'G', 'j', 'y'], { length: 14, girth: 7.5, eye: 'small', shape: SHAPES.box, teeth: true, marks: all(bars('k', 0.4), (t, s) => Math.abs(t - 0.5) < 0.09 && Math.abs(s) < 0.2 && 'y', (t, _s, u, view) => t > 0.72 && view !== 'belly' && Math.round(u) % 3 !== 0 && 'g'), under: detail(legs('G', 2, 3), (pen) => pen.line('j', pen.view === 'front' ? 2 : 9, -6, pen.view === 'front' ? -3 : 11, -9 - pen.wag)) }),
  ember_serpent: eel(['R', 'o', 'Y', 'R', 'Y', 'Y'], { under: spines('r', 'Y', 7, 3), marks: spots('r', 5) }),
  iron_behemoth: make(['n', 's', 'i', 'n', 'a', 'c'], { girth: 6, length: 19, eye: 'small', marks: all(bars('i', 0.3, 0.48, 0.66, 0.84), band('o', 0.1, 0.1)) }),
  chronos_marlin: slim(['B', 'u', 'a', 'B', 'C', 'c'], { length: 17, girth: 4, nose: 7, under: sail('B', 'u', 6), over: bill('s', 'a', 7), marks: (t, s) => { const d = Math.hypot((t - 0.5) * 2.2, s); return d < 0.3 ? 'i' : d < 0.55 && 'y'; } }),
  world_eater_eel: eel(['k', 'V', 'm', 'V', 'P', 'P'], { girth: 2.9, teeth: true, marks: spots('P', 5) }),
  flying_sardine: slim(['B', 's', 'w', 'B', 'w', 'c'], { girth: 3, length: 18, fins: 0, dorsal: 1, under: wings('a', 'U', 9) }),
  skipjack_runner: slim(['B', 'u', 'a', 'B', 'C', 'c'], { marks: (t, s) => t > 0.3 && s > 0.35 && Math.round(t * 20) % 3 === 0 && 'n' }),
  gilt_mackerel: slim(['d', 'y', 'c', 'd', 'Y', 'c'], { marks: bars('G', 0.35, 0.48, 0.61, 0.74) }),
  ribbon_bonito: slim(['V', 'P', 'f', 'm', 'f', 'c'], { girth: 3, under: (pen) => each((side) => pen.line(side < 0 ? 'l' : 'm', 6, side * 2, 11, side * 6, 16, side * (5 + pen.wag), 19, side * (7 - pen.wag))) }),
  azure_barracuda: slim(['n', 'B', 's', 'n', 'U', 'c'], { length: 22, girth: 3.2, teeth: true, marks: spots('u', 4) }),
  sailfin_comet: slim(['V', 'm', 'p', 'V', 'P', 'c'], { length: 18, under: sail('m', 'o', 6), marks: band('Y', -0.1, 0.16) }),
  bluefin_monarch: make(['B', 'u', 'C', 'B', 'U', 'c'], { eye: 'small', marks: band('c', 0.4, 0.1), under: spines('y', 'Y', 4, 3) }),
  tempest_albacore: make(['n', 'i', 's', 'B', 'a', 'c'], { eye: 'small', marks: (t, s) => Math.abs(t - 0.5 - (Math.abs(s * 2 % 1) - 0.5) * 0.16) < 0.045 && 'U' }),
  wisp_minnow: slim(['T', 't', 'A', 'T', 'A', 'c'], { length: 17, girth: 3, marks: spots('C', 4), tail: 6, over: (pen) => { if (pen.view !== 'front') pen.line('A', pen.length, 1, pen.length + 5, 2 * pen.wag); } }),
  paper_flounder: ray(['s', 'a', 'w', 's', 'w', 'w'], { tail: 4, tailKind: 'fan', under: wings('a', 'w', 8), marks: patches('n', [0.55, 0, 0.3]) }),
  mirror_tetra: make(['B', 'l', 'f', 'B', 'f', 'c'], { eye: 'small', marks: all(patches('w', [0.42, -0.1, 0.35]), patches('U', [0.68, 0, 0.35])) }),
  fog_lamprey: eel(['i', 's', 'a', 'i', 'a', 'a'], { teeth: true, marks: spots('w', 6), over: (pen) => { if (pen.view !== 'front') { pen.oval('f', 0, 0, 2); pen.oval('V', 0, 0, 1); pen.dot('w', -1, 0, 1, 0); } } }),
  eclipse_ray: ray(['k', 'V', 'v', 'V', 'l', 'l'], { marks: (t, s) => { const d = Math.hypot((t - 0.5) * 2.4, s * 0.8); return d < 0.42 ? 'k' : d < 0.8 && 'y'; } }),
  clockwork_nautilus: shell(['d', 'y', 'c', 'd', 'Y', 'A'], { length: 15, girth: 7, nose: 6, eye: 'small', marks: all((t) => t < 0.2 && 't', spots('c', 6)), under: arms('t', 'e', 5, 6), over: spiral('b') }),
  revenant_orca: make(['n', 'n', 'a', 'n', 's', 'w'], { length: 19, girth: 5.4, eye: 'small', dorsal: 6, fins: 4, teeth: true, marks: (t, s, _u, view) => view === 'belly' ? undefined : patches('w', [0.28, -0.25, 0.24])(t, s, 0, view) }),
  mirage_leviathan: eel(['B', 'V', 'l', 'u', 'P', 'l'], { length: 30, girth: 2.8, marks: spots('C', 5), under: (pen) => each((side) => { const u = pen.view === 'front' ? 2 : 5; pen.poly('v', u, side, u - 5, side * 5, u + 3, side * 3); if (pen.view !== 'front') pen.poly('u', 14, side * 2, 17, side * (6 + pen.wag), 19, side * 2); }) }),
};

const championLook = ({ colors: [body, shade, shine], crest, lamp }: ChampionLook): Look => make([body, body, shade, shade, shine, shine], {
  length: 27, girth: 9, tail: 9, dorsal: crest === 'sail' ? 0 : 3, fins: 5, teeth: true, marks: spots(shade, 5),
  ...(crest === 'sail' && { under: sail(body, shine, 7) }),
  ...(crest === 'shell' && { under: spines(shade, shine, 7, 4), over: spiral(shine) }),
  ...(crest === 'lamp' && { nose: 3, over: lure(shine, lamp) }),
  ...(crest === 'horn' && { nose: 2, over: (pen: BodyPen) => each((side) => {
    if (pen.view === 'side' && side > 0) return;
    const u = pen.view === 'front' ? 2 : 5;
    pen.poly(shine, u + 3, side * 5, u - 6, side * (pen.girth + 3), u - 1, side * 3);
  }) }),
  ...(crest === 'crown' && { over: (pen: BodyPen) => {
    if (pen.view === 'belly') return;
    const g = pen.girth;
    if (pen.view === 'side') pen.poly('y', 8, -g * 0.7, 6, -g - 5, 10, -g - 2, 13, -g - 6, 16, -g - 2, 20, -g - 5, 18, -g * 0.7);
    else {
      const u = pen.view === 'front' ? 3 : 9;
      pen.poly('y', u, -5, u - 7, -6, u - 3, -2, u - 8, 0, u - 3, 2, u - 7, 6, u, 5);
      pen.dot('P', u - 1, 0);
    }
  } }),
});

/** Pixels across a pose, next to the 24 of a fish seen side-on and the 40 of a champion. */
export const POSE_SIZE = 38;
export const CHAMPION_POSE_SIZE = 58;

const sprites = new Map<string, PoseSprite>();
export function getFishPose(id: V2FishId | ChampionId, pose: AngledPose, frame: 0 | 1): PoseSprite {
  const key = `${id}:${pose}:${frame}`;
  let sprite = sprites.get(key);
  if (!sprite) {
    const champion = Object.hasOwn(bossChampions, id);
    const look = champion ? championLook(bossChampions[id as ChampionId].look) : LOOKS[id as V2FishId];
    const size = champion ? CHAMPION_POSE_SIZE : POSE_SIZE;
    sprite = pose === 'front' ? drawFront(look, frame, size) : drawSpinePose(look, pose, frame, size);
    sprites.set(key, sprite);
  }
  return sprite;
}
