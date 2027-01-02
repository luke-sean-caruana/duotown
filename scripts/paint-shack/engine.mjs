// Turns a modelled room into pixel art: one ray per pixel, light snapped to hand-picked color ramps, then ink lines.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { MATS } from './materials.mjs';

export const W = 640, H = 360;
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => mul(a, 1 / (Math.hypot(...a) || 1)), mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const hash = (x, y = 0, z = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ h >>> 13, 1274126177); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
export const noise = (x, y, s = 0) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g);
  return mix(mix(hash(i, j, s), hash(i + 1, j, s), f), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), f), g); };
export const fbm = (x, y, s = 0) => noise(x, y, s) * .55 + noise(x * 2.1, y * 2.1, s + 1) * .3 + noise(x * 4.3, y * 4.3, s + 2) * .15;

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mm = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r.push(a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0)); return r; };
const rot = (ax, t) => { const c = Math.cos(t), s = Math.sin(t); return ax === 'x' ? [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0] : ax === 'y' ? [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0] : [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };

export class Scene {
  constructor() { this.P = []; this.N = []; this.UV = []; this.O = []; this.E = []; this.objs = [null]; this.M = I; this.lights = []; this.seed = 1; this.group = null; this.ambient = .2; this.sky = () => [0, 0, 0]; }
  rnd() { return hash(this.seed++, 77); }
  /** Draw inside a moved / turned (degrees) / scaled frame. */
  at(x, y, z, o, fn) { if (typeof o === 'function') { fn = o; o = {}; } const keep = this.M, d = Math.PI / 180; let m = mm(this.M, [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]);
    if (o.ry) m = mm(m, rot('y', o.ry * d)); if (o.rx) m = mm(m, rot('x', o.rx * d)); if (o.rz) m = mm(m, rot('z', o.rz * d)); if (o.s) m = mm(m, [o.s, 0, 0, 0, 0, o.s, 0, 0, 0, 0, o.s, 0]);
    this.M = m; fn(this); this.M = keep; }
  /** Everything made inside belongs to a named thing, so its outline can be exported. */
  named(name, fn) { const g = this.group; this.group = name; fn(); this.group = g; }
  obj(mat, o = {}) { if (!MATS[mat]) throw Error('no material ' + mat); this.objs.push({ mat: MATS[mat], seed: this.seed++, group: this.group, tone: 0, ...o }); return this.objs.length - 1; }
  pt(p) { const m = this.M; return [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]]; }
  tri(id, a, b, c, ua, ub, uc, n, end = 0) { const A = this.pt(a), B = this.pt(b), C = this.pt(c); this.P.push(...A, ...B, ...C);
    if (n) { const m = this.M; for (const k of n) this.N.push(...norm([m[0] * k[0] + m[1] * k[1] + m[2] * k[2], m[4] * k[0] + m[5] * k[1] + m[6] * k[2], m[8] * k[0] + m[9] * k[1] + m[10] * k[2]])); }
    else { const f = norm(cross(sub(B, A), sub(C, A))); this.N.push(...f, ...f, ...f); }
    this.UV.push(...ua, ...ub, ...uc); this.O.push(id); this.E.push(end); }
  quad(id, a, b, c, d, ua, ub, uc, ud, end) { this.tri(id, a, b, c, ua, ub, uc, null, end); this.tri(id, a, c, d, ua, uc, ud, null, end); }
  /** Box centred on x/z with its base at y=0. wob makes it hand-hewn. */
  box(mat, w, h, d, o = {}) {
    const id = this.obj(mat, o), S = [w, h, d], g = o.grain ?? S.indexOf(Math.max(w, h, d)), a = (g + 1) % 3, b = (g + 2) % 3, n = o.wob ? Math.max(2, Math.ceil(S[g] / .28)) : 1, sd = this.seed;
    const V = (i, c) => { const p = [0, 0, 0]; p[g] = (i / n - .5) * S[g]; const sa = c === 1 || c === 2 ? 1 : -1, sb = c > 1 ? 1 : -1, j = o.wob || 0; p[a] = sa * S[a] / 2 + (hash(i, c, sd) - .5) * j; p[b] = sb * S[b] / 2 + (hash(i, c + 9, sd) - .5) * j; p[1] += h / 2; return p; };
    for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { const e = (c + 1) % 4, len = c % 2 ? S[b] : S[a], u0 = (i / n) * S[g], u1 = ((i + 1) / n) * S[g], v0 = c * 3.1, v1 = v0 + len;
      this.quad(id, V(i, c), V(i, e), V(i + 1, e), V(i + 1, c), [u0, v0], [u0, v1], [u1, v1], [u1, v0]); }
    for (const i of [0, n]) { const q = [0, 1, 2, 3].map(c => V(i, c)), uv = [[-S[a] / 2, -S[b] / 2], [S[a] / 2, -S[b] / 2], [S[a] / 2, S[b] / 2], [-S[a] / 2, S[b] / 2]]; if (i) this.quad(id, ...q, ...uv, 1); else this.quad(id, q[3], q[2], q[1], q[0], uv[3], uv[2], uv[1], uv[0], 1); }
    return id; }
  /** Smooth sheet from a function of (u,v) in 0..1; uv given in metres by size. */
  sheet(mat, nu, nv, fn, o = {}) { const id = this.obj(mat, { two: 1, ...o }), G = [], sz = o.size || [1, 1];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) G.push(fn(i / nu, j / nv)); const Nn = G.map(() => [0, 0, 0]), ix = (i, j) => j * (nu + 1) + i;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const t of [[ix(i, j), ix(i + 1, j), ix(i + 1, j + 1)], [ix(i, j), ix(i + 1, j + 1), ix(i, j + 1)]]) { const f = cross(sub(G[t[1]], G[t[0]]), sub(G[t[2]], G[t[0]])); for (const k of t) Nn[k] = add(Nn[k], f); }
    if (o.loop) for (let j = 0; j <= nv; j++) { const s = add(Nn[ix(0, j)], Nn[ix(nu, j)]); Nn[ix(0, j)] = Nn[ix(nu, j)] = s; }
    const uv = k => o.uv ? o.uv(G[k]) : [(k % (nu + 1)) / nu * sz[0], Math.floor(k / (nu + 1)) / nv * sz[1]];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const t of [[ix(i, j), ix(i + 1, j), ix(i + 1, j + 1)], [ix(i, j), ix(i + 1, j + 1), ix(i, j + 1)]]) this.tri(id, G[t[0]], G[t[1]], G[t[2]], uv(t[0]), uv(t[1]), uv(t[2]), o.flat ? null : t.map(k => Nn[k]));
    return id; }
  /** Turned shape: profile is [radius, height] pairs going up. */
  lathe(mat, prof, o = {}) { const n = o.n || 18, L = [0]; for (let i = 1; i < prof.length; i++) L.push(L[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1])); const R = Math.max(...prof.map(p => p[0])), sx = o.sx || 1, sz = o.sz || 1;
    return this.sheet(mat, n, prof.length - 1, (u, v) => { const k = Math.round(v * (prof.length - 1)), t = -u * Math.PI * 2; return [Math.cos(t) * prof[k][0] * sx, prof[k][1], Math.sin(t) * prof[k][0] * sz]; }, { loop: 1, size: [R * 6.28, L.at(-1)], two: 1, ...o }); }
  cyl(mat, r, h, o = {}) { const r2 = o.r2 ?? r; return this.lathe(mat, [[0, 0], [r * .98, 0], [r, .001], [(r + r2) / 2, h / 2], [r2, h - .001], [r2 * .98, h], [0, h]], { ...o }); }
  ball(mat, rx, ry, rz, o = {}) { const p = []; for (let i = 0; i <= 10; i++) { const t = (i / 10 - .5) * Math.PI; p.push([Math.cos(t) * rx, Math.sin(t) * ry]); } return this.lathe(mat, p, { sz: (rz ?? rx) / rx, ...o }); }
  tube(mat, pts, r, o = {}) { const n = pts.length - 1; let len = 0; for (let i = 0; i < n; i++) len += Math.hypot(...sub(pts[i + 1], pts[i]));
    return this.sheet(mat, o.n || 7, n, (u, v) => { const i = Math.round(v * n), d = norm(sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)])), up = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0], s = norm(cross(d, up)), t = cross(s, d), a = u * 6.2832, q = typeof r === 'function' ? r(v) : r; return add(pts[i], add(mul(s, Math.cos(a) * q), mul(t, Math.sin(a) * q))); }, { loop: 1, size: [.1, len], two: 1, ...o }); }
  rope(pts, r = .012, o = {}) { return this.tube('rope', pts, r, { ink: 0, ...o }); }
  /** Hanging line between two points. */
  sag(a, b, drop, n = 16) { return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [mix(a[0], b[0], t), mix(a[1], b[1], t) - drop * 4 * t * (1 - t), mix(a[2], b[2], t)]; }); }
  /** Flat outline [x,y] pushed back by depth. Convex or star-shaped about its middle. */
  slab(mat, pts, d, o = {}) { const id = this.obj(mat, o), c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]), sw = o.grain === 1 ? p => [p[1], p[0]] : p => [p[0], p[1]];
    let l = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], e = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.tri(id, [...c, -d / 2], [...b, -d / 2], [...a, -d / 2], sw(c), sw(b), sw(a)); this.tri(id, [...c, d / 2], [...a, d / 2], [...b, d / 2], sw(c), sw(a), sw(b));
      this.quad(id, [...a, -d / 2], [...b, -d / 2], [...b, d / 2], [...a, d / 2], [l, 50], [l + e, 50], [l + e, 50 + d], [l, 50 + d]); l += e; }
    return id; }
  light(l) { l.p = l.p && this.pt(l.p); this.lights.push({ warm: 1, r: 2.5, ...l }); }
}

