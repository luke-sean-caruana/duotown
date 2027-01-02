// Daybreak behind the title cards: night lifts off the sea while the view drifts along the shore, and each act has
// something of its own standing there. Near things slide past faster than far ones.
import { pixelTools } from './palette';
import { noise, skiff } from './titleScene';

type Pixels = ReturnType<typeof pixelTools>;

interface Light { high: string; low: string; glow: string; sea: string; deep: string; land: string }

const NIGHT: Light = { high: '#0a1428', low: '#14284a', glow: '#23426a', sea: '#123a5c', deep: '#081a2e', land: '#0a1420' };
/** Each act breaks a little less kindly than the last, until the week is nearly done. */
const DAWNS: readonly (Light & { sun: string })[] = [
  { high: '#294f78', low: '#7fa3b2', glow: '#f2c79a', sea: '#25739a', deep: '#0f3655', land: '#1a2f4b', sun: '#ffe9b8' },
  { high: '#234a5c', low: '#6d9089', glow: '#dcc68c', sea: '#2d6076', deep: '#0d2a3c', land: '#18283c', sun: '#f6f0b4' },
  { high: '#3f3a5e', low: '#a8705a', glow: '#ffbe69', sea: '#3a5c80', deep: '#132b4a', land: '#231f38', sun: '#ffe4a0' },
  { high: '#141032', low: '#5d3a70', glow: '#b85a80', sea: '#2f3070', deep: '#0a0d26', land: '#0e0a20', sun: '#ffa9d8' },
  { high: '#3c82b4', low: '#9fd0d8', glow: '#ffdc9c', sea: '#2c8fb4', deep: '#124a72', land: '#24406a', sun: '#fff4c8' },
];
const BRASS = '#c98f3c';
const LAMP = '#ffc582';
const BUNTING = ['#e0525a', '#f1f5fa', '#ffbc28', '#3fb58a'];
const BANDS = 9;
/** Seconds from night to full daybreak. */
export const DAWN_SECONDS = 2.8;
/** How much of the width the shore slides by each second, and when it is centred. */
const PAN = 0.02;
const CENTRED = 2.6;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const alpha = (n: number) => Math.round(clamp(n) * 255).toString(16).padStart(2, '0');
function mix(a: string, b: string, k: number): string {
  const part = (at: number) => {
    const from = parseInt(a.slice(at, at + 2), 16);
    return Math.round(from + (parseInt(b.slice(at, at + 2), 16) - from) * clamp(k)).toString(16).padStart(2, '0');
  };
  return `#${part(1)}${part(3)}${part(5)}`;
}

/** What a prop needs to know. `s` is the size of one drawn pixel's worth of detail, and `late` is past the act's first day. */
interface Stand {
  px: Pixels; w: number; h: number; sea: number; s: number; t: number; dawn: number; late: boolean;
  land: string;
  /** The side of things that the sun catches. */
  lit: string;
  /** Land too far off to be dark. */
  far: string;
  /** How far the shore has slid. */
  slide: number;
  /** Where posts and hulls break the water, for the ripples round them. */
  wet: { x: number; wide: number }[];
}

function disc(px: Pixels, color: string, x: number, y: number, r: number) {
  for (let dy = Math.ceil(-r); dy <= r; dy++) {
    const half = Math.sqrt(Math.max(0, r * r - dy * dy));
    px.rect(color, x - half, y + dy, half * 2, 1);
  }
}

function smoke({ px, s, t, lit }: Stand, x: number, y: number) {
  for (let i = 0; i < 7; i++) {
    const k = (i / 7 + t * 0.11) % 1;
    disc(px, lit + alpha(0.5 * (1 - k)), x + (k * 15 + Math.sin(t * 1.3 + k * 7) * 2.5 * k) * s, y - k * 26 * s, (1 + k * 3.4) * s);
  }
}

