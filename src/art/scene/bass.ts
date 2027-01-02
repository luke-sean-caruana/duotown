// One largemouth bass: a bendable spine with a hinged jaw, gills that flare and fins that trail.
// It is posed in the round, then drawn as flat pixel art: four tones to a colour, an ink outline, no smoothing.
import { blend, clamp, DEG, FOAM, INK, lerp, rgb, TAU, V, WHITE, type Ramp, type SeaView, type Vec } from './seaView';

/** Nose to tail, in metres, at size 1. */
export const BASS_LENGTH = 1.95;
const LEN = BASS_LENGTH, BODY = 0.82, ROWS = 32, M = 20, JAW = 7, SPLIT = 102 * DEG, MID = 13;
// half height above the spine, below it, and half width, from lip to tail root
const SHAPE = [[0, .02, .012, .032], [.05, .05, .045, .055], [.12, .083, .083, .077], [.2, .112, .118, .094], [.3, .135, .14, .1], [.42, .143, .142, .094], [.55, .128, .12, .08], [.68, .1, .088, .06], [.8, .068, .055, .037], [.9, .047, .042, .022], [1, .05, .046, .012]];
const shape = (s: number) => {
  let i = 0;
  while (i < SHAPE.length - 2 && s > SHAPE[i + 1][0]) i++;
  const a = SHAPE[i], b = SHAPE[i + 1], t = clamp((s - a[0]) / (b[0] - a[0]));
  return [1, 2, 3].map((j) => lerp(a[j], b[j], t) * LEN);
};
const ramp = (...c: string[]): Ramp => c.map(rgb);
type Skin = 'skin' | 'jaw' | 'mouth' | 'lip' | 'throat' | 'fin' | 'tail';
const TONE = {
  back: ramp('#0d2b2a', '#155844', '#1f7d4a', '#43b04e'),
  flank: ramp('#155844', '#28a455', '#86dc39', '#d9f776'),
  stripe: ramp('#0d2b2a', '#103a35', '#155844', '#24754a'),
  belly: ramp('#9c9566', '#dccb8d', '#fff2bf', '#ffffff'),
  mouth: ramp('#4a1226', '#7c1f35', '#b93a4d', '#e0717a'),
  throat: ramp('#0d0a14', '#1a0c18', '#2a0f1e', '#3c1226'),
  lip: ramp('#6b7a3c', '#a9b45a', '#dfe08c', '#fff2bf'),
  gill: ramp('#7c1f35', '#c2313f', '#ec3747', '#ff8a7a'),
  fin: ramp('#103a35', '#1f6b4a', '#58a843', '#a8dc5a'),
  spine: ramp('#155844', '#3f8f45', '#a8dc5a', '#fff2bf'),
};
const GOLD = rgb('#ffcf3a'), LIGHT = V.norm([-0.45, 0.8, -0.55]);

/** Everything a pose can change. Angles in radians; facing 0 looks away from you, PI looks at you. */
export const restPose = () => ({
  yaw: -Math.PI / 2, pitch: 0, roll: 0,
  bend: 0,      // whole body curled to one side
  wave: 0.5, phase: 0, // swimming, from a fixed head to a wild tail
  arch: 0,      // bent up or down
  twist: 0,     // the tail rolled further than the head
  jaw: 0, gill: 0, fins: 0.6, flap: 0,
});

export type BassPose = ReturnType<typeof restPose>;

interface Vert { p: Vec; l: number; n: Vec | null; a: number; b: number }
type Tri = [Vert, Vert, Vert, Skin];
interface Bone { P: Vec; T: Vec; U: Vec; S: Vec }
/** Points are relative to the middle of the body. */
export interface BassMesh { size: number; flared: number; tris: Tri[]; mouth: Vec; head: Vec; tail: Vec }

