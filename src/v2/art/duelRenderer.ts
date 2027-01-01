// Draws a boss duel over the first-person scene. Reads DuelState; decides nothing.
import type { pixelTools } from '../../art/palette';
import type { RodId } from '../../types/game';
import {
  ANSWER_SEC, armStage, CHOIR_PADS, DUEL_INTRO_SEC, EYE_RADIUS, FOCUS_SEC, gateHalf, KNOT_RADIUS, KRAKEN_LANES,
  needsBurn, NET_HALF_WIDTH, nextKnot, SUN, thrownAt, wraithAt, type DuelState,
} from '../bosses/duels';
import { dotRing, sceneCopy } from './atmosphere';
import { drawFist, drawFirstPersonRod, drawSleeve } from './firstPersonRod';
import { drawV2Sprite } from './spriteCache';

type Pixels = ReturnType<typeof pixelTools>;
export interface DuelScene {
  ctx: CanvasRenderingContext2D;
  px: Pixels;
  w: number;
  h: number;
  surface: number;
  t: number;
  /** Frozen at zero when the player asked for reduced motion. */
  motion: number;
  reducedMotion: boolean;
  portraitId: string;
  rival: boolean;
  rodId: RodId;
}

const INK = '#151525';
const GOLD = '#ffd23f';
const TEAL = '#7ef9e8';
const RED = '#ff5a5f';
const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const hex = (alpha: number) => Math.round(clamp(alpha, 0, 255)).toString(16).padStart(2, '0');

const DIGITS = [
  0b111101101101111, 0b010110010010111, 0b111001111100111, 0b111001111001111, 0b101101111001001,
  0b111100111001111, 0b111100111101111, 0b111001001001001, 0b111101111101111, 0b111101111001111,
];
function digit(px: Pixels, n: number, x: number, y: number, size: number, color: string) {
  for (let bit = 0; bit < 15; bit++) {
    if (DIGITS[n % 10] & (1 << (14 - bit))) {
      px.rect(color, x + (bit % 3 - 1.5) * size, y + (Math.floor(bit / 3) - 2.5) * size, size, size);
    }
  }
}
function disc(px: Pixels, color: string, x: number, y: number, rx: number, ry = rx) {
  for (let dy = -ry; dy < ry; dy += 2) {
    const half = rx * Math.sqrt(Math.max(0, 1 - ((dy + 1) / ry) ** 2));
    px.rect(color, x - half, y + dy, half * 2, 2);
  }
}
/** A ring that fills clockwise from the top. */
function dial(px: Pixels, color: string, x: number, y: number, r: number, part: number) {
  const dots = 32;
  for (let i = 0; i < dots; i++) {
    const a = -Math.PI / 2 + i * Math.PI * 2 / dots;
    px.rect(i < part * dots ? color : '#10182899', x + Math.cos(a) * r - 1, y + Math.sin(a) * r - 1, 3, 3);
  }
}

/** When each canvas last saw a hit or a mistake, on the scene clock. */
const flashes = new WeakMap<CanvasRenderingContext2D, { hit: number; hurt: number; hitAt: number; hurtAt: number }>();
function flashAges({ ctx, t }: DuelScene, d: DuelState) {
  let f = flashes.get(ctx);
  if (!f || d.hitSeq < f.hit || d.hurtSeq < f.hurt) {
    flashes.set(ctx, f = { hit: d.hitSeq, hurt: d.hurtSeq, hitAt: -Infinity, hurtAt: -Infinity });
  }
  if (d.hitSeq > f.hit) f.hitAt = t;
  if (d.hurtSeq > f.hurt) f.hurtAt = t;
  f.hit = d.hitSeq;
  f.hurt = d.hurtSeq;
  return { hit: t - f.hitAt, hurt: t - f.hurtAt };
}

/** The boss, far larger than life, rising over the horizon and watching you. */
function boss(s: DuelScene, d: DuelState, sinceHit: number) {
  const { ctx, px, w, h, surface, motion } = s;
  const dark = d.bossId === 'murk' || d.bossId === 'abyssal_angler';
  const rise = clamp(d.elapsed / (DUEL_INTRO_SEC * 0.7));
  // Whole multiples of the portrait's own grid keep its pixels square.
  const size = Math.max(1, Math.round((h * 0.3) / 24)) * 24;
  const shove = sinceHit < 0.25 && !s.reducedMotion ? Math.sin(sinceHit * 50) * 3 : 0;
  const x = w * 0.5 + shove - (d.bossId === 'undertow' ? (d.vars.boat - 0.5) * w * 0.12 : 0);
  const top = surface - size * (0.86 * rise - 0.02) + Math.sin(motion * 1.6) * 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, surface + 3);
  ctx.clip();
  if (dark) ctx.globalAlpha = 0.75;
  drawV2Sprite(ctx, s.portraitId, x - size / 2, top, size);
  ctx.restore();
  if (s.rival) {
    for (let row = 0; row < 9; row++) {
      const half = size * (0.72 - row * 0.035);
      const unit = Math.max(1, h / 150);
      px.rect(INK, x - half - 1, surface - 4 * unit + row * unit, half * 2 + 2, unit + 1);
      px.rect(row === 0 ? '#e0a666' : row % 3 === 2 ? '#4a2e22' : '#8a5834', x - half, surface - 4 * unit + row * unit, half * 2, unit);
    }
  }
  for (let i = 0; i < 9; i++) {
    px.rect('#e9fbffa0', x - size * 0.75 + i * size * 0.17 + Math.sin(motion * 2 + i) * 3, surface + 4 + (i % 3), size * 0.13, 1);
  }
}

