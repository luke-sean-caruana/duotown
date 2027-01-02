// Water and weather life painted by renderPond. Canvas only, no text or panels.
import type { pixelTools } from './palette';
import type { WaterTheme } from './waterThemes';

type Pixels = ReturnType<typeof pixelTools>;
const wrap = (n: number, span: number) => ((n % span) + span) % span;
const hex = (alpha: number) => Math.round(Math.max(0, Math.min(255, alpha))).toString(16).padStart(2, '0');

/** Dotted pixel ellipse. `turn` rotates the dots around it, in radians. */
export function dotRing(
  px: Pixels, color: string, x: number, y: number, rx: number, ry: number, count: number, turn = 0, size = 2,
) {
  for (let i = 0; i < count; i++) {
    const a = turn + i * Math.PI * 2 / count;
    px.rect(color, x + Math.cos(a) * rx - size / 2, y + Math.sin(a) * ry - size / 2, size, size);
  }
}

function glints(px: Pixels, theme: WaterTheme, w: number, h: number, surface: number, t: number) {
  for (let i = 0; i < 40; i++) {
    const glow = Math.sin(t * (2.1 + (i % 4) * 0.4) + i * 2.6);
    if (glow < 0.35) continue;
    const x = wrap(i * w * 0.618 + 9, w);
    const y = surface + 1 + ((i * 17 % 40) / 40) ** 2 * (h - surface) * 0.8;
    if (glow > 0.85) px.shine(theme.light, x, y, 2);
    else px.rect(theme.light + 'b0', x - 1, y, 3, 1);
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

function reflections(px: Pixels, theme: WaterTheme, w: number, h: number, surface: number, t: number) {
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

/** Sits under every fish and line. Callers freeze `t` for reduced motion. */
export function drawAmbience(px: Pixels, theme: WaterTheme, w: number, h: number, surface: number, t: number) {
  switch (theme.horizon) {
    case 'harbor':
    case 'reef':
    case 'open_sea':
      glints(px, theme, w, h, surface, t);
      break;
    case 'drowned_wharf':
      reflections(px, theme, w, h, surface, t);
      mist(px, w, surface, t);
      break;
    case 'abyss':
      plankton(px, w, h, surface, t);
      break;
  }
}