export function buildBass(o: BassPose, size = 1): BassMesh {
  const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch), cr = Math.cos(o.roll), sr = Math.sin(o.roll);
  const f: Vec = [sy * cp, sp, cy * cp], u0: Vec = [-sy * sp, cp, -cy * sp], s0: Vec = [cy, 0, -sy];
  const up = [0, 1, 2].map((i) => u0[i] * cr + s0[i] * sr) as Vec, side = [0, 1, 2].map((i) => s0[i] * cr - u0[i] * sr) as Vec;
  const ds = BODY * LEN / (ROWS - 1);
  const bones: Bone[] = Array(ROWS);
  for (const dir of [1, -1]) {
    let T: Vec = [-f[0], -f[1], -f[2]], U = up, S = side, P: Vec = [0, 0, 0];
    for (let i = MID; i >= 0 && i < ROWS; i += dir) {
      if (i !== MID || dir === 1) bones[i] = { P, T, U, S };
      const s = i / (ROWS - 1);
      const whip = 0.25 + s * 1.5;
      const lat = (o.bend * (0.45 + s * 0.6) + o.wave * whip * whip * 1.05 * Math.sin(o.phase - s * 5.2)) * ds * dir;
      const ver = o.arch * (0.4 + s * 0.55) * ds * dir;
      const tw = o.twist * ds * dir;
      const turn = (a: Vec, b: Vec, k: number): [Vec, Vec] => { const c = Math.cos(k), n = Math.sin(k); return [[a[0] * c + b[0] * n, a[1] * c + b[1] * n, a[2] * c + b[2] * n], [b[0] * c - a[0] * n, b[1] * c - a[1] * n, b[2] * c - a[2] * n]]; };
      [T, S] = turn(T, S, lat); [T, U] = turn(T, U, ver); [U, S] = turn(U, S, tw);
      P = V.add(P, T, ds * dir);
    }
  }
  const tris: Tri[] = [];
  const vert = (p: Vec, n: Vec | null, a: number, b: number): Vert => ({ p, l: n ? 0.5 + 0.5 * V.dot(n, LIGHT) : 0.62, n, a, b });
  const quad = (a: Vert, b: Vert, c: Vert, d: Vert, m: Skin) => { tris.push([a, b, c, m], [b, d, c, m]); };
  const skin = (i: number, th: number) => {
    const s = i / (ROWS - 1), { P, U, S } = bones[i];
    let [hu, hd, w] = shape(s);
    const flare = Math.exp(-(((s - 0.23) / 0.055) ** 2)) * o.gill;
    w *= 1 + flare * 0.75; hd *= 1 + flare * 0.22;
    const x = Math.sin(th) * w, y = Math.cos(th) * (Math.cos(th) > 0 ? hu : hd);
    const n = V.norm(V.add(V.add([0, 0, 0], S, Math.sin(th) / w), U, Math.cos(th) / (Math.cos(th) > 0 ? hu : hd)));
    return vert(V.add(V.add(P, S, x), U, y), n, s, th);
  };
  // body, with the head open underneath where the jaw belongs
  for (let i = 0; i < ROWS - 1; i++) {
    const head = i < JAW, from = head ? -SPLIT : -Math.PI, to = head ? SPLIT : Math.PI;
    for (let j = 0; j < M; j++) {
      const a = lerp(from, to, j / M), b = lerp(from, to, (j + 1) / M);
      quad(skin(i, a), skin(i, b), skin(i + 1, a), skin(i + 1, b), 'skin');
    }
    if (head) quad(skin(i, from), skin(i, to), skin(i + 1, from), skin(i + 1, to), 'mouth');
  }
  // the jaw swings on a hinge at the back of the head
  const hinge = bones[JAW], hp = V.add(hinge.P, hinge.U, -shape(JAW / (ROWS - 1))[1] * 0.3);
  const ja = o.jaw * 0.95, jc = Math.cos(ja), js = Math.sin(ja);
  const swing = (q: Vert): Vert => {
    const d = V.sub(q.p, hp), a = V.dot(d, hinge.T) * 1.06, b = V.dot(d, hinge.U), c = V.dot(d, hinge.S);
    return { ...q, p: V.add(V.add(V.add(hp, hinge.T, a * jc - b * js), hinge.U, b * jc + a * js), hinge.S, c) };
  };
  for (let i = 0; i < JAW; i++) {
    for (let j = 0; j < 10; j++) {
      const a = lerp(SPLIT, TAU - SPLIT, j / 10), b = lerp(SPLIT, TAU - SPLIT, (j + 1) / 10);
      quad(swing(skin(i, a)), swing(skin(i, b)), swing(skin(i + 1, a)), swing(skin(i + 1, b)), 'jaw');
    }
    quad(swing(skin(i, SPLIT)), swing(skin(i, -SPLIT)), swing(skin(i + 1, SPLIT)), swing(skin(i + 1, -SPLIT)), 'mouth');
    if (i > 2) for (const e of [SPLIT, -SPLIT]) quad(skin(i, e), swing(skin(i, e)), skin(i + 1, e), swing(skin(i + 1, e)), 'lip');
  }
  for (let j = 0; j < M; j++) {
    const a = j / M * TAU, b = (j + 1) / M * TAU;
    tris.push([vert(hinge.P, null, 0, 0), skin(JAW, a), skin(JAW, b), 'throat']);
  }
  // fins
  const on = (i: number, y: number, x = 0) => { const { P, U, S } = bones[i]; return V.add(V.add(P, U, y), S, x); };
  const fin = (i0: number, i1: number, top: boolean, tall: (t: number, k: number) => number, lean: number) => {
    for (let i = i0; i < i1; i++) {
      const pts = [i, i + 1].map((k) => {
        const s = k / (ROWS - 1), h = shape(s)[top ? 0 : 1] * 0.92, sign = top ? 1 : -1, len = tall((k - i0) / (i1 - i0), k) * LEN * (0.35 + 0.65 * o.fins);
        return [on(k, h * sign), V.add(on(k, (h + len) * sign), bones[k].T, len * lean)];
      });
      quad(vert(pts[0][0], null, i, 0), vert(pts[1][0], null, i + 1, 0), vert(pts[0][1], null, i, 1), vert(pts[1][1], null, i + 1, 1), 'fin');
    }
  };
  fin(11, 19, true, (t, k) => (0.1 - 0.05 * t) * (k % 2 ? 0.66 : 1), 0.5);
  fin(19, 26, true, (t) => 0.03 + 0.1 * Math.sin(clamp(t * 1.1) * Math.PI) ** 0.7, 0.6);
  fin(20, 26, false, (t) => 0.02 + 0.095 * Math.sin(clamp(t * 1.1) * Math.PI), 0.6);
  const end = bones[ROWS - 1], drag = -Math.sin(o.phase - 6.4) * o.wave * 0.16 - o.bend * 0.12;
  const tail = (a: number, b: number) => {
    const long = (0.165 + 0.06 * Math.abs(b)) * a * LEN, tall = lerp(0.045, 0.165, Math.sqrt(a)) * b * LEN;
    return vert(V.add(V.add(V.add(end.P, end.T, long - 0.02), end.U, tall), end.S, drag * a * a * LEN), null, a * 9, b * 4);
  };
  for (let a = 0; a < 4; a++) for (let b = -3; b < 3; b++) quad(tail(a / 4, b / 3), tail(a / 4, (b + 1) / 3), tail((a + 1) / 4, b / 3), tail((a + 1) / 4, (b + 1) / 3), 'tail');
  for (const e of [-1, 1]) {
    for (const [i, y, x, long, wide, drop] of [[9, -0.035, 0.088, 0.16, 0.075, 0.35], [11, -0.125, 0.035, 0.12, 0.06, 1.1]]) {
      const { T, U, S } = bones[i], root = on(i, y * LEN, x * LEN * e), swingOut = 0.55 + 0.5 * Math.sin(o.flap + e);
      const d = V.norm(V.add(V.add(T, S, e * swingOut * 1.3), U, -drop * (0.5 + 0.5 * swingOut))), w = V.norm(V.add(U, T, -0.5));
      const q = (a: number, b: number) => vert(V.add(V.add(root, d, a * long * LEN), w, b * wide * LEN * (0.35 + 0.65 * a)), null, a * 4, b * 5);
      quad(q(0, -0.5), q(0, 0.5), q(1, -0.5), q(0.8, 0.5), 'tail');
    }
  }
  if (size !== 1) {
    const done = new Set<Vert>();
    for (const [a, b, c] of tris) for (const v of [a, b, c]) {
      if (done.has(v)) continue;
      done.add(v);
      v.p = [v.p[0] * size, v.p[1] * size, v.p[2] * size];
    }
  }
  const scaled = (p: Vec) => V.add([0, 0, 0], p, size);
  return {
    size, flared: o.gill, tris,
    mouth: scaled(V.add(bones[0].P, bones[0].T, 0.05)), head: scaled(bones[4].P), tail: scaled(V.add(end.P, end.T, 0.2 * LEN)),
  };
}