function hands(s: DuelScene, left: { x: number; y: number } | null, right: { x: number; y: number } | null) {
  const unit = Math.max(0.7, s.h / 220);
  if (left) {
    drawSleeve(s.px, { x: left.x, y: left.y + 3 * unit }, -1, s.h, unit);
    drawFist(s.px, left, unit);
  }
  if (right) {
    drawSleeve(s.px, { x: right.x, y: right.y + 3 * unit }, 1, s.h, unit);
    drawFist(s.px, right, unit);
  }
}

// ---------------------------------------------------------------------------
// One painter per duel: `scene` sits behind the boat rail, `tool` in front.
// ---------------------------------------------------------------------------

function knots(s: DuelScene, d: DuelState) {
  const { px, w, h, motion } = s;
  const list = [...d.actors].sort((a, b) => a.n - b.n);
  const at = (a: { x: number; y: number }) => ({ x: a.x * w, y: a.y * h });
  // The tangle runs from Pete's winch through every knot to your hands.
  const path = [{ x: w * 0.5, y: s.surface + 2 }, ...list.map(at), { x: w * 0.5, y: h }];
  const burn = d.vars.fuse / d.vars.fuseMax;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    for (let j = 0; j <= 26; j++) {
      const u = j / 26;
      const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u + Math.sin(u * Math.PI) * 8 + Math.sin(motion * 3 + i + j) * 0.8;
      px.rect(INK, x - 2, y - 1, 5, 5);
      px.rect(j % 2 ? '#c89860' : '#8fae5a', x - 1, y, 3, 3);
    }
  }
  const next = nextKnot(d);
  const r = KNOT_RADIUS * (1 + d.ease) * Math.min(w, h * 1.7) * 0.72;
  for (const a of list) {
    const { x, y } = at(a);
    disc(px, INK, x, y, r + 2);
    disc(px, '#7a5433', x, y, r);
    for (let i = 0; i < 9; i++) px.rect(i % 2 ? '#c89860' : '#5f7a3a', x - r * 0.9, y - r * 0.8 + i * r * 0.19, r * 1.8 * (1 - Math.abs(i - 4) * 0.1), 2);
    disc(px, '#1a2233', x, y, r * 0.62);
    digit(px, a.n, x, y, Math.max(2, Math.round(r * 0.17)), a === next && d.hurtSeq ? GOLD : '#ffffff');
  }
  // Fuse: a burning rope along the top of the water.
  const fx = w * 0.2, fw = w * 0.6, fy = s.surface + 12;
  px.rect(INK, fx - 1, fy - 1, fw + 2, 6);
  px.rect(burn < 0.3 ? RED : '#e8832c', fx, fy, fw * clamp(burn), 4);
  px.shine('#fff4cf', fx + fw * clamp(burn), fy + 2, 4);
}
function knife(s: DuelScene, d: DuelState) {
  const { px, w, h } = s;
  const x = d.aimX * w, y = d.aimY * h;
  const u = Math.max(1, h / 200);
  for (let i = 5; i < 22; i++) {
    px.rect(INK, x + i * u - 1, y + i * 1.2 * u - 1, 7 * u, 3 * u);
    px.rect(i < 8 ? '#ffffff' : '#c3d0de', x + i * u, y + i * 1.2 * u, 3 * u, 2 * u);
  }
  hands(s, null, { x: x + 27 * u, y: y + 31 * u });
  for (const side of [-1, 1]) {
    px.rect('#ffffff', x + side * 15 - 3, y, 6, 1);
    px.rect('#ffffff', x, y + side * 15 - 3, 1, 6);
  }
}

