// A small pixel buffer with a camera in it, and the sea and sky it looks out on.
// World units are metres: x right, y up, z away. The sea is y = 0.
import { EYE_HEIGHT, FOCAL, TILT } from '../../fishing/casting';

export type Vec = [number, number, number];
export type Ramp = readonly number[];

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };
export const rnd = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const V = {
  add: (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub: (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a: Vec) => Math.hypot(a[0], a[1], a[2]),
  norm: (a: Vec): Vec => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
};

/** A colour as the buffer stores it. */
export const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return (0xff000000 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0;
};
export const blend = (a: number, b: number, t: number) => {
  const r = (a & 255) + ((b & 255) - (a & 255)) * t;
  const g = (a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * t;
  const u = (a >> 16 & 255) + ((b >> 16 & 255) - (a >> 16 & 255)) * t;
  return (0xff000000 | u << 16 | g << 8 | r) >>> 0;
};
export const INK = rgb('#0d1522');
export const WHITE = rgb('#ffffff');
export const FOAM = rgb('#d8fbff');
export const MIST = rgb('#8fe3ff');

/** Distant land, painted on a strip that wraps around the horizon. */
export interface Skyline { data: Uint32Array; w: number; h: number }
export interface SeaLook {
  /** From high overhead down to the horizon. */
  sky: Ramp;
  /** From the horizon in to the boat. */
  sea: Ramp;
  deep: number;
  foam: number;
  light: number;
  /** Null draws the harbour town. */
  skyline: Skyline | null;
  /** Leaves out the path of light on the water. */
  sunless: boolean;
}

const TOWN = rgb('#3a3450'), LAMP = rgb('#ffdf8a'), CLOUD = rgb('#d3a98a');
/** How high above the horizon a skyline strip reaches, as a slope. */
const STRIP_UP = 0.25 / FOCAL;
const hash = (a: number, b: number) => {
  const h = Math.imul(a * 374761393 + b * 668265263 | 0, 1274126177);
  return ((h ^ h >>> 15) >>> 0) / 4294967296;
};
const ROOFS = Array.from({ length: 64 }, (_, i) => 0.035 + ((i * 7919) % 13) / 13 * 0.05);

interface Drop { p: Vec; v: Vec; r: number; life: number; max: number }
interface Ring { x: number; z: number; r: number; life: number; max: number; a: number; wait: number }

export function createSeaView(W: number, H: number) {
  /** The art was sized on a 480×270 view. Sizes given in pixels are multiplied by this. */
  let K = H / 270;
  // Hands and rod keep their size when the view zooms in on a distant fish.
  let HAND_F = FOCAL * H;
  let bytes = new Uint8ClampedArray(W * H * 4);
  let buf = new Uint32Array(bytes.buffer);
  const cam = {
    at: [0, EYE_HEIGHT, 0] as Vec, yaw: 0, pitch: -TILT, roll: 0, f: HAND_F, sx: 0, sy: 0,
    R: [1, 0, 0] as Vec, U: [0, 1, 0] as Vec, F: [0, 0, 1] as Vec,
  };

  /** Changes the size of the picture and leaves the world as it was. */
  function resize(w: number, h: number) {
    cam.f *= h / H;
    W = w; H = h; K = H / 270; HAND_F = FOCAL * H;
    bytes = new Uint8ClampedArray(W * H * 4);
    buf = new Uint32Array(bytes.buffer);
  }

  function px(x: number, y: number, c: number, a = 1) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x;
    buf[i] = a >= 1 ? c : blend(buf[i], c, a);
  }
  function disc(x: number, y: number, r: number, c: number, a = 1) {
    if (r < 0.8) { px(x, y, c, a); return; }
    for (let j = Math.ceil(-r); j <= r; j++) {
      const h = Math.sqrt(Math.max(0, r * r - j * j));
      for (let i = Math.round(x - h); i <= x + h; i++) px(i, y + j, c, a);
    }
  }
  function stroke(x0: number, y0: number, x1: number, y1: number, c: number, a = 1) {
    const n = Math.min(900, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)));
    for (let i = 0; i <= n; i++) px(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c, a);
  }

  function aim() {
    const { yaw, pitch, roll } = cam;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), c = Math.cos(roll), s = Math.sin(roll);
    const r: Vec = [cy, 0, -sy], u: Vec = [-sy * sp, cp, -cy * sp];
    cam.F = [sy * cp, sp, cy * cp];
    cam.R = [r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s];
    cam.U = [u[0] * c - r[0] * s, u[1] * c - r[1] * s, u[2] * c - r[2] * s];
  }
  /** The angler's view with nothing going on. */
  function rest() {
    Object.assign(cam, { at: [0, EYE_HEIGHT, 0], yaw: 0, pitch: -TILT, roll: 0, f: HAND_F, sx: 0, sy: 0 });
    aim();
  }
  const toCam = (p: Vec): Vec => { const d = V.sub(p, cam.at); return [V.dot(d, cam.R), V.dot(d, cam.U), V.dot(d, cam.F)]; };
  const toWorld = (p: Vec): Vec => V.add(V.add(V.add(cam.at, cam.R, p[0]), cam.U, p[1]), cam.F, p[2]);
  const flatAt = (c: Vec, f: number): Vec => [W / 2 + cam.sx + c[0] * f / c[2], H / 2 + cam.sy - c[1] * f / c[2], c[2]];
  const flat = (c: Vec) => flatAt(c, cam.f);
  const flatHand = (c: Vec) => flatAt(c, HAND_F);
  const handToWorld = (c: Vec) => toWorld([c[0] * HAND_F / cam.f, c[1] * HAND_F / cam.f, c[2]]);
  const worldToHand = (p: Vec): Vec => { const c = toCam(p); return [c[0] * cam.f / HAND_F, c[1] * cam.f / HAND_F, c[2]]; };
  const project = (p: Vec) => flat(toCam(p));

  function drawWorld(t: number, look: SeaLook) {
    const { R, U, F, at, f } = cam, cx = W / 2 + cam.sx, cy = H / 2 + cam.sy;
    const { sky, sea, deep, foam, light, skyline, sunless } = look;
    const span = 1.15 * W / HAND_F;
    for (let y = 0; y < H; y++) {
      const v = (cy - y) / f;
      for (let x = 0; x < W; x++) {
        const h = (x - cx) / f;
        const dx = F[0] + R[0] * h + U[0] * v, dy = F[1] + R[1] * h + U[1] * v, dz = F[2] + R[2] * h + U[2] * v;
        const i = y * W + x, side = dx / dz;
        if (dy > -0.004) {
          const up = Math.max(0, dy / dz);
          let c = sky[Math.max(0, 6 - Math.floor(up * 18))];
          if (skyline) {
            if (up < STRIP_UP) {
              const u = side / span + 0.5, row = Math.min(skyline.h - 1, Math.floor((1 - up / STRIP_UP) * skyline.h));
              const s = skyline.data[row * skyline.w + Math.floor((u - Math.floor(u)) * skyline.w)], a = s >>> 24;
              if (a) c = a === 255 ? s : blend(c, s, a / 255);
            }
          } else {
            const sun = (side - 0.52) ** 2 + (up - 0.1) ** 2;
            if (sun < 0.0026) c = light; else if (sun < 0.0045) c = blend(c, light, 0.35);
            if (Math.sin(side * 7 + Math.floor(up * 46) * 1.9 + t * 0.02) > 0.72 && up > 0.13) c = blend(c, CLOUD, 0.55);
            const bx = (side + 4) * 15, b = Math.floor(bx), q = bx - b;
            const roof = ROOFS[b & 63] * (side > 0.3 ? 0.35 : 1) - (q < 0.12 || q > 0.88 ? 0.012 : 0);
            if (up < roof) c = up > roof * 0.45 && up < roof * 0.62 && q > 0.42 && q < 0.56 && b % 3 ? LAMP : TOWN;
          }
          buf[i] = c;
          continue;
        }
        const d = -at[1] / dy, wx = at[0] + dx * d, wz = at[2] + dz * d;
        const k = wz > 60 ? 0 : wz > 26 ? 1 : wz > 15 ? 2 : wz > 9.5 ? 3 : wz > 6.5 ? 4 : wz > 4.6 ? 5 : wz > 3.2 ? 6 : 7;
        let c = sea[k];
        // Short wavelets in rows that close up toward the horizon, each drifting at its own pace.
        const row = Math.floor(Math.log(wz) * 21 * Math.sqrt(K) + Math.sin(wx * 1.4 + t * 0.8) * 0.28), seed = hash(row, 7);
        const u = wx / wz * 7 + seed * 40 + t * (seed - 0.5) * 0.5 + 400, cell = Math.floor(u), q = u - cell, n = hash(cell, row);
        const life = Math.sin(t * 1.1 + n * 40);
        if (n > 0.72 && q < 0.25 + n * 0.5 && life > -0.1) c = blend(sea[Math.max(1, k - 1)], foam, life > 0.75 ? 0.3 : 0.08);
        else if (n < 0.16 && q < 0.7) c = blend(c, deep, 0.4);
        if (!sunless && wz > 4 && Math.abs(side - 0.52) < 0.02 + hash(row, 3) * 0.07 && Math.sin(t * 2.2 + row * 2.1) > -0.1) c = blend(c, light, 0.5);
        buf[i] = c;
      }
    }
  }

  let drops: Drop[] = [], rings: Ring[] = [];
  function spray(p: Vec, v: Vec, spread: number, n: number, size = 2.4) {
    for (let i = 0; i < n; i++) {
      const a = rnd(TAU), s = spread * Math.sqrt(Math.random());
      drops.push({
        p: [...p], v: [v[0] + Math.cos(a) * s, v[1] * rnd(0.35, 1.15) + rnd(spread * 0.3), v[2] + Math.sin(a) * s * 0.8],
        r: rnd(0.4, 1) * size, life: 1, max: 1,
      });
    }
    if (drops.length > 900) drops.splice(0, drops.length - 900);
  }
  function ring(x: number, z: number, r = 1, life = 0.9, a = 0.9, wait = 0) {
    rings.push({ x, z, r, life, max: life, a, wait });
    if (rings.length > 70) rings.shift();
  }
  /** A crown of water, thrown out and up. */
  function splash(x: number, z: number, power: number) {
    const n = Math.round(70 * power);
    for (let i = 0; i < n; i++) {
      const a = rnd(TAU), out = rnd(0.5, 1.5) * power, up = rnd(1.4, 5) * Math.sqrt(power);
      drops.push({
        p: [x + Math.cos(a) * 0.25 * power, 0.02, z + Math.sin(a) * 0.2 * power],
        v: [Math.cos(a) * out, up, Math.sin(a) * out * 0.8],
        r: rnd(1, 4.4) * Math.min(1.2, 0.5 + power * 0.5), life: 1.15, max: 1.15,
      });
    }
    for (let i = 0; i < 4; i++) ring(x + rnd(-0.1, 0.1), z, (1.2 + i * 0.35) * power, 1 + i * 0.15, 0.9, i * 0.07);
  }
  function stepWater(dt: number) {
    for (const d of drops) {
      d.v[1] -= 12.5 * dt; d.life -= dt;
      for (let i = 0; i < 3; i++) d.p[i] += d.v[i] * dt;
      if (d.p[1] < 0 && d.v[1] < 0) {
        d.life = 0;
        if (Math.random() < 0.1) ring(d.p[0], d.p[2], 0.16 + d.r * 0.04, 0.45, 0.5);
      }
    }
    drops = drops.filter((d) => d.life > 0 && d.p[2] > cam.at[2] + 0.3);
    for (const r of rings) if (r.wait > 0) r.wait -= dt; else r.life -= dt;
    rings = rings.filter((r) => r.life > 0);
  }
  function drawRings() {
    for (const r of rings) {
      if (r.wait > 0) continue;
      const k = 1 - r.life / r.max, rad = r.r * (1 - (1 - k) ** 2), n = Math.ceil((26 + rad * 70) * K);
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, p = project([r.x + Math.cos(a) * rad, 0, r.z + Math.sin(a) * rad]);
        if (p[2] > 0.3 && Math.sin(a * 5 + r.x * 9) > k * 1.7 - 0.9) {
          px(p[0], p[1], FOAM, r.a * (1 - k));
          if (k < 0.4) px(p[0], p[1] + 1, FOAM, r.a * 0.6);
        }
      }
    }
  }
  function drawDrops(front: boolean, splitZ: number) {
    for (const d of drops) {
      if ((d.p[2] < splitZ) !== front) continue;
      const p = project(d.p);
      if (p[2] < 0.3) continue;
      const r = d.r * clamp(4 / p[2], 0.4, 2.4) * 0.72 * K * (cam.f / HAND_F) * (0.4 + 0.6 * d.life / d.max);
      const tail = project(V.add(d.p, d.v, -0.016));
      stroke(tail[0], tail[1], p[0], p[1], MIST, 0.75);
      if (r > 1.1) disc(p[0], p[1] + 0.6, r, MIST);
      disc(p[0], p[1], r * 0.8, WHITE);
    }
  }

  aim();
  return {
    get W() { return W; }, get H() { return H; }, get K() { return K; }, get HAND_F() { return HAND_F; },
    get bytes() { return bytes; }, get buf() { return buf; },
    cam, resize, px, disc, stroke, aim, rest, toCam, flat, flatHand, handToWorld, worldToHand, project,
    drawWorld, spray, ring, splash, stepWater, drawRings, drawDrops,
  };
}
export type SeaView = ReturnType<typeof createSeaView>;