/** A house on legs, with windows that are lit until morning. */
function house(at: Stand, x: number, wide: number, tall: number, window = LAMP, chimney = false) {
  const { px, sea, s, land, lit, dawn, wet } = at;
  const floor = sea - 7 * s;
  if (chimney) {
    smoke(at, x + wide * 0.76 * s, floor - (tall + wide * 0.48) * s);
    px.rect(land, x + wide * 0.7 * s, floor - (tall + wide * 0.46) * s, 3 * s, wide * 0.4 * s);
  }
  for (let i = 0; i <= 2; i++) {
    const post = x + (i * (wide - 2)) / 2 * s;
    px.rect(land, post, floor, 2 * s, sea - floor + 1);
    wet.push({ x: post, wide: 2 * s });
  }
  px.rect(land, x, floor - tall * s, wide * s, tall * s + 1);
  px.rect(lit, x + (wide - 1) * s, floor - tall * s, s, tall * s);
  for (let row = 0; row < wide / 2; row++) {
    const edge = x + (wide + 2 - row) * s;
    px.rect(land, x + (row - 2) * s, floor - (tall + row) * s, (wide + 4 - row * 2) * s, s + 1);
    px.rect(lit, edge - s, floor - (tall + row) * s, s, s);
  }
  const glow = window + alpha(1 - dawn * 0.45);
  px.rect(glow, x + wide * 0.2 * s, floor - tall * 0.7 * s, 3 * s, 4 * s);
  if (wide > 15) px.rect(glow, x + wide * 0.58 * s, floor - tall * 0.7 * s, 3 * s, 4 * s);
}

function pier({ px, sea, s, land, lit, wet }: Stand, from: number, to: number) {
  px.rect(land, from, sea - 8 * s, to - from, 3 * s);
  px.rect(lit, from, sea - 8 * s, to - from, Math.max(1, s * 0.6));
  for (let post = from + 4 * s; post < to - 2 * s; post += 14 * s) {
    px.rect(land, post, sea - 8 * s, 2 * s, 9 * s);
    px.line(land, post, sea - 5 * s, post + 6 * s, sea, s);
    wet.push({ x: post, wide: 2 * s });
  }
}

/** Stands on the pier, `y` being its top. */
function barrel({ px, s, land, lit }: Stand, x: number, y: number) {
  px.rect(land, x, y - 8 * s, 6 * s, 8 * s);
  px.rect(land, x - s, y - 6 * s, 8 * s, 4 * s);
  px.rect(lit, x + 6 * s, y - 6 * s, s, 4 * s);
  px.rect(lit + '90', x, y - 7 * s, 6 * s, Math.max(1, s * 0.6));
}
function crate({ px, s, land, lit }: Stand, x: number, y: number, size: number) {
  px.rect(land, x, y - size * s, size * s, size * s);
  px.rect(lit, x + (size - 1) * s, y - size * s, s, size * s);
  px.line(lit + '70', x + s, y - 2 * s, x + (size - 2) * s, y - (size - 1) * s, Math.max(1, s * 0.6));
}

/** Hangs from (x, y) and swings. */
function lantern({ px, s, t, land, dawn }: Stand, x: number, y: number, i: number) {
  const swing = Math.sin(t * 1.9 + i * 1.3) * 1.6 * s;
  px.line(land, x, y, x + swing, y + 4 * s);
  disc(px, '#ffd98a' + alpha(0.24 * (1 - dawn * 0.5)), x + swing + s, y + 6 * s, 6 * s);
  px.rect(land, x + swing - s, y + 3 * s, 4 * s, 6 * s);
  px.rect('#ffe4a0', x + swing, y + 4 * s, 2 * s, 4 * s);
}

/** A moored boat, nodding on the swell. */
function boat({ px, sea, s, t, land, lit, wet }: Stand, x: number, i: number, flag?: string) {
  const y = sea + Math.round(Math.sin(t * 1.5 + i * 2.2) * 1.4 * s);
  const lean = Math.sin(t * 1.1 + i * 2.2) * 1.5 * s;
  for (let row = 0; row < 4; row++) px.rect(land, x + row * s, y - (4 - row) * s, (22 - row * 2) * s, s + 1);
  px.rect(lit, x, y - 4 * s, 22 * s, Math.max(1, s * 0.6));
  px.rect(land, x + 4 * s, y - 9 * s, 7 * s, 5 * s);
  px.line(land, x + 13 * s, y - 4 * s, x + 13 * s + lean, y - 27 * s, s);
  px.line(land, x + 13 * s + lean, y - 27 * s, x + 21 * s, y - 4 * s);
  if (flag) for (let k = 0; k < 7; k++) px.rect(flag, x + 14 * s + lean + k * s, y - 27 * s + Math.sin(t * 6 - k * 0.9) * s, s + 1, 4 * s);
  wet.push({ x: x + 2 * s, wide: 18 * s });
}