function fogged(s: DuelScene, d: DuelState) {
  const { ctx, px, w, h, motion } = s;
  const lx = d.aimX * w, ly = d.aimY * h, r = d.vars.lamp * w;
  // Night everywhere except a soft-edged hole around the lantern.
  const row = 3;
  for (let y = 0; y < h; y += row) {
    const cut = (radius: number) => {
      const dy = (y + 1 - ly) / 1;
      return Math.sqrt(Math.max(0, radius * radius - dy * dy));
    };
    for (const [scale, alpha] of [[1, 190], [1.12, 90], [1.25, 90]] as const) {
      const half = cut(r * scale);
      px.rect('#070d12' + hex(alpha), 0, y, Math.max(0, lx - half), row);
      px.rect('#070d12' + hex(alpha), lx + half, y, Math.max(0, w - lx - half), row);
    }
  }
  disc(px, '#ffe3a01c', lx, ly, r);
  for (let i = 0; i < 10; i++) {
    const x = ((i * 97 + motion * (6 + i)) % (w + 120)) - 60;
    px.rect('#9fb8a81c', x, s.surface + 8 + i * (h - s.surface) * 0.09, 90 + i * 6, 5);
  }
  for (const a of d.actors) {
    const x = a.x * w, y = a.y * h + Math.sin(motion * 2 + a.id) * 2;
    const seen = Math.hypot(a.x - d.aimX, a.y - d.aimY) < d.vars.lamp;
    if (!seen) {
      // In the dark every wisp is the same faint glimmer.
      const glow = 90 + 50 * Math.sin(motion * 3 + a.id * 2);
      px.rect('#cfe8dc' + hex(glow), x - 1, y - 1, 3, 3);
      px.rect('#cfe8dc' + hex(glow * 0.35), x - 3, y - 3, 7, 7);
      continue;
    }
    const color = a.n ? GOLD : RED;
    for (const [k, alpha] of [[13, 40], [9, 80], [5, 230]] as const) disc(px, color + hex(alpha), x, y, k);
    if (a.n) px.shine('#fffbe0', x, y, 6);
    else for (const side of [-1, 1]) px.rect('#3a0712', x + side * 2 - 1, y - 1, 2, 3);
    dial(px, color, x, y, 17, clamp(a.t / (a.n ? FOCUS_SEC.wisp : FOCUS_SEC.decoy * (1 + d.ease))));
  }
  ctx.globalAlpha = 1;
}
function lantern(s: DuelScene, x: number, y: number, lit: boolean) {
  const { px, h } = s;
  const u = Math.max(1, h / 200);
  px.rect(INK, x - 8 * u, y - 13 * u, 16 * u, 26 * u);
  px.rect('#b98a3c', x - 7 * u, y - 12 * u, 14 * u, 4 * u);
  px.rect('#b98a3c', x - 7 * u, y + 8 * u, 14 * u, 4 * u);
  px.rect(lit ? '#ffe08a' : '#4a4030', x - 5 * u, y - 7 * u, 10 * u, 14 * u);
  if (lit) px.rect('#fffbe0', x - 2 * u, y - 3 * u, 4 * u, 8 * u);
  hands(s, null, { x: x + 2 * u, y: y + 18 * u });
}

/** Buoy gates in the boat's own frame: steering slides the whole course sideways. */
function gates(s: DuelScene, d: DuelState) {
  const { px, w, h, surface, motion } = s;
  const v = d.vars;
  for (let i = 0; i < 26; i++) {
    const z = ((i * 0.618 + motion * 0.35) % 1) ** 2;
    const x = (((i * 0.381 + motion * v.current * 0.25 - v.boat * 0.6) % 1) + 1) % 1 * w;
    px.rect('#dff6ff' + hex(50 + 90 * z), x, surface + 4 + z * (h - surface), v.current * (8 + 46 * z), 1 + z * 2);
  }
  const half = gateHalf(d);
  for (const a of [...d.actors].sort((p, q) => p.t - q.t)) {
    const z = clamp(a.t / a.life) ** 1.7;
    const spread = 0.18 + 1.35 * z;
    const y = surface + 6 + z * (h * 0.86 - surface);
    const unit = Math.max(1, (0.25 + z * 1.6) * h / 190);
    const nearest = a === d.actors[0];
    const posts = [-1, 1].map((side) => w * (0.5 + (a.x + side * half - v.boat) * spread));
    for (let x = posts[0]; x < posts[1]; x += 7) px.rect(nearest ? '#ffe27acc' : '#ffffff66', x, y - 15 * unit, 4, Math.max(1, unit));
    for (const [i, x] of posts.entries()) {
      px.rect('#00000040', x - 7 * unit, y + 2 * unit, 14 * unit, 3 * unit);
      px.rect(INK, x - 5 * unit, y - 16 * unit, 10 * unit, 19 * unit);
      px.rect(i ? '#3dc78a' : '#e2483d', x - 4 * unit, y - 15 * unit, 8 * unit, 17 * unit);
      px.rect('#f4f1ff', x - 4 * unit, y - 9 * unit, 8 * unit, 4 * unit);
      px.shine(nearest ? GOLD : '#ffffff', x, y - 18 * unit, Math.max(1, Math.round(2 * unit)));
    }
  }
  // Arrows on the water show which way she is pulling, and blink before the turn.
  const blink = v.turn < 0.9 && Math.floor(motion * 8) % 2 === 0;
  for (let i = 0; i < 3 && !blink; i++) {
    const cx = w * 0.5 + v.current * (w * 0.3 + i * 13);
    for (let k = -4; k <= 4; k++) px.rect(v.turn < 0.9 ? GOLD : TEAL, cx - v.current * Math.abs(k) * 1.5, h * 0.72 + k * 2, 3, 2);
  }
}
function bow(s: DuelScene, d: DuelState) {
  const { px, w, h } = s;
  const lean = clamp(d.vars.vel * 1.2, -1, 1);
  for (let i = 0; i < h * 0.2; i++) {
    const half = 2 + i * 1.5;
    const x = w * 0.5 + lean * (h * 0.2 - i) * 0.5;
    px.rect(INK, x - half - 2, h * 0.83 + i, half * 2 + 4, 1);
    px.rect(i % 7 === 6 ? '#4a2e22' : '#a86d40', x - half, h * 0.83 + i, half * 2, 1);
    px.rect('#e0a666', x - half, h * 0.83 + i, 2, 1);
  }
  const u = Math.max(1, h / 200);
  hands(s, { x: w * 0.5 - 30 * u, y: h * 0.95 - lean * 8 * u }, { x: w * 0.5 + 30 * u, y: h * 0.95 + lean * 8 * u });
}