// ---- ray casting -------------------------------------------------------------------------------
function build(sc) {
  const n = sc.O.length, P = new Float64Array(sc.P), idx = new Uint32Array(n).map((_, i) => i), cen = new Float64Array(n * 3), lo = new Float64Array(n * 3), hi = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = P[i * 9 + k], b = P[i * 9 + 3 + k], c = P[i * 9 + 6 + k]; lo[i * 3 + k] = Math.min(a, b, c); hi[i * 3 + k] = Math.max(a, b, c); cen[i * 3 + k] = (lo[i * 3 + k] + hi[i * 3 + k]) / 2; }
  const box = [], node = [], make = (s, e) => { const me = node.length / 3; node.push(0, 0, 0); const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], c = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = s; i < e; i++) for (let k = 0; k < 3; k++) { const t = idx[i] * 3 + k; if (lo[t] < b[k]) b[k] = lo[t]; if (hi[t] > b[k + 3]) b[k + 3] = hi[t]; if (cen[t] < c[k]) c[k] = cen[t]; if (cen[t] > c[k + 3]) c[k + 3] = cen[t]; }
    box.push(...b); const ext = [c[3] - c[0], c[4] - c[1], c[5] - c[2]], ax = ext.indexOf(Math.max(...ext));
    if (e - s <= 4 || ext[ax] < 1e-9) { node[me * 3] = s; node[me * 3 + 1] = e - s; return me; }
    const m = (c[ax] + c[ax + 3]) / 2; let i = s, j = e - 1; while (i <= j) { if (cen[idx[i] * 3 + ax] < m) i++; else { const t = idx[i]; idx[i] = idx[j]; idx[j] = t; j--; } } if (i === s || i === e) i = (s + e) >> 1;
    make(s, i); node[me * 3 + 2] = make(i, e); return me; }; make(0, n);
  const B = new Float64Array(box), Nd = new Int32Array(node), st = new Int32Array(128), O = sc.O, UV = new Float64Array(sc.UV), objs = sc.objs, hit = { t: 0, i: -1, u: 0, v: 0 };
  // any=true stops at the first thing in the way (shadow rays)
  return { hit, P, UV, N: new Float64Array(sc.N), cast(ox, oy, oz, dx, dy, dz, tmax, any) {
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; let sp = 1, best = tmax; st[0] = 0; hit.i = -1;
    while (sp) { const q = st[--sp], b = q * 6; let a = (B[b] - ox) * ix, c = (B[b + 3] - ox) * ix, t0 = a < c ? a : c, t1 = a < c ? c : a; a = (B[b + 1] - oy) * iy; c = (B[b + 4] - oy) * iy; if (a > c) { const t = a; a = c; c = t; } if (a > t0) t0 = a; if (c < t1) t1 = c; a = (B[b + 2] - oz) * iz; c = (B[b + 5] - oz) * iz; if (a > c) { const t = a; a = c; c = t; } if (a > t0) t0 = a; if (c < t1) t1 = c;
      if (t0 > t1 || t1 < 0 || t0 > best) continue; const cnt = Nd[q * 3 + 1];
      if (!cnt) { st[sp++] = Nd[q * 3 + 2]; st[sp++] = q + 1; continue; }
      for (let k = Nd[q * 3], e = k + cnt; k < e; k++) { const i = idx[k], z = i * 9, x0 = P[z], y0 = P[z + 1], z0 = P[z + 2], e1x = P[z + 3] - x0, e1y = P[z + 4] - y0, e1z = P[z + 5] - z0, e2x = P[z + 6] - x0, e2y = P[z + 7] - y0, e2z = P[z + 8] - z0, px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-14 && det < 1e-14) continue;
        const inv = 1 / det, tx = ox - x0, ty = oy - y0, tz = oz - z0, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue; const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t < 1e-4 || t >= best) continue;
        const ob = objs[O[i]]; if (any && (ob.mat.glow || ob.ghost)) continue; if (ob.mat.cut) { const w = 1 - u - v, y = i * 6; if (ob.mat.cut(w * UV[y] + u * UV[y + 2] + v * UV[y + 4], w * UV[y + 1] + u * UV[y + 3] + v * UV[y + 5], ob)) continue; }
        best = t; hit.t = t; hit.i = i; hit.u = u; hit.v = v; if (any) return true; } }
    return hit.i >= 0; } };
}

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const COLD = ['#0b0d20', '#121a38', '#1b2c55', '#27457a', '#3a66a0', '#5e92c4', '#9cc6e2', '#e2f4fb'].map(hex);
const AO = []; for (let i = 0; i < 40; i++) { const y = 1 - (i + .5) / 20, r = Math.sqrt(1 - y * y), a = i * 2.39996; AO.push([Math.cos(a) * r, y, Math.sin(a) * r]); }