function gull({ px, s, t }: Stand, x: number, y: number, color: string) {
  const peck = Math.sin(t * 1.6) > 0.8 ? 2 * s : 0;
  px.rect(color, x, y - 5 * s, 8 * s, 3 * s);
  px.rect(color, x - 2 * s, y - 4 * s, 3 * s, s);
  px.rect(color, x + 6 * s, y - 8 * s + peck, 3 * s, 4 * s);
  px.rect('#e39a3c', x + 9 * s, y - 7 * s + peck, 2 * s, s);
  px.rect(color, x + 3 * s, y - 2 * s, s, 2 * s);
}
function pelican({ px, s, t, dawn }: Stand, x: number, y: number, color: string) {
  const nod = Math.sin(t * 1.2) > 0.7 ? s : 0;
  px.rect(color, x, y - 10 * s, 11 * s, 7 * s);
  px.rect(color, x - 3 * s, y - 8 * s, 4 * s, 3 * s);
  px.rect(color, x + 9 * s, y - 18 * s + nod, 3 * s, 12 * s);
  px.rect(color, x + 8 * s, y - 20 * s + nod, 5 * s, 4 * s);
  px.rect(mix(color, '#e39a3c', 0.3 + dawn * 0.5), x + 13 * s, y - 18 * s + nod, 11 * s, 2 * s);
  px.rect(mix(color, '#e39a3c', 0.2 + dawn * 0.3), x + 13 * s, y - 16 * s + nod, 8 * s, 2 * s);
  px.rect(color, x + 4 * s, y - 3 * s, s, 3 * s);
  px.rect(color, x + 7 * s, y - 3 * s, s, 3 * s);
}

/** Flags on a line that sags between two points. */
function bunting({ px, s, t, land, dawn }: Stand, x0: number, y0: number, x1: number, y1: number, sag: number) {
  const flags = Math.max(3, Math.round((x1 - x0) / (8 * s)));
  const along = (k: number) => ({ x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag * (1 + 0.08 * Math.sin(t * 1.4)) });
  for (let i = 0; i < flags; i++) {
    const a = along(i / flags);
    const b = along((i + 1) / flags);
    px.line(land, a.x, a.y, b.x, b.y);
    const color = mix(land, BUNTING[i % BUNTING.length], 0.3 + dawn * 0.7);
    const blow = Math.sin(t * 4 + i * 0.8) * s;
    for (let row = 0; row < 5; row++) px.rect(color, a.x + (1.5 + row * 0.5) * s + (blow * row) / 5, a.y + (row + 1) * s, (5 - row) * s, s + 1);
  }
}

/** The town on its hill, as far as `reach` of the width. */
function town(at: Stand, houses: number, reach = 0.42) {
  const { px, w, sea, s, land, slide } = at;
  for (let x = -Math.round(w * 0.12); x < w * reach; x += 3) {
    const u = x / w;
    const rise = (reach - u) * (46 + 16 * Math.sin(u * 19) + 8 * noise(Math.floor(x / 9))) * s;
    px.rect(land, x + slide, sea - rise, 3, rise + 1);
    if (rise > 16 * s && noise(x) > 0.86) px.rect(LAMP + alpha(0.9 - at.dawn * 0.5), x + slide, sea - rise * 0.66, Math.max(1, s), 2 * s);
  }
  for (let i = 0; i < houses; i++) {
    house(at, slide + w * 0.03 + (i - 1) * 23 * s, 13 + (i % 3) * 3, 8 + Math.floor(noise(i + 4) * 9), LAMP, i % 2 === 1);
  }
}
function lighthouse({ px, w, sea, s, t, land, lit, dawn, slide }: Stand): number {
  const x = Math.round(w * 0.91) + slide;
  for (let row = 0; row < 9 * s; row++) px.rect(land, x - 9 * s - row * 0.9, sea - 9 * s + row, 18 * s + row * 2.2, 1);
  for (let row = 0; row < 46 * s; row++) {
    const half = Math.round(3 * s + row * 0.07);
    const stripe = Math.floor(row / (9 * s)) % 2;
    px.rect(stripe ? mix(land, '#d23c46', dawn * 0.4) : land, x - half, sea - 46 * s + row, half * 2, 1);
    px.rect(lit, x + half - s, sea - 46 * s + row, s, 1);
  }
  px.rect(land, x - 5 * s, sea - 48 * s, 10 * s, 2 * s);
  px.rect(land, x - 4 * s, sea - 56 * s, 8 * s, 2 * s);
  px.rect(land, x - 2 * s, sea - 58 * s, 4 * s, 2 * s);
  px.rect('#ffe4a0', x - 2 * s, sea - 54 * s, 4 * s, 6 * s);
  const long = Math.sin(t * 1.7) * w * 0.5;
  for (let i = 0; i < 24; i++) {
    const k = i / 24;
    px.rect('#ffe4a0' + alpha((1 - k) * 0.28 * (1 - dawn * 0.7)), long < 0 ? x + long * (k + 1 / 24) : x + long * k, sea - (51 + k * 5) * s, Math.abs(long) / 24 + 1, (2 + k * 10) * s);
  }
  return x;
}

