// Outside: the jetty at dusk, the shack front on the right, the boat tied up, the sea going on for ever.
import { P, dusk, hour } from '../props.mjs';
import { mat, MATS, RAMP, hex } from '../materials.mjs';
import { fbm, noise, mix, clamp, hash } from '../engine.mjs';
const SEA = ['0b1a3a', '10264e', '173c66', '21567c', '35748f', '5f9aa0', 'e0a35c', 'ffdc78'].map(h => hex('#' + h));
const MORNING_SEA = ['1f5f86', '2c7799', '3d90aa', '5aabb6', '84c6c2', 'b4ddd0', 'ffe9b4', 'fffbe6'].map(h => hex('#' + h));
mat('sea', 'blue', (a, b, c) => { const [x, , z] = c.P, d = Math.hypot(x, z), t = c.time * .4, k = 1 + d * .05, w = noise(x * 1.5 / k, z * 4.2 / k + t, 3) * .6 + noise(x * 4 / k, z * 11 / k - t, 5) * .4, az = Math.atan2(c.D[0], c.D[2]), sun = Math.abs(az + .22); let i = 1.1 + Math.min(2.6, d * .07) + (w - .5) * 5; if (sun < .045 + .5 / (1 + d * .2) * .3 && w > .55) i = w > .64 ? 7 : 6; const gl = Math.hypot((x - .1) * .8, (z - 5.5) * .35); if (!hour.morning && gl < 1 && w > .56 && x < .5) i = Math.max(i, w > .66 ? 7 : 6); return { flat: (hour.morning ? MORNING_SEA : SEA)[clamp(Math.floor(i), 0, 7)] }; }, { ink: 0 });
const FONT = {"N":"101 111 111 111 101","O":"111 101 101 101 111","B":"110 101 110 101 110","I":"1 1 1 1 1","L":"100 100 100 100 111","S":"111 100 111 001 111"};
const bits = ['NO', 'BILLS'].map(t => { const g = [...t].map(c => FONT[c].split(' ')); return [0, 1, 2, 3, 4].map(r => g.map(k => k[r]).join('0')); });
mat('sign', 'pale', (a, b, c) => { const px = .046, r = Math.floor((b - .045) / px), l = r < 5 ? 0 : r > 5 ? 1 : 2, row = bits[l]?.[l ? r - 6 : r], n = row ? Math.floor((a - c.o.w / 2) / px + row.length / 2) : -1; return row && row[n] === '1' ? { line: 1, s: -3 } : (fbm(a * 4, b * 26, 1) - .5) * 1.6; });
export const daylight = { ambient: 2.1, sun: .95, cool: .3 };
export const cam = { p: [-.55, 1.75, -3.1], yaw: 5, fov: 74, shift: 12 };
export default function (s) {
  s.sky = dusk(-.22, { land: -.62, moon: [-.6, .33, .087] }); s.ambient = .3; s.coolAmbient = .5;
  { const id = s.obj('sea', { ink: 0 }); s.quad(id, [-90, -.75, -4], [90, -.75, -4], [90, -.75, 160], [-90, -.75, 160], [0, 0], [1, 0], [1, 1], [0, 1]); }
  // jetty deck running out to sea, with the porch deck in front of the shack
  P.planks(s, 'grey', -1.5, .5, -3, 7.2, { tone: -1.2, along: 'x', bw: .2, wob: .008 }); P.planks(s, 'grey', .5, 4.4, -3, 4.9, { tone: -1.2, along: 'x', bw: .2, wob: .008 });
  for (const x of [-1.4, .4]) for (let z = -1; z < 7.6; z += 2) s.at(x + (x < 0 ? -.12 : (z > 4.8 ? .12 : 9)), -2, z, () => { s.cyl('dark', .1, 2.45 + (z === 5 ? .25 : 0), { n: 10 }); s.at(0, 2.46 + (z === 5 ? .25 : 0), 0, () => s.cyl('grey', .11, .03, { n: 10 })); s.at(0, 2.18, 0, () => { for (let i = 0; i < 3; i++) s.at(0, i * .04, 0, () => s.cyl('rope', .115, .035, { n: 12, ink: 0 })); }); });
  s.at(-1.5, -.2, 2, () => s.box('grey', .08, .17, 10.3)); s.at(.5, -.2, 6, () => s.box('grey', .08, .17, 2.4)); s.at(-.5, -.2, 7.2, () => s.box('grey', 2, .17, .08));
  for (let z = -1; z < 5; z += 2) s.rope(s.sag([-1.52, .38, z], [-1.52, .38, z + 2], .16), .02);
  // the shack: side wall faces the jetty
  s.at(1.3, 0, 2.1, { ry: 90 }, () => { // local x runs toward the viewer, wall faces -x
    const d = [.35, 1.27, .0, 2.05], w = [-1.9, -.75, 1.0, 1.95], L = -2.75, E = 4.2; for (let y = 0; y < 2.75; y += .17) { let x = L; while (x < E) { let l = Math.min(E - x, 1.2 + s.rnd() * 1.5); const cuts = [d, w].filter(h => y + .085 > h[2] && y + .085 < h[3]).sort((a, b) => a[0] - b[0]); let a = x; const e = x + l; const put = (p, q) => { if (q - p > .02) s.at((p + q) / 2, y, 0, { rx: -4 }, () => s.box('paintTeal', q - p - .006, .178, .025, { grain: 0 })); }; for (const c of cuts) { if (c[1] <= a || c[0] >= e) continue; put(a, Math.max(a, c[0])); a = Math.max(a, c[1]); } if (a < e) put(a, e); x = e; } }
    s.named('main', () => s.at(.81, 0, -.0, () => P.door(s, .9, 2.02, 'paintRed', { port: true, side: -1 })));
    s.at(-1.325, 1.0, -.02, () => { P.window(s, 1.15, .95, { nx: 3, ny: 2, mat: 'paintWhite' }); for (const k of [-1, 1]) s.at(k * .83, -.02, -.04, () => { P.boards(s, 'paintRed', -.2, .2, 1.0, { bw: .14, d: .03 }); for (const y of [.18, .75]) s.at(0, y, -.025, () => s.box('paintRed', .4, .07, .02)); }); s.at(0, -.28, -.16, () => { s.box('wood', 1.2, .2, .24); for (let i = 0; i < 15; i++) s.at(-.52 + i * .075, .17, -.02 + (i % 2) * .05, () => { s.ball('green', .045, .08, .05); if (i % 3) s.at(0, .1, -.02, () => s.ball(i % 2 ? 'red' : 'gold', .032, .03, .032, { ink: 0 })); }); }); });
    s.at(-1.325, 1.0, .06, () => { const id = s.obj('lit', { ink: 0 }); s.quad(id, [-.6, 0, .1], [.6, 0, .1], [.6, 1, .1], [-.6, 1, .1], [0, 0], [1.2, 0], [1.2, 1], [0, 1]); s.at(-.42, 0, .0, () => P.curtain(s, 'gold', .3, .95, -1)); s.at(.42, 0, 0, () => P.curtain(s, 'gold', .3, .95, 1)); });
    s.at(.81, 1.35, .08, () => { const id = s.obj('lit', { ink: 0 }); s.quad(id, [-.16, 0, 0], [.16, 0, 0], [.16, .36, 0], [-.16, .36, 0], [0, 0], [.3, 0], [.3, .3], [0, .3]); });
    s.at(1.72, .62, -.02, () => P.ring(s, .2)); s.at(.0, .0, -.02, () => { }); s.at(1.89, 1.5, -.06, () => { s.sheet('sign', 2, 2, (u, v) => [(u - .5) * .9, (.5 - v) * .59, -.03], { size: [.9, .59], w: .9, h: .59 }); for (const x of [-.4, .4]) for (const y of [-.25, .25]) s.at(x, y, -.035, () => s.ball('iron', .015, .015, .01)); });
    s.at(L, 0, -.02, () => s.box('paintWhite', .14, 2.75, .12)); s.at(2.45, .0, -.12, { rz: 3 }, () => { }); s.at(2.84, 1.5, -.0, () => { for (let i = 0; i < 3; i++) s.at(i * .36 - .2, (i % 2) * .2, -.14, () => { P.buoy(s, ['red', 'paintBlue', 'gold'][i], .13); s.rope([[0, .18, 0], [0, .5, .08]], .01); }); });
    // porch roof
    s.at(0, 2.72, 0, { rx: 20 }, () => { for (let r = 0; r < 4; r++) { let x = L - .2; while (x < E) { const q = .2 + s.rnd() * .14; s.at(x + q / 2, .0 + (3 - r) * .0 + .02 + r * .012, -1.28 + r * .33, { rx: -3 }, () => s.box('dark', q - .012, .025, .4, { grain: 2 })); x += q; } } for (let x = L; x < E; x += .9) s.at(x, -.1, -.68, () => s.box('grey', .08, .1, 1.38)); s.at(.7, -.1, -1.36, () => s.box('grey', E - L + .2, .13, .08, { grain: 0 })); });
    for (const x of [L + .1]) s.at(x, 0, -1.22, () => s.box('grey', .12, 2.25, .12, { wob: .012 }));
    s.at(.15, 1.72, -1.02, () => P.lantern(s, { I: 1.55, r: 2.3, chain: .2, cone: .6, shaft: .6 })); 
    // bench and clutter under the window
    s.at(-1.35, 0, -.34, () => { s.at(0, .42, 0, () => s.box('paintBlue', 1.3, .045, .36)); for (const x of [-.55, .55]) s.at(x, 0, 0, () => s.box('paintBlue', .06, .42, .3)); s.at(.42, .465, 0, () => P.jar(s, 'glassAmber', .2)); s.at(-.35, .465, 0, { ry: 30 }, () => P.stack(s, 2)); });
    s.at(-.35, 0, -.25, () => P.barrel(s, .72, .24)); s.at(1.62, 0, -.3, () => { P.boot(s, 'green', .34); s.at(.18, 0, .04, { ry: 15 }, () => P.boot(s, 'green', .34)); }); s.at(2.55, 0, -.4, { ry: 6 }, () => { P.crate(s, .7, .38, .45); s.at(.04, .38, 0, { ry: -10 }, () => P.crate(s, .55, .32, .4)); });
  });
  // gable end seen past the corner
  s.at(1.3, 0, 4.86, () => { });
  s.at(1.3, 1.55, 2.0, { ry: 90 }, () => s.at(-1.3, 0, .1, () => s.light({ p: [0, 0, -.35], I: .55, r: 1.1, flick: .3 })));
  // the boat
  s.named('sail', () => s.at(-2.75, -.72, 4.1, { ry: -84, rz: 1 }, () => { const hull = (u, v) => { const x = (u - .5) * 4.3, b = .88 * (1 - Math.max(0, (u - .45) / .55) ** 2.4) * (1 - .25 * Math.max(0, .4 - u)), a = (v - .5) * Math.PI, sh = Math.sin(a); return [x, -.25 + .98 * (1 - Math.cos(a) ** .55) + .5 * Math.max(0, u - .5) ** 1.8 * 1.6, Math.sign(sh) * Math.abs(sh) ** .6 * b]; }; const M = ['paintWhite', 'paintRed', 'paintRed', 'dark', 'dark', 'dark', 'dark', 'paintRed', 'paintRed', 'paintWhite']; for (let i = 0; i < 10; i++) s.sheet(M[i], 26, 2, (u, v) => hull(u, (i + v) / 10), { size: [4.3, .25] }); for (const e of [0, 1]) s.tube('wood', Array.from({ length: 21 }, (_, i) => hull(i / 20, e)), .045); s.at(-2.15, 0, 0, { ry: 90 }, () => s.slab('paintRed', Array.from({ length: 11 }, (_, i) => hull(0, i / 10)).map(p => [-p[2], p[1]]), .05));
    s.sheet('grey', 20, 8, (u, v) => { const p = hull(u, 0), y = p[1] - .2; return [p[0], y, mix(-1, 1, v) * Math.abs(p[2]) * .95]; }, { size: [4.3, 1.7] });
    // wheelhouse
    s.at(-.45, .45, 0, () => { for (const [x, z, a, b] of [[-.55, 0, .04, 1.05], [.55, 0, .04, 1.05]]) s.at(x, 0, z, () => s.box('paintWhite', a, .55, b, { grain: 1 })); for (const z of [-.52, .52]) s.at(0, 0, z, () => s.box('paintWhite', 1.1, .55, .04, { grain: 0 })); for (const x of [-.55, 0, .55]) for (const z of [-.52, .52]) s.at(x, .5, z, () => s.box('paintWhite', .07, .5, .07)); s.at(0, 1.0, 0, () => s.box('paintBlue', 1.4, .07, 1.28, { grain: 0 })); s.at(.1, 1.07, 0, () => { s.cyl('dark', .035, 1.5, { n: 7 }); s.at(0, 1.42, 0, () => s.ball('flame', .05, .06, .05)); s.light({ p: [0, 1.42, 0], I: .4, r: 1, near: .1 }); }); s.rope([[.1, 2.45, 0], [2.4, .55, 0]], .012); s.rope([[.1, 2.45, 0], [-1.65, .35, 0]], .012); s.at(-.35, .3, -.56, () => P.ring(s, .15)); });
    s.at(1.15, .5, .1, () => P.crate(s, .5, .3, .45)); s.at(-1.5, .48, 0, () => P.coil(s, .25, 4)); s.at(-.45, .95, 0, () => s.box('lit', 1.02, .5, .96, { ink: 0 })); s.at(-1.0, .95, 0, () => s.box('paintWhite', .05, .5, .05)); s.at(-1.0, 1.28, 0, () => s.box('paintWhite', .045, .04, 1.0)); s.light({ p: [-1.35, 1.2, 0], I: .75, r: .9 }); }));
  s.rope(s.sag([-1.52, .38, 5], [-2.6, .28, 5.9], .12), .02); s.rope(s.sag([-1.52, .38, 3], [-2.1, .2, 2.2], .1), .02);
  // pots, nets and crates on the deck
  const pot = () => { s.at(0, 0, 0, () => s.box('wood', .7, .04, .42)); for (const x of [-.33, 0, .33]) s.tube('pale', Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return [x, .03 + Math.sin(a) * .34, -Math.cos(a) * .2]; }), .016, { n: 5 }); s.sheet('net', 10, 10, (u, v) => { const a = Math.PI * v; return [(u - .5) * .68, .03 + Math.sin(a) * .335, -Math.cos(a) * .196]; }, { size: [.68, .8], k: 6.5, thin: .09 }); };
  s.at(-1.05, .02, 1.5, { ry: 14 }, () => { pot(); s.at(.04, .36, .04, { ry: -9 }, pot); }); s.at(-1.02, .02, 2.25, { ry: -20 }, pot);
  s.at(.1, 0, 5.9, () => { P.crate(s, .5, .36, .4); s.at(0, .36, 0, () => P.buoy(s, 'red', .12)); }); s.at(-1.1, .01, .25, () => P.coil(s, .24, 4)); s.at(-.72, 0, 5.4, () => P.bucket(s, 'pewter', .28, .15));
  s.at(-.95, 0, 6.9, () => { s.cyl('grey', .05, 1.9, { n: 8 }); s.at(.16, 1.7, 0, () => { s.at(-.1, .2, 0, () => s.box('iron', .35, .03, .03)); P.lantern(s, { I: 1.1, r: 1.6, chain: 0, cone: 0 }); }); });
  // a gull with opinions
  s.at(-1.0, .8, 1.5, { ry: -150, s: 1.35 }, () => { s.at(0, .1, 0, { rz: 16 }, () => { s.ball('china', .15, .075, .075, { tone: 2 }); s.at(-.03, .03, 0, () => s.ball('pewter', .13, .055, .083, { tone: 1.2 })); s.at(-.17, .02, 0, () => s.box('ink', .1, .025, .04)); }); s.at(.13, .2, 0, () => { s.ball('china', .052, .055, .05, { tone: 2 }); s.at(.07, -.005, 0, () => s.ball('gold', .04, .013, .014)); for (const z of [-.046, .046]) s.at(.02, .015, z, () => s.ball('ink', .01, .01, .006, { ink: 0 })); }); for (const z of [-.03, .03]) s.at(.01, -.06, z, () => s.cyl('gold', .007, .1, { n: 5 })); });
  if (hour.morning) { s.lights.length = 0; for (const o of s.objs) if (o?.mat === MATS.lit) o.mat = MATS.shade; }
  s.light({ dir: hour.morning ? [.62, -.55, .1] : [.2, -.34, -.92], I: .34, warm: 0 });
}
