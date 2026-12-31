// World-space drama painted by renderPondV2. Canvas only, no text or panels.
import type { pixelTools } from '../../art/palette';
import type { ActTheme } from './actThemes';

type Pixels = ReturnType<typeof pixelTools>;
const wrap = (n: number, span: number) => ((n % span) + span) % span;
const hex = (alpha: number) => Math.round(Math.max(0, Math.min(255, alpha))).toString(16).padStart(2, '0');

/** Horizontal shift of the 3px water row containing y, in pixels (±2). */
export function rippleOffset(y: number, surface: number, t: number): number {
  const row = surface + 1 + Math.floor((y - surface - 1) / 3) * 3;
  return Math.round(Math.sin(row * 0.21 + t * 2.2) * 2);
}

const scratches = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/** One copy of the frame so far, so row blits do not snapshot the live canvas each time. */
function snapshot(canvas: HTMLCanvasElement): HTMLCanvasElement {
  if (typeof document === 'undefined') return canvas;
  let scratch = scratches.get(canvas);
  if (!scratch) scratches.set(canvas, scratch = document.createElement('canvas'));
  if (scratch.width !== canvas.width) scratch.width = canvas.width;
  if (scratch.height !== canvas.height) scratch.height = canvas.height;
  const copy = scratch.getContext('2d');
  if (!copy) return canvas;
  copy.drawImage(canvas, 0, 0);
  return scratch;
}

/** Dread tier 3: the water stops behaving. Call before any gameplay layer. */
export function rippleWater(
  ctx: CanvasRenderingContext2D, px: Pixels, theme: ActTheme, w: number, h: number, surface: number, t: number,
) {
  // Faint reflections give the ripple vertical edges to bend.
  for (const [x, reach, width] of [[0.13, 0.55, 4], [0.29, 0.3, 2], [0.56, 0.68, 6], [0.83, 0.4, 3]]) {
    const depth = (h - surface) * reach;
    for (let dy = 2; dy < depth; dy += 2) {
      px.rect(theme.light + hex(28 * (1 - dy / depth)), w * x, surface + dy, width, 2);
    }
  }
  const source = snapshot(ctx.canvas);
  for (let y = surface + 1; y < h; y += 3) {
    const offset = rippleOffset(y, surface, t);
    const rows = Math.min(3, h - y);
    if (offset) ctx.drawImage(source, 0, y, w, rows, offset, y, w, rows);
  }
}

/** A pale pair of eyes surfaces for 300ms of every 8s. */
export function drawDeepEyes(px: Pixels, w: number, h: number, surface: number, t: number) {
  const age = wrap(t, 8) - 5;
  if (age < 0 || age >= 0.3) return;
  const x = w * (0.2 + wrap(Math.floor(t / 8) * 0.618, 1) * 0.6);
  const y = surface + (h - surface) * 0.5;
  const color = '#d9f6ec' + hex(34 + 80 * Math.sin((age / 0.3) * Math.PI));
  const gap = Math.max(6, w * 0.022);
  for (const side of [-1, 1]) {
    px.rect(color, x + side * gap - 3, y, 6, 2);
    px.rect(color, x + side * gap - 2, y - 1, 4, 4);
  }
}

/** A single bolt and one fading sky lift. Alpha only ever falls, so it cannot strobe. */
export function drawArrivalLightning(px: Pixels, w: number, surface: number, age: number) {
  if (age < 0 || age >= 1.2) return;
  const fade = 1 - age / 1.2;
  px.rect('#fff1d6' + hex(92 * fade), 0, 0, w, surface);
  const alpha = Math.min(1, fade * 2.2);
  const x = w * 0.57;
  const stroke = (points: readonly (readonly [number, number])[]) => {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1];
      const [bx, by] = points[i];
      px.line('#b9a8ff' + hex(110 * alpha), x + ax * w - 1, ay * surface, x + bx * w - 1, by * surface, 3);
      px.line('#fffbe8' + hex(255 * alpha), x + ax * w, ay * surface, x + bx * w, by * surface);
    }
  };
  stroke([[0.03, 0], [0.008, 0.27], [0.026, 0.32], [-0.012, 0.62], [0.004, 0.66], [-0.022, 1]]);
  stroke([[0.026, 0.32], [0.052, 0.5], [0.044, 0.56], [0.064, 0.74]]);
}

