// The front room: stove, table, sink under the window, front door, ladder to the loft, doorway to the workshop.
import { P, dusk } from '../props.mjs';
import { mat, RAMP, hex } from '../materials.mjs';
import { fbm, noise } from '../engine.mjs';
mat('rugMain', 'red', (a, b, c) => { const W = c.o.w, H = c.o.h, e = Math.min(a, W - a, b, H - b), x = a - W / 2, y = b - H / 2, n = (fbm(a * 14, b * 14, 2) - .5) * 1.2, r = Math.hypot(x / 1.5, y); if (e > .05 && e < .09) return { ramp: RAMP.blue, s: n }; if ((e > .09 && e < .115) || (e > .15 && e < .165)) return { ramp: RAMP.gold, s: n - .6 }; if (Math.abs(r - .32) < .018) return { ramp: RAMP.gold, s: n - .6 }; if (r < .3) { const k = Math.hypot(x / 1.5, y), t = Math.atan2(y, x / 1.5); return { ramp: Math.sin(t * 8) * .07 + .17 > k ? RAMP.gold : RAMP.blue, s: n - (k < .05 ? 2 : .5) }; } return n; }, { soft: 1 });
mat('hole', 'teal', (a, b, c) => Math.floor((c.P[2] - .17) * 14) * .75 - 4.6 + ((c.P[0] * 8) % 1 < .14 ? -1 : 0), { glow: 4 });
export const daylight = { window: [.23, 1.75, 2.5], ambient: 2.2, sun: 3, cool: .25 };
export const cam = { p: [.25, 1.62, -2.55], yaw: -1.5, fov: 77, shift: 58 };
/** open = the rug is rolled back and the hatch to the cellar is up. */
export default function (s, open) {
  s.sky = dusk(.12, { land: -.5, low: 0 }); s.ambient = .24;
  const X = 2.9, Z = 3.1, H = 2.75;
  s.at(0, -.12, 0, () => s.box('ink', 9, .05, 12));
  P.planks(s, 'wood', -X, X, -2.4, Z, { tone: -.9 });
  P.planks(s, 'dark', -X, X, -2.4, Z, { y: H + .04, along: 'x', bw: .22, hole: [-2.9, -1.95, .3, 1.5] });
  for (const z of [-.3, 1.7]) P.beam(s, [-X, H - .1, z], [X, H - .1, z], .2, 'wood', { h: .22 });
  P.beam(s, [.55, H - .11, -2.4], [.55, H - .11, Z], .2, 'wood', { h: .2 });
  // back wall
  s.at(0, 0, Z, () => {
    const win = [-.32, .78, 1.13, 2.13]; P.wall(s, 'plaster', -X, X, 0, H + .3, [win, [1.45, 2.35, 0, 2.05]]);
    s.at(0, 0, -.03, () => { P.boards(s, 'wood', -.62, 1.3, .95, { bw: .15 }); });
    for (const x of [-.72, 1.18, 2.72]) s.at(x, 0, -.05, () => s.box('wood', .19, H, .16, { wob: .03 }));
    P.beam(s, [1.2, 1.95, -.08], [1.75, 2.6, -.08], .13); P.beam(s, [-.7, 2.0, -.08], [-.25, 2.62, -.08], .13);
    s.at(0, H - .24, -.06, () => s.box('wood', 2 * X, .22, .18, { wob: .025 }));
    s.at(.23, 1.13, 0, () => { P.window(s, 1.1, 1, { nx: 3, ny: 2 }); s.at(0, 1.13, -.1, () => P.rod(s, 1.62)); s.at(-.77, -.02, -.1, () => P.curtain(s, 'gold', .5, 1.12, -1, { tie: .4 })); s.at(.77, -.02, -.1, () => P.curtain(s, 'gold', .5, 1.12, 1, { tie: .4 }));
      for (const [x, f] of [[-.3, () => P.bottle(s, 'glassGreen', .24, .04)], [-.18, () => P.float(s, .06)], [.34, () => { s.cyl('clay', .05, .09, { r2: .065 }); for (let i = 0; i < 7; i++) s.at(0, .08, 0, { ry: i * 51, rz: 22 + i * 3 }, () => s.at(0, .07, 0, () => s.ball('green', .016, .08, .008))); }]]) s.at(x, 0, -.14, f); });
    // front door
    s.named('door', () => s.at(1.9, 0, .03, () => P.door(s, .9, 2.05, 'paintBlue', { port: true, side: -1 })));
    s.at(1.9, 0, -.25, () => { s.at(0, 0, -.1, () => s.sheet('sack', 8, 6, (u, v) => [(u - .5) * .8, .015, (v - .5) * .42], { size: [.8, .42] })); });
    s.at(1.78, .012, -.52, { ry: 14 }, () => P.note(s, .24, .16));
    s.at(1.9, 2.42, -.02, () => P.plaque(s, .42));
  });
  // hearth
  s.at(-1.85, 0, Z - .5, () => {
    const keep = (x, y) => !(Math.abs(x) < .5 && y < 1.02 + .26 * Math.sqrt(Math.max(0, 1 - (x / .5) ** 2)) * 1); P.stones(s, -.95, .95, 0, H - .05, { keep, row: .24, d: .1 });
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + .5) / 9; s.at(Math.cos(a) * .6, 1.0 + Math.sin(a) * .36, -.06, { rz: a * 57.3 - 90 }, () => P.stone(s, 0, 0, .2, .22, .1, .3)); }
    s.at(.95, 0, .25, { ry: -90 }, () => P.stones(s, -.25, .25, 0, H - .05, { row: .24, d: .05 }));
    s.at(0, 0, .48, () => P.stones(s, -.6, .6, 0, 1.5, { row: .2, d: .05, tone: -1.5 })); for (const k of [-1, 1]) s.at(k * .52, 0, .25, () => s.box('mortar', .05, 1.3, .5));
    s.at(0, 1.5, -.16, () => { s.box('wood', 2.02, .11, .34, { wob: .03 }); s.at(-.72, .11, -.02, () => P.jug(s, 'clay', .3)); s.at(-.42, .11, 0, () => P.jug(s, 'glassBlue', .22)); s.at(-.15, .11, .02, () => { s.box('dark', .24, .3, .12); s.at(0, .17, -.065, () => s.at(0, 0, 0, { rx: -90 }, () => s.cyl('linen', .085, .012))); s.at(0, .17, -.08, () => { s.at(0, .0, 0, () => s.box('ink', .01, .065, .004, { ink: 0 })); s.at(.02, .0, 0, () => s.box('ink', .05, .01, .004, { ink: 0 })); }); s.at(0, .3, 0, () => s.slab('dark', [[-.16, 0], [.16, 0], [0, .11]], .14)); }); s.at(.2, .11, 0, () => P.candle(s, .14, { I: .45, r: .7 })); s.at(.33, .11, .02, () => P.candle(s, .07, { lit: false })); s.at(.55, .11, 0, () => P.jar(s, 'glassAmber', .2, .06)); s.at(.73, .11, .02, () => P.jar(s, 'glassGreen', .26, .065)); });
    s.at(.05, 2.05, -.11, () => P.oval(s, .42, .54, 'wood', 'glassTeal'));
    s.at(-.6, 2.0, -.12, () => P.paper(s, .2, .26, 6)); s.at(.62, 2.1, -.12, () => P.paper(s, .17, .24, -5));
    // pot-bellied stove
    s.at(0, 0, -.02, () => { for (const a of [45, 135, 225, 315]) s.at(Math.cos(a / 57.3) * .2, 0, Math.sin(a / 57.3) * .2, () => s.box('iron', .05, .14, .05)); s.lathe('iron', [[0, .13], [.27, .13], [.28, .18], [.22, .22], [.29, .36], [.3, .48], [.24, .62], [.28, .66], [.28, .7], [0, .7]], { n: 20 }); s.at(.0, .7, .1, () => s.cyl('iron', .07, .9)); s.at(0, .3, -.285, { rx: 2 }, () => { s.box('iron', .27, .22, .03); for (let i = 0; i < 4; i++) s.at(-.081 + i * .054, .035, -.018, () => s.box('ember', .034, .15, .01, { ink: 0 })); });
      s.at(-.06, .7, -.1, () => { s.lathe('pewter', [[0, 0], [.1, 0], [.115, .04], [.1, .1], [.05, .13], [.02, .14], [.02, .16], [0, .165]]); s.tube('pewter', [[.09, .05, -.02], [.15, .08, -.03], [.18, .13, -.035]], .015); s.tube('iron', [[-.08, .1, 0], [-.07, .2, 0], [0, .23, 0], [.07, .2, 0], [.08, .1, 0]], .008, { n: 5 }); }); s.light({ p: [0, .38, -.5], I: .95, r: .95, flick: 1.3 }); });
    s.at(0, 0, -.45, () => { for (let i = 0; i < 5; i++) s.at(-.84 + i * .42, 0, 0, () => s.box('stone', .41, .05, .5)); });
    s.at(.68, .05, -.42, () => { s.cyl('iron', .11, .24, { r2: .14 }); for (let i = 0; i < 4; i++) P.beam(s, [0, .1, 0], [(s.rnd() - .5) * .3, .55 + s.rnd() * .1, (s.rnd() - .5) * .2], .05, 'dark', { wob: .01 }); });
    s.at(-.7, .05, -.38, () => { for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) s.at(-.17 + i * .115 + r * .057, .055 + r * .1, 0, { rx: 90 }, () => s.at(0, -.18, 0, () => s.cyl('dark', .055, .36, { n: 9 }))); });
  });
  // sink and counter under the window
  s.at(.23, 0, Z - .36, () => { s.at(0, .86, 0, () => { s.at(-.55, 0, 0, () => s.box('wood', .5, .055, .6, { wob: .008 })); s.at(.6, 0, 0, () => s.box('wood', .42, .055, .6, { wob: .008 })); }); s.at(.04, .68, -.02, () => { s.box('china', .7, .24, .58); s.at(0, .241, .01, () => s.box('stone', .6, .004, .46)); });
    for (const x of [-.78, -.33, .41, .78]) s.at(x, 0, -.24, () => s.box('wood', .07, .86, .07)); P.beam(s, [-.78, .2, 0], [.78, .2, 0], .04, 'wood', { h: .03 }); s.at(0, .5, -.27, () => { }); s.at(-.57, .25, -.05, () => P.crate(s, .36, .24, .36)); s.at(.05, 0, -.05, () => P.bucket(s, 'grey', .3, .17)); s.at(.6, 0, -.06, () => s.sheet('sack', 16, 10, (u, v) => { const a = u * 6.2832, r = .18 * Math.sin(Math.PI * (.12 + v * .78)) * (1 + .12 * Math.sin(u * 30 + v * 4)); return [Math.cos(a) * r, v * .46, Math.sin(a) * r]; }, { loop: 1, size: [1, .5] }));
    s.sheet('blue', 30, 10, (u, v) => [.42 + u * .36, .84 - v * .55, -.3 + .016 * Math.sin(u * 30)], { size: [.4, .5] });
    s.at(.04, .92, .2, () => { s.cyl('brass', .018, .22); s.tube('brass', [[0, .2, 0], [0, .26, -.04], [0, .25, -.11], [0, .2, -.13]], .014); }); s.at(-.62, .915, 0, () => { P.jug(s, 'glassBlue', .24); s.at(.18, 0, -.1, () => P.mug(s)); }); s.at(.58, .915, 0, () => { for (let i = 0; i < 4; i++) s.at(0, i * .017, 0, () => s.cyl('china', .07, .014, { r2: .11 })); }); });
  // right wall, doorway to the workshop
  s.at(X, 0, 1, { ry: 90 }, () => { // local x runs toward the viewer
    const dw = [-.95, -.05, 0, 2.02]; P.wall(s, 'plaster', -2.1, 3.4, 0, H + .3, [dw]); for (const x of [-1.05, .05]) s.at(x, 0, -.03, () => s.box('wood', .2, H - .1, .2, { wob: .03 })); s.at(-.5, 2.02, -.04, () => s.box('wood', 1.3, .2, .2, { wob: .03 }));
    s.named('workshop', () => s.at(-.5, 0, .1, () => { const id = s.obj('ink', { ink: 0 }); void id; }));
    s.at(-1.62, 1.5, 0, () => { for (const x of [-.25, 0, .25]) s.at(x, .2, -.05, () => s.box('dark', .03, .03, .12)); s.at(0, .17, -.01, () => s.box('wood', .72, .1, .03)); s.at(-.2, .2, -.09, () => s.sheet('gold', 24, 16, (u, v) => { const a = (u - .5) * 3.3, r = (.06 + .13 * v ** .6) * (1 + .12 * Math.sin(u * 32)); return [Math.sin(a) * r, -v * .95, .05 - Math.cos(a) * r * .8]; }, { size: [.6, .9] })); s.at(.14, .2, -.1, () => P.hank(s, .5)); });
    s.at(.62, 1.55, 0, () => { P.shelf(s, .8, .2); s.at(0, 0, -.1, () => { P.books(s, -.36, .08); s.at(.2, 0, 0, () => P.jar(s, 'glassTeal', .2)); s.at(.32, 0, 0, () => P.bottle(s, 'glassAmber', .25)); }); });
    s.at(.55, 1.12, 0, () => P.paper(s, .22, .3, -4)); s.at(.84, 1.16, 0, () => P.paper(s, .17, .24, 5));
  });
  // a peek of workshop beyond the doorway
  s.named('workshop', () => { s.at(X + .1, 0, 1.5, () => { P.planks(s, 'wood', 0, 3.2, -1, 1.4, { tone: -.9 }); s.at(0, 0, 1.4, () => { P.boards(s, 'wood', 0, 3.2, 2.9, { bw: .2 }); s.at(.75, 1.62, -.02, () => P.ring(s, .22)); s.at(1.5, 1.5, -.02, () => P.shelf(s, .7)); s.at(1.4, 1.5, -.13, () => { P.jar(s, 'glassTeal', .24); s.at(.2, 0, 0, () => P.jar(s, 'glassAmber', .2)); }); s.at(.35, 2.2, -.1, () => P.buoy(s, 'gold', .11)); }); s.at(.75, 0, 1.05, () => P.barrel(s, .8, .25)); s.at(1.35, 0, .95, () => P.crate(s, .5, .36, .4)); s.at(1.65, 2.85, .2, () => s.box('dark', 3.2, .05, 2.6)); }); });
  s.at(X + .7, 2.1, 2.0, () => s.light({ p: [0, 0, 0], I: 1.0, r: 1.5, flick: .4 }));
  // left wall and the ladder to the loft
  s.at(-X, 0, 1, { ry: -90 }, () => { P.wall(s, 'plaster', -3.4, 2.1, 0, H + .6); for (const x of [-1.15, .55]) s.at(x, 0, -.03, () => s.box('wood', .18, H, .15, { wob: .03 })); s.at(-.3, .9, -.02, () => s.box('wood', 1.6, .1, .06)); });
  s.named('loft', () => { s.at(-2.2, 0, .62, { ry: -62 }, () => s.at(0, 0, -.28, { rx: 9 }, () => P.ladder(s, 3.2, .5, 'pale'))); });
  s.at(-2.42, H + .05, .9, () => { for (const z of [-.62, .62]) s.at(0, -.1, z, () => s.box('wood', 1.0, .14, .09)); for (const x of [.49]) s.at(x, -.1, 0, () => s.box('wood', .09, .14, 1.3)); });
  s.at(-2.4, H + .9, .9, () => { s.light({ p: [0, 0, 0], I: 1.1, r: 1.5 }); s.at(0, 1.1, 0, () => s.box('wood', 2.4, .05, 2.6)); for (const [x, z, w, d] of [[0, 1.0, 2.4, .05], [1.1, 0, .05, 2.4], [0, -1.1, 2.4, .05]]) s.at(x, -.84, z, () => s.box('wood', w, 2, d)); });
  // table
  const seed = s.seed; // both states must share the grain of everything painted after the rug
  s.named('rug', () => { if (!open) return s.at(.1, 0, .8, () => P.rug(s, 2.3, 1.55, 'rugMain', { cap: 4.6 }));
    const o = { w: 2.3, h: 1.55, cap: 4.6, size: [2.3, 1.55] }; s.at(.1, 0, .8, () => { s.sheet('rugMain', 12, 8, (u, v) => [(u - .5) * 2.3, .014, -.02 + v * .795], { ...o, uv: p => [p[0] + 1.15, p[2] + .775] }); for (const [q, y, z] of [[.085, .09, -.06]]) s.sheet('rugMain', 26, 18, (u, v) => { const a = u * 12.566, k = q * (1 - u * .55); return [(v - .5) * 2.3, y + Math.sin(a) * k, z + Math.cos(a) * k]; }, { ...o, uv: p => [p[0] + 1.15, .12 + (p[1] + p[2]) * .8] }); }); });
  if (open) s.named('cellar', () => s.at(.35, 0, .42, () => { s.box('hole', .84, .012, .5); for (const k of [-1, 1]) { s.at(k * .44, 0, 0, () => s.box('dark', .06, .035, .6)); s.at(0, 0, k * .27, () => s.box('dark', .84, .035, .05)); } for (const k of [-1, 1]) s.at(k * .17, -.02, .16, { rx: -12 }, () => s.box('pale', .05, .3, .045)); s.at(0, .1, .13, () => s.box('pale', .32, .04, .05)); s.at(-.45, .02, 0, { ry: 90 }, () => s.at(0, 0, 0, { rx: -16 }, () => { P.boards(s, 'wood', -.27, .27, .82, { bw: .14, d: .04 }); for (const y of [.14, .62]) s.at(0, y, -.03, () => s.box('iron', .5, .05, .015)); for (const y of [.14, .62]) s.at(0, y, .03, () => s.box('wood', .5, .07, .03)); s.at(0, .7, .06, () => s.tube('iron', Array.from({ length: 13 }, (_, k) => [Math.sin(k * .5236) * .045, Math.cos(k * .5236) * .045, 0]), .009, { n: 5 })); })); }));
  s.seed = seed + 900;
  s.at(.32, 0, 1.0, { ry: 8 }, () => { P.table(s, 1.15, .74); s.at(0, .745, 0, () => { s.at(-.3, 0, .1, () => P.stack(s, 3)); s.at(.1, 0, -.12, () => P.note(s, .22, .3, 20)); s.at(.18, .004, .02, () => P.note(s, .2, .26, -14)); s.at(.4, 0, .05, () => P.mug(s, 'clay')); s.at(.02, 0, .22, () => { s.lathe('glassBlue', [[0, 0], [.07, 0], [.1, .05], [.09, .12], [.04, .15], [.015, .155], [.02, .18], [0, .185]]); s.tube('glassBlue', [[.08, .05, 0], [.14, .08, 0], [.16, .14, 0]], .014); }); s.at(-.42, 0, -.2, () => { s.cyl('pewter', .05, .012, { r2: .07 }); s.at(0, .012, 0, () => P.candle(s, .09, { lit: false })); }); }); s.at(open ? -1.42 : -.62, 0, open ? -.1 : -.45, { ry: open ? 240 : 205 }, () => P.chair(s)); s.at(.78, 0, .0, { ry: 78 }, () => P.stool(s)); });
  s.at(.22, 1.92, .95, () => P.lantern(s, { I: 1.25, r: 2.1, chain: .55, cone: .78, shaft: 1.3 }));
  // foreground
  s.at(2.45, 0, -.25, () => { P.barrel(s, .78, .28); s.at(-.02, .76, 0, () => P.coil(s, .16, 3)); }); s.at(2.5, 0, 1.0, { ry: -25 }, () => P.boot(s)); s.at(2.28, 0, .9, { ry: -50 }, () => P.boot(s));
  s.at(-2.5, 0, -.35, { ry: -14 }, () => { P.drawers(s, .7, .82, .5, 3, 'wood'); s.at(-.1, .82, 0, () => P.stack(s, 4)); s.at(.2, .82, .05, () => P.bottle(s, 'glassGreen', .32, .055)); });
  s.rope(s.sag([-2.3, H - .02, -.3], [.55, H - .05, -.35], .16), .012); s.rope(s.sag([.55, H - .05, -.35], [2.9, H, -.2], .12), .012);
  s.light({ dir: [.12, -.42, -.9].map(v => v / 1.0), I: .5, warm: 1, shaft: .16, box: [-1, 1.6, 0, Z, 2.3] });
}