function throws(s: DuelScene, d: DuelState) {
  const { ctx, px, w, h } = s;
  const fish = ['bass', 'koi', 'carp'];
  for (const a of [...d.actors].sort((p, q) => p.t - q.t)) {
    const { x, y, u } = thrownAt(a);
    const size = h * (0.05 + 0.12 * u);
    const cx = x * w, cy = y * h;
    if (u > 0.25) dotRing(px, a.n ? '#7ef9e8a0' : '#ff5a5fb0', a.x * w, h * 0.86, size * 0.55, size * 0.16, 16);
    if (a.n) {
      const ok = drawV2Sprite(ctx, fish[a.id % fish.length], cx - size / 2, cy - size / 2, size, size, a.id % 2 as 0 | 1, a.x > 0.5);
      if (!ok) disc(px, TEAL, cx, cy, size * 0.3, size * 0.2);
      continue;
    }
    const k = Math.max(1, size / 16);
    px.rect(INK, cx - 8 * k, cy - 3 * k, 16 * k, 6 * k);
    px.rect('#f4efe2', cx - 6 * k, cy - k, 12 * k, 2 * k);
    for (const side of [-1, 1]) for (const up of [-1, 1]) disc(px, '#f4efe2', cx + side * 7 * k, cy + up * 2 * k, 2.6 * k);
    px.rect(RED, cx - 8 * k, cy + 5 * k, 16 * k, Math.max(1, k));
  }
}
function net(s: DuelScene, d: DuelState) {
  const { px, w, h } = s;
  const x = d.aimX * w, y = h * 0.86, rx = NET_HALF_WIDTH * (1 + d.ease) * w, ry = h * 0.045;
  for (let i = -5; i <= 5; i++) px.line('#d8e6ee90', x + i * rx / 5.5, y + ry * 0.3, x + i * rx / 9, y + ry * 2.4);
  for (let j = 1; j < 4; j++) px.rect('#d8e6ee70', x - rx * (1 - j * 0.15), y + ry * j * 0.6, rx * 2 * (1 - j * 0.15), 1);
  dotRing(px, INK, x, y + 1, rx, ry, 90, 0, 5);
  dotRing(px, '#d99a4e', x, y, rx, ry, 90, 0, 3);
  const u = Math.max(1, h / 200);
  hands(s, { x: x - rx - 2 * u, y: y + 4 * u }, { x: x + rx + 2 * u, y: y + 4 * u });
  // Three missed fish cost a mistake.
  for (let i = 0; i < 3; i++) px.rect(i < d.vars.hunger ? RED : '#ffffff50', x - 11 + i * 8, y - ry - 9, 6, 4);
}

function arms(s: DuelScene, d: DuelState) {
  const { px, w, h, motion } = s;
  const scale = h / 200;
  KRAKEN_LANES.forEach((lane, i) => {
    const on = d.vars.lane === i;
    dotRing(px, on ? GOLD : '#ffffff50', lane * w, h * 0.84, 26 * scale, 7 * scale, on ? 30 : 16, on ? motion : 0);
  });
  for (const a of d.actors) {
    const stage = armStage(a);
    const up = stage === 'sinking' ? clamp(1 - (a.t - a.life) / 0.45) : clamp(a.t / a.life) ** 0.7;
    const length = h * 0.56 * up;
    const gold = stage === 'gold';
    const [edge, skin, sucker] = gold ? ['#fff4b0', '#f0b824', '#fff8d8']
      : stage === 'sinking' ? ['#7d8aa0', '#4d5870', '#8f9bb0'] : ['#c064cf', '#5e2874', '#f2a8d8'];
    const x = KRAKEN_LANES[a.n] * w;
    const step = Math.max(2, length / 29);
    const joints = Array.from({ length: 30 }, (_, j) => {
      const u = j / 29;
      return {
        // Thick at the water, curling over at the tip.
        r: (18 * (1 - u) ** 0.8 + 4) * scale,
        x: x + (Math.sin(motion * 3 + u * 4 + a.id) * 9 * u + Math.max(0, u - 0.75) ** 2 * 260) * scale,
        y: h * 0.86 - Math.sin(u * 1.75) * length,
      };
    });
    for (const j of joints) px.rect(edge, j.x - j.r - 2, j.y - step - 2, j.r * 2 + 4, step * 2 + 4);
    for (const j of joints) px.rect(skin, j.x - j.r, j.y - step, j.r * 2, step * 2);
    for (const [i, j] of joints.entries()) {
      if (i % 4 === 1) for (const side of [-0.45, 0.45]) px.rect(sucker, j.x + side * j.r - 2, j.y, 4 * scale, 3 * scale);
    }
    if (gold) dotRing(px, '#ffffff', x, h * 0.86 - length, 22 * scale, 16 * scale, 20, motion * 3, 3);
  }
}
function harpoon(s: DuelScene, d: DuelState, sinceHit: number) {
  const { px, w, h } = s;
  const u = Math.max(1, h / 200);
  const to = KRAKEN_LANES[d.vars.lane] * w;
  const from = { x: w * 0.5 + (to - w * 0.5) * 0.35, y: h * 1.02 };
  const reach = sinceHit < 0.15 ? 0.55 : 0.36;
  const tip = { x: from.x + (to - from.x) * 0.8, y: h - h * reach };
  px.line(INK, from.x - 2, from.y, tip.x - 2, tip.y, 7 * u);
  px.line('#8a5834', from.x, from.y, tip.x, tip.y, 3 * u);
  for (let i = 0; i < 12; i++) {
    px.rect(INK, tip.x - (i * 0.6 + 1) * u, tip.y - (13 - i) * u, (i * 1.2 + 4) * u, u + 1);
    px.rect('#dfe9f2', tip.x - i * 0.6 * u, tip.y - (13 - i) * u, (i * 1.2 + 2) * u, u);
  }
  const grip = (k: number) => ({ x: from.x + (tip.x - from.x) * k, y: from.y + (tip.y - from.y) * k });
  hands(s, grip(0.45), grip(0.15));
}