/** Act I: the harbor and its light. The second morning is the one with the fog. */
function harbor(at: Stand) {
  const { w, s, slide, late } = at;
  town(at, late ? 7 : 6);
  lighthouse(at);
  boat(at, slide + w * 0.4, 1);
  boat(at, slide + w * 0.4 + 27 * s, 2);
}

/** Act II: Marrow's shop at the end of its pier, and a light inside that hums. */
function shop(at: Stand) {
  const { px, w, sea, s, t, land, lit, slide } = at;
  const x = w * 0.13 + slide;
  const deck = sea - 8 * s;
  pier(at, -w * 0.15 + slide, x + 82 * s);
  house(at, x, 44, 24, '#b8e08a', true);
  const hum = 0.6 + 0.4 * Math.sin(t * 6);
  for (const [grow, glow] of [[7, 0.12], [4, 0.2], [0, 0.95]] as const) {
    px.rect('#c8f08a' + alpha(glow * hum), x + (25 - grow) * s, sea - (17 + grow) * s, (12 + grow * 2) * s, (4 + grow * 2) * s);
  }
  px.rect(land, x + 30 * s, sea - 16 * s, 2 * s, 2 * s);
  // Rods for sale, propped against the wall.
  for (let i = 0; i < 4; i++) px.line(i % 2 ? lit : land, x - (5 + i * 4) * s, deck, x - (1 + i * 3) * s, deck - (25 + (i % 2) * 5) * s);
  // The sign, a fish on a bracket.
  const swing = Math.sin(t * 1.8) * 2 * s;
  px.rect(land, x + 44 * s, sea - 29 * s, 13 * s, 2 * s);
  px.rect(land, x + 51 * s + swing / 2, sea - 27 * s, s, 4 * s);
  px.rect(land, x + 46 * s + swing, sea - 23 * s, 9 * s, 5 * s);
  px.rect(land, x + 55 * s + swing, sea - 24 * s, 3 * s, 7 * s);
  px.rect('#c8f08a', x + 48 * s + swing, sea - 22 * s, s, s);
  crate(at, x + 46 * s, deck, 9);
  barrel(at, x + 58 * s, deck);
  // A lamp on a post where the pier ends.
  px.rect(land, x + 76 * s, deck - 24 * s, 2 * s, 24 * s);
  px.rect(land, x + 70 * s, deck - 24 * s, 7 * s, 2 * s);
  lantern(at, x + 71 * s, deck - 22 * s, 1);
  boat(at, x + 88 * s, 3);
}

/** Act III: the scale on the pier, settling. By the second day it leans the other way, and the complaints are loose. */
function scale(at: Stand) {
  const { px, w, sea, s, t, dawn, late, land, lit, slide } = at;
  const x = w * 0.17 + slide;
  const deck = sea - 8 * s;
  const brass = mix(land, BRASS, 0.3 + dawn * 0.6);
  const gleam = mix(land, '#ffe2a0', 0.3 + dawn * 0.7);
  pier(at, -w * 0.15 + slide, x + 66 * s);
  px.rect(brass, x - 9 * s, sea - 11 * s, 18 * s, 3 * s);
  px.rect(brass, x - 1.5 * s, sea - 50 * s, 3 * s, 40 * s);
  px.rect(gleam, x + 0.5 * s, sea - 50 * s, s, 39 * s);
  px.rect(brass, x - 3 * s, sea - 54 * s, 6 * s, 5 * s);
  const tip = (late ? -1 : 1) * (0.26 + 0.04 * Math.sin(t * 1.4) + 0.3 * Math.cos(t * 3) * Math.exp(-t * 0.7));
  for (const side of [-1, 1]) {
    const end = { x: x + side * 36 * s * Math.cos(tip), y: sea - 47 * s + side * 36 * s * Math.sin(tip) };
    px.line(brass, x, sea - 47 * s, end.x, end.y, 2 * s);
    px.line(brass, end.x, end.y, end.x - 9 * s, end.y + 20 * s);
    px.line(brass, end.x, end.y, end.x + 9 * s, end.y + 20 * s);
    for (let row = 0; row < 4; row++) px.rect(row ? brass : gleam, end.x - (11 - row * 2) * s, end.y + (20 + row) * s, (22 - row * 4) * s, s + 1);
    if (side > 0) for (let i = 0; i < 4; i++) px.rect(mix(land, '#ffbc28', 0.4 + dawn * 0.6), end.x - (6 - i * 1.3) * s, end.y + (18 - i * 2) * s, (12 - i * 2.6) * s, 2 * s);
    else px.rect(land, end.x - 3 * s, end.y + 10 * s, 6 * s, 10 * s);
  }
  // Vane's desk, with a pile of forms on it.
  const desk = x + 46 * s;
  px.rect(land, desk, deck - 9 * s, 15 * s, 2 * s);
  px.rect(land, desk + s, deck - 8 * s, 2 * s, 8 * s);
  px.rect(land, desk + 12 * s, deck - 8 * s, 2 * s, 8 * s);
  const paper = mix(land, '#f1e6cc', 0.3 + dawn * 0.7);
  const pile = late ? 9 : 5;
  for (let i = 0; i < pile; i++) px.rect(i % 2 ? paper : lit, desk + (3 + noise(i) * 2) * s, deck - (10 + i) * s, 8 * s, s);
  for (let i = 0; i < (late ? 16 : 4); i++) {
    const k = (noise(i + 11) + t * (0.07 + noise(i) * 0.05)) % 1;
    const flap = Math.sin(t * 5 + i * 2);
    px.rect(paper + alpha(Math.min(1, (1 - k) * 4)), desk + 8 * s + k * w * 0.75, deck - (12 + Math.sin(k * 7 + i) * 9 + k * 34 * noise(i + 3)) * s, (2 + Math.abs(flap) * 2) * s, (1 + (flap > 0 ? 1 : 0)) * s);
  }
}

