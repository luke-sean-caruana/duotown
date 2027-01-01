// The level select: a parchment sea chart that gets inked in as the voyage goes on.
import { pixelTools } from '../../art/palette';
import type { ChartNode } from '../types/state';
import type { ChartSpot } from './chartLayout';

type Pixels = ReturnType<typeof pixelTools>;

const INK = '#2b2740';
const PENCIL = '#a58a5c';
const PAPER = ['#f2e0b2', '#ead4a0', '#dcc088', '#c09c62', '#8a6638'];
const SEA = ['#d3dcbd', '#b4d0c2', '#97c0c2', '#86b2bd'];
const LAND = ['#e0c585', '#c3b56b', '#92a25a', '#6c8350'];
const RED = '#b8302f';
const WOOD = ['#101c2b', '#16273a', '#1d3249', '#0b141f'];
/** Space around the paper, in canvas pixels. */
const EDGE = 4;

const noise = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
/** Slow wobble around zero, for anything drawn by hand. */
const wobble = (n: number, seed: number) =>
  Math.sin(n * 0.21 + seed) * 0.5 + Math.sin(n * 0.083 + seed * 2.3) * 0.35 + Math.sin(n * 0.57 + seed * 4.1) * 0.15;

const isShore = (node: ChartNode) =>
  node.kind === 'harbor_outpost' || node.kind === 'drydock' || node.kind === 'event_shrine';
const isCharted = (node: ChartNode) => node.state !== 'locked';

const DIGITS = ['757', '262', '71747', '71717', '55711', '74717', '74757', '71111', '75757', '75717'];
function sounding(px: Pixels, color: string, x: number, y: number, value: number) {
  for (const digit of String(value)) {
    const rows = DIGITS[+digit].length === 3 ? [...DIGITS[+digit]].flatMap((r, i) => (i === 1 ? [r, r, r] : [r])) : [...DIGITS[+digit]];
    rows.forEach((bits, row) => {
      for (let col = 0; col < 3; col++) if (+bits & (4 >> col)) px.rect(color, x + col, y + row);
    });
    x += 4;
  }
}

function compass(px: Pixels, x: number, y: number, r: number) {
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    px.rect(INK, x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72);
  }
  const point = (angle: number, length: number, width: number, light: string, dark: string) => {
    for (let i = 0; i <= length; i++) {
      const half = width * (1 - i / length);
      for (let side = -half; side <= half; side += 0.5) {
        px.rect(side < 0 ? light : dark, x + Math.cos(angle) * i - Math.sin(angle) * side, y + Math.sin(angle) * i + Math.cos(angle) * side);
      }
    }
  };
  for (let i = 0; i < 4; i++) point((i + 0.5) * Math.PI / 2, r * 0.58, r * 0.16, PAPER[2], PAPER[4]);
  for (let i = 0; i < 4; i++) point((i - 1) * Math.PI / 2, r, r * 0.2, i === 0 ? RED : PAPER[0], i === 0 ? '#7c2030' : INK);
  px.rect(PAPER[0], x, y);
}

/** Three humps, a neck and a grin: the old mapmaker's way of saying "do not". */
function serpent(px: Pixels, x: number, y: number, unit: number) {
  const body = (cx: number, cy: number, r: number) => {
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI + (i / 40) * Math.PI;
      px.rect(INK, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.1);
      if (r > 3) for (let d = 1; d < 3; d++) px.rect(d === 1 ? '#5b8a7c' : '#86b19a', cx + Math.cos(a) * (r - d), cy + Math.sin(a) * (r - d) * 1.1);
      if (r > 5) px.rect(INK, cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3) * 1.1);
    }
  };
  body(x, y, 7 * unit);
  body(x + 15 * unit, y, 5.5 * unit);
  body(x + 27 * unit, y, 4 * unit);
  const hx = x - 13 * unit;
  px.rect(INK, hx + 2, y - 13 * unit, 5 * unit, 13 * unit);
  px.rect('#5b8a7c', hx + 3, y - 12 * unit, 5 * unit - 2, 12 * unit);
  px.rect('#86b19a', hx + 3, y - 12 * unit, 2, 12 * unit);
  px.rect(INK, hx - 5 * unit, y - 15 * unit, 10 * unit, 6 * unit);
  px.rect('#5b8a7c', hx - 5 * unit + 1, y - 15 * unit + 1, 10 * unit - 2, 6 * unit - 2);
  px.rect(PAPER[0], hx - 2 * unit, y - 14 * unit + 1, 2, 2);
  px.rect(INK, hx - 2 * unit, y - 14 * unit + 1);
  px.rect(PAPER[0], hx - 5 * unit + 1, y - 11 * unit, 4 * unit, 1);
  px.line(INK, x + 31 * unit, y, x + 35 * unit, y - 5 * unit);
  for (let i = 0; i < 7; i++) px.rect(INK, x - 20 * unit + i * 9 * unit, y + 2 + (i % 2) * 2, 5 * unit, 1);
}

