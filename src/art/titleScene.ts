// The title poster: a half-drowned BAITROO, a tiny skiff, and what is waiting under it.
import { pixelTools } from './palette';
import { drawTitleAngler } from './titleAngler';

type Pixels = ReturnType<typeof pixelTools>;

const INK = '#0a1420';
const PAPER = '#f1f5fa';
const RED = '#d23c46';
const SKY = ['#14284a', '#1c3a60', '#294f78', '#3d6a90', '#5f8ca8', '#93aeb4'];
const SEA = ['#25739a', '#1e628a', '#185278', '#134366', '#0f3655', '#0c2a46', '#091f37'];
const HORIZON = 0.4;
/** How far the view sinks for the menus under the title, in screen heights. */
const DIVE = 0.72;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const noise = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/** Is (x, y) inside a box whose right corners are round? */
function bowl(x: number, y: number, right: number, top: number, bottom: number) {
  if (x < 0 || x > right || y < top || y > bottom) return false;
  const r = (bottom - top) / 2;
  const over = (x - (right - r * 0.75)) / (r * 0.75);
  return over <= 0 || over ** 2 + ((y - top - r) / r) ** 2 <= 1;
}

/** Letter shapes in a unit box. `w` is the width as a share of the height. */
const LETTERS: { w: number; inside: (x: number, y: number) => boolean }[] = [
  {
    w: 0.72, // B
    inside: (x, y) =>
      (bowl(x, y, 0.94, 0, 0.54) || bowl(x, y, 1, 0.46, 1)) &&
      !(x > 0.36 && bowl(x, y, 0.66, 0.18, 0.37)) &&
      !(x > 0.36 && bowl(x, y, 0.7, 0.61, 0.82)),
  },
  {
    w: 0.82, // A
    inside: (x, y) => {
      const off = Math.abs(x - 0.5);
      const hollow = (y > 0.28 && y < 0.58) || y > 0.78;
      return off <= 0.2 + 0.3 * y && !(hollow && off < 0.3 * y - 0.07);
    },
  },
  { w: 0.28, inside: () => true }, // I
  { w: 0.72, inside: (x, y) => y < 0.25 || Math.abs(x - 0.5) < 0.19 }, // T
  {
    w: 0.76, // R
    inside: (x, y) =>
      (bowl(x, y, 0.94, 0, 0.6) && !(x > 0.36 && bowl(x, y, 0.64, 0.19, 0.4))) ||
      x < 0.34 ||
      (y > 0.5 && Math.abs(x - (0.5 + 0.62 * (y - 0.5))) < 0.19),
  },
];
const GAP = 0.09;
const RING = 1.02;
const WORD_WIDTH = LETTERS.reduce((sum, l) => sum + l.w + GAP, 0) + 2 * RING + GAP;

/** Row-by-row shape: dry above the waterline, tinted and swaying below it. */
function soaked(
  px: Pixels, left: number, top: number, w: number, h: number, sea: number, t: number,
  color: (x: number, y: number) => string | null, wet: (color: string) => string,
) {
  for (let row = 0; row < h; row++) {
    const y = Math.round(top) + row;
    const under = y > sea;
    const sway = under ? Math.round(Math.sin(y * 0.55 + t * 2.1) * Math.min(3, 0.6 + (y - sea) * 0.09)) : 0;
    let start = 0;
    let last: string | null = null;
    for (let col = 0; col <= w; col++) {
      const c = col < w ? color(col, row) : null;
      if (c === last) continue;
      if (last) px.rect(under ? wet(last) : last, left + start + sway, y, col - start, 1);
      start = col;
      last = c;
    }
  }
}