/** Act IV: rocks round a hole in the sea. */
function rocks({ px, w, sea, s, t, land, lit, slide }: Stand) {
  for (const [at, wide, tall] of [[-0.02, 30, 52], [0.1, 17, 27], [0.44, 13, 15], [0.9, 21, 38], [1, 32, 62]] as const) {
    const x = w * at + slide;
    for (let row = 0; row < tall * s; row++) {
      const k = row / (tall * s);
      const half = (wide / 2) * s * k ** 0.75 * (0.86 + 0.28 * noise(Math.floor(row / (3 * s)) + wide));
      const lean = (1 - k) * 5 * s;
      px.rect(land, x - half + lean, sea - tall * s + row, half * 2, 1);
      px.rect(lit, x + lean + (at > 0.5 ? -half : half - s), sea - tall * s + row, s, 1);
    }
    if (tall > 35) px.shine('#ffa9d8' + alpha(0.5 + 0.5 * Math.sin(t * 2 + wide)), x + 5 * s, sea - tall * s, Math.max(2, Math.round(2 * s)));
  }
}
/** The hole itself, which the lanterns Marrow never got back go round and round. */
function whirlpool({ px, w, h, sea, s, t, slide }: Stand) {
  const x = w * 0.3 + slide * 1.3;
  const y = sea + (h - sea) * 0.5;
  const size = Math.min(w * 0.24, h * 0.46);
  const flat = 0.24;
  for (let ring = 0; ring < 7; ring++) {
    const r = size * (1 - ring * 0.13) * (1 + 0.015 * Math.sin(t * 2 + ring));
    const color = mix('#2a2c70', '#04040e', ring / 6);
    for (let dy = -r * flat; dy <= r * flat; dy++) {
      const half = Math.sqrt(Math.max(0, 1 - (dy / (r * flat)) ** 2)) * r;
      px.rect(color, x - half, y + ring * s + dy, half * 2, 1);
    }
  }
  for (let i = 0; i < 150; i++) {
    const fall = (noise(i) + t * 0.1) % 1;
    const r = size * (1.15 - fall * 0.9);
    const turn = noise(i + 30) * Math.PI * 2 + t * (0.5 + fall * 1.6);
    px.rect('#b8acf4' + alpha(0.75 * (1 - fall)), x + Math.cos(turn) * r, y + Math.sin(turn) * r * flat + fall * 5 * s, (2 + (1 - fall) * 6) * s, s);
  }
  for (let i = 0; i < 5; i++) {
    const turn = i * 1.26 + t * 0.55;
    const r = size * (0.98 - (i % 2) * 0.2);
    const [lx, ly] = [x + Math.cos(turn) * r, y + Math.sin(turn) * r * flat + Math.sin(t * 3 + i) * s];
    disc(px, '#ffd98a30', lx + s, ly - 3 * s, 6 * s);
    px.rect('#0a0d26', lx - s, ly - 6 * s, 4 * s, 6 * s);
    px.rect('#ffe4a0', lx, ly - 5 * s, 2 * s, 4 * s);
  }
}