function waves(s: DuelScene, d: DuelState) {
  const { px, w, h, surface, motion } = s;
  for (const a of d.actors) {
    const z = clamp(a.t / a.life) ** 2;
    const y = surface + 2 + z * (h * 0.78 - surface);
    const tall = h * (0.02 + 0.36 * z);
    for (let x = 0; x < w; x += 4) {
      const crest = y - tall * (0.82 + 0.18 * Math.sin(x * 0.03 + motion * 2 + a.id));
      px.rect('#123f66', x, crest, 4, y - crest + 6 + 16 * z);
      px.rect('#2f7fb8', x, crest + tall * 0.2, 4, tall * 0.25);
      px.rect('#f4fbff', x, crest, 4, 2 + 5 * z);
      if ((x / 4) % 3 === 0) px.rect('#dff6ffb0', x, crest - 3 - 7 * z, 2, 3);
    }
  }
}
function wheel(s: DuelScene, d: DuelState) {
  const { px, w, h } = s;
  const v = d.vars, u = Math.max(1, h / 200);
  const cx = w * 0.5, cy = h * 1.02, r = 52 * u, turn = -v.tilt * 1.2;
  for (const [c, k] of [[INK, 7], ['#a86d40', 4]] as const) dotRing(px, c, cx, cy, r, r, 110, 0, k * u);
  for (let i = 0; i < 8; i++) {
    const a = turn + i * Math.PI / 4;
    px.line('#8a5834', cx, cy, cx + Math.cos(a) * (r + 12 * u), cy + Math.sin(a) * (r + 12 * u), 3 * u);
  }
  hands(s, { x: cx - r * 0.72, y: cy - r * 0.68 }, { x: cx + r * 0.72, y: cy - r * 0.68 });
  // Level gauge: keep the bubble out of the red.
  const gw = Math.min(w * 0.4, 190 * u), gy = h * 0.67;
  px.rect(INK, cx - gw / 2 - 2, gy - 2, gw + 4, 9 * u + 4);
  px.rect('#7a2230', cx - gw / 2, gy, gw, 9 * u);
  px.rect('#a8842e', cx - gw * 0.35, gy, gw * 0.7, 9 * u);
  px.rect('#2c8a6c', cx - gw * 0.18, gy, gw * 0.36, 9 * u);
  px.rect('#ffffff', cx + clamp(v.tilt, -1, 1) * gw / 2 - 3 * u, gy - 2, 6 * u, 9 * u + 4);
  const wave = d.actors[0];
  const due = wave ? wave.life - wave.t : 9;
  if (v.brace || due < 0.6) {
    const color = v.brace ? TEAL : RED;
    for (const side of [-1, 1]) px.rect(color, cx + side * (gw / 2 + 12 * u) - 4 * u, gy - 4 * u, 8 * u, 17 * u);
  }
}

