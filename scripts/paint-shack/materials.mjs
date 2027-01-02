// Every surface: eight colors from deep shade to full lamplight, plus a texture that nudges the shade or draws lines.
import { noise, fbm, hash, clamp } from './engine.mjs';
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), R = s => s.split(' ').map(h => hex('#' + h));
export const RAMP = {
  wood: R('1a0c11 35160f 552411 7a3714 9c4c1a c4691f ea932f ffc653'), dark: R('140a10 26110f 3e1a10 5a2812 783a16 9c521b c9762a f0a744'), pale: R('20130f 41230f 6a3d16 91591f b67a2c d89c3c f2c258 ffe88e'),
  grey: R('15131a 29242a 433a3a 62544c 857260 a9937a d0b98f f2e0ae'), plaster: R('221a1c 3c312b 594a37 7a6845 a38e58 d2bb69 f7e387 fffbc2'), stone: R('1a171c 302c2f 4a4642 655f50 877d5f b3a26b e5d07f fff0a8'),
  red: R('24060f 450a16 6e0f19 9b1a19 c72e17 ed5218 ff8a2a ffc650'), gold: R('361a0a 65360b 9a5b0d ca850f eeab1b ffcd30 ffe563 fff6a8'), linen: R('2a2322 4a4034 70634a 978a62 bfb27c e3d892 fbf4ae fffed8'),
  blue: R('0c1026 152044 1e3765 2c5687 447dab 6ea6c6 a9d2d6 e8f6dc'), green: R('0c1712 16291a 254322 3a602a 587f33 819f40 b7c355 ecea86'), teal: R('081a20 0e2d33 16474a 226662 378779 62ab90 a2cfa2 e6f2c0'),
  iron: R('0e0e16 1a1b25 2a2c38 40434e 5d6068 82827c b3a98c ecd9a0'), brass: R('2a130b 50290c 7f480f ae6e14 d6971f f4c036 ffe267 fffac0'), paper: R('33210f 5f4019 8d6527 b68b3a d8b150 f0d06e fdea93 fffcc8'),
  clay: R('210b0c 45170f 6e2812 974017 bd5b1d de7e2b f8ab46 ffdb80'), leather: R('170a0d 2f1212 4d1f16 6d301a 8f4620 b5622a dc8b3c ffc062'), white: R('25242c 433f43 68625a 918a72 b9b18c dcd4a4 f6f1c2 fffff0'), fire: R('7a1408 b72a08 e24a0c ff7a14 ffa524 ffd044 fff08a fffde0'),
  purple: R('160a1e 2a1130 441b46 62285a 873a6a b2567a dd8790 ffc8b0'), ink: R('0c080e 0f0a10 140d12 1a1216 22181a 2c1f1e 3a2a24 4a372c'),
};
const wood = k => (a, b, c) => { const s = c.seed, t = (hash(s, 3) - .5) * 1.1; if (c.end) { const r = Math.hypot(a, b * 1.2) * 95 + noise(a * 30, b * 30, s) * 2; return t - .9 + (Math.sin(r) > .5 ? -.9 : 0); }
  const w = b + (noise(a * 2.2, b * 5, s) - .5) * .07, g = noise(a * 2.6, w * 62 * k, s), crack = noise(a * 1.3 + 9, w * 46 * k, s + 4), kn = noise(a * 2.2, b * 5, s + 8);
  if (crack > .86) return { s: t - 2.6 }; if (kn > .88) return { s: t - 1.4 - (Math.sin(kn * 160) > 0 ? 1 : 0) }; return t + (g > .7 ? -1.15 : g < .24 ? .75 : 0) + (noise(a * 1.4, b * 7, s + 2) - .5) * .9; };
const weave = (a, b, c) => (fbm(a * 9, b * 9, c.seed) - .5) * 1.1, speck = (a, b, c) => { const n = noise(a * 55, b * 55, c.seed); return (fbm(a * 7, b * 7, c.seed) - .5) * 1.7 + (n > .87 ? -1.3 : n < .1 ? .8 : 0); };
const crackLine = (x, y, s) => Math.abs(fbm(x * 2.3, y * 2.3, s) - .5) < .0055 && noise(x * 1.7, y * 1.7, s + 9) > .52;
const plaster = (a, b, c) => { const s = c.seed, f = fbm(a * 2.1 + 3, b * 2.1, s + 20), e = noise(a * 24, b * 24, s) * .03; if (f + e > .735) return { ramp: RAMP.stone, s: -1 + (hash(Math.floor(a * 7 + Math.floor(b * 11) * .5), Math.floor(b * 11), s) - .5) * 1.3 - ((b * 11) % 1 < .13 || (a * 7 + Math.floor(b * 11) * .5) % 1 < .09 ? 1.6 : 0) }; if (f + e > .72) return { s: -1.8 };
  if (crackLine(a, b, s)) return -1.7; const n = noise(a * 46, b * 46, s); return (fbm(a * 3.4, b * 3.4, s) - .5) * 2.2 + (n > .9 ? -1 : n < .07 ? .8 : 0); };
