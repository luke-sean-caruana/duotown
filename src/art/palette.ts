import type { Rarity } from '../types/game';

export const palette: Record<string, string> = {
  '.': 'transparent',
  k: '#0d1522',
  n: '#21304f',
  i: '#414978',
  s: '#7696b9',
  a: '#bacfe0',
  w: '#ffffff',
  c: '#fff2bf',
  b: '#552d36',
  d: '#975039',
  h: '#d78943',
  y: '#ffbc28',
  Y: '#ffe96a',
  R: '#962741',
  r: '#ec3747',
  o: '#ff782a',
  p: '#ffb094',
  P: '#ff4c99',
  m: '#a42c79',
  V: '#462784',
  v: '#8651dd',
  l: '#cea0ff',
  f: '#ffe1fc',
  B: '#174c99',
  u: '#258def',
  U: '#69dafa',
  C: '#aefff9',
  T: '#115371',
  t: '#188998',
  e: '#24c9b5',
  A: '#6affdb',
  G: '#155844',
  g: '#28a455',
  j: '#86dc39',
  J: '#dcff73',
};
export const rarityColors: Record<Rarity, string> = {
  common: '#a8c0d4',
  uncommon: '#47d17c',
  rare: '#3b9cff',
  epic: '#b76bff',
  legendary: '#ffae26',
  mythic: '#ff4fa3',
};
// Deep shadow, body, current, crest, reflected light.
const tides = [
  ['#08162c', '#12385a', '#12677e', '#21a59c', '#88ead1'],
  ['#101535', '#293475', '#3866af', '#21b8d0', '#f3e29f'],
  ['#24152e', '#612a4c', '#ac4653', '#ef8347', '#ffde83'],
  ['#071129', '#212458', '#3745a1', '#578de5', '#95efff'],
  ['#101e2f', '#163e49', '#266754', '#71ac59', '#dcf693'],
  ['#180e32', '#382062', '#6843ae', '#de64cd', '#ffcfdb'],
  ['#081b31', '#183457', '#2f75a0', '#70d5df', '#e4fcff'],
  ['#120c28', '#36205f', '#823180', '#ef5578', '#ffc257'],
];
export function tidePalette(tide: number, boss = false) {
  return boss
    ? ['#170922', '#410f38', '#8e174c', '#e4394f', '#b872ff']
    : tides[(Math.max(1, Math.floor(tide)) - 1) % 8];
}

export type Matrix = string[];
// Integer pixel brush. Paths use alternating x,y coordinates. Outline the
// union after all layers so fins, whiskers and tiny details stay legible.
export function brush(size: number) {
  const grid = Array.from({ length: size }, () => Array<string>(size).fill('.'));
  function dot(color: string, ...points: number[]) {
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i],
        y = points[i + 1];
      if (grid[y] && x >= 0 && x < size) grid[y][x] = color;
    }
  }
  function line(color: string, ...points: number[]) {
    for (let i = 2; i < points.length; i += 2) {
      const x = points[i - 2],
        y = points[i - 1],
        dx = points[i] - x,
        dy = points[i + 1] - y;
      const count = Math.max(1, Math.abs(dx), Math.abs(dy));
      for (let j = 0; j <= count; j++)
        dot(color, Math.round(x + (dx * j) / count), Math.round(y + (dy * j) / count));
    }
  }
  function poly(color: string, ...p: number[]) {
    line(color, ...p, p[0], p[1]);
    for (let y = 0; y < size; y++) {
      const hits: number[] = [];
      for (let i = 0; i < p.length; i += 2) {
        const j = (i + 2) % p.length;
        if (p[i + 1] > y !== p[j + 1] > y)
          hits.push(p[i] + ((y - p[i + 1]) * (p[j] - p[i])) / (p[j + 1] - p[i + 1]));
      }
      hits.sort((a, b) => a - b);
      for (let i = 0; i < hits.length; i += 2)
        for (let x = Math.ceil(hits[i]); x < hits[i + 1]; x++) dot(color, x, y);
    }
  }
  function oval(color: string, x: number, y: number, rx: number, ry = rx) {
    for (let j = -ry; j <= ry; j++)
      for (let i = -rx; i <= rx; i++)
        if ((i / (rx + 0.35)) ** 2 + (j / (ry + 0.35)) ** 2 <= 1) dot(color, x + i, y + j);
  }
  function finish(): Matrix {
    return grid.map((row, y) =>
      row
        .map((c, x) =>
          c !== '.'
            ? c
            : [row[x - 1], row[x + 1], grid[y - 1]?.[x], grid[y + 1]?.[x]].some((v) => v && v !== '.')
              ? 'k'
              : '.',
        )
        .join(''),
    );
  }
  return { dot, line, poly, oval, finish };
}

// Canvas primitives shared by the low-resolution scenes.
export function pixelTools(ctx: CanvasRenderingContext2D) {
  ctx.imageSmoothingEnabled = false;
  function rect(color: string, x: number, y: number, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function line(color: string, x: number, y: number, X: number, Y: number, width = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(X - x), Math.abs(Y - y))));
    for (let i = 0; i <= n; i++) rect(color, x + ((X - x) * i) / n, y + ((Y - y) * i) / n, width, width);
  }
  function shine(color: string, x: number, y: number, r = 2) {
    rect(color, x - r, y, 2 * r + 1);
    rect(color, x, y - r, 1, 2 * r + 1);
    rect('#fff', x, y);
  }
  return { rect, line, shine };
}
