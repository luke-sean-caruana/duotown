// Daybreak behind the title cards: night lifts off the sea, and each act has something of its own standing in it.
import { pixelTools } from './palette';
import { noise, skiff } from './titleScene';

type Pixels = ReturnType<typeof pixelTools>;

interface Light { high: string; low: string; glow: string; sea: string; deep: string; land: string }

const NIGHT: Light = { high: '#0a1428', low: '#14284a', glow: '#23426a', sea: '#123a5c', deep: '#081a2e', land: '#0a1420' };
/** Each act breaks a little less kindly than the last. */
const DAWNS: readonly (Light & { sun: string })[] = [
  { high: '#294f78', low: '#7fa3b2', glow: '#f2c79a', sea: '#25739a', deep: '#0f3655', land: '#1a2f4b', sun: '#ffe9b8' },
  { high: '#234a5c', low: '#6d9089', glow: '#dcc68c', sea: '#2d6076', deep: '#0d2a3c', land: '#18283c', sun: '#f6f0b4' },
  { high: '#3f3a5e', low: '#a8705a', glow: '#ffbe69', sea: '#3a5c80', deep: '#132b4a', land: '#231f38', sun: '#ffe4a0' },
  { high: '#141032', low: '#5d3a70', glow: '#b85a80', sea: '#2f3070', deep: '#0a0d26', land: '#0e0a20', sun: '#ffa9d8' },
  { high: '#220c22', low: '#7a2638', glow: '#e8685a', sea: '#4a2140', deep: '#150a1c', land: '#12081a', sun: '#ffd0b4' },
];
const BRASS = '#c98f3c';
const BANDS = 9;
/** Seconds from night to full daybreak. */
export const DAWN_SECONDS = 2.8;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const alpha = (n: number) => Math.round(clamp(n) * 255).toString(16).padStart(2, '0');
function mix(a: string, b: string, k: number): string {
  const part = (at: number) => {
    const from = parseInt(a.slice(at, at + 2), 16);
    return Math.round(from + (parseInt(b.slice(at, at + 2), 16) - from) * clamp(k)).toString(16).padStart(2, '0');
  };
  return `#${part(1)}${part(3)}${part(5)}`;
}

/** What a prop needs to know. `s` is the size of one drawn pixel's worth of detail, and `late` the act's second day. */
interface Stand { px: Pixels; w: number; h: number; sea: number; s: number; t: number; dawn: number; late: boolean; land: string }

/** A house on legs, with a window that is lit until morning. */
function house({ px, sea, s, land, dawn }: Stand, x: number, wide: number, tall: number, window = '#ffc582') {
  const floor = sea - 7 * s;
  for (let i = 0; i <= 2; i++) px.rect(land, x + (i * (wide - 2)) / 2 * s, floor, 2 * s, sea - floor + 1);
  px.rect(land, x, floor - tall * s, wide * s, tall * s + 1);
  for (let row = 0; row < wide / 2; row++) px.rect(land, x + (row - 2) * s, floor - (tall + row) * s, (wide + 4 - row * 2) * s, s + 1);
  px.rect(window + alpha(1 - dawn * 0.75), x + wide * 0.35 * s, floor - tall * 0.65 * s, 4 * s, 4 * s);
}

/** Act I: the harbor and its light. */
function harbor(at: Stand) {
  const { px, w, sea, s, t, land, dawn, late } = at;
  for (let x = 0; x < w * 0.42; x += 3) {
    const u = x / w;
    const rise = (0.42 - u) * (46 + 16 * Math.sin(u * 19) + 8 * noise(Math.floor(x / 9))) * s;
    px.rect(land, x, sea - rise, 3, rise + 1);
  }
  for (let i = 0; i < (late ? 6 : 5); i++) house(at, w * 0.03 + i * 23 * s, 13 + (i % 3) * 3, 8 + Math.floor(noise(i + 4) * 9));
  const x = Math.round(w * 0.9);
  for (let row = 0; row < 46 * s; row++) {
    const half = Math.round(3 * s + row * 0.07);
    px.rect(land, x - half, sea - 46 * s + row, half * 2, 1);
  }
  px.rect(land, x - 5 * s, sea - 48 * s, 10 * s, 2 * s);
  px.rect(land, x - 4 * s, sea - 56 * s, 8 * s, 2 * s);
  const beam = Math.sin(t * 1.7);
  px.rect('#ffe4a0', x - 2 * s, sea - 54 * s, 4 * s, 6 * s);
  const long = beam * w * 0.5;
  for (let i = 0; i < 24; i++) {
    const k = i / 24;
    px.rect('#ffe4a0' + alpha((1 - k) * 0.28 * (1 - dawn * 0.7)), long < 0 ? x + long * (k + 1 / 24) : x + long * k, sea - (51 + k * 5) * s, Math.abs(long) / 24 + 1, (2 + k * 10) * s);
  }
}