/** `fine` adds scales. `wide` enlarges the eye, for when there are few pixels to spend. */
function tone(m: Skin, a: number, b: number, l: number, flared: number, fine: boolean, wide: number) {
  let r: Ramp, k = Math.floor(l * 4.2 - 0.15);
  if (m === 'skin' || m === 'jaw') {
    const s = a, c = Math.cos(b), th = Math.abs(Math.atan2(Math.sin(b), Math.cos(b)));
    if (m === 'skin') {
      const ex = (s - 0.125) * 0.72, ey = (th - 0.98) * 0.072, e = Math.hypot(ex, ey) / wide;
      if (e < 0.03) {
        if (Math.hypot(ex + 0.008, ey + 0.009) < 0.0075) return WHITE;
        return e < 0.018 ? INK : GOLD;
      }
      if (e < 0.036) return INK;
    }
    const cover = 0.255 - 0.045 * c * c;
    if (Math.abs(s - cover) < 0.008 && c < 0.7) return TONE.stripe[0];
    if (s > cover && s < cover + 0.022 * flared - 0.006 && c < 0.45 && c > -0.85) r = TONE.gill;
    else if (s < 0.028) r = TONE.lip;
    else {
      const ragged = Math.sin(s * 47) * 0.07 + Math.sin(s * 91) * 0.05;
      if (c < -0.34 + ragged) {
        r = TONE.belly; k = Math.floor(l * 4.6 - 1);
        // rows of pale scales, and the throat folds under the gills
        if (fine && Math.sin(s * 84 + Math.cos(b * 6) * 1.3) > 0.72 || s < 0.24 && s > 0.06 && Math.abs(c + 0.93) < 0.018) k--;
      }
      else if (s > 0.27 && Math.abs(c - 0.12) < 0.15 + Math.sin(s * 62) * 0.1) r = TONE.stripe;
      else if (c > 0.52 + ragged) r = TONE.back;
      else r = TONE.flank;
      if (fine && s > 0.28 && r !== TONE.belly && Math.sin(s * 150) * Math.sin(b * 13 + Math.floor(s * 24) * Math.PI) > 0.72) k++;
    }
  } else if (m === 'fin') { r = TONE.spine; k = b > 0.86 ? 3 : Math.abs(a - Math.round(a)) < 0.2 ? 1 : 2; }
  else if (m === 'tail') { r = TONE.fin; k = Math.abs(b - Math.round(b)) < 0.2 ? 1 : a > 7.6 ? 3 : 2; }
  else r = TONE[m];
  return r[clamp(k, 0, 3)];
}

