// World-space drama painted by renderPondV2. Canvas only, no text or panels.
import type { pixelTools } from '../../art/palette';
import type { V2BossRuleId } from '../types/ids';
import type { ActTheme, Horizon } from './actThemes';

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

/** Dotted pixel ellipse. `turn` rotates the dots around it, in radians. */
export function dotRing(
  px: Pixels, color: string, x: number, y: number, rx: number, ry: number, count: number, turn = 0, size = 2,
) {
  for (let i = 0; i < count; i++) {
    const a = turn + i * Math.PI * 2 / count;
    px.rect(color, x + Math.cos(a) * rx - size / 2, y + Math.sin(a) * ry - size / 2, size, size);
  }
}

// ---------------------------------------------------------------------------
// Biome ambience. Callers freeze `t` for reduced motion.
// ---------------------------------------------------------------------------

function lightShafts(px: Pixels, theme: ActTheme, w: number, h: number, surface: number, t: number) {
  const depth = (h - surface) * 0.78;
  for (let i = 0; i < 6; i++) {
    const top = w * (0.04 + i * 0.17) + Math.sin(t * 0.45 + i * 2.1) * w * 0.025;
    const shimmer = 0.65 + 0.35 * Math.sin(t * 1.3 + i * 1.7);
    const width = w * (i % 2 ? 0.022 : 0.04);
    for (let dy = 1; dy < depth; dy += 3) {
      const fade = 1 - dy / depth;
      const x = top + dy * 0.48;
      px.rect(theme.light + hex(34 * fade * shimmer), x, surface + dy, width + dy * 0.09, 3);
      px.rect(theme.light + hex(30 * fade * shimmer), x + width * 0.3, surface + dy, width * 0.3, 3);
    }
  }
}

function glints(px: Pixels, theme: ActTheme, w: number, h: number, surface: number, t: number) {
  for (let i = 0; i < 22; i++) {
    const glow = Math.sin(t * (2.1 + (i % 4) * 0.4) + i * 2.6);
    if (glow < 0.35) continue;
    const x = wrap(i * w * 0.618 + 9, w);
    const y = surface + 1 + (i % 5) * (h - surface) * 0.022;
    if (glow > 0.85) px.shine(theme.light, x, y, 2);
    else px.rect(theme.light + 'b0', x - 1, y, 3, 1);
  }
}

function kelp(px: Pixels, x: number, h: number, length: number, color: string, leaf: string, phase: number, t: number) {
  let fromX = x;
  for (let i = 1; i <= 10; i++) {
    const u = i / 10;
    const toX = x + Math.sin(t * 1.1 + phase + u * 3.4) * u * 9;
    const y = h - u * length;
    px.line(color, fromX, y + length / 10, toX, y, i < 6 ? 3 : 2);
    if (i % 2 === 0) px.rect(leaf, toX + (i % 4 === 0 ? -5 : 2), y, 5, 2);
    fromX = toX;
  }
}

function coral(px: Pixels, x: number, h: number, size: number, color: string, t: number) {
  const sway = Math.sin(t * 0.9 + x) * 1.5;
  for (const [lean, reach] of [[-0.85, 0.7], [-0.3, 1], [0.35, 0.85], [0.9, 0.6]]) {
    const tipX = x + lean * size + sway;
    const tipY = h - reach * size;
    px.line(color, x, h - 2, tipX, tipY, 2);
    px.line(color, (x + tipX) / 2, (h + tipY) / 2, (x + tipX) / 2 + lean * size * 0.35, tipY + size * 0.12, 2);
    px.rect('#ffd2b8cc', tipX, tipY - 1, 2, 2);
  }
}

function fronds(px: Pixels, w: number, h: number, surface: number, t: number) {
  const depth = h - surface;
  for (const [i, at] of [0.01, 0.04, 0.085, 0.14, 0.37, 0.69, 0.87, 0.92, 0.955, 0.985].entries()) {
    const length = depth * (at > 0.2 && at < 0.8 ? 0.12 : 0.2 + (i % 3) * 0.07);
    kelp(px, w * at, h, length, i % 2 ? '#1d6650d8' : '#2b8a5ed8', '#5fc48ac0', i * 1.9, t);
  }
  for (const [at, scale, color] of [[0.11, 0.11, '#e0607ee0'], [0.24, 0.07, '#f09a52e0'], [0.79, 0.1, '#b765c8e0'], [0.9, 0.07, '#e0607ee0']] as const) {
    coral(px, w * at, h, depth * scale, color, t);
  }
}