const LANTERNS = 6;

/** Boss escalation on the horizon: one lantern goes out, left to right, per phase. */
export function drawHorizonLanterns(px: Pixels, theme: ActTheme, w: number, surface: number, phase: number) {
  const u = Math.max(1, surface / 65);
  for (let i = 0; i < LANTERNS; i++) {
    const x = w * (0.1 + i * 0.16);
    const y = surface - 8 * u;
    const lit = i >= phase - 1;
    px.rect(theme.silhouette, x, y + 5 * u, 1, surface - y - 5 * u);
    if (lit) {
      px.rect('#ffb45224', x - 5 * u, y - 3 * u, 10 * u + 1, 10 * u);
      px.rect('#ffb45244', x - 3 * u, y - u, 6 * u + 1, 6 * u);
      px.rect('#ff9a3c55', x - 2 * u, surface + 2, 4 * u + 1);
    }
    px.rect(lit ? '#ffb452' : '#5c3b3a', x - 2 * u, y, 4 * u + 1, 5 * u);
    px.rect(lit ? '#fff0b8' : '#3a2730', x - u, y + u, 2 * u + 1, 3 * u);
    px.rect('#241522', x - 2 * u, y - u, 4 * u + 1, u);
  }
}

/** Phase 4 angler: the water frame becomes a maw. */
export function drawAbyssTeeth(px: Pixels, w: number, h: number, surface: number) {
  const dark = '#030107b8';
  const tip = '#ff387052';
  const reach = Math.max(7, Math.round(h * 0.07));
  for (let x = 0, i = 0; x < w; x += 18, i++) {
    const length = reach * (i % 3 === 0 ? 1.5 : 1);
    for (let row = 0; row < length; row += 2) {
      const half = 8 * (row / length);
      px.rect(dark, x + 9 - half, h - length + row, half * 2 + 1, 2);
    }
    px.rect(tip, x + 9, h - length);
  }
  for (let y = surface + 8, i = 0; y < h - reach * 1.5; y += 18, i++) {
    const length = reach * (i % 3 === 1 ? 1.5 : 1);
    for (let column = 0; column < length; column += 2) {
      const half = 7 * (1 - column / length);
      px.rect(dark, column, y - half, 2, half * 2 + 1);
      px.rect(dark, w - column - 2, y - half, 2, half * 2 + 1);
    }
    px.rect(tip, length, y);
    px.rect(tip, w - length - 1, y);
  }
}

/** Stepped-alpha crimson discs around the angler's lure. */
export function drawFalseSun(px: Pixels, x: number, y: number, radius: number, intensity: number) {
  for (const [scale, alpha] of [[1, 20], [0.7, 26], [0.45, 36], [0.22, 60]]) {
    const r = radius * scale;
    const color = '#ff3870' + hex(alpha * intensity);
    for (let dy = -r; dy < r; dy += 2) {
      const half = Math.sqrt(Math.max(0, r * r - (dy + 1) ** 2));
      px.rect(color, x - half, y + dy, half * 2, 2);
    }
  }
}

/** Crimson reflected onto anything within the halo; undefined outside it. */
export function falseSunTint(distance: number, radius: number, intensity: number): string | undefined {
  if (distance >= radius) return undefined;
  return '#ff3870' + hex((distance < radius / 2 ? 190 : 105) * intensity);
}

const lamps = new WeakMap<CanvasRenderingContext2D, { armor: number; droppedAt: number }>();

/** Two short dips when an armor plate breaks. */
export function lampIntensity(
  ctx: CanvasRenderingContext2D, armor: number | undefined, t: number, reducedMotion: boolean,
): number {
  if (armor === undefined) {
    lamps.delete(ctx);
    return 1;
  }
  let lamp = lamps.get(ctx);
  if (!lamp) lamps.set(ctx, lamp = { armor, droppedAt: -Infinity });
  if (armor < lamp.armor) lamp.droppedAt = t;
  lamp.armor = armor;
  const age = t - lamp.droppedAt;
  return !reducedMotion && ((age >= 0 && age < 0.09) || (age >= 0.18 && age < 0.27)) ? 0.3 : 1;
}