/** The home harbor, hugging the left edge of every chart. */
function mainland(px: Pixels, left: number, top: number, bottom: number, width: number, seed: number, mid: number) {
  for (let y = top; y < bottom; y++) {
    const reach = width * (0.72 + 0.5 * wobble(y, seed));
    for (const [color, grow] of [[INK, 1], [LAND[0], 0], [LAND[1], -3], [LAND[2], -6]] as const) {
      const w = Math.round(reach + grow);
      if (w > 0) px.rect(color, left, y, w, 1);
    }
    if (y % 3 === 0) px.rect(INK + '66', left + reach + 3, y, 2 + noise(y) * 3, 1);
  }
  for (let i = 0; i < 5; i++) {
    const hx = left + 1 + (i % 2) * 6;
    const hy = mid - 20 + i * 9;
    px.rect(INK, hx, hy, 7, 6);
    px.rect(i % 2 ? '#e9d5a3' : '#d8b78a', hx + 1, hy + 1, 5, 4);
    px.rect(RED, hx, hy - 1, 7, 2);
    px.rect(INK, hx + 2, hy + 3, 2, 2);
  }
  px.rect(INK, left + width * 0.7, mid + 2, 10, 2);
  for (let i = 0; i < 3; i++) px.rect(INK, left + width * 0.7 + 2 + i * 3, mid + 4, 1, 2);
}

function boat(px: Pixels, x: number, y: number) {
  px.rect(INK, x - 5, y, 11, 1);
  px.rect('#7c4a2c', x - 4, y + 1, 9, 1);
  px.rect(INK, x - 3, y + 2, 7, 1);
  px.rect(INK, x, y - 9, 1, 9);
  for (let i = 0; i < 7; i++) {
    px.rect('#fffaf0', x + 1, y - 8 + i, 1 + i * 0.7, 1);
    px.rect(RED, x - 1 - i * 0.5, y - 8 + i, i * 0.5 + 1, 1);
  }
}

/** A hand-drawn course between two stops, leaving room for the pictures at each end. */
function course(px: Pixels, from: { x: number; y: number }, to: { x: number; y: number }, gap: [number, number], style: 'sailed' | 'open' | 'guess', swing = 0) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const bow = Math.min(16, length * 0.2) * swing;
  for (let i = gap[0]; i <= length - gap[1]; i++) {
    const on = style === 'guess' ? i % 5 === 0 : i % 7 < 4;
    if (!on) continue;
    const k = i / length;
    const lift = Math.sin(k * Math.PI) * bow + Math.sin(k * Math.PI * 2) * bow * 0.35;
    const x = from.x + dx * k - (dy / length) * lift;
    const y = from.y + dy * k + (dx / length) * lift;
    px.rect(style === 'sailed' ? RED : style === 'open' ? INK : PENCIL, x, y, style === 'guess' ? 1 : 2, style === 'guess' ? 1 : 2);
  }
}

