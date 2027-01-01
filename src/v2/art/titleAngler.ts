// The anglerfish under the title. Skin is shaded once per size; jaw, eye, fins and lights move live.
import { pixelTools } from '../../art/palette';

type Pixels = ReturnType<typeof pixelTools>;
/** Fish units: the head is about 1 deep, the snout sits at x = 0 and the tail runs off to the right. */
type Shade = (x: number, y: number) => string | null;

const SKIN = ['#040b18', '#081629', '#0e2440', '#16385b', '#215379', '#357a9b', '#5fb0bb', '#a5dfd2'];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LURE = { x: -0.3, y: -0.52 };
const EYE = { x: 0.66, y: -0.36, r: 0.135 };

const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const hex = (alpha: number) => Math.round(clamp(alpha) * 255).toString(16).padStart(2, '0');
const hash = (x: number, y = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
function smoothNoise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const ease = (n: number) => n * n * (3 - 2 * n);
  const fx = ease(x - ix);
  const fy = ease(y - iy);
  const top = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx;
  const low = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
  return top * (1 - fy) + low * fy;
}
/** Smooth curve through points sorted by x. */
function curve(points: readonly (readonly [number, number])[], x: number) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (x > x1) continue;
    const [x0, y0] = points[i - 1];
    const u = (x - x0) / (x1 - x0);
    return y0 + (y1 - y0) * u * u * (3 - 2 * u);
  }
  return points[points.length - 1][1];
}

const BACK = [[0, -0.1], [0.12, -0.24], [0.45, -0.6], [0.95, -0.84], [1.5, -0.8], [2.2, -0.5], [3, -0.2]] as const;
const BELLY = [[0.8, 0.4], [1.05, 0.82], [1.6, 0.9], [2.3, 0.6], [3, 0.22]] as const;
const LIP = [[0, 0], [0.3, -0.06], [0.7, 0.06], [1.08, 0.3]] as const;
const JAW_LIP = [[-0.16, 0.3], [0.05, 0.42], [0.5, 0.52], [1.08, 0.34]] as const;
const JAW_LOW = [[-0.16, 0.38], [0, 0.62], [0.45, 0.84], [1.15, 0.86]] as const;
const back = (x: number) => curve(BACK, x);
const lip = (x: number) => curve(LIP, x);

const WARTS = Array.from({ length: 46 }, (_, i) => {
  const x = 0.15 + hash(i, 1) * 2.1;
  const top = back(x) + 0.08;
  const low = x < 1.05 ? lip(x) - 0.1 : 0.7;
  return { x, y: top + hash(i, 2) * (low - top), r: 0.014 + hash(i, 3) * 0.03 };
}).filter((w) => Math.hypot(w.x - EYE.x, w.y - EYE.y) > 0.24);

/** Skin tone at a point: moonlight from above, lure light from the front, folds and warts on top. */
function skinLight(x: number, y: number, top: number, bottom: number) {
  const v = ((y - top) / Math.max(0.01, bottom - top)) * 2 - 1;
  const toLure = Math.hypot(x - LURE.x, y - LURE.y);
  let light = 0.13 + 0.2 * Math.max(0, -v) ** 2 + 0.85 / (1 + (toLure * 1.55) ** 3) - 0.1 * Math.max(0, v);
  light += (smoothNoise(x * 7, y * 7) - 0.5) * 0.16 + (smoothNoise(x * 19, y * 15) - 0.5) * 0.1;
  for (const w of WARTS) {
    const dx = x - w.x;
    const dy = y - w.y;
    if (Math.abs(dx) > w.r || Math.abs(dy) > w.r || dx * dx + dy * dy > w.r * w.r) continue;
    light += dx + dy < 0 ? 0.17 : -0.13;
  }
  return light;
}