function wordmark(px: Pixels, x: number, size: number, sea: number, t: number, rise: number) {
  const wet = (c: string) => (c === INK ? '#123f60' : c === RED ? '#74476b' : '#6fb0cb');
  const depth = Math.max(2, Math.round(size * 0.07));
  LETTERS.forEach((letter, i) => {
    const w = Math.round(letter.w * size);
    const up = clamp(rise * 1.6 - i * 0.1);
    const eased = 1 - (1 - up) ** 3;
    const top = sea - size * 0.74 * eased + size * 0.1 * (1 - eased) + Math.sin(t * 0.9 + i * 0.8) * 1.2;
    const at = (col: number, row: number) => {
      if (col < 0 || row < 0 || col >= w || row >= size) return false;
      return letter.inside((col + 0.5) / w, (row + 0.5) / size);
    };
    const edge = (col: number, row: number) => {
      for (let d = 1; d <= depth; d++) if (at(col - d, row - d)) return true;
      return at(col + 1, row) || at(col - 1, row) || at(col, row + 1) || at(col, row - 1);
    };
    soaked(
      px, x - 1, top - 1, w + depth + 2, size + depth + 2, sea, t,
      (c, r) => (at(c - 1, r - 1) ? PAPER : edge(c - 1, r - 1) ? INK : null), wet,
    );
    x += w + Math.round(GAP * size);
  });

  // The two Os are life rings, riding higher than the sinking letters.
  for (let i = 0; i < 2; i++) {
    const d = Math.round(RING * size);
    const r = d / 2;
    const drop = (1 - clamp(rise * 1.6 - 0.5 - i * 0.12)) ** 3;
    const top = sea - size * 0.8 - drop * size * 1.6 + Math.sin(t * 1.5 + i * 1.9) * 2.4;
    const tilt = Math.sin(t * 1.1 + i * 2.2) * 0.14 + i * 0.5;
    soaked(
      px, x - 1, top, d + depth + 2, d + depth + 2, sea, t,
      (c, row) => {
        const ring = (dx: number, dy: number, grow: number) => {
          const dist = Math.hypot(dx, dy);
          return dist <= r + grow && dist >= r * 0.44 - grow;
        };
        const dx = c - 1 - r + 0.5;
        const dy = row - r + 0.5;
        if (ring(dx, dy, 0)) {
          const turn = (((Math.atan2(dy, dx) + tilt) / (Math.PI / 2)) % 1 + 1) % 1;
          return turn < 0.52 ? RED : PAPER;
        }
        if (ring(dx, dy, 1)) return INK;
        for (let s = 1; s <= depth; s++) if (ring(dx - s, dy - s, 0)) return INK;
        return null;
      },
      wet,
    );
    x += d + Math.round(GAP * size);
  }
}

function sky(px: Pixels, w: number, sea: number, t: number, top: number) {
  const span = sea - top;
  for (let i = 0; i < SKY.length; i++) {
    const y = top + (span * i) / SKY.length;
    px.rect(SKY[i], 0, y, w, span / SKY.length + 1);
    if (i) for (let x = (i % 2) * 3; x < w; x += 6) px.rect(SKY[i], x, y - 2, 3, 1);
  }
  // The last of the daylight.
  px.rect('#e8b98a', 0, sea - 5, w, 5);
  px.rect('#c9b29a', 0, sea - 9, w, 4);
  for (let i = 0; i < 46; i++) {
    const y = top + noise(i + 5) * span * 0.62;
    px.rect('#dff0ff' + (Math.sin(t * 1.5 + i * 2.1) > -0.3 ? 'd0' : '50'), noise(i + 90) * w, y, i % 9 ? 1 : 2, i % 9 ? 1 : 2);
  }
  // A full moon behind the skiff.
  const r = span * 0.36;
  const mx = w * 0.86;
  const my = sea - span * 0.42;
  for (const [grow, color] of [[1.5, '#a9cfe318'], [1.24, '#a9cfe326'], [1, '#e3eef0']] as const) {
    for (let dy = -r * grow; dy < r * grow; dy++) {
      const half = Math.sqrt((r * grow) ** 2 - dy * dy);
      if (my + dy < sea) px.rect(color, mx - half, my + dy, half * 2, 1);
    }
  }
  for (const [cx, cy, cr] of [[-0.35, -0.3, 0.24], [0.3, 0.1, 0.17], [-0.1, 0.42, 0.13], [0.34, -0.48, 0.1]]) {
    for (let dy = -cr * r; dy < cr * r; dy++) {
      const half = Math.sqrt((cr * r) ** 2 - dy * dy);
      px.rect('#c2d6de', mx + cx * r - half, my + cy * r + dy, half * 2, 1);
    }
  }
  // Thin cloud drifting past it.
  for (let i = 0; i < 7; i++) {
    const long = w * (0.12 + noise(i + 20) * 0.16);
    const x = ((noise(i + 40) * w + t * (1 + noise(i) * 2)) % (w + long)) - long;
    const y = top + span * (0.24 + noise(i + 60) * 0.5);
    px.rect('#8fb0c44d', x, y, long, 2);
    px.rect('#8fb0c44d', x + long * 0.2, y - 2, long * 0.5, 2);
  }
  // Harbor left behind.
  const hills = '#1a2f4b';
  for (let x = 0; x < w * 0.5; x += 3) {
    const u = x / w;
    const rise = (0.5 - u) * (16 + 10 * Math.sin(u * 19) + 5 * noise(Math.floor(x / 9)));
    px.rect(hills, x, sea - rise, 3, rise + 1);
    if (rise > 4 && noise(x) > 0.72) px.rect('#ffc582', x + 1, sea - rise * 0.5, 1, 2);
  }
  for (let i = 0; i < 5; i++) {
    const x = w * (0.52 + i * 0.1) + Math.sin(t * 0.25 + i * 2) * 14;
    const y = top + span * (0.16 + 0.1 * noise(i + 3));
    const flap = Math.sin(t * 5 + i * 1.7) > 0 ? -2 : 1;
    px.line(INK, x - 4, y + flap, x, y);
    px.line(INK, x, y, x + 4, y + flap);
  }
}