const M = (ramp, tex, o = {}) => ({ ramp: RAMP[ramp] || ramp, tex, ...o });
const script = (a, b, c) => { const W = c.o.w || .2, H = c.o.h || .28, l = b * 46, r = Math.floor(l), x = a / W, y = b / H; let s = (fbm(a * 12, b * 12, c.seed) - .5) * 1.1 - (x < .05 || x > .95 || y < .04 || y > .96 ? .8 : 0); if (x > .12 && x < .88 - hash(r, c.seed) * .3 && y > .1 && y < .88 && l % 1 > .45 && noise(a * 110, r, c.seed) > .3) s -= 2.3; return s; };
export const MATS = {
  wood: M('wood', wood(1)), dark: M('dark', wood(1)), pale: M('pale', wood(1)), grey: M('grey', wood(1.1)), teak: M('wood', wood(.8), { ink: 1 }), paintBlue: M('blue', paint('blue', 'wood')), paintGreen: M('teal', paint('teal', 'wood')), paintTeal: M('teal', paint('teal', 'grey')), paintRed: M('red', paint('red', 'wood')), paintWhite: M('white', paint('white', 'grey')),
  plaster: M('plaster', plaster), stone: M('stone', speck, { soft: 1 }), mortar: M('stone', (a, b, c) => -1.9 + speck(a, b, c) * .5), slate: M('iron', speck),
  red: M('red', weave, { soft: 1 }), gold: M('gold', weave, { soft: 1 }), linen: M('linen', weave, { soft: 1 }), blue: M('blue', weave, { soft: 1 }), green: M('green', weave, { soft: 1 }), purple: M('purple', weave, { soft: 1 }), sack: M('pale', (a, b, c) => weave(a, b, c) + ((Math.floor(a * 90) + Math.floor(b * 90)) % 2 ? -.5 : 0), { soft: 1 }),
  iron: M('iron', (a, b, c) => (fbm(a * 14, b * 14, c.seed) - .5) * 1.4, { spec: .985 }), rust: M('clay', speck), brass: M('brass', (a, b, c) => (fbm(a * 14, b * 14, c.seed) - .5), { spec: .975 }),
  glassBlue: M('blue', null, { spec: .985 }), glassGreen: M('green', null, { spec: .985 }), glassTeal: M('teal', null, { spec: .985 }), glassAmber: M('clay', null, { spec: .985 }), clay: M('clay', speck, { spec: .99 }), china: M('white', null, { spec: .985 }), leather: M('leather', (a, b, c) => (fbm(a * 16, b * 16, c.seed) - .5) * 1.7), wax: M('linen', null), pewter: M('stone', null, { spec: .98 }),
  paper: M('paper', script), pages: M('paper', (a, b) => Math.floor(b * 160) % 2 ? -.8 : 0), rope: M('pale', (a, b) => ((b * 38 + a * 10) % 1) > .6 ? -1.4 : 0, { soft: 1 }), ink: M('ink', null),
  net: M('pale', (a, b, c) => -.3, { ink: 0, soft: 1, cut: (a, b, o) => { const k = o.k || 15, p = (((a + b) * k) % 1 + 1) % 1, q = (((a - b) * k) % 1 + 1) % 1, w = o.thin || .13; return p > w && q > w; } }),
  fringe: M('red', weave, { ink: 0, soft: 1, cut: (a, b, o) => b > .02 + noise(a * 60, 0, o.seed) * .07 && true || noise(a * 130, 1, o.seed) < b * 7 }),
  book: M('red', (a, b, c) => (c.o.spine && (Math.abs(b % 1) > 0) && ((a * 30 | 0) % 3 === 1) ? .9 : 0) + (fbm(a * 20, b * 20, c.seed) - .5)),
  paneOff: M('teal', (a, b) => (b < .035 ? -1 : .6) + (a % .1 < .03 ? 1 : 0), { spec: .97 }),
  shade: M('blue', (a, b) => (Math.floor((a + b) * 5) % 3 ? 0 : 1) - .6),
  flame: M('fire', null, { glow: 6 }), ember: M('fire', (a, b, c) => (fbm(a * 20, b * 20 + c.time, c.seed) - .5) * 7, { glow: 3 }), pane: M('fire', (a, b, c) => b < .035 || a % .1 < .01 ? -1.2 : 0, { glow: 6 }), lit: M('gold', (a, b, c) => (fbm(a * 5, b * 5, c.seed) - .5) * 2, { glow: 5 }),
};
/** Old paint, worn through to the boards. */
function paint(r, under) { const w = wood(1); return (a, b, c) => { const t = w(a, b, c), s = typeof t === 'object' ? t.s : t, f = noise(a * 4, b * 26, c.seed + 30) * .6 + noise(a * 15, b * 50, c.seed + 31) * .4; return f > .68 ? { ramp: RAMP[under], s: s - .6 } : s * .5; }; }
export const mat = (name, ramp, tex, o) => { MATS[name] = M(ramp, tex, o); };
export { M, R, wood, speck, weave, plaster, script, hex };