function mist(px: Pixels, w: number, surface: number, t: number) {
  for (let i = 0; i < 9; i++) {
    const span = w * (0.16 + (i % 3) * 0.07);
    const x = wrap(i * w * 0.618 + t * (5 + (i % 4) * 2), w + span * 2) - span;
    const y = surface - 9 + (i % 4) * 5 + Math.sin(t * 0.8 + i) * 2;
    px.rect('#dfe6f242', x, y, span, 4);
    px.rect('#dfe6f234', x + span * 0.18, y - 3, span * 0.55, 3);
    px.rect('#eef2fa55', x + span * 0.3, y + 1, span * 0.45, 2);
  }
}

function reflections(px: Pixels, theme: ActTheme, w: number, h: number, surface: number, t: number) {
  const depth = (h - surface) * 0.5;
  for (const [i, at] of [0.1, 0.27, 0.58, 0.83].entries()) {
    const pulse = 0.7 + 0.3 * Math.sin(t * 2.3 + i * 1.9);
    for (let dy = 3; dy < depth; dy += 5) {
      const fade = (1 - dy / depth) * pulse;
      const x = w * at + Math.sin(t * 1.9 + dy * 0.23 + i) * (1 + dy * 0.06);
      const width = 3 + (dy % 7);
      px.rect(theme.light + hex(125 * fade), x - width / 2, surface + dy, width, 2);
    }
  }
}

function storm(px: Pixels, theme: ActTheme, w: number, h: number, surface: number, t: number) {
  // Driving rain.
  for (let i = 0; i < 46; i++) {
    const y = wrap(i * 37 + t * (150 + (i % 5) * 18), surface + 6) - 6;
    const x = wrap(i * w * 0.618 - t * 38, w);
    px.line('#cfe6ff66', x, y, x - 2, y + 6);
  }
  // Rolling whitecaps, biggest on the waterline.
  for (let i = 0; i < 17; i++) {
    const row = i % 3;
    const x = wrap(i * w * 0.381 + t * (16 + row * 9), w + 36) - 18;
    const y = surface + row * (h - surface) * 0.06 + Math.sin(t * 2.6 + i) * 2;
    const size = (9 - row * 2) * (0.7 + 0.3 * Math.sin(t * 1.7 + i * 2));
    px.rect(theme.foam + 'c0', x - size, y, size * 2, 2);
    px.rect('#f2fbffe0', x - size * 0.45, y - 2, size, 2);
    px.rect('#f2fbffb0', x + size * 0.45, y - 3, 3, 2);
    px.rect(theme.foam + '70', x - size * 1.6, y + 2, size, 1);
  }
  // Raindrop rings.
  for (let i = 0; i < 12; i++) {
    const age = wrap(t * 1.5 + i * 0.37, 1);
    const cycle = Math.floor(t * 1.5 + i * 0.37);
    const x = wrap((i * 0.618 + cycle * 0.273) * w, w);
    const y = surface + 2 + (i % 4) * 4;
    dotRing(px, '#dff4ff' + hex(190 * (1 - age)), x, y, 2 + age * 8, 1 + age * 2.5, 10, 0, 1);
    if (age < 0.25) px.rect('#f2fbff', x, y - 4 * (age / 0.25) - 1, 1, 2);
  }
}

function plankton(px: Pixels, w: number, h: number, surface: number, t: number) {
  const depth = h - surface - 6;
  if (depth <= 0) return;
  for (let i = 0; i < 48; i++) {
    const rise = wrap(i * 47.3 + t * (5 + (i % 7) * 1.7), depth);
    const x = wrap(i * w * 0.618 + Math.sin(t * 0.8 + i) * 7, w);
    const y = h - rise;
    const alpha = Math.min(1, (depth - rise) / (depth * 0.35)) * (0.6 + 0.4 * Math.sin(t * 2.4 + i * 1.3));
    const color = i % 3 === 0 ? '#c39bff' : '#6ff7ff';
    const size = i % 5 === 0 ? 2 : 1;
    px.rect(color + hex(48 * alpha), x - 2, y - 2, size + 4, size + 4);
    px.rect(color + hex(230 * alpha), x, y, size, size);
  }
  for (let i = 0; i < 2; i++) {
    const age = wrap(t / 4.5 + i / 2, 1);
    dotRing(px, '#7ee8ff' + hex(110 * (1 - age)), w * 0.5, h - depth * 0.12, age * w * 0.46, age * depth * 0.55, 56);
  }
}