/** Paints the finished, flat chart. Costs a few milliseconds, so callers keep the result. */
export function drawChartMap(ctx: CanvasRenderingContext2D, w: number, h: number, nodes: readonly ChartNode[], layout: ReadonlyMap<string, ChartSpot>, tide: number) {
  const px = pixelTools(ctx);
  const spots = nodes.map((node) => {
    const at = layout.get(node.id) ?? { x: 0.5, y: 0.5 };
    return { node, x: Math.round(at.x * w), y: Math.round(at.y * h) };
  });
  const byId = new Map(spots.map((s) => [s.node.id, s]));
  const bottom = h - EDGE;
  const right = w - EDGE;
  const inner = { left: EDGE + 11, top: EDGE + 6, right: right - 11, bottom: bottom - 6 };
  // Ink reaches half a column past the furthest stop we can see.
  const frontier = Math.max(...spots.filter((s) => isCharted(s.node)).map((s) => s.x), 0) + w * 0.085;
  const r = Math.max(9, Math.round(h * 0.075));

  ctx.clearRect(0, 0, w, h);
  for (let y = EDGE; y < bottom; y++) {
    for (let x = EDGE; x < right; x++) {
      const torn = Math.min(y - EDGE - (wobble(x, tide) + 0.8) * 1.3, bottom - 1 - y - (wobble(x, tide + 9) + 0.8) * 1.3);
      if (torn < 0) continue;
      const stain = wobble(x * 0.5, y * 0.05 + tide) + wobble(y * 0.7, x * 0.03);
      let color = torn < 1 ? PAPER[4] : torn < 2 ? PAPER[3] : torn < 4 ? PAPER[2] : stain > 0.95 ? PAPER[2] : stain > 0.35 ? PAPER[1] : PAPER[0];
      const inside = x > inner.left && x < inner.right && y > inner.top && y < inner.bottom;
      if (inside && x < frontier + wobble(y, tide + 4) * 9) {
        // Water gets a deeper wash the further it is from a stop.
        const near = Math.min(...spots.map((s) => Math.hypot(x - s.x, (y - s.y) * 1.5)));
        const depth = near + wobble(x, y * 0.1) * 4;
        color = frontier + wobble(y, tide + 4) * 9 - x < 3 ? SEA[0] : SEA[depth < r * 1.5 ? 0 : depth < r * 2.4 ? 1 : depth < r * 3.6 ? 2 : 3];
        if ((x * 7 + y * 31) % 211 < 3 && y % 7 === 0) color = SEA[1];
      }
      px.rect(color, x, y);
    }
  }

  // Ruled border with a degree scale.
  for (const inset of [0, 3]) {
    px.rect(INK, inner.left - inset, inner.top - inset, inner.right - inner.left + inset * 2, 1);
    px.rect(INK, inner.left - inset, inner.bottom + inset, inner.right - inner.left + inset * 2 + 1, 1);
    px.rect(INK, inner.left - inset, inner.top - inset, 1, inner.bottom - inner.top + inset * 2);
    px.rect(INK, inner.right + inset, inner.top - inset, 1, inner.bottom - inner.top + inset * 2);
  }
  for (let x = inner.left; x < inner.right; x += 16) {
    px.rect(INK, x, inner.top - 2, Math.min(8, inner.right - x), 2);
    px.rect(INK, x, inner.bottom + 1, Math.min(8, inner.right - x), 2);
  }
  for (let y = inner.top; y < inner.bottom; y += 16) {
    px.rect(INK, inner.left - 2, y, 2, Math.min(8, inner.bottom - y));
    px.rect(INK, inner.right + 1, y, 2, Math.min(8, inner.bottom - y));
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(inner.left + 1, inner.top + 1, inner.right - inner.left - 1, inner.bottom - inner.top - 1);
  ctx.clip();

  // Bearing lines fan out from the compass.
  // The boss has the far end to itself; the compass takes a free corner, and the serpent the other if there is room.
  const boss = spots.find((s) => s.node.kind === 'tide_boss');
  const high = !boss || boss.y > h * 0.46;
  const rose = { x: Math.round(w * 0.905), y: Math.round(h * (high ? 0.19 : 0.79)) };
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    for (let d = h * 0.15; d < w; d += 3) px.rect(INK + '24', rose.x + Math.cos(a) * d, rose.y + Math.sin(a) * d);
  }

  const town = Math.round(h * (0.34 + 0.32 * noise(tide * 5 + 1)));
  mainland(px, inner.left + 1, inner.top + 1, inner.bottom, w * 0.05, tide * 1.7, town);
  const home = { x: inner.left + w * 0.05 + 8, y: town + 2 };

  // Nameless skerries fill the gaps.
  const placed = [{ ...home }];
  for (let i = 0; i < 60 && placed.length < 9; i++) {
    const x = Math.round(w * (0.12 + 0.72 * noise(i * 1.7 + tide * 3)));
    const y = Math.round(h * (0.1 + 0.8 * noise(i * 2.9 + tide * 11)));
    const room = Math.min(...spots.map((s) => Math.hypot((x - s.x) / 1.7, y - s.y - r * 0.9)));
    if (room < r * 1.65 || placed.some((p) => Math.hypot(x - p.x, y - p.y) < r * 3)) continue;
    placed.push({ x, y });
    const size = 2 + noise(i) * 2.5;
    for (let row = -size; row <= size; row++) {
      const half = Math.sqrt(size * size - row * row) * (1.3 + 0.5 * noise(i + row));
      if (x < frontier - 6) {
        px.rect(INK, x - half - 1, y + row, half * 2 + 3);
        if (Math.abs(row) < size - 1) px.rect(row < 0 ? LAND[2] : LAND[1], x - half, y + row, half * 2 + 1);
      } else {
        px.rect(PENCIL, x - half, y + row);
        px.rect(PENCIL, x + half, y + row);
      }
    }
  }

  for (const { node, x, y } of spots) {
    const charted = isCharted(node);
    const seed = node.col * 5 + node.row * 3 + tide;
    if (node.kind === 'tide_boss') {
      // A whirlpool, drawn even on blank paper: everyone knows what waits there.
      for (let i = 0; i < 460; i++) {
        const turn = i / 460;
        const d = r * (0.5 + turn * 1.75);
        const a = turn * Math.PI * 9;
        if (i % 9 < 6) px.rect(charted ? INK : '#7c2030', x + Math.cos(a) * d * 1.35, y + Math.sin(a) * d * 0.8);
      }
      continue;
    }
    if (isShore(node) && charted) {
      for (let row = -r * 1.3; row <= r * 1.3; row++) {
        for (let col = -r * 2; col <= r * 2; col++) {
          const a = Math.atan2(row * 1.5, col);
          const rim = r * (1.35 + 0.28 * Math.sin(a * 3 + seed) + 0.14 * Math.sin(a * 7 + seed * 2));
          const d = Math.hypot(col, row * 1.5);
          if (d < rim) px.rect(d > rim - 1.3 ? INK : d > rim - 3.5 ? LAND[0] : d > rim - 7 ? LAND[1] : LAND[2], x + col, y + row);
        }
      }
      continue;
    }
    // Fishing grounds are shoals: broken contour rings.
    for (let ring = 0; ring < (charted ? 3 : 1); ring++) {
      const steps = 70 + ring * 20;
      for (let i = 0; i < steps; i++) {
        if (i % 6 > (charted ? 3 : 2)) continue;
        const a = (i / steps) * Math.PI * 2;
        const d = r * (1.15 + ring * 0.33) + Math.sin(a * 3 + seed) * 1.6;
        px.rect(charted ? INK + (ring ? '70' : 'c0') : PENCIL, x + Math.cos(a) * d * 1.25, y + Math.sin(a) * d * 0.85);
      }
    }
  }

  const reached = (node: ChartNode) => node.state === 'cleared';
  const gapAt = Math.round(r * 1.55);
  for (const s of spots) {
    if (s.node.col === 0) course(px, home, s, [3, gapAt], reached(s.node) ? 'sailed' : s.node.state === 'reachable' ? 'open' : 'guess', 0.4);
    for (const id of s.node.nextIds) {
      const to = byId.get(id);
      if (!to) continue;
      const style = reached(s.node) && reached(to.node) ? 'sailed' : reached(s.node) && to.node.state === 'reachable' ? 'open' : 'guess';
      course(px, s, to, [gapAt, gapAt], style, Math.sin(s.x * 1.3 + to.y * 2.1) > 0 ? 1 : -1);
    }
  }

  // Depth soundings, only where we have been.
  for (let i = 0; i < 26; i++) {
    const x = Math.round(w * (0.1 + 0.84 * noise(i + tide * 31)));
    const y = Math.round(h * (0.08 + 0.84 * noise(i * 3 + tide * 17)));
    const clear = spots.every((s) => Math.abs(x - s.x) > w * 0.075 || y < s.y - r * 1.8 || y > s.y + r * 3.4);
    if (clear && x < frontier - 8) sounding(px, INK + '78', x, y, 3 + Math.floor(noise(i * 7) * 60));
  }

  compass(px, rose.x, rose.y, Math.round(h * 0.12));
  if (high) serpent(px, Math.round(w * 0.875), Math.round(h * 0.9), Math.max(0.6, h / 200));

  const last = spots.filter((s) => reached(s.node)).sort((a, b) => b.x - a.x)[0];
  if (last) boat(px, last.x - r * 2, last.y + 2);
  else boat(px, home.x + 2, home.y + 2);
  ctx.restore();
}