/** Act II: Marrow's shop at the end of its pier, and a light inside that hums. */
function shop(at: Stand) {
  const { px, w, sea, s, t, land, late } = at;
  const x = w * 0.14;
  px.rect(land, 0, sea - 8 * s, x + 62 * s, 3 * s);
  for (let post = 4 * s; post < x + 60 * s; post += 14 * s) px.rect(land, post, sea - 8 * s, 2 * s, 9 * s);
  house(at, x, 44, 24, '#b8e08a');
  const hum = 0.6 + 0.4 * Math.sin(t * (late ? 9 : 6));
  for (const [grow, glow] of [[7, 0.12], [4, 0.2], [0, 0.95]] as const) {
    px.rect('#c8f08a' + alpha(glow * hum), x + (25 - grow) * s, sea - (17 + grow) * s, (12 + grow * 2) * s, (4 + grow * 2) * s);
  }
  px.rect(land, x + 30 * s, sea - 16 * s, 2 * s, 2 * s);
  // The sign, a fish on a bracket.
  const swing = Math.sin(t * 1.8) * 2 * s;
  px.rect(land, x + 44 * s, sea - 29 * s, 13 * s, 2 * s);
  px.rect(land, x + 51 * s + swing / 2, sea - 27 * s, s, 4 * s);
  px.rect(land, x + 46 * s + swing, sea - 23 * s, 9 * s, 5 * s);
  px.rect(land, x + 55 * s + swing, sea - 24 * s, 3 * s, 7 * s);
}

/** Act III: the scale on the pier, settling. It leans the other way on the second day. */
function scale({ px, w, sea, s, t, dawn, late, land }: Stand) {
  const x = w * 0.17;
  const brass = mix(land, BRASS, 0.3 + dawn * 0.6);
  px.rect(land, 0, sea - 8 * s, x + 58 * s, 3 * s);
  for (let post = 4 * s; post < x + 56 * s; post += 14 * s) px.rect(land, post, sea - 8 * s, 2 * s, 9 * s);
  px.rect(brass, x - 9 * s, sea - 11 * s, 18 * s, 3 * s);
  px.rect(brass, x - 1.5 * s, sea - 50 * s, 3 * s, 40 * s);
  px.rect(brass, x - 3 * s, sea - 54 * s, 6 * s, 5 * s);
  const tip = (late ? -1 : 1) * (0.26 + 0.3 * Math.cos(t * 3) * Math.exp(-t * 0.7));
  for (const side of [-1, 1]) {
    const end = { x: x + side * 36 * s * Math.cos(tip), y: sea - 47 * s + side * 36 * s * Math.sin(tip) };
    px.line(brass, x, sea - 47 * s, end.x, end.y, 2 * s);
    px.line(brass, end.x, end.y, end.x - 9 * s, end.y + 20 * s);
    px.line(brass, end.x, end.y, end.x + 9 * s, end.y + 20 * s);
    for (let row = 0; row < 4; row++) px.rect(brass, end.x - (11 - row * 2) * s, end.y + (20 + row) * s, (22 - row * 4) * s, s + 1);
    if (side > 0) for (let i = 0; i < 4; i++) px.rect(mix(land, '#ffbc28', 0.4 + dawn * 0.6), end.x - (6 - i * 1.3) * s, end.y + (18 - i * 2) * s, (12 - i * 2.6) * s, 2 * s);
    else px.rect(land, end.x - 3 * s, end.y + 10 * s, 6 * s, 10 * s);
  }
}

/** Act IV: a hole in the sea, turning. */
function trench({ px, w, h, sea, s, t, late }: Stand) {
  const x = w * 0.3;
  const y = sea + (h - sea) * 0.5;
  const size = (late ? 1.25 : 1) * Math.min(w * 0.22, h * 0.42);
  const flat = 0.24;
  for (let ring = 0; ring < 6; ring++) {
    const r = size * (1 - ring * 0.15);
    const color = mix('#232662', '#04040e', ring / 5);
    for (let dy = -r * flat; dy <= r * flat; dy++) {
      const half = Math.sqrt(Math.max(0, 1 - (dy / (r * flat)) ** 2)) * r;
      px.rect(color, x - half, y + ring * s + dy, half * 2, 1);
    }
  }
  for (let i = 0; i < 90; i++) {
    const fall = (noise(i) + t * 0.1) % 1;
    const r = size * (1.15 - fall * 0.9);
    const turn = noise(i + 30) * Math.PI * 2 + t * (0.5 + fall * 1.6);
    px.rect('#b8acf4' + alpha(0.75 * (1 - fall)), x + Math.cos(turn) * r, y + Math.sin(turn) * r * flat + fall * 5 * s, (2 + (1 - fall) * 5) * s, s);
  }
}