/** Water and weather life for the current horizon. Sits under every fish and line. */
export function drawBiomeAmbience(
  px: Pixels, theme: ActTheme, horizon: Horizon, w: number, h: number, surface: number, t: number,
) {
  switch (horizon) {
    case 'harbor':
    case 'reef':
    case 'open_sea':
      lightShafts(px, theme, w, h, surface, t);
      glints(px, theme, w, h, surface, t);
      if (horizon !== 'open_sea') fronds(px, w, h, surface, t);
      break;
    case 'broadside':
    case 'drowned_wharf':
      reflections(px, theme, w, h, surface, t);
      mist(px, w, surface, t);
      break;
    case 'lighthouse':
      storm(px, theme, w, h, surface, t);
      break;
    case 'abyss':
      plankton(px, w, h, surface, t);
      break;
  }
}

// ---------------------------------------------------------------------------
// Boss arenas: a rival's skiff on the horizon, or a monster under the water.
// ---------------------------------------------------------------------------

/** A rival angler bobbing on the right horizon, fishing your water. */
export function drawRivalSkiff(px: Pixels, color: string, w: number, h: number, surface: number, t: number) {
  const s = Math.max(0.65, surface / 48);
  const x = w * 0.78;
  const y = surface + Math.sin(t * 1.7) * 2 * s;
  const ink = '#1a1018';

  for (let dy = 8; dy < 30; dy += 5) {
    const wobble = Math.sin(t * 2.4 + dy) * 3;
    px.rect(color + hex(130 * (1 - dy / 30)), x + 22 * s + wobble, surface + dy * s, 6 * s, 2);
    px.rect('#1a101866', x - 18 * s - wobble, surface + dy * s, 30 * s, 2);
  }

  // Lantern post.
  const lampX = x + 28 * s;
  const lampY = y - 24 * s;
  px.line(ink, x + 20 * s, y - 6 * s, x + 20 * s, y - 31 * s, 2);
  px.line(ink, x + 20 * s, y - 31 * s, lampX, y - 31 * s, 2);
  px.line(ink, lampX, y - 31 * s, lampX, lampY - 3 * s);
  const flicker = 0.8 + 0.2 * Math.sin(t * 7) * Math.sin(t * 3.1);
  for (const [r, alpha] of [[13, 26], [9, 40], [6, 70]]) {
    px.rect(color + hex(alpha * flicker), lampX - r * s, lampY - r * s * 0.6, r * s * 2, r * s * 1.2);
    px.rect(color + hex(alpha * flicker), lampX - r * s * 0.6, lampY - r * s, r * s * 1.2, r * s * 2);
  }
  px.rect(ink, lampX - 4 * s, lampY - 5 * s, 8 * s, 10 * s);
  px.rect(color, lampX - 3 * s, lampY - 3 * s, 6 * s, 6 * s);
  px.rect('#fff4cf', lampX - s, lampY - s, 2 * s + 1, 3 * s);

  // The rival, hunched over their rod.
  px.rect(ink, x - 6 * s, y - 18 * s, 10 * s, 12 * s);
  px.rect(ink, x - 4 * s, y - 25 * s, 7 * s, 7 * s);
  px.rect(ink, x - 8 * s, y - 25 * s, 14 * s, 2 * s);
  px.rect(ink, x - 4 * s, y - 29 * s, 8 * s, 4 * s);
  px.rect(color, x - 4 * s, y - 27 * s, 8 * s, 2 * s);
  px.rect(color, x - 5 * s, y - 18 * s, 8 * s, 2 * s);
  px.line(ink, x - 3 * s, y - 14 * s, x - 11 * s, y - 13 * s, 2);

  // Wooden hull.
  for (let row = -7; row < 6; row++) {
    const half = (28 - Math.max(0, row + 2) * 1.7) * s;
    const wood = row === -7 ? '#e0a666' : row % 4 === 0 ? '#4a2e22' : row < -1 ? '#a86d40' : '#80502f';
    px.rect(ink, x - half - 1, y + row * s, half * 2 + 2, s + 1);
    px.rect(wood, x - half, y + row * s, half * 2, s);
  }
  px.rect('#e0a666', x - 30 * s, y - 10 * s, 4 * s, 4 * s);
  px.rect('#e0a666', x + 26 * s, y - 10 * s, 4 * s, 4 * s);
  px.rect('#eefcffa0', x - 31 * s + Math.sin(t * 3) * 2, surface + 5 * s, 14 * s, 1);
  px.rect('#eefcffa0', x + 16 * s - Math.sin(t * 3) * 2, surface + 6 * s, 16 * s, 1);

  // Bent rod and the line it drags into the water.
  const tug = Math.sin(t * 5.3) * 1.5 * s;
  const tipX = x - 38 * s;
  const tipY = y - 22 * s + tug;
  let from = { x: x - 10 * s, y: y - 13 * s };
  for (let i = 1; i <= 8; i++) {
    const u = i / 8;
    const next = {
      x: (1 - u) ** 2 * (x - 10 * s) + 2 * u * (1 - u) * (x - 26 * s) + u * u * tipX,
      y: (1 - u) ** 2 * (y - 13 * s) + 2 * u * (1 - u) * (y - 38 * s) + u * u * tipY,
    };
    px.line('#f0c088', from.x, from.y, next.x, next.y);
    from = next;
  }
  const entryX = x - 52 * s;
  px.line('#f4f1ff', tipX, tipY, entryX, surface + 2);
  px.line(color + 'b0', entryX, surface + 2, entryX - 9 * s + tug, surface + (h - surface) * 0.32);
  dotRing(px, '#eefcffc0', entryX, surface + 2, (5 + wrap(t, 1) * 5) * s, 2 * s, 12, 0, 1);
}

