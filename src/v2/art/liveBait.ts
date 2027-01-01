// Bait, hungry fish, hunters and gulls, drawn on the pond's water plane. All positions are canvas pixels.
import type { pixelTools } from '../../art/palette';
import type { V2FishId } from '../types/ids';
import { dotRing } from './atmosphere';
import { drawV2Sprite, type SpriteFrame } from './spriteCache';

type Pixels = ReturnType<typeof pixelTools>;
interface Point { x: number; y: number }

const hex = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');

/** What is on the hook, hanging from `at`. A bare hook carries a worm. */
export function drawBait(
  ctx: CanvasRenderingContext2D, px: Pixels, species: V2FishId | null, at: Point, size: number, t: number, flip = false,
) {
  if (species) {
    const frame: SpriteFrame = Math.floor(t * 9) % 2 === 0 ? 0 : 1;
    drawV2Sprite(ctx, species, at.x - size / 2, at.y - size * 0.3, size, size, frame, flip);
    return;
  }
  const u = Math.max(1, size / 16);
  px.rect('#dfe9f2', at.x, at.y, u, 7 * u);
  px.rect('#dfe9f2', at.x - 3 * u, at.y + 6 * u, 4 * u, u);
  px.rect('#dfe9f2', at.x - 3 * u, at.y + 4 * u, u, 3 * u);
  for (let i = 0; i < 6; i++) {
    const sway = Math.sin(t * 9 + i * 0.9) * 1.6 * u;
    px.rect('#3a1420', at.x - u * 1.5 + sway, at.y + (2 + i * 1.6) * u, 3 * u, 2 * u);
    px.rect(i % 2 ? '#f08a8a' : '#d8606c', at.x - u + sway, at.y + (2 + i * 1.6) * u, 2 * u, 1.6 * u);
  }
}

/** A ring that fills clockwise as a fish is won over. */
export function drawInterest(px: Pixels, x: number, y: number, size: number, want: number, ready: boolean) {
  const count = 28;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (i / count) * Math.PI * 2;
    const lit = i / count < want;
    px.rect(lit ? (ready ? '#ffd23f' : '#f4fbff') : '#0c1a3070', x + Math.cos(a) * size * 0.66 - 1, y + Math.sin(a) * size * 0.46 - 1, 2, 2);
  }
}

/** The "it noticed" mark. `age` runs 1 to 0. */
export function drawNotice(px: Pixels, x: number, y: number, age: number) {
  const top = y - 9 - Math.sin(age * Math.PI) * 4;
  px.rect('#101a2e', x - 2, top - 1, 5, 12);
  px.rect('#ffd23f', x - 1, top, 3, 6);
  px.rect('#ffd23f', x - 1, top + 8, 3, 2);
}

/** Closes on the bait as the time to strike runs out. `left` runs 1 to 0. */
export function drawBiteRing(px: Pixels, x: number, y: number, left: number) {
  dotRing(px, '#ffd23f55', x, y, 13, 9, 36, 0, 4);
  dotRing(px, '#ffd23f', x, y, 13, 9, 30);
  const r = 13 + left * 34;
  dotRing(px, '#101a2e', x, y + 1, r, r * 0.7, 44, 0, 3);
  dotRing(px, '#ffffff', x, y, r, r * 0.7, 44, 0, 2);
}

/** A fin, a long shadow and red eyes. */
export function drawHunter(px: Pixels, x: number, y: number, dir: -1 | 1, length: number, alarm: number, t: number) {
  const ry = length * 0.15;
  for (let dy = -ry; dy < ry; dy += 2) {
    const half = length * 0.5 * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2));
    px.rect('#050a18c8', x - half, y + dy, half * 2, 2);
  }
  const tail = x - dir * length * 0.52;
  const beat = Math.sin(t * 9) * length * 0.05;
  px.line('#050a18c8', x - dir * length * 0.4, y, tail, y - length * 0.13 + beat, Math.max(2, length * 0.05));
  px.line('#050a18c8', x - dir * length * 0.4, y, tail, y + length * 0.11 + beat, Math.max(2, length * 0.05));
  const fin = length * 0.24;
  for (let row = 0; row < fin; row++) {
    const width = (1 - row / fin) * fin * 0.9;
    px.rect(row > fin - 3 ? '#7d93b8' : '#1a2744', x - (dir < 0 ? 0 : width) - dir * row * 0.35, y - ry * 0.6 - row, width, 1);
  }
  const glow = 0.55 + 0.45 * Math.sin(t * 30);
  const eye = Math.max(2, length * 0.035);
  for (const side of [-1, 1]) {
    const ex = x + dir * length * 0.36;
    const ey = y + side * ry * 0.45;
    if (alarm > 0) px.rect('#ff3b30' + hex(0.45 * alarm * glow), ex - eye * 2, ey - eye * 1.5, eye * 5, eye * 4);
    px.rect(alarm > 0 ? '#ff5a4a' : '#b8423a', ex, ey, eye, eye);
  }
}

/** The path a hunter is about to take. */
export function drawHunterLane(px: Pixels, from: Point, to: Point, width: number, urgency: number, t: number) {
  const steps = Math.max(4, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 7));
  for (let i = 0; i < steps; i++) {
    const u = (i + ((t * 4) % 1)) / steps;
    const x = from.x + (to.x - from.x) * u;
    const y = from.y + (to.y - from.y) * u;
    px.rect('#ff4b3e' + hex(0.2 + urgency * 0.35), x, y - width / 2, 4, width);
  }
}

/** Gulls diving on leaping baitfish: a feeding frenzy. */
export function drawFeedingSpot(px: Pixels, x: number, y: number, scale: number, t: number) {
  for (let i = 0; i < 5; i++) {
    const age = (t * 0.85 + i * 0.37) % 1;
    const rx = x + Math.sin(i * 2.4) * 24 * scale;
    const ry = y + Math.cos(i * 3.1) * 7 * scale;
    dotRing(px, '#f4fdff' + hex((1 - age) * 0.8), rx, ry, (3 + age * 13) * scale, (1 + age * 4) * scale, 16, 0, 1);
    const hop = ((t * 1.1 + i * 0.41) % 1.7) / 0.6;
    if (hop < 1) {
      const hx = rx + (hop - 0.5) * 14 * scale;
      const hy = ry - Math.sin(hop * Math.PI) * 13 * scale;
      px.rect('#cfe6f5', hx - 3, hy, 6, 2);
      px.rect('#7fa6c4', hx - 5 * Math.sign(0.5 - hop), hy, 2, 2);
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = t * 1.15 + (i / 4) * Math.PI * 2;
    const dive = Math.max(0, Math.sin(t * 1.4 + i * 1.9)) ** 6;
    const gx = x + Math.cos(a) * 32 * scale;
    const gy = y + (-46 + Math.sin(a) * 9 + dive * 36) * scale;
    const flap = Math.round(Math.sin(t * 11 + i) * 2);
    px.line('#101a2e', gx - 6, gy + 1 - flap, gx, gy + 1);
    px.line('#101a2e', gx, gy + 1, gx + 6, gy + 1 - flap);
    px.line('#ffffff', gx - 6, gy - flap, gx, gy);
    px.line('#ffffff', gx, gy, gx + 6, gy - flap);
  }
}