function bodyShade(x: number, y: number): number | null {
  const top = back(x);
  const bottom = x < 1.08 ? lip(x) : curve(BELLY, x);
  if (x < 0 || y < top || y > bottom) return null;
  let light = skinLight(x, y, top, Math.max(bottom, 0.3));
  // A thick lip, then folds running back from it.
  if (x < 1.12) {
    const d = lip(x) - y;
    if (d < 0.035) light += 0.16;
    else if (d < 0.055) light -= 0.2;
    else if (d < 0.2 && ((d * 100) | 0) % 6 === 0) light -= 0.07;
  }
  // Gill slits.
  for (let i = 0; i < 4; i++) {
    const gx = 1.3 + i * 0.1 + 0.16 * Math.cos((y - 0.12) * 2.6);
    if (Math.abs(y - 0.12) < 0.34 - i * 0.03) {
      if (Math.abs(x - gx) < 0.016) light = 0.01;
      else if (x < gx && gx - x < 0.05) light += 0.09;
    }
  }
  // Brow and socket.
  const ex = Math.hypot(x - EYE.x, (y - EYE.y) * 1.05);
  if (ex < EYE.r * 1.3) light = 0.03;
  else if (ex < EYE.r * 1.75) light += y < EYE.y ? 0.14 : -0.08;
  // An old wound across the eye.
  const scar = Math.abs(x - 0.79 + (y + 0.36) * 0.42);
  if (y > -0.68 && y < -0.04 && scar < 0.014) light += 0.3;
  // Moonlit edge.
  if (y - top < 0.022) light += 0.24;
  return light;
}

function jawShade(x: number, y: number): number | null {
  const top = curve(JAW_LIP, x);
  const bottom = curve(JAW_LOW, x);
  if (x < -0.16 || x > 1.15 || y < top || y > bottom) return null;
  let light = skinLight(x, y, top - 0.2, bottom) - 0.02;
  const d = y - top;
  // The hinge sinks into shadow under the cheek.
  if (x > 0.85) light -= (x - 0.85) * 0.7;
  else if (d < 0.035) light += 0.2;
  else if (d < 0.055) light -= 0.16;
  else if (d < 0.24 && ((d * 100) | 0) % 7 === 0) light -= 0.07;
  return light;
}

interface Tooth { x: number; len: number; w: number; lean: number }
const tooth = (x: number, len: number, w = 0.032, lean = 0): Tooth => ({ x, len, w, lean });
const UPPER = [
  tooth(0.05, 0.2), tooth(0.13, 0.36, 0.036, 0.05), tooth(0.24, 0.17), tooth(0.33, 0.42, 0.04, 0.08),
  tooth(0.45, 0.2), tooth(0.55, 0.31, 0.034, 0.06), tooth(0.66, 0.15), tooth(0.75, 0.21), tooth(0.85, 0.1),
];
const LOWER = [
  tooth(-0.1, 0.3, 0.034, 0.05), tooth(0, 0.18), tooth(0.09, 0.44, 0.04, 0.09), tooth(0.21, 0.2),
  tooth(0.3, 0.34, 0.036, 0.07), tooth(0.42, 0.16), tooth(0.52, 0.28), tooth(0.64, 0.13), tooth(0.74, 0.17),
];

function toothShade(x: number, y: number, set: Tooth[], root: (x: number) => number, dir: 1 | -1): string | null {
  for (const t of set) {
    const u = ((y - root(t.x)) * dir) / t.len;
    if (u < -0.06 || u > 1) continue;
    const half = t.w * (1 - Math.max(0, u)) ** 0.8;
    const off = x - t.x - t.lean * u * u;
    if (Math.abs(off) > half) continue;
    if (u < 0.1) return '#6d4a5e';
    return off < -half * 0.1 ? '#f1f0d6' : u > 0.6 ? '#c4d6cb' : '#8ba7b2';
  }
  return null;
}

function toSkin(light: number | null, px: number, py: number): string | null {
  if (light === null) return null;
  const level = clamp(light) * (SKIN.length - 1);
  const lift = level % 1 > (BAYER[(px & 3) + (py & 3) * 4] + 0.5) / 16 ? 1 : 0;
  return SKIN[Math.min(SKIN.length - 1, Math.floor(level) + lift)];
}