function tentacles(px: Pixels, w: number, h: number, surface: number, t: number) {
  const scale = Math.max(0.6, h / 270);
  for (const [i, [at, reach, lean]] of [[0.02, 0.62, 0.3], [0.13, 0.4, 0.12], [0.87, 0.46, -0.16], [0.98, 0.68, -0.3], [0.66, 0.24, 0.1]].entries()) {
    const length = (h - surface) * reach;
    const joints = Array.from({ length: 24 }, (_, j) => {
      const u = j / 23;
      return {
        x: w * at + lean * u * length + Math.sin(t * 1.7 + i * 2 + u * 5.5) * u * 17 * scale,
        y: h - u * length,
        r: ((1 - u) * 8 + 2) * scale,
      };
    });
    for (const { x, y, r } of joints) px.rect('#c064cfb0', x - r - 1, y - r / 2 - 1, r * 2 + 2, r + 3);
    for (const [j, { x, y, r }] of joints.entries()) {
      px.rect('#3b1650', x - r, y - r / 2, r * 2, r + 2);
      px.rect('#5e2874', x - r * 0.6, y - r / 2, r, r + 2);
      if (j % 3 === 1) px.rect('#f2a8d8', x + (lean > 0 ? r * 0.35 : -r * 0.8), y, Math.max(1, r * 0.45), 2);
    }
  }
}

function sovereign(px: Pixels, w: number, h: number, surface: number, x: number, y: number, t: number) {
  const pulse = 0.8 + 0.2 * Math.sin(t * 2.2);
  for (const [scale, color] of [[0.46, '#c4303f'], [0.34, '#e0632c'], [0.22, '#ffae3d']] as const) {
    const r = (h - surface) * scale * (0.95 + 0.05 * pulse);
    for (let dy = -r; dy < r; dy += 2) {
      const half = Math.sqrt(Math.max(0, r * r - (dy + 1) ** 2)) * 1.3;
      if (y + dy > surface) px.rect(color + hex(38 * pulse), x - half, y + dy, half * 2, 2);
    }
  }
  for (let i = 0; i < 9; i++) {
    px.rect('#c4303f' + hex(20 * pulse), 0, h - (i + 1) * (h - surface) * 0.025, w, (h - surface) * 0.025 + 1);
  }
  const depth = h - surface - 4;
  if (depth <= 0) return;
  for (let i = 0; i < 30; i++) {
    const rise = wrap(i * 61 + t * (14 + (i % 5) * 5), depth);
    const bx = wrap(i * w * 0.618 + Math.sin(t * 2 + i) * 4, w);
    const r = 1.5 + (i % 4);
    dotRing(px, i % 4 === 0 ? '#ffd27acc' : '#b9e86ab0', bx, h - rise, r, r, 8, 0, 1);
    if (r > 3) px.rect('#f4ffd8', bx - 1, h - rise - 2, 1, 1);
  }
}