function water(px: Pixels, w: number, h: number, sea: number, span: number, t: number) {
  for (let i = 0; i < SEA.length; i++) {
    const y = sea + span * (i / SEA.length) ** 1.15;
    px.rect(SEA[i], 0, y, w, h - y + 1);
    if (i) for (let x = (i % 2) * 4; x < w; x += 8) px.rect(SEA[i], x, y - 2, 4, 1);
  }
  // Light reaching down from the surface.
  for (let i = 0; i < 5; i++) {
    const x = w * (0.08 + i * 0.23) + Math.sin(t * 0.3 + i) * 8;
    for (let d = 4; d < span * 0.62; d += 2) {
      px.rect('#a9dcf0' + (d < span * 0.25 ? '14' : '0b'), x + d * 0.35, sea + d, 9 + d * 0.1, 2);
    }
  }
  for (let i = 0; i < 46; i++) {
    const near = noise(i);
    const x = (noise(i + 50) * w + t * (2 + near * 5)) % w;
    px.rect(near > 0.5 ? '#5aa9c6' : '#3a8bb0', x, sea + 2 + near * span * 0.065, 6 + near * 12, 1);
  }
}

/** Moonlight broken up on the water under the moon. */
function moonRoad(px: Pixels, w: number, sea: number, t: number) {
  for (let i = 0; i < 9; i++) {
    const half = (15 - i) * (0.6 + 0.4 * Math.sin(t * 2 + i * 1.7));
    px.rect('#d7ebf2' + (i < 4 ? '9a' : '55'), w * 0.86 - half + Math.sin(t + i) * 2, sea + 2 + i * 3, half * 2, 1);
  }
}

/** Small fry, for scale. */
function school(px: Pixels, w: number, h: number, sea: number, t: number) {
  const head = w * 0.62 - ((t * 9) % (w * 0.9));
  for (let i = 0; i < 9; i++) {
    const x = head + (i % 3) * 13 + i * 4;
    const y = sea + h * 0.2 + ((i * 7) % 20) + Math.sin(t * 2 + i) * 2;
    const flick = Math.sin(t * 9 + i) > 0 ? 1 : 0;
    px.rect('#0f3655', x, y, 6, 2);
    px.rect('#7cc0d8', x + 1, y, 4, 1);
    px.rect('#0f3655', x + 6, y - flick, 2, 3);
  }
}

