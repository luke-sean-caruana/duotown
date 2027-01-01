// A small pixel canvas with a camera in it. World units are metres: x right, y up, z away. The sea is y = 0.
// Fewer pixels across makes chunkier art. Try ?width=320 for finer pixels.
const W = Math.round(Math.max(160, Math.min(640, Number(new URLSearchParams(location.search).get('width')) || 256)) / 16) * 16, H = W * 9 / 16;
/** The art was sized on a canvas 480 wide. Sizes given in pixels are multiplied by this. */
const K = W / 480;
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
};
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return 0xff000000 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16; };
const blend = (a, b, t) => {
  const r = (a & 255) + ((b & 255) - (a & 255)) * t;
  const g = (a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * t;
  const u = (a >> 16 & 255) + ((b >> 16 & 255) - (a >> 16 & 255)) * t;
  return 0xff000000 | u << 16 | g << 8 | r;
};
const INK = rgb('#0d1522'), WHITE = rgb('#ffffff'), FOAM = rgb('#d8fbff'), MIST = rgb('#8fe3ff');

const view = document.getElementById('view');
view.width = W; view.height = H;
const ctx = view.getContext('2d');
const image = ctx.createImageData(W, H);
const buf = new Uint32Array(image.data.buffer);
const present = () => ctx.putImageData(image, 0, 0);

function px(x, y, c, a = 1) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = y * W + x;
  buf[i] = a >= 1 ? c : blend(buf[i], c, a);
}
function disc(x, y, r, c, a = 1) {
  if (r < 0.8) { px(x, y, c, a); return; }
  for (let j = Math.ceil(-r); j <= r; j++) {
    const h = Math.sqrt(Math.max(0, r * r - j * j));
    for (let i = Math.round(x - h); i <= x + h; i++) px(i, y + j, c, a);
  }
}
function stroke(x0, y0, x1, y1, c, a = 1) {
  const n = Math.min(900, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)));
  for (let i = 0; i <= n; i++) px(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c, a);
}

// ---------- camera ----------
const cam = { at: [0, 1.5, 0], yaw: 0, pitch: -12.3 * DEG, roll: 0, f: 290 * K, R: [1, 0, 0], U: [0, 1, 0], F: [0, 0, 1], sx: 0, sy: 0 };
function aimCamera() {
  const { yaw, pitch, roll } = cam, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const r = [cy, 0, -sy], u = [-sy * sp, cp, -cy * sp], c = Math.cos(roll), s = Math.sin(roll);
  cam.F = [sy * cp, sp, cy * cp];
  cam.R = [r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s];
  cam.U = [u[0] * c - r[0] * s, u[1] * c - r[1] * s, u[2] * c - r[2] * s];
}
const toCam = (p) => { const d = V.sub(p, cam.at); return [V.dot(d, cam.R), V.dot(d, cam.U), V.dot(d, cam.F)]; };
const toWorld = (p) => V.add(V.add(V.add(cam.at, cam.R, p[0]), cam.U, p[1]), cam.F, p[2]);
const flat = (c) => [W / 2 + cam.sx + c[0] * cam.f / c[2], H / 2 + cam.sy - c[1] * cam.f / c[2], c[2]];
// Hands and rod keep their size when the view zooms in on a distant fish.
const HAND_F = 290 * K;
const flatHand = (c) => [W / 2 + cam.sx + c[0] * HAND_F / c[2], H / 2 + cam.sy - c[1] * HAND_F / c[2], c[2]];
const handToWorld = (c) => toWorld([c[0] * HAND_F / cam.f, c[1] * HAND_F / cam.f, c[2]]);
const worldToHand = (p) => { const c = toCam(p); return [c[0] * cam.f / HAND_F, c[1] * cam.f / HAND_F, c[2]]; };
const project = (p) => flat(toCam(p));