/** Act V: the harbor again, dressed up. Nobody will say what for. */
function party(at: Stand) {
  const { px, w, sea, s, land, slide } = at;
  town(at, 6, 0.38);
  const tower = lighthouse(at);
  const deck = sea - 8 * s;
  const end = slide + w * 0.45;
  pier(at, slide + w * 0.26, end);
  const poles = [0.045, 0.16, 0.285, 0.435].map((share) => slide + w * share);
  for (const pole of poles) px.rect(land, pole, deck - 30 * s, Math.max(1, 1.5 * s), 30 * s);
  for (let i = 1; i < poles.length; i++) bunting(at, poles[i - 1], deck - 30 * s, poles[i], deck - 30 * s, 9 * s);
  bunting(at, poles[3], deck - 30 * s, tower, sea - 56 * s, 26 * s);
  barrel(at, slide + w * 0.3, deck);
  barrel(at, slide + w * 0.3 + 9 * s, deck);
  crate(at, slide + w * 0.38, deck, 8);
  boat(at, end + 14 * s, 1, mix(land, BUNTING[0], 0.3 + at.dawn * 0.7));
}

const PROPS = [harbor, shop, scale, rocks, party];

function clouds({ px, w, sea, t, s }: Stand, low: string, sun: string, dawn: number, drift: number) {
  for (let i = 0; i < 9; i++) {
    const size = 0.6 + noise(i + 20) * 0.9;
    const long = w * 0.13 * size;
    const room = w + long * 2;
    const x = ((((noise(i + 40) * room + t * (2 + size * 3) + drift * size) % room) + room) % room) - long;
    const y = sea * (0.14 + noise(i + 60) * 0.68);
    const body = mix(low, sun, dawn * 0.4) + '60';
    for (let puff = 0; puff < 4; puff++) {
      const wide = long * (1 - puff * 0.22);
      px.rect(body, x + long * (0.1 * puff + 0.06 * noise(i * 5 + puff)), y - puff * 2 * s, wide, 2 * s);
    }
    px.rect(mix(low, sun, 0.3 + dawn * 0.6) + '70', x + long * 0.05, y + 2 * s, long * 0.85, Math.max(1, s * 0.6));
  }
}

/** Banks, swells that roll in toward the viewer, and the shore's reflection trembling between them. */
function water(ctx: CanvasRenderingContext2D, at: Stand, now: { surface: string; deep: string; glow: string }) {
  const { px, w, h, sea, t, s } = at;
  const { surface, deep, glow } = now;
  const depth = h - sea;
  for (let i = 0; i < 7; i++) {
    const y = sea + depth * (i / 7) ** 1.3;
    const color = mix(surface, deep, i / 6);
    if (!i) px.rect(color, 0, y, w, depth + 1);
    else {
      for (let x = 0; x < w; x += 6) {
        const top = y + Math.sin(x * 0.045 + t * (0.9 + i * 0.1) + i * 1.9) * (0.6 + i * 0.45) + Math.sin(x * 0.11 - t * 1.3 + i) * 0.7;
        px.rect(color, x, top, 6, h - top + 1);
      }
    }
  }
  const reach = Math.floor(Math.min(depth * 0.85, sea));
  for (let dy = 0; dy < reach; dy++) {
    const near = dy / reach;
    ctx.globalAlpha = 0.5 * (1 - near) ** 1.2;
    const sway = Math.round(Math.sin(dy * 0.75 + t * 3.1) * (0.6 + near * 4) + Math.sin(dy * 0.21 - t * 1.7) * near * 3);
    ctx.drawImage(ctx.canvas, 0, sea - 1 - dy, w, 1, sway, sea + dy, w, 1);
  }
  ctx.globalAlpha = 1;

  const SWELLS = 11;
  const roll = t * 0.34;
  for (let i = 0; i < SWELLS; i++) {
    const k = (i + (roll % 1)) / SWELLS;
    const id = i - Math.floor(roll);
    const y = sea + depth * k ** 1.7;
    const step = 2 + Math.round(k * 5);
    for (let x = -((id * 7) % step); x < w; x += step) {
      const along = (x - w / 2) / (0.3 + k) - at.slide * 2;
      const crest = Math.sin(along * 0.035 + id * 2.3 + t * 0.5) + 0.7 * Math.sin(along * 0.083 + id * 4.1 - t * 0.35);
      if (crest < 0.35) continue;
      const lift = y - crest * k * 2.4 * s;
      px.rect(mix(surface, glow, 0.35) + alpha(Math.min(1, k * 5) * (0.35 + crest * 0.22)), x, lift, step, 1 + Math.floor(k * 1.8 * s));
      px.rect(deep + alpha(k * 0.55), x, lift + 1 + Math.floor(k * 1.8 * s), step, 1 + Math.round(k * 2 * s));
    }
  }
  for (let i = 0; i < 80; i++) {
    const near = noise(i) ** 1.5;
    const blink = Math.sin(t * (1.6 + noise(i + 8)) + i * 2.4);
    if (blink < -0.1) continue;
    const room = w + 30;
    const x = ((((noise(i + 50) * room + t * (3 + near * 8) + at.slide * (0.5 + near * 1.6)) % room) + room) % room) - 20;
    px.rect(mix(surface, glow, 0.4) + alpha(0.3 + blink * 0.5), x, sea + 2 + near * depth, (3 + near * 9) * (0.5 + blink * 0.5) * s, 1);
  }
}