function roll(px: Pixels, x: number, h: number, r: number) {
  const top = EDGE - 1;
  const length = h - EDGE * 2 + 2;
  px.rect('#00000055', x - r + 2, top + 2, r * 2 + 2, length);
  for (let col = -r; col <= r; col++) {
    const k = (col + r) / (r * 2);
    const shade = k < 0.1 || k > 0.92 ? PAPER[4] : k < 0.22 || k > 0.74 ? PAPER[3] : k > 0.5 ? PAPER[2] : k > 0.34 ? PAPER[0] : PAPER[1];
    px.rect(shade, x + col, top, 1, length);
  }
  // Layers of paper show at the ends, around a turned wooden rod.
  for (const y of [top, top + length - 1]) {
    px.rect(PAPER[4], x - r, y, r * 2 + 1);
    if (r > 6) px.rect(PAPER[0], x - r + 3, y, r * 2 - 5);
  }
  for (const y of [0, h - EDGE]) {
    px.rect(INK, x - 3, y, 7, EDGE);
    px.rect('#f0b824', x - 2, y + 1, 5, EDGE - 2);
    px.rect('#9c7008', x + 1, y + 1, 2, EDGE - 2);
  }
}

/**
 * The chart table: planks, then as much of `map` as has been unrolled from the middle.
 * `loose` runs from 0 to 1 as the ribbon around the closed roll comes off.
 * Returns the share of the width left clear between the two rolls.
 */