/** Draws bass into one view, as a shadow if given a `flat` color. Whatever is under the water shows through it. */
export function createBassPainter({ W, H, K, buf, cam, project, toCam }: SeaView) {
  const col = new Uint32Array(W * H), dep = new Float32Array(W * H), hgt = new Float32Array(W * H);
  return (mesh: BassMesh, at: Vec, t: number, flat: number | null = null) => {
    const long = LEN * mesh.size * cam.f / Math.max(0.5, toCam(at)[2]);
    const fine = long > 46, wide = clamp(58 / long, 1, 1.7);
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    const seen = new Map<Vert, Vec>();
    const place = (v: Vert) => { let q = seen.get(v); if (!q) { q = project(V.add(v.p, at)); seen.set(v, q); } return q; };
    for (const [a, b, c] of mesh.tris) for (const v of [a, b, c]) {
      const q = place(v);
      if (q[2] < 0.35) return;
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
    }
    x0 = clamp(Math.floor(x0) - 4, 0, W - 1); x1 = clamp(Math.ceil(x1) + 4, 0, W - 1); y0 = clamp(Math.floor(y0) - 3, 0, H - 1); y1 = clamp(Math.ceil(y1) + 3, 0, H - 1);
    for (let y = y0; y <= y1; y++) dep.fill(1e9, y * W + x0, y * W + x1 + 1);
    const toEye = V.norm(V.sub(cam.at, at)), half = V.norm(V.add(toEye, LIGHT));
    for (const [a, b, c, m] of mesh.tris) {
      const A = place(a), B = place(b), C = place(c);
      const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      if (Math.abs(area) < 0.01) continue;
      const shine = a.n && (m === 'skin' || m === 'jaw') ? V.dot(a.n, half) : 0;
      const ya = a.p[1] + at[1], yb = b.p[1] + at[1], yc = c.p[1] + at[1];
      const top = Math.max(y0, Math.ceil(Math.min(A[1], B[1], C[1]) - 0.5)), bot = Math.min(y1, Math.floor(Math.max(A[1], B[1], C[1]) + 0.5));
      const left = Math.max(x0, Math.ceil(Math.min(A[0], B[0], C[0]) - 0.5)), right = Math.min(x1, Math.floor(Math.max(A[0], B[0], C[0]) + 0.5));
      for (let y = top; y <= bot; y++) for (let x = left; x <= right; x++) {
        const v = ((x - A[0]) * (C[1] - A[1]) - (y - A[1]) * (C[0] - A[0])) / area;
        const w = ((B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (x - A[0])) / area;
        const u = 1 - v - w;
        if (u < -0.02 || v < -0.02 || w < -0.02) continue;
        const z = A[2] * u + B[2] * v + C[2] * w, i = y * W + x;
        if (z >= dep[i]) continue;
        dep[i] = z;
        hgt[i] = ya * u + yb * v + yc * w;
        col[i] = shine > (Math.cos(a.b) < -0.3 ? 0.996 : 0.975) && hgt[i] > 0 ? WHITE : tone(m, a.a * u + b.a * v + c.a * w, a.b * u + b.b * v + c.b * w, a.l * u + b.l * v + c.l * w, mesh.flared, fine, wide);
      }
    }
    // onto the scene: ink round the outside and along folds, and water over whatever is under
    for (let y = y0 + 1; y < y1; y++) {
      const wob = Math.round(Math.sin(y * 0.55 + t * 7) * 1.3 * K);
      for (let x = x0 + 3; x < x1 - 3; x++) {
        let i = y * W + x;
        const o = i;
        if (dep[i] > 1e8 || hgt[i] < 0) { const j = i + wob; if (dep[j] < 1e8 && hgt[j] < -0.05) i = j; else if (dep[i] < 1e8 && hgt[i] < -0.05) continue; }
        const solid = dep[i] < 1e8;
        let c: number, h: number;
        if (solid) {
          c = flat ?? col[i]; h = hgt[i];
          if (flat === null && dep[i] - Math.min(dep[i - 1], dep[i + 1], dep[i - W], dep[i + W]) > 7.1 * dep[i] / cam.f) c = blend(c, INK, 0.72);
        } else {
          const n = [i - 1, i + 1, i - W, i + W].find((j) => dep[j] < 1e8);
          if (n === undefined) continue;
          c = flat ?? INK; h = hgt[n];
        }
        if (h > 0.016) buf[o] = c;
        else if (h > -0.02) buf[o] = Math.sin(x * 1.7 + t * 21) > -0.2 ? WHITE : FOAM;
        else buf[o] = blend(c, buf[o], clamp(0.36 - h * 0.62, 0.36, 0.95));
      }
    }
  };
}