// ---------- sea and sky ----------
const SKY = ['#31557f', '#41688f', '#5b7d98', '#83919a', '#b9a48d', '#e2b27d', '#f6c987'].map(rgb);
const SEA = ['#f0c58c', '#8fb09c', '#4f9a98', '#2f8390', '#246f83', '#1d6078', '#18526b', '#14465e'].map(rgb);
const DEEP = rgb('#0f3a52'), TOWN = rgb('#3a3450'), LAMP = rgb('#ffdf8a'), SUN = rgb('#ffe9a8'), CLOUD = rgb('#d3a98a');
const hash = (a, b) => { const h = Math.imul(a * 374761393 + b * 668265263 | 0, 1274126177); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
const roofs = Array.from({ length: 64 }, (_, i) => 0.035 + ((i * 7919) % 13) / 13 * 0.05);
function drawWorld(t) {
  const { R, U, F, at, f } = cam, cx = W / 2 + cam.sx, cy = H / 2 + cam.sy;
  for (let y = 0; y < H; y++) {
    const v = (cy - y) / f;
    for (let x = 0; x < W; x++) {
      const h = (x - cx) / f;
      const dx = F[0] + R[0] * h + U[0] * v, dy = F[1] + R[1] * h + U[1] * v, dz = F[2] + R[2] * h + U[2] * v;
      const i = y * W + x, side = dx / dz;
      if (dy > -0.004) {
        const up = dy / dz;
        let c = SKY[Math.max(0, 6 - Math.floor(Math.max(0, up) * 18))];
        const sun = (side - 0.52) ** 2 + (up - 0.1) ** 2;
        if (sun < 0.0026) c = SUN; else if (sun < 0.0045) c = blend(c, SUN, 0.35);
        if (Math.sin(side * 7 + Math.floor(up * 46) * 1.9 + t * 0.02) > 0.72 && up > 0.13) c = blend(c, CLOUD, 0.55);
        const bx = (side + 2) * 15, b = Math.floor(bx), q = bx - b;
        const roof = roofs[b & 63] * (side > 0.3 ? 0.35 : 1) - (q < 0.12 || q > 0.88 ? 0.012 : 0);
        if (up < roof) c = up > roof * 0.45 && up < roof * 0.62 && q > 0.42 && q < 0.56 && b % 3 ? LAMP : TOWN;
        buf[i] = c;
        continue;
      }
      const d = -at[1] / dy, wx = at[0] + dx * d, wz = at[2] + dz * d;
      let k = wz > 60 ? 0 : wz > 26 ? 1 : wz > 15 ? 2 : wz > 9.5 ? 3 : wz > 6.5 ? 4 : wz > 4.6 ? 5 : wz > 3.2 ? 6 : 7;
      let c = SEA[k];
      // Short wavelets in rows that close up toward the horizon, each drifting at its own pace.
      const row = Math.floor(Math.log(wz) * 21 * Math.sqrt(K) + Math.sin(wx * 1.4 + t * 0.8) * 0.28), seed = hash(row, 7);
      const u = wx / wz * 7 + seed * 40 + t * (seed - 0.5) * 0.5 + 400, cell = Math.floor(u), q = u - cell, n = hash(cell, row);
      const life = Math.sin(t * 1.1 + n * 40);
      if (n > 0.72 && q < 0.25 + n * 0.5 && life > -0.1) c = blend(SEA[Math.max(1, k - 1)], FOAM, life > 0.75 ? 0.3 : 0.08);
      else if (n < 0.16 && q < 0.7) c = blend(c, DEEP, 0.4);
      if (wz > 4 && Math.abs(side - 0.52) < 0.02 + hash(row, 3) * 0.07 && Math.sin(t * 2.2 + row * 2.1) > -0.1) c = blend(c, SUN, 0.5);
      buf[i] = c;
    }
  }
}

// ---------- water in the air ----------
let drops = [], rings = [];
function spray(p, v, spread, n, size = 2.4) {
  for (let i = 0; i < n; i++) {
    const a = rnd(TAU), s = spread * Math.sqrt(Math.random());
    drops.push({ p: [...p], v: [v[0] + Math.cos(a) * s, v[1] * rnd(0.35, 1.15) + rnd(spread * 0.3), v[2] + Math.sin(a) * s * 0.8], r: rnd(0.4, 1) * size, life: 1, max: 1 });
  }
  if (drops.length > 900) drops.splice(0, drops.length - 900);
}
function ring(x, z, r = 1, life = 0.9, a = 0.9) { rings.push({ x, z, r, life, max: life, a }); if (rings.length > 70) rings.shift(); }
/** A crown of water, thrown out and up. */
function splash(x, z, power) {
  const n = Math.round(70 * power);
  for (let i = 0; i < n; i++) {
    const a = rnd(TAU), out = rnd(0.5, 1.5) * power, up = rnd(1.4, 5) * Math.sqrt(power);
    drops.push({ p: [x + Math.cos(a) * 0.25 * power, 0.02, z + Math.sin(a) * 0.2 * power], v: [Math.cos(a) * out, up, Math.sin(a) * out * 0.8], r: rnd(1, 4.4) * Math.min(1.2, 0.5 + power * 0.5), life: 1.15, max: 1.15 });
  }
  for (let i = 0; i < 4; i++) setTimeout(() => ring(x + rnd(-0.1, 0.1), z, (1.2 + i * 0.35) * power, 1 + i * 0.15), i * 70);
}
function stepWater(dt) {
  for (const d of drops) {
    d.v[1] -= 12.5 * dt; d.life -= dt;
    d.p[0] += d.v[0] * dt; d.p[1] += d.v[1] * dt; d.p[2] += d.v[2] * dt;
    if (d.p[1] < 0 && d.v[1] < 0) { d.life = 0; if (Math.random() < 0.1) ring(d.p[0], d.p[2], 0.16 + d.r * 0.04, 0.45, 0.5); }
  }
  drops = drops.filter((d) => d.life > 0 && d.p[2] > cam.at[2] + 0.3);
  for (const r of rings) r.life -= dt;
  rings = rings.filter((r) => r.life > 0);
}
function drawRings() {
  for (const r of rings) {
    const k = 1 - r.life / r.max, rad = r.r * (1 - (1 - k) ** 2), n = Math.ceil((26 + rad * 70) * K);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, p = project([r.x + Math.cos(a) * rad, 0, r.z + Math.sin(a) * rad]);
      if (p[2] > 0.3 && Math.sin(a * 5 + r.x * 9) > k * 1.7 - 0.9) { px(p[0], p[1], FOAM, r.a * (1 - k)); if (k < 0.4) px(p[0], p[1] + 1, FOAM, r.a * 0.6); }
    }
  }
}
function drawDrops(front, splitZ) {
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

// ---------- sound ----------
let ac = null, out = null, hiss = null, muted = false;
function wake() {
  try { ac ??= new AudioContext(); } catch { return; }
  if (!out) {
    out = ac.createGain(); out.gain.value = muted ? 0 : 0.45; out.connect(ac.destination);
    hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}
function envelope(vol, dur, rise = 0.005) {
  const g = ac.createGain(), t = ac.currentTime;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(out); return g;
}
function noise(dur, from, to, vol, rise) {
  if (!out) return;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), t = ac.currentTime;
  s.buffer = hiss; s.loop = true; f.type = 'bandpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  s.connect(f); f.connect(envelope(vol, dur, rise)); s.start(t, Math.random()); s.stop(t + dur);
}
function tone(from, to, dur, vol, type = 'triangle') {
  if (!out) return;
  const o = ac.createOscillator(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  o.connect(envelope(vol, dur)); o.start(t); o.stop(t + dur);
}
const sfx = {
  creak: () => tone(140, 260, 0.5, 0.06, 'sawtooth'),
  whoosh: () => noise(0.38, 400, 3600, 0.9, 0.1),
  splash: (v) => { noise(0.3 + v * 0.3, 1700, 280, 0.75 * clamp(v, 0.15, 1)); if (v > 0.6) tone(110, 38, 0.3, 0.5, 'sine'); },
  drag: () => tone(1900 + rnd(300), 1700, 0.022, 0.05, 'square'),
  click: () => tone(900, 700, 0.02, 0.05, 'square'),
  slap: () => noise(0.09, 2600, 700, 0.4),
  won: () => [392, 494, 587, 784].forEach((f, i) => setTimeout(() => tone(f, f, 0.3, 0.18), i * 90)),
};