/** 3×5 ledger glyphs, one bit per pixel. */
const RUNES = [0b111010111010111, 0b101111010111101, 0b010111101111010, 0b111001111100111, 0b100111101111001];

function ledgerSeal(px: Pixels, x: number, y: number, radius: number, t: number) {
  const size = Math.max(1, Math.round(radius / 34));
  dotRing(px, '#bff7e688', x, y, radius * 1.45, radius, 72, t * 0.22);
  dotRing(px, '#ffe6a377', x, y, radius * 1.08, radius * 0.74, 48, -t * 0.4);
  for (let i = 0; i < 10; i++) {
    const a = t * 0.32 + i * Math.PI / 5;
    const gx = x + Math.cos(a) * radius * 1.27;
    const gy = y + Math.sin(a) * radius * 0.87;
    const color = (i % 2 ? '#bff7e6' : '#ffe6a3') + hex(175 + 70 * Math.sin(t * 2 + i));
    for (let bit = 0; bit < 15; bit++) {
      if (RUNES[i % RUNES.length] & (1 << bit)) {
        px.rect(color, gx + (bit % 3 - 1.5) * size, gy + (Math.floor(bit / 3) - 2.5) * size, size, size);
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    const a = -t * 0.18 + i * Math.PI * 2 / 3;
    const b = a + Math.PI * 2 / 3;
    px.line('#bff7e63a', x + Math.cos(a) * radius, y + Math.sin(a) * radius * 0.7, x + Math.cos(b) * radius, y + Math.sin(b) * radius * 0.7);
  }
}

/** Any other beast: a huge shadow cruising the pond with burning eyes. */
function lurker(px: Pixels, color: string, w: number, h: number, surface: number, t: number) {
  const heading = Math.cos(t * 0.3) >= 0 ? 1 : -1;
  const x = w * (0.5 + 0.34 * Math.sin(t * 0.3));
  const y = surface + (h - surface) * 0.72;
  const rx = w * 0.17;
  const ry = (h - surface) * 0.13;
  for (let dy = -ry; dy < ry; dy += 2) {
    const half = rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2));
    px.rect('#05030cb8', x - half, y + dy, half * 2, 2);
  }
  for (let i = 0; i < rx * 0.6; i += 3) {
    const half = ry * (i / (rx * 0.6));
    px.rect('#05030cb8', x - heading * (rx * 0.85 + i), y - half + Math.sin(t * 3) * 3, 3, half * 2);
  }
  for (const eye of [0.56, 0.78]) {
    const ex = x + heading * rx * eye;
    px.rect(color + '55', ex - 4, y - ry * 0.3 - 3, 9, 7);
    px.rect(color, ex - 2, y - ry * 0.3 - 1, 5, 3);
    px.rect('#fff6d8', ex, y - ry * 0.3, 1, 1);
  }
}

/** Submerged monster effects. (x, y) is where the beast's presence is centred. */
export function drawBeastArena(
  px: Pixels, rule: V2BossRuleId | null | undefined, color: string,
  w: number, h: number, surface: number, x: number, y: number, t: number,
) {
  switch (rule) {
    case 'kraken_tax': tentacles(px, w, h, surface, t); break;
    case 'leviathan': sovereign(px, w, h, surface, x, y, t); break;
    case 'last_light': ledgerSeal(px, x, y, (h - surface) * 0.34, t); break;
    case 'abyssal_angler': break; // Its false sun and maw are drawn by the renderer.
    default: lurker(px, color, w, h, surface, t);
  }
}