const SIDES = [{ x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 }];
function hooks(s: DuelScene, d: DuelState) {
  const { px, w, h } = s;
  const c = { x: w * 0.5, y: h * 0.55 };
  const reach = { x: w * 0.42, y: h * 0.4 };
  const first = [...d.actors].sort((a, b) => a.life - a.t - (b.life - b.t))[0];
  for (const a of d.actors) {
    const u = clamp(a.t / a.life);
    const side = SIDES[a.n];
    const out = 1 - u * u * 0.72;
    const x = c.x + side.x * reach.x * out, y = c.y + side.y * reach.y * out;
    const k = (1.1 + u * 1.5) * h / 200;
    px.line(INK, c.x + side.x * w * 0.6, c.y + side.y * h * 0.7, x, y, 4 * k);
    px.line('#8f9bb0', c.x + side.x * w * 0.6, c.y + side.y * h * 0.7, x, y, 2 * k);
    for (let i = 0; i <= 18; i++) {
      const ang = i / 18 * Math.PI * 1.35 + Math.atan2(side.y, side.x) - 0.3;
      px.rect(INK, x + Math.cos(ang) * 11 * k - 3 * k, y + Math.sin(ang) * 11 * k - 3 * k, 7 * k, 7 * k);
    }
    for (let i = 0; i <= 18; i++) {
      const ang = i / 18 * Math.PI * 1.35 + Math.atan2(side.y, side.x) - 0.3;
      px.rect(i % 4 === 0 ? '#ffb27a' : '#c85a32', x + Math.cos(ang) * 11 * k - 2 * k, y + Math.sin(ang) * 11 * k - 2 * k, 5 * k, 5 * k);
    }
    if (a === first) {
      const mark = { x: c.x + side.x * w * 0.17, y: c.y + side.y * h * 0.17 };
      dial(px, a.vy ? '#ff9bf5' : GOLD, mark.x, mark.y, 11, u);
      if (a.vy) px.shine('#ffffff', mark.x, mark.y, 5);
    }
  }
}
function guardRod(s: DuelScene, d: DuelState) {
  const { px, w, h } = s;
  const side = SIDES[d.vars.guard];
  const c = { x: w * 0.5 + side.x * w * 0.13, y: h * 0.58 + side.y * h * 0.13 };
  const long = h * 0.3;
  const along = side.x ? { x: 0.12, y: 1 } : { x: 1, y: 0.08 };
  const a = { x: c.x - along.x * long, y: c.y - along.y * long }, b = { x: c.x + along.x * long, y: c.y + along.y * long };
  px.line(INK, a.x - 2, a.y - 2, b.x - 2, b.y - 2, 9);
  px.line('#b87f38', a.x, a.y, b.x, b.y, 5);
  px.line('#f0c878', a.x, a.y, b.x, b.y, 2);
  const at = (k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  hands(s, at(side.x ? 0.8 : 0.22), at(side.x ? 0.5 : 0.78));
}

const BELL_COLORS = ['#ff8a5c', '#5cc8ff', '#ffe066', '#b98aff'];
function bells(s: DuelScene, d: DuelState) {
  const { px, w, h, motion } = s;
  const v = d.vars, u = h / 200;
  const answering = v.mode === 1;
  CHOIR_PADS.forEach((p, i) => {
    const on = v.lit === i, hover = answering && Math.hypot(p.x - d.aimX, p.y - d.aimY) < 0.1;
    const x = p.x * w, y = p.y * h + Math.sin(motion * 1.5 + i) * 2;
    const r = (on ? 27 : 22) * u;
    if (on) for (const k of [1.9, 1.45]) disc(px, BELL_COLORS[i] + '40', x, y, r * k);
    disc(px, INK, x, y, r + 3);
    disc(px, BELL_COLORS[i] + (on ? 'ff' : answering ? 'a8' : '60'), x, y, r);
    if (on) disc(px, '#ffffffb0', x, y, r * 0.55);
    if (hover) dotRing(px, '#ffffff', x, y, r + 6, r + 6, 24);
    // Arrow for the key that rings it.
    const dir = SIDES[i];
    for (let k = 0; k < 7; k++) {
      const spread = k * u, back = (k - 3.5) * u * 1.6;
      if (dir.x) px.rect(INK, x - dir.x * back, y - spread, 2 * u, spread * 2 + 1);
      else px.rect(INK, x - spread, y - dir.y * back, spread * 2 + 1, 2 * u);
    }
  });
  // One pip per note: filled as they are sung, or played back.
  const gap = 12 * u, x0 = w * 0.5 - (d.verse.length - 1) * gap / 2;
  d.verse.forEach((_, i) => {
    px.rect(INK, x0 + i * gap - 4 * u, h * 0.585 - u, 8 * u, 8 * u);
    px.rect(i < v.step ? (answering ? TEAL : GOLD) : '#ffffff40', x0 + i * gap - 3 * u, h * 0.585, 6 * u, 6 * u);
  });
  if (answering) {
    const bw = 90 * u;
    px.rect(INK, w * 0.5 - bw / 2 - 1, h * 0.635 - 1, bw + 2, 5);
    px.rect(v.timer < 1.3 ? RED : TEAL, w * 0.5 - bw / 2, h * 0.635, bw * clamp(v.timer / ANSWER_SEC), 3);
  }
}

function inspection(s: DuelScene, d: DuelState) {
  const { ctx, px, w, h } = s;
  const u = h / 200;
  const desk = h * 0.8;
  px.rect(INK, w * 0.08, desk - 2, w * 0.84, h * 0.13);
  px.rect('#5a3a28', w * 0.08 + 2, desk, w * 0.84 - 4, h * 0.11);
  for (let i = 0; i < 14; i++) px.rect('#3d2619', w * 0.1 + i * w * 0.06, desk + 3, 2, h * 0.1);
  for (const [x, c] of [[0.17, '#e2483d'], [0.83, '#3dc78a']] as const) {
    px.rect(INK, x * w - 24 * u, h * 0.5, 48 * u, 48 * u);
    px.rect(c + '70', x * w - 22 * u, h * 0.5 + 2 * u, 44 * u, 44 * u);
    const side = x < 0.5 ? -1 : 1;
    for (let k = 0; k < 10; k++) px.rect('#ffffff', x * w - side * (k - 5) * 1.6 * u, h * 0.61 - k * u, 2 * u, k * 2 * u + 1);
  }
  const card = d.actors[0];
  if (!card) return;
  const slide = clamp(card.t / 0.18);
  const size = h * 0.34, x = w * 0.5, y = h * 0.55 - (1 - slide) * h * 0.2;
  px.rect(INK, x - size * 0.62, y - size * 0.55, size * 1.24, size * 1.1);
  px.rect('#efe3c2', x - size * 0.6, y - size * 0.53, size * 1.2, size * 1.06);
  px.rect('#cdb98a', x - size * 0.56, y - size * 0.49, size * 1.12, size * 0.72);
  drawV2Sprite(ctx, card.speciesId!, x - size * 0.34, y - size * 0.47, size * 0.68);
  const left = clamp(1 - card.t / card.life);
  px.rect(INK, x - size * 0.56, y + size * 0.43, size * 1.12, 5);
  px.rect(left < 0.35 ? RED : '#2c8a6c', x - size * 0.56, y + size * 0.43, size * 1.12 * left, 5);
}

function wraiths(s: DuelScene, d: DuelState) {
  const { px, w, h, motion } = s;
  const v = d.vars;
  px.rect('#04101a90', 0, 0, w, h);
  if (v.beam) {
    const from = { x: w * 0.5, y: h * 0.9 }, to = { x: d.aimX * w, y: d.aimY * h };
    for (let i = 0; i <= 44; i++) {
      const k = i / 44;
      const half = (3 + k * 0.08 * (1 + d.ease) * w);
      px.rect('#ffe9a8' + hex(34 + 30 * (1 - k)), from.x + (to.x - from.x) * k - half, from.y + (to.y - from.y) * k, half * 2, Math.max(4, Math.abs(to.y - from.y) / 44 + 1));
    }
    disc(px, '#fff4cf50', to.x, to.y, 0.08 * (1 + d.ease) * w, 0.14 * (1 + d.ease) * h);
  }
  for (const a of [...d.actors].sort((p, q) => p.t / p.life - q.t / q.life)) {
    const at = wraithAt(d, a);
    const size = h * (0.07 + 0.22 * at.z) * (a.n === 2 ? 1.5 : 1);
    const x = at.x * w, y = at.y * h;
    const burn = clamp(a.vy / needsBurn(a));
    const body = burn > 0 && v.beam ? '#ffd9a0' : a.n === 2 ? '#8f7ac8' : '#7fb8b0';
    for (let i = 0; i < 12; i++) {
      const u = i / 11;
      const half = size * 0.34 * Math.sqrt(Math.sin(Math.min(1, u * 1.1 + 0.12) * Math.PI * 0.62)) * (u > 0.7 ? 1 - Math.abs(Math.sin(motion * 5 + i)) * 0.18 : 1);
      px.rect(INK + 'a0', x - half - 2 + Math.sin(motion * 3 + i * 0.5) * u * 4, y - size * 0.6 + u * size, half * 2 + 4, size / 11 + 1);
      px.rect(body + hex(225 - u * 120), x - half + Math.sin(motion * 3 + i * 0.5) * u * 4, y - size * 0.6 + u * size, half * 2, size / 11 + 1);
    }
    const eye = Math.max(2, size * 0.07);
    for (const side of [-1, 1]) px.rect(at.z > 0.7 ? RED : '#f4ffe8', x + side * size * 0.12 - eye / 2, y - size * 0.34, eye, eye * 1.4);
    if (burn > 0) dial(px, GOLD, x, y, Math.max(9, size * 0.5), burn);
  }
  if (!v.beam) dotRing(px, '#ffe9a8', d.aimX * w, d.aimY * h, 9, 9, 14, motion);
}
function oilGauge(s: DuelScene, d: DuelState) {
  const { px, w, h } = s;
  const v = d.vars, u = Math.max(1, h / 200);
  lantern(s, w * 0.5, h * 0.88, v.gutter <= 0);
  const gh = h * 0.3, gx = w * 0.5 + 26 * u, gy = h * 0.95 - gh;
  px.rect(INK, gx - 2, gy - 2, 9 * u + 4, gh + 4);
  px.rect('#2a3446', gx, gy, 9 * u, gh);
  px.rect(v.gutter > 0 ? RED : v.oil < 0.25 ? '#e8832c' : GOLD, gx, gy + gh * (1 - v.oil), 9 * u, gh * v.oil);
}

function deepEyes(s: DuelScene, d: DuelState) {
  const { px, w, h, motion } = s;
  const v = d.vars;
  const flare = v.mode === SUN.flare, warn = v.mode === SUN.warning;
  px.rect(flare ? '#5a0f2490' : '#02040acc', 0, 0, w, h);
  const sun = { x: w * 0.5, y: h * 0.13 };
  const r = h * (flare ? 0.3 : warn ? 0.12 + 0.05 * Math.sin(motion * 18) : 0.05);
  for (const [k, alpha] of [[1.6, 40], [1.2, 70], [0.85, 140], [0.5, 255]] as const) disc(px, (k === 0.5 ? '#ffe9c0' : '#ff3870') + hex(alpha), sun.x, sun.y, r * k);
  for (const a of d.actors) {
    const x = a.x * w, y = a.y * h;
    const rx = EYE_RADIUS * (1 + d.ease) * Math.min(w, h * 1.7) * 0.85;
    const ry = flare ? rx * 0.12 : rx * 0.55 * clamp((d.elapsed * 4 + a.id) % 17, 0.15, 1);
    const color = a.n ? GOLD : '#d42a3c';
    disc(px, color + '30', x, y, rx * 1.35, ry * 1.6 + 2);
    disc(px, INK, x, y, rx + 2, ry + 2);
    disc(px, color, x, y, rx, ry);
    if (!flare) {
      if (a.n) disc(px, '#1a1018', x, y, rx * 0.32, Math.min(ry, rx * 0.32));
      else px.rect('#1a1018', x - 1, y - ry * 0.9, 3, ry * 1.8);
      if (a.t > 0) dial(px, a.n ? '#fffbe0' : RED, x, y, rx + 6, clamp(a.t / (a.n ? FOCUS_SEC.eye : FOCUS_SEC.decoy * (1 + d.ease))));
    }
  }
  const x = d.aimX * w, y = d.aimY * h;
  const c = flare ? '#ffffff' : TEAL;
  dotRing(px, c, x, y, 8, 8, 12, flare ? 0 : motion);
  for (const side of [-1, 1]) {
    px.rect(c, x + side * 12 - 2, y, 5, 1);
    px.rect(c, x, y + side * 12 - 2, 1, 5);
  }
}
function spear(s: DuelScene, d: DuelState) {
  const { px, w, h } = s;
  const u = Math.max(1, h / 200);
  const to = { x: d.aimX * w, y: d.aimY * h }, from = { x: w * 0.5 + (to.x - w * 0.5) * 0.25, y: h * 1.03 };
  const tip = { x: from.x + (to.x - from.x) * 0.55, y: from.y + (to.y - from.y) * 0.55 };
  px.line(INK, from.x - 2, from.y, tip.x - 2, tip.y, 6 * u);
  px.line('#71839c', from.x, from.y, tip.x, tip.y, 3 * u);
  px.shine('#ffffff', tip.x + u, tip.y, 3);
  hands(s, null, { x: from.x + (tip.x - from.x) * 0.25, y: from.y + (tip.y - from.y) * 0.25 });
}

/** Everything behind the rail. Heavy swell tilts the finished scene around the deck. */
export function drawDuelScene(s: DuelScene, d: DuelState) {
  const ages = flashAges(s, d);
  boss(s, d, ages.hit);
  if (d.elapsed < DUEL_INTRO_SEC * 0.5) return;
  switch (d.bossId) {
    case 'snag': knots(s, d); break;
    case 'murk': fogged(s, d); break;
    case 'undertow': gates(s, d); break;
    case 'famine': throws(s, d); break;
    case 'kraken_tax': arms(s, d); break;
    case 'heavy_swell': waves(s, d); break;
    case 'rust_hook': hooks(s, d); break;
    case 'leviathan': bells(s, d); break;
    case 'ledger_audit': inspection(s, d); break;
    case 'last_light': wraiths(s, d); break;
    case 'abyssal_angler': deepEyes(s, d); break;
  }
  if (d.bossId === 'heavy_swell') {
    const { ctx, w, h } = s;
    const copy = sceneCopy(ctx.canvas);
    const angle = d.vars.tilt * (s.reducedMotion ? 0.08 : 0.2);
    // Scaled so the turned picture still covers every corner.
    const cover = Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle)) * Math.max(w / h, h / w);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(angle);
    ctx.scale(cover, cover);
    ctx.drawImage(copy, -w / 2, -h / 2);
    ctx.restore();
  }
}