/** Posts close by, which slide past the quickest. */
function foreground(at: Stand, act: number) {
  const { px, w, h, sea, s, t, slide } = at;
  const color = mix(NIGHT.land, at.land, 0.35);
  const edge = mix(color, at.lit, 0.55);
  const near = slide * 2.4;
  const posts = [{ x: w * 0.83 + near, top: h - 34 * s }, { x: w * 0.96 + near, top: h - 46 * s }];
  const ends = posts.map(({ x, top }) => ({ x: x + 4 * s, y: top + 8 * s }));
  for (let i = 0; i <= 30; i++) {
    const k = i / 30;
    px.rect(color, ends[0].x + (ends[1].x - ends[0].x) * k, ends[0].y + (ends[1].y - ends[0].y) * k + Math.sin(k * Math.PI) * (9 + Math.sin(t * 1.3)) * s, 3 * s, 2 * s);
  }
  for (const { x, top } of posts) {
    px.rect(color, x, top, 9 * s, h - top);
    px.rect(color, x - s, top + 2 * s, 11 * s, 3 * s);
    px.rect(edge, x, top, 2 * s, h - top);
    px.rect(color, x - s, top + 8 * s, 11 * s, 3 * s);
    px.rect(mix(at.land, at.lit, 0.9) + '90', x - 4 * s - Math.sin(t * 2 + x) * s, h - 7 * s + Math.sin(t * 1.7) * s, 17 * s, s);
  }
  if (act === 3 || act === 5) pelican(at, posts[0].x - s, posts[0].top, color);
  else if (act !== 4) gull(at, posts[0].x, posts[0].top, color);
  if (act === 1 && at.late) {
    // Use of this will be billed.
    for (let i = 0; i < 12; i++) {
      const long = w * (0.35 + noise(i) * 0.35);
      const room = w + long;
      const x = ((((noise(i + 9) * room + t * (5 + i) + slide * (1 + i * 0.1)) % room) + room) % room) - long;
      const y = sea - (18 - i * 2.4) * s;
      px.rect(at.far + '38', x, y, long, 5 * s);
      px.rect(at.far + '38', x + long * 0.12, y - 2 * s, long * 0.6, 9 * s);
    }
  }
}