interface Sprite { canvas: HTMLCanvasElement; x: number; y: number }
function bake(r: number, box: [number, number, number, number], shade: (x: number, y: number, px: number, py: number) => string | null): Sprite {
  const [x0, y0, x1, y1] = box;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((x1 - x0) * r);
  canvas.height = Math.ceil((y1 - y0) * r);
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let py = 0; py < canvas.height; py++) {
    for (let px = 0; px < canvas.width; px++) {
      const color = shade(x0 + (px + 0.5) / r, y0 + (py + 0.5) / r, px, py);
      if (!color) continue;
      const at = (py * canvas.width + px) * 4;
      image.data[at] = parseInt(color.slice(1, 3), 16);
      image.data[at + 1] = parseInt(color.slice(3, 5), 16);
      image.data[at + 2] = parseInt(color.slice(5, 7), 16);
      image.data[at + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return { canvas, x: x0 * r, y: y0 * r };
}

let baked: { r: number; body: Sprite; jaw: Sprite; throat: Sprite } | null = null;
function sprites(r: number) {
  if (baked?.r === r) return baked;
  const gum: Shade = (x, y) => {
    if (x < 0.03 || x > 1.1 || y < lip(x) - 0.03 || y > curve(JAW_LIP, x) + 0.12) return null;
    const glow = 1 - x * 1.15 + (smoothNoise(x * 9, y * 9) - 0.5) * 0.3;
    return glow > 0.68 ? '#6e2443' : glow > 0.38 ? '#471a38' : glow > 0.1 ? '#26102a' : '#0d0a1a';
  };
  baked = {
    r,
    body: bake(r, [0, -0.9, 3, 0.95], (x, y, px, py) =>
      toSkin(bodyShade(x, y), px, py) ?? toothShade(x, y, UPPER, lip, 1)),
    jaw: bake(r, [-0.2, -0.16, 1.2, 0.9], (x, y, px, py) =>
      toSkin(jawShade(x, y), px, py) ?? toothShade(x, y, LOWER, (at) => curve(JAW_LIP, at), -1)),
    throat: bake(r, [0, -0.1, 1.12, 0.7], gum),
  };
  return baked;
}

/** Spines joined by torn skin. */
function fin(
  px: Pixels, r: number, spines: { x: number; y: number; tx: number; ty: number }[], skin: string, bone: string,
) {
  for (let i = 1; i < spines.length; i++) {
    const a = spines[i - 1];
    const b = spines[i];
    const steps = Math.ceil(Math.max(2, Math.hypot(b.tx - a.tx, b.ty - a.ty)));
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const sag = 1 - 0.42 * Math.sin(u * Math.PI) - 0.1 * hash(i, k);
      const x = a.x + (b.x - a.x) * u;
      const y = a.y + (b.y - a.y) * u;
      px.line(skin, x, y, x + (a.tx + (b.tx - a.tx) * u - x) * sag, y + (a.ty + (b.ty - a.ty) * u - y) * sag, 1);
    }
  }
  for (const s of spines) px.line(bone, s.x, s.y, s.tx, s.ty, Math.max(1, Math.round(r / 70)));
}

export interface AnglerPose { t: number; /** Where the eye looks, in canvas pixels. */ look: { x: number; y: number } }

/** Draws the fish with its snout at (x, y). `r` is its size in pixels. */
export function drawTitleAngler(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, pose: AnglerPose) {
  const px = pixelTools(ctx);
  const { t, look } = pose;
  const art = sprites(r);
  x = Math.round(x);
  y = Math.round(y + Math.sin(t * 0.6) * r * 0.025);
  const at = (ux: number, uy: number) => ({ x: x + ux * r, y: y + uy * r });
  const gape = Math.round((0.5 + 0.5 * Math.sin(t * 0.8)) * r * 0.09);
  const put = (s: Sprite, dy = 0) => ctx.drawImage(s.canvas, x + Math.round(s.x), y + Math.round(s.y) + dy);

  // Torn dorsal sail.
  fin(px, r, Array.from({ length: 8 }, (_, i) => {
    const ux = 0.92 + i * 0.2;
    const base = at(ux, back(ux) + 0.04);
    const tall = [0.1, 0.17, 0.21, 0.18, 0.24, 0.2, 0.26, 0.16][i];
    const tip = at(ux + 0.17 + Math.sin(t * 1.1 + i * 0.7) * 0.03, back(ux) - tall);
    return { ...base, tx: tip.x, ty: tip.y };
  }), '#0f2c4a', '#3c7d9c');

  put(art.throat);
  put(art.jaw, gape);
  put(art.body);

  // Beard of feelers under the jaw.
  for (let i = 0; i < 6; i++) {
    let from = at(0.12 + i * 0.16, curve(JAW_LOW, 0.12 + i * 0.16) - 0.02);
    from.y += gape;
    for (let k = 1; k <= 5; k++) {
      const to = { x: from.x + Math.sin(t * 1.4 + i + k * 0.8) * r * 0.022, y: from.y + r * (0.03 + 0.012 * (i % 3)) };
      px.line('#1d4a6b', from.x, from.y, to.x, to.y);
      from = to;
    }
    px.rect('#7fe3e0' + hex(0.55 + 0.35 * Math.sin(t * 2 + i)), from.x, from.y, 2, 2);
  }

  // Side fin, paddling.
  fin(px, r, Array.from({ length: 6 }, (_, i) => {
    const base = at(1.62 + i * 0.015, 0.2 + i * 0.045);
    const a = -0.15 + i * 0.27 + Math.sin(t * 1.3 + i * 0.25) * 0.14;
    const tip = at(1.62 + Math.cos(a) * 0.5, 0.2 + Math.sin(a) * 0.5);
    return { ...base, tx: tip.x, ty: tip.y };
  }), '#1a4466', '#5a9db3');

  // Lights along the flank, rippling from head to tail.
  for (let i = 0; i < 13; i++) {
    const ux = 1.0 + i * 0.13;
    const p = at(ux, -0.36 + 0.05 * Math.sin(i * 0.9) + (ux - 1) * 0.09);
    const on = Math.max(0, Math.sin(t * 1.8 - i * 0.55)) ** 2;
    const s = Math.max(1, Math.round(r * 0.018));
    px.rect('#54d8e0' + hex(0.1 + 0.2 * on), p.x - s, p.y - s, s * 3, s * 3);
    px.rect('#9ff5ee' + hex(0.35 + 0.65 * on), p.x, p.y, s, s);
  }

  // Eye: follows whatever moves, and blinks slowly.
  const eye = at(EYE.x, EYE.y);
  const er = EYE.r * r;
  const away = Math.hypot(look.x - eye.x, look.y - eye.y) || 1;
  const reach = Math.min(1, away / (r * 1.2)) * er * 0.34;
  const ix = eye.x + ((look.x - eye.x) / away) * reach;
  const iy = eye.y + ((look.y - eye.y) / away) * reach * 0.8;
  const blink = t % 7 > 6.7 ? Math.abs((t % 7) - 6.85) / 0.15 : 1;
  for (let dy = -Math.ceil(er); dy <= er; dy++) {
    const half = Math.sqrt(Math.max(0, er * er - dy * dy));
    for (let dx = -Math.floor(half); dx <= half; dx++) {
      // A heavy brow slants over the front of the eye.
      if (dy < -er * 0.5 * blink - dx * 0.3 * blink + (1 - blink) * er || dy > er * (0.2 + 0.8 * blink)) continue;
      const d = Math.hypot(eye.x + dx - ix, eye.y + dy - iy);
      const slit = Math.abs(eye.x + dx - ix) < er * 0.15 * (1 - Math.abs(eye.y + dy - iy) / (er * 0.7));
      const ray = Math.sin(Math.atan2(eye.y + dy - iy, eye.x + dx - ix) * 11) > 0.35;
      px.rect(
        slit ? '#050a14' : d < er * 0.34 ? '#fff0a8' : d < er * 0.64 ? (ray ? '#f0b824' : '#d98a24')
          : d < er * 0.76 ? '#7c3c26' : dy > er * 0.45 ? '#7fa3ad' : '#c3dcd4',
        eye.x + dx, eye.y + dy,
      );
    }
  }
  if (blink > 0.6) px.rect('#ffffff', eye.x - er * 0.42, eye.y - er * 0.22, Math.max(1, er * 0.18), Math.max(1, er * 0.18));

  // Trophies from anglers who tried before.
  for (const [ux, uy, s] of [[0.2, 0.55, 1], [0.58, 0.66, 0.8]] as const) {
    const p = at(ux, uy);
    p.y += gape;
    const k = r * 0.055 * s;
    px.line('#c9d6dc', p.x, p.y, p.x, p.y + k * 2, 1);
    px.line('#c9d6dc', p.x, p.y + k * 2, p.x + k, p.y + k * 2.6, 1);
    px.line('#c9d6dc', p.x + k, p.y + k * 2.6, p.x + k * 1.7, p.y + k * 1.7, 1);
    let from = { x: p.x, y: p.y };
    for (let i = 1; i < 7; i++) {
      const to = { x: p.x + i * k * 0.8, y: p.y + Math.sin(t * 1.2 + i * 0.7) * k * 0.5 + i * i * k * 0.07 };
      px.line('#8fb6c470', from.x, from.y, to.x, to.y);
      from = to;
    }
  }
  const wound = at(1.34, back(1.34) + 0.07);
  const shaft = at(1.86, -1.04);
  px.line('#5a3a34', wound.x, wound.y, shaft.x, shaft.y, Math.max(2, Math.round(r / 42)));
  px.line('#b4794f', wound.x, wound.y, shaft.x, shaft.y, 1);
  px.rect('#8b2f45', wound.x - 2, wound.y - 1, 5, 3);
  let rope = { ...shaft };
  for (let i = 1; i < 9; i++) {
    const to = { x: shaft.x + i * r * 0.05, y: shaft.y + Math.sin(t + i * 0.6) * r * 0.02 + i * r * 0.025 };
    px.line('#c9a878', rope.x, rope.y, to.x, to.y);
    rope = to;
  }

  // Its own rod and bait, hung in front of its teeth.
  const sway = Math.sin(t * 0.9) * 0.035;
  const from = at(0.42, back(0.42) + 0.03);
  const mid = at(0.12, -1.12);
  const end = at(LURE.x + sway, LURE.y);
  let last = from;
  for (let i = 1; i <= 16; i++) {
    const u = i / 16;
    const p = {
      x: (1 - u) ** 2 * from.x + 2 * u * (1 - u) * mid.x + u * u * end.x,
      y: (1 - u) ** 2 * from.y + 2 * u * (1 - u) * mid.y + u * u * end.y,
    };
    px.line('#0e2440', last.x + 1, last.y + 1, p.x + 1, p.y + 1, u < 0.5 ? 2 : 1);
    px.line('#4a90ad', last.x, last.y, p.x, p.y, 1);
    last = p;
  }
  const pulse = 0.82 + 0.18 * Math.sin(t * 2.6);
  for (let ring = 5; ring > 0; ring--) {
    const gr = r * 0.085 * ring * pulse;
    for (let dy = -gr; dy < gr; dy += 2) {
      const half = Math.sqrt(gr * gr - dy * dy);
      px.rect('#8ef4ea' + hex(0.055 + 0.02 * (5 - ring)), end.x - half, end.y + dy, half * 2, 2);
    }
  }
  const b = Math.max(2, r * 0.045);
  px.rect('#4fd0d0', end.x - b, end.y - b * 0.7, b * 2, b * 1.6);
  px.rect('#4fd0d0', end.x - b * 0.7, end.y - b, b * 1.4, b * 2.2);
  px.rect('#eafff4', end.x - b * 0.5, end.y - b * 0.5, b, b);
  for (let i = -1; i <= 1; i++) {
    px.line('#8ef4ea', end.x + i * b * 0.5, end.y + b, end.x + i * b * 0.9 + Math.sin(t * 2 + i) * 2, end.y + b * 2.6);
  }
}