/** What you hold, then the flashes for hits and mistakes. */
export function drawDuelForeground(s: DuelScene, d: DuelState) {
  const { px, w, h, t } = s;
  const ages = flashAges(s, d);
  switch (d.bossId) {
    case 'snag': knife(s, d); break;
    case 'murk': lantern(s, d.aimX * w, d.aimY * h, true); break;
    case 'undertow': bow(s, d); break;
    case 'famine': net(s, d); break;
    case 'kraken_tax': harpoon(s, d, ages.hit); break;
    case 'heavy_swell': wheel(s, d); break;
    case 'rust_hook': guardRod(s, d); break;
    case 'last_light': oilGauge(s, d); break;
    case 'abyssal_angler': spear(s, d); break;
    case 'leviathan':
      drawFirstPersonRod(
        px, { butt: { x: w * 0.9, y: h * 1.03 }, control: { x: w * 0.93, y: h * 0.6 }, tip: { x: w * 0.97, y: h * 0.32 } }, h, s.rodId, 0.6,
      );
      break;
    case 'ledger_audit': {
      const stamp = d.vars.stamp ?? 0;
      const down = ages.hit < 0.15 || ages.hurt < 0.15 ? 1 : 0;
      hands(s, { x: w * 0.3 - (stamp < 0 ? down * w * 0.07 : 0), y: h * 0.93 }, { x: w * 0.7 + (stamp > 0 ? down * w * 0.07 : 0), y: h * 0.93 });
      break;
    }
  }
  const rim = (color: string, alpha: number) => {
    for (let i = 0; i < 6; i++) {
      const edge = (6 - i) * h * 0.018;
      px.rect(color + hex(alpha), 0, 0, w, edge);
      px.rect(color + hex(alpha), 0, h - edge, w, edge);
      px.rect(color + hex(alpha), 0, edge, edge, h - edge * 2);
      px.rect(color + hex(alpha), w - edge, edge, edge, h - edge * 2);
    }
  };
  if (ages.hurt < 0.5) rim('#ff2a3c', 75 * (1 - ages.hurt / 0.5));
  else if (ages.hit < 0.22) rim('#7ef9e8', 26 * (1 - ages.hit / 0.22));
  if (d.elapsed < DUEL_INTRO_SEC) {
    const left = DUEL_INTRO_SEC - d.elapsed;
    const pulse = s.reducedMotion ? 0 : Math.sin(t * 9) * 2;
    for (let i = 0; i < 3; i++) {
      const on = left > i * DUEL_INTRO_SEC / 3;
      disc(px, INK, w * 0.5 + (i - 1) * 24, h * 0.5, 9 + pulse * 0.3);
      disc(px, on ? RED : '#3dc78a', w * 0.5 + (i - 1) * 24, h * 0.5, 6.5 + pulse * 0.3);
    }
  }
}