/** @param t Seconds since the card came up. The sun is up by `DAWN_SECONDS`. */
export function drawDawnScene(ctx: CanvasRenderingContext2D, w: number, h: number, act: { number: number; opens: boolean }, t: number): void {
  const px = pixelTools(ctx);
  const light = DAWNS[act.number - 1];
  const k = clamp(t / DAWN_SECONDS);
  const dawn = k * k * (3 - 2 * k);
  const now = (part: keyof Light) => mix(NIGHT[part], light[part], dawn);
  // The view settles as the sun comes up.
  const sea = Math.round(h * (0.74 - 0.06 * dawn));
  const s = Math.max(1, h / 200);
  const pan = (CENTRED - t) * PAN * w;
  // Whole steps, so that the parts of one thing never slip against each other.
  const shift = (near: number) => Math.round(pan * near);

  const [high, low, glow, land] = [now('high'), now('low'), now('glow'), now('land')];
  for (let i = 0; i < BANDS; i++) {
    const at = i / (BANDS - 1);
    const color = at < 0.6 ? mix(high, low, at / 0.6) : mix(low, glow, (at - 0.6) / 0.4);
    const y = Math.round((sea * i) / BANDS);
    px.rect(color, 0, y, w, sea / BANDS + 2);
    if (i) for (let x = (i % 2) * 3; x < w; x += 6) px.rect(color, x, y - 2, 3, 1);
  }
  for (let i = 0; i < 60; i++) {
    const shine = (1 - dawn * 1.3) * (0.6 + 0.4 * Math.sin(t * 2.5 + i * 2.1));
    if (shine > 0) px.rect('#dff0ff' + alpha(shine), noise(i + 90) * w, noise(i + 5) * sea * 0.8, i % 9 ? 1 : 2, i % 9 ? 1 : 2);
  }

  const sunX = w * 0.5 + shift(0.15);
  const r = h * 0.12;
  const sunY = sea + r * (1.1 - 1.35 * dawn);
  for (const [grow, color] of [[2.3, light.sun + '16'], [1.6, light.sun + '28'], [1, light.sun]] as const) {
    const size = r * grow * (grow > 1 ? 1 + 0.03 * Math.sin(t * 1.6 + grow) : 1);
    for (let dy = Math.ceil(-size); dy < size && sunY + dy < sea; dy++) {
      const half = Math.sqrt(size ** 2 - dy * dy);
      px.rect(color, sunX - half, sunY + dy, half * 2, 1);
    }
  }

  const stand: Stand = {
    px, w, h, sea, s, t, dawn, late: !act.opens, land, lit: mix(land, glow, 0.15 + dawn * 0.4), far: mix(land, low, 0.55), slide: shift(1), wet: [],
  };
  clouds(stand, low, light.sun, dawn, shift(0.3));
  // Two rows of hills, the further one paler.
  for (const [row, near, tall] of [[0, 0.3, 17], [1, 0.5, 10]] as const) {
    const color = mix(stand.far, glow, row ? 0.12 : 0.4);
    for (let x = 0; x < w; x += 3) {
      const u = (x - shift(near)) / w * 9 + row * 4;
      const rise = tall * (0.45 + 0.3 * Math.sin(u) + 0.25 * Math.sin(u * 2.7 + 1)) * Math.min(1, Math.abs(x - sunX) / (w * 0.22)) * s;
      if (rise > 0.5) px.rect(color, x, sea - rise, 3, rise + 1);
    }
  }
  PROPS[act.number - 1](stand);
  const skiffX = w * 0.74 - t * w * 0.012 + shift(0.7);
  skiff(px, skiffX, sea + 3 * s, s * 0.8, t);

  water(ctx, stand, { surface: now('sea'), deep: now('deep'), glow });
  // The sun's road on the water.
  const road = Math.round((h - sea) / 4);
  for (let i = 0; i < road; i++) {
    const half = r * (0.55 + 0.5 * (i / road)) * (0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.7));
    px.rect(light.sun + alpha(dawn * (0.8 - (i / road) * 0.65)), sunX - half + Math.sin(t * 1.4 + i * 0.9) * (2 + i * 0.3), sea + 2 + i * 4, half * 2, 1 + (i % 3 === 0 ? 1 : 0));
  }
  for (const [i, { x, wide }] of stand.wet.entries()) {
    const spread = (1.5 + 1.5 * Math.sin(t * 2.4 + i)) * s;
    px.rect(mix(now('sea'), light.sun, 0.25 + dawn * 0.35) + 'a0', x - spread, sea + 1 + (i % 2), wide + spread * 2, 1);
  }
  if (act.number === 4) whirlpool(stand);
  skiff(px, skiffX, sea + 3 * s, s * 0.8, t);
  for (let i = 0; i < 7; i++) {
    const back = ((i / 7 + t * 0.25) % 1);
    px.rect(mix(now('sea'), light.sun, 0.5) + alpha(0.7 * (1 - back)), skiffX + (17 + back * 34) * s, sea + (4 + (i % 3) * 2) * s, (7 - back * 4) * s, 1);
  }
  if (act.number !== 4) {
    for (let i = 0; i < 7; i++) {
      const x = w * (0.56 + i * 0.065) - t * (5 + i) * s + shift(0.5);
      const y = sea * (0.5 + 0.22 * noise(i + 3)) + Math.sin(t * 1.1 + i) * 3 * s;
      const flap = Math.sin(t * 7 + i * 1.7) > 0 ? -2 : 1;
      px.line(NIGHT.land, x - 4, y + flap, x, y);
      px.line(NIGHT.land, x, y, x + 4, y + flap);
    }
  }
  foreground(stand, act.number);
}