/** Act V: the Ledger, afloat and still being written in. */
function ledger({ px, w, sea, s, t, dawn, late, land }: Stand) {
  const x = w * 0.2;
  const rise = clamp(t / 2.6);
  const tall = Math.round((late ? 72 : 52) * s * (1 - (1 - rise) ** 3)) + Math.sin(t * 1.3) * 1.5;
  const wide = Math.round(44 * s);
  const paper = mix('#3a2c3c', '#d8b9a4', dawn);
  for (const side of [-1, 1]) {
    for (let col = 0; col < wide; col++) {
      const k = col / wide;
      const top = sea - tall - Math.sin(k * Math.PI) * 5 * s + k * 7 * s;
      const left = side > 0 ? x + col : x - col - 1;
      if (top > sea) continue;
      px.rect(land, left, top - 2 * s, 1, sea - top + 2 * s);
      if (col < wide - 2 * s) px.rect(k < 0.08 ? mix(paper, land, 0.5) : paper, left, top, 1, sea - top);
    }
  }
  const rows = Math.floor(tall / (6 * s));
  for (let row = 1; row < rows; row++) {
    for (const side of [-1, 1]) {
      const order = row + (side > 0 ? rows : 0);
      const written = clamp(t * 4 - order * 0.45);
      const from = side > 0 ? x + 6 * s : x - wide + 6 * s;
      for (let i = 0; i < 16 * written; i++) {
        if (noise(order * 31 + i) < 0.24) continue;
        const col = from + i * 2 * s;
        const k = Math.abs(col - x) / wide;
        px.rect('#c02838', col, sea - tall - Math.sin(k * Math.PI) * 5 * s + k * 7 * s + row * 6 * s, 2 * s, s);
      }
    }
  }
}

const PROPS = [harbor, shop, scale, trench, ledger];

/** @param t Seconds since the card came up. The sun is up by `DAWN_SECONDS`. */
export function drawDawnScene(ctx: CanvasRenderingContext2D, w: number, h: number, day: number, t: number): void {
  const px = pixelTools(ctx);
  const act = Math.min(DAWNS.length, Math.ceil(day / 2)) - 1;
  const light = DAWNS[act];
  const k = clamp(t / DAWN_SECONDS);
  const dawn = k * k * (3 - 2 * k);
  const now = (part: keyof Light) => mix(NIGHT[part], light[part], dawn);
  // The view settles as the sun comes up.
  const sea = Math.round(h * (0.74 - 0.06 * dawn));
  const s = Math.max(1, h / 200);

  const [high, low, glow] = [now('high'), now('low'), now('glow')];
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

  const sunX = w * 0.5;
  const r = h * 0.12;
  const sunY = sea + r * (1.1 - 1.35 * dawn);
  for (const [grow, color] of [[2.3, light.sun + '16'], [1.6, light.sun + '28'], [1, light.sun]] as const) {
    for (let dy = Math.ceil(-r * grow); dy < r * grow && sunY + dy < sea; dy++) {
      const half = Math.sqrt((r * grow) ** 2 - dy * dy);
      px.rect(color, sunX - half, sunY + dy, half * 2, 1);
    }
  }
  for (let i = 0; i < 8; i++) {
    const long = w * (0.12 + noise(i + 20) * 0.18);
    const x = ((noise(i + 40) * w + t * (4 + noise(i) * 5)) % (w + long)) - long;
    const y = sea * (0.3 + noise(i + 60) * 0.55);
    px.rect(mix(low, light.sun, dawn * 0.5) + '55', x, y, long, 2);
    px.rect(mix(low, light.sun, dawn * 0.5) + '55', x + long * 0.2, y - 2, long * 0.5, 2);
  }

  const [surface, deep] = [now('sea'), now('deep')];
  for (let i = 0; i < 6; i++) {
    const y = sea + ((h - sea) * (i / 6) ** 1.2);
    const color = mix(surface, deep, i / 5);
    px.rect(color, 0, y, w, h - y + 1);
    if (i) for (let x = (i % 2) * 4; x < w; x += 8) px.rect(color, x, y - 2, 4, 1);
  }
  for (let i = 0; i < 60; i++) {
    const near = noise(i) ** 1.5;
    const x = ((noise(i + 50) * (w + 20) + t * (4 + near * 9)) % (w + 20)) - 20;
    px.rect(mix(surface, glow, 0.25 + near * 0.15), x, sea + 2 + near * (h - sea), 5 + near * 12, 1);
  }

  const stand: Stand = { px, w, h, sea, s, t, dawn, late: day % 2 === 0, land: now('land') };
  PROPS[act](stand);
  // The sun's road on the water.
  for (let i = 0; i < 14; i++) {
    const half = (r * (1 - i / 18)) * (0.55 + 0.45 * Math.sin(t * 2 + i * 1.7));
    px.rect(light.sun + alpha(dawn * (0.75 - i * 0.045)), sunX - half + Math.sin(t + i) * 2, sea + 2 + i * 4, half * 2, 1);
  }
  skiff(px, w * 0.74 - t * w * 0.012, sea + 3 * s, s * 0.8, t);
  if (act < 3) {
    for (let i = 0; i < 5; i++) {
      const x = w * (0.62 + i * 0.07) - t * (5 + i) * s;
      const y = sea * (0.5 + 0.2 * noise(i + 3));
      const flap = Math.sin(t * 7 + i * 1.7) > 0 ? -2 : 1;
      px.line(NIGHT.land, x - 4, y + flap, x, y);
      px.line(NIGHT.land, x, y, x + 4, y + flap);
    }
  }
}