/** The boat, with the angler aboard. Returns the tip of the rod. */
export function skiff(px: Pixels, x: number, sea: number, s: number, t: number): { x: number; y: number } {
  const y = sea + Math.sin(t * 1.3) * 1.4;
  for (let row = -7; row < 5; row++) {
    const half = (25 - Math.max(0, row + 3) * 1.8) * s;
    px.rect(row === -7 ? RED : INK, x - half, y + row * s, half * 2, s + 1);
  }
  // Angler, hunched and hatted.
  px.rect(INK, x - 1 * s, y - 20 * s, 10 * s, 14 * s);
  px.rect(INK, x + 0.5 * s, y - 27 * s, 7 * s, 7 * s);
  px.rect(INK, x - 3 * s, y - 27 * s, 14 * s, 2 * s);
  px.rect(INK, x, y - 31 * s, 8 * s, 4 * s);
  px.rect(RED, x, y - 29 * s, 8 * s, 1.5 * s);
  px.line(INK, x + 19 * s, y - 7 * s, x + 19 * s, y - 24 * s, 1);
  const glow = 0.75 + 0.25 * Math.sin(t * 6) * Math.sin(t * 2.3);
  for (const [size, alpha] of [[9, 30], [6, 55]] as const) {
    px.rect('#ffc069' + Math.round(alpha * glow).toString(16).padStart(2, '0'), x + (19 - size) * s, y - (22 + size * 0.6) * s, size * 2 * s, size * 1.2 * s);
  }
  px.rect('#ffe4a0', x + 17.5 * s, y - 24 * s, 4 * s, 5 * s);
  const tip = { x: x - 36 * s, y: y - 37 * s + Math.sin(t * 2.3) };
  px.line(INK, x + 2 * s, y - 15 * s, x - 14 * s, y - 30 * s, 2);
  px.line(INK, x - 14 * s, y - 30 * s, tip.x, tip.y, 1);
  return tip;
}

function bubbles(px: Pixels, w: number, h: number, sea: number, t: number) {
  const depth = h - sea;
  for (let i = 0; i < 26; i++) {
    const y = h - ((noise(i) * depth + t * (7 + noise(i + 9) * 12)) % depth);
    if (y < sea + 8) continue;
    const x = noise(i + 31) * w + Math.sin(t * 1.4 + i) * 3;
    const s = 1 + Math.floor(noise(i + 77) * 3);
    px.rect('#9fd6ea66', x, y, s, s);
  }
}

/**
 * @param dive 0 at the title, 1 under water behind the menus.
 * @param rise 0..1 progress of the wordmark surfacing.
 * @param look Where the fish looks, in canvas pixels. Its eye follows the hook when this is null.
 */
export function drawTitleScene(
  ctx: CanvasRenderingContext2D, w: number, h: number, t: number, dive: number, rise: number,
  look: { x: number; y: number } | null = null,
) {
  const px = pixelTools(ctx);
  const sink = Math.round(h * DIVE * dive);
  const sea = Math.round(h * HORIZON) - sink;
  sky(px, w, sea, t, -sink);
  water(px, w, h, sea, h * (1 - HORIZON + DIVE), t);
  moonRoad(px, w, sea, t);
  school(px, w, h, sea, t);
  const scale = Math.max(0.75, h / 270);
  const tip = skiff(px, w * 0.87, sea, scale, t);

  // Behind the menus the fish sinks slower than the view and backs away from the text.
  const r = Math.round(Math.min(h * 0.345, w * 0.24));
  const fishX = w * (0.62 + 0.25 * dive);
  const fishY = h * 0.775 - sink * 0.2;
  const hook = { x: fishX - r * 0.02, y: fishY + r * 0.2 + Math.sin(t * 1.1) * 2 };
  drawTitleAngler(ctx, fishX, fishY, r, { t, look: look ?? hook });
  bubbles(px, w, h, sea, t);

  // The angler's line, threaded down between the teeth.
  const entry = hook.x + (tip.x - hook.x) * 0.4;
  px.line(INK, tip.x, tip.y, entry, sea);
  px.line('#dcecf2', entry, sea, hook.x, hook.y);
  px.line('#dcecf2', hook.x, hook.y, hook.x, hook.y + 5);
  px.line('#dcecf2', hook.x, hook.y + 6, hook.x - 4, hook.y + 6);
  px.line('#dcecf2', hook.x - 5, hook.y + 5, hook.x - 5, hook.y + 3);
  px.rect(RED, hook.x - 1, hook.y - 2, 3, 4);

  const size = Math.round(Math.min((w * 0.62) / WORD_WIDTH, h * 0.33));
  wordmark(px, Math.round(w * 0.05), size, sea, t, rise);
  // Broken white water where everything meets the sea.
  for (let x = 0; x < w; x += 7) {
    if (noise(Math.floor(x / 7)) > 0.42) px.rect('#dff3fa', x + Math.sin(t * 1.6 + x) * 2, sea + (x % 3 ? 0 : 1), 5, 1);
  }
}