export function camera(c) { const yaw = (c.yaw || 0) * Math.PI / 180, F = [Math.sin(yaw), 0, Math.cos(yaw)], R = [Math.cos(yaw), 0, -Math.sin(yaw)], k = Math.tan(c.fov * Math.PI / 360) / (W / 2);
  return { ...c, ray: (x, y) => norm([F[0] + R[0] * (x - W / 2) * k, -(y - H / 2 + (c.shift || 0)) * k, F[2] + R[2] * (x - W / 2) * k]) }; }

export function render(sc, cam, { time = 0, flick = 1 } = {}) {
  const R = build(sc), n = W * H, C = camera(cam), [ex, ey, ez] = cam.p, ob = new Int32Array(n), dep = new Float32Array(n).fill(1e9), nor = new Float32Array(n * 3), pos = new Float32Array(n * 3), lvl = new Float32Array(n), cool = new Float32Array(n), ramp = new Array(n), flat = new Array(n), beam = new Float32Array(n), line = new Uint8Array(n);
  const shade = (P, N) => { let w = 0, c = 0; for (const l of sc.lights) { let d, dist, a = l.I * (l.flick ? 1 + (flick - 1) * l.flick : 1); if (l.dir) { d = mul(l.dir, -1); dist = 60; } else { const v = sub(l.p, P); dist = Math.hypot(...v); d = mul(v, 1 / dist); a *= 1 / (1 + (dist / l.r) ** 2); if (l.cone) { const k = -dot(d, l.cone); if (k < l.cos) a *= l.spill ?? 0; } }
      if (a < .004) continue; if (N) { const k = dot(N, d); if (k <= 0) continue; a *= l.wrap ? k * .6 + .4 : k; } const s = l.p ? l.near || .03 : .03; if (l.hard !== 0 && R.cast(P[0], P[1], P[2], d[0], d[1], d[2], dist - s, true)) continue; if (l.warm) w += a; else c += a; } return [w, c]; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, D = C.ray(x + .5, y + .5), ok = R.cast(ex, ey, ez, D[0], D[1], D[2], 1e6);
    const h = R.hit, t = ok ? h.t : 40; if (!ok) { flat[i] = sc.sky(D, time); } else {
      const k = h.i, u = h.u, v = h.v, w = 1 - u - v, o = sc.objs[sc.O[k]], m = o.mat, P = [ex + D[0] * t, ey + D[1] * t, ez + D[2] * t], z = k * 9, N0 = R.N, q = k * 6;
      let N = norm([w * N0[z] + u * N0[z + 3] + v * N0[z + 6], w * N0[z + 1] + u * N0[z + 4] + v * N0[z + 7], w * N0[z + 2] + u * N0[z + 5] + v * N0[z + 8]]); if (dot(N, D) > 0) N = mul(N, -1);
      const U = w * R.UV[q] + u * R.UV[q + 2] + v * R.UV[q + 4], V = w * R.UV[q + 1] + u * R.UV[q + 3] + v * R.UV[q + 5];
      ob[i] = sc.O[k]; dep[i] = t; nor.set(N, i * 3); pos.set(P, i * 3); const tx = m.tex ? m.tex(U, V, { o, seed: o.seed, end: sc.E[k], N, P, time, D, sc }) : 0, s = typeof tx === 'object' ? tx : { s: tx };
      if (m.glow || s.flat) { flat[i] = s.flat || m.ramp[clamp(Math.round(m.glow + (s.s || 0)), 0, 7)]; } else {
        const S = [P[0] + N[0] * .004, P[1] + N[1] * .004, P[2] + N[2] * .004]; let a = 0, b = 0; for (const d of AO) { const k = dot(d, N); if (k <= .05) continue; b += k; if (!R.cast(S[0], S[1], S[2], d[0], d[1], d[2], .45, true)) a += k; } a /= b || 1;
        const [lw, lc] = shade(S, N), am = sc.ambient * (.35 + .65 * a) * (1 + .25 * N[1]), L = lw + lc + am; let p = 7.6 * (1 - Math.exp(-L * 1.15)) + (a - 1) * .7;
        if (m.spec) for (const l of sc.lights) { const d = l.dir ? mul(l.dir, -1) : norm(sub(l.p, P)), hh = norm(sub(d, D)); if (dot(hh, N) > m.spec) p += 2.4 * Math.min(1, l.I); }
        lvl[i] = p + (s.s || 0) * (.45 + Math.min(.75, p * .16)) + o.tone + (noise(P[0] * 26 + P[2] * 17, P[1] * 26 + P[2] * 9, 5) - .5) * .55; cool[i] = (lc + am * (sc.coolAmbient ?? .08)) / (L + .001); ramp[i] = s.ramp || m.ramp; line[i] = s.line ? 1 : 0; } }
    for (const l of sc.lights) if (l.shaft) { let g = 0; const K = 26, far = Math.min(t, l.reach || 9); for (let s = 0; s < K; s++) { const q = (s + .5) / K * far, P = [ex + D[0] * q, ey + D[1] * q, ez + D[2] * q]; let d, dist; if (l.dir) { d = mul(l.dir, -1); dist = 60; if (l.box && (P[0] < l.box[0] || P[0] > l.box[1] || P[2] < l.box[2] || P[2] > l.box[3] || P[1] > l.box[4])) continue; } else { const v = sub(l.p, P); dist = Math.hypot(...v); if (dist > (l.shaftR || 3)) continue; d = mul(v, 1 / dist); if (l.cone && -dot(d, l.cone) < l.cos) continue; } if (!R.cast(P[0], P[1], P[2], d[0], d[1], d[2], dist - .05, true)) g += far / K; } beam[i] += Math.min(1.5, Math.round(g * l.shaft * 2.5) / 2.5); } }
  // ink lines and lit edges
  const out = new Uint8Array(n * 4), E = new Float32Array(n), ink = new Uint8Array(n);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, o = sc.objs[ob[i]]; if (!o || flat[i]) continue; const inky = o.ink ?? o.mat.ink ?? 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X;
      if (ob[j] !== ob[i]) { const near = dep[i] < dep[j] - .012 || (Math.abs(dep[i] - dep[j]) <= .012 && ob[i] < ob[j]), jo = sc.objs[ob[j]]; if (inky && near && !(jo && jo.mat.glow && dep[j] < dep[i])) ink[i] = Math.max(ink[i], dep[j] - dep[i] > .06 || !jo ? 2 : 1); continue; }
      const a = i * 3, b = j * 3, nd = nor[a] * nor[b] + nor[a + 1] * nor[b + 1] + nor[a + 2] * nor[b + 2];
      if (Math.abs(dep[i] - dep[j]) > .07 + dep[i] * .02 && nd > .2 && dep[i] < dep[j] && inky) { const pl = (pos[b] - pos[a]) * nor[a] + (pos[b + 1] - pos[a + 1]) * nor[a + 1] + (pos[b + 2] - pos[a + 2]) * nor[a + 2]; if (pl < -.05) ink[i] = Math.max(ink[i], 1); }
      if (nd < .8 && !o.mat.soft) { const cv = (pos[b] - pos[a]) * (nor[b] - nor[a]) + (pos[b + 1] - pos[a + 1]) * (nor[b + 1] - nor[a + 1]) + (pos[b + 2] - pos[a + 2]) * (nor[b + 2] - nor[a + 2]); if (cv > 0) { if (lvl[i] >= lvl[j] - .2) E[i] = Math.max(E[i], 1.1); } else if (lvl[i] <= lvl[j]) E[i] = -1.2; } } }
  for (let i = 0; i < n; i++) { let c; if (flat[i]) { c = flat[i]; if (beam[i]) c = c.map((v, k) => mix(v, [255, 226, 130][k], beam[i] * .2)); } else { const cap = sc.objs[ob[i]].cap; let p = lvl[i]; if (cap && p > cap) p = cap + (p - cap) * .35; p += E[i] + beam[i] * 1.15; if (line[i]) p = Math.min(p - 2.2, 3); if (ink[i]) p = ink[i] === 2 ? Math.min(1.2, p * .22) : Math.min(2, p * .38); p = clamp(Math.floor(p), 0, 7); const f = Math.round(cool[i] * 4) / 4 * .78; c = f ? ramp[i][p].map((v, k) => mix(v, COLD[p][k], f)) : ramp[i][p]; }
    out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255; }
  return { rgba: out, ob, groups: sc.objs.map(o => o && o.group) };
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
export function png(file, rgba, w = W, h = H) { const px = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h), index = new Map(); for (const c of px) if (!index.has(c)) index.set(c, index.size);
  const few = index.size <= 256, size = few ? 1 : 4, raw = Buffer.alloc((w * size + 1) * h); for (let y = 0; y < h; y++) { const row = y * (w * size + 1) + 1; if (few) for (let x = 0; x < w; x++) raw[row + x] = index.get(px[y * w + x]); else Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, row); }
  const colors = Buffer.from([...index.keys()].flatMap(c => [c & 255, c >> 8 & 255, c >> 16 & 255])), clear = Buffer.from([...index.keys()].map(c => c >>> 24));
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ c >>> 8; const l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(d.length); e.writeUInt32BE((c ^ -1) >>> 0); return Buffer.concat([l, b, e]); };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = few ? 3 : 6; writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), ...(few ? [chunk('PLTE', colors), chunk('tRNS', clear)] : []), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])); }
export const up = (rgba, k, x0 = 0, y0 = 0, w = W, h = H) => { const o = new Uint8Array(w * h * k * k * 4); for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) { const s = ((y0 + (y / k | 0)) * W + x0 + (x / k | 0)) * 4, d = (y * w * k + x) * 4; for (let c = 0; c < 4; c++) o[d + c] = rgba[s + c]; } return o; };