export function drawChartTable(ctx: CanvasRenderingContext2D, w: number, h: number, map: HTMLCanvasElement, open: number, loose = 1): number {
  const px = pixelTools(ctx);
  const plank = Math.max(10, Math.round(h / 7));
  for (let y = 0, i = 0; y < h; y += plank, i++) {
    px.rect(WOOD[1 + (i % 2)], 0, y, w, plank);
    px.rect(WOOD[3], 0, y, w, 1);
    px.rect(WOOD[3], (noise(i + 2) * 0.8 + 0.1) * w, y, 1, plank);
    for (let g = 0; g < 9; g++) px.rect(WOOD[0], noise(i * 9 + g) * w, y + 2 + noise(g * 5 + i) * (plank - 3), 8 + noise(g) * 40, 1);
  }
  const r = Math.round(5 + (1 - open) * Math.min(15, h * 0.1));
  const half = Math.round((w / 2 - 7) * open);
  const mid = Math.round(w / 2);
  if (half > 0) {
    px.rect('#00000066', mid - half, EDGE + 3, half * 2, h - EDGE * 2);
    ctx.drawImage(map, mid - half, 0, half * 2, h, mid - half, 0, half * 2, h);
    // The curl throws a shadow on the paper beside it.
    for (let i = 0; i < 6; i++) {
      px.rect('#3a230e' + (60 - i * 9).toString(16).padStart(2, '0'), mid - half + r + i, EDGE + 1, 1, h - EDGE * 2 - 2);
      px.rect('#3a230e' + (60 - i * 9).toString(16).padStart(2, '0'), mid + half - r - i, EDGE + 1, 1, h - EDGE * 2 - 2);
    }
  }
  if (open <= 0.001) {
    roll(px, mid, h, r);
    // The ribbon is pulled off to the right.
    const from = Math.round(mid - r + loose * (r * 2 + 1));
    const tail = Math.round(loose * 46);
    const drop = Math.round(loose * loose * h * 0.5);
    if (loose < 1) {
      for (const [color, dy, tall] of [['#7c2030', 1, 6], [RED, -3, 5], ['#e8615a', -3, 1]] as const) {
        px.rect(color, from, h / 2 + dy, mid + r + 1 - from, tall);
        for (let i = 0; i < tail; i += 2) {
          px.rect(color, mid + r + 1 + i, h / 2 + dy + Math.sin(i * 0.22 + loose * 9) * 4 + (drop * i) / 46, 2, tall);
        }
      }
      const knot = mid + 3 + Math.round(loose * 30);
      for (const side of [-1, 1]) for (let i = 1; i < 7; i++) px.rect(i > 4 ? '#7c2030' : RED, knot + side * i, h / 2 - 1 - i / 2, 1, 1 + i);
      px.rect('#e8615a', knot, h / 2 - 2, 2, 4);
    }
    return 0;
  }
  roll(px, mid - half, h, r);
  roll(px, mid + half, h, r);
  return Math.max(0, (half - r) * 2) / w;
}
