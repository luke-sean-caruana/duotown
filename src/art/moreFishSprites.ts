import { brush, type Matrix } from './palette';

type Brush = ReturnType<typeof brush>;
export type SpriteFrames = readonly [Matrix, Matrix];
type Colors = readonly [body: string, shade: string, shine: string];

function swim(draw: (b: Brush, wag: number) => void): SpriteFrames {
  function frame(wag: number) {
    const b = brush(24);
    draw(b, wag);
    return b.finish();
  }
  return [frame(-1), frame(1)];
}

// Fish face left, like those in fishSprites.ts.
function eye(b: Brush, x: number, y: number, iris = 'c') {
  b.dot('k', x, y, x + 1, y, x, y + 1, x + 1, y + 1);
  b.dot(iris, x, y);
}

function swimmer([body, shade, shine]: Colors, form: 'long' | 'stout' | 'sail' | 'flat', details: (b: Brush, wag: number) => void): SpriteFrames {
  return swim((b, wag) => {
    const h = form === 'stout' ? 6 : form === 'flat' ? 2 : 3;
    b.poly(shade, 16, 11, 21, 7 + wag, 20, 12 + wag, 22, 16 + wag, 16, 13);
    b.line(body, 18, 11, 21, 8 + wag);
    if (form === 'sail') b.poly(shade, 5, 10, 10, 3, 15, 2, 16, 11);
    b.poly(body, 2, 12, 5, 12 - h, 11, 11 - h, 15, 12 - h, 19, 12, 15, 14, 10, 12 + h, 5, 13 + Math.floor(h / 2));
    b.line(shine, 4, 11, 7, 12 - h, 11, 12 - h, 16, 11);
    b.line(shade, 5, 14, 9, 11 + h, 14, 13, 18, 12);
    details(b, wag);
    eye(b, 5, h === 2 ? 11 : 10);
    b.line('k', 2, 12, 4, 12);
  });
}

function ray([body, shade, shine]: Colors, detail: (b: Brush) => void): SpriteFrames {
  return swim((b, wag) => {
    b.line(shade, 14, 13, 18, 14, 22, 12 + wag * 2);
    b.poly(body, 2, 12, 7, 9, 9, 4 + wag, 13, 9, 18, 12, 13, 14, 9, 19 + wag, 6, 14);
    b.poly(shade, 4, 13, 13, 11, 17, 12, 13, 14, 9, 18 + wag, 7, 14);
    b.line(shine, 5, 10, 9, 10, 12, 12);
    detail(b);
    eye(b, 4, 11, shine);
  });
}

function eel([body, shade, shine]: Colors, detail: (b: Brush) => void): SpriteFrames {
  return swim((b, wag) => {
    const spine = [3, 11, 7, 10, 11, 13, 15, 15, 19, 12, 21, 7 + 2 * wag];
    for (let i = 0; i < spine.length; i += 2) {
      b.oval(shade, spine[i], spine[i + 1], 2, i < 4 ? 3 : 2);
    }
    b.line(body, ...spine);
    b.line(body, 3, 12, 7, 11, 11, 14, 15, 16, 19, 13);
    b.line(shine, 3, 9, 7, 8, 11, 11, 15, 13, 18, 11, 21, 7 + 2 * wag);
    detail(b);
    eye(b, 4, 9, shine);
    b.line('k', 2, 12, 5, 12);
  });
}

export const moreFishSprites = {
  reed_pike: swimmer(['g', 'G', 'j'], 'long', (b) => {
    b.poly('G', 2, 11, 7, 10, 7, 13, 1, 13);
    b.poly('g', 12, 9, 15, 6, 17, 10);
    b.dot('J', 9, 11, 11, 12, 13, 10, 15, 12);
  }),
  lantern_dace: swimmer(['u', 'B', 'U'], 'stout', (b) => {
    b.line('C', 7, 12, 15, 12);
    b.line('t', 6, 9, 4, 6);
    b.oval('y', 3, 5, 1);
    b.dot('Y', 3, 4);
  }),
  sunburst_anemone: swim((b, wag) => {
    for (let i = 0; i < 7; i++) {
      const x = 3 + 3 * i;
      b.line(i % 2 ? 'o' : 'r', 11, 14, x, 9 + i % 3, x + wag, 5 + i % 4);
      b.dot('Y', x + wag, 5 + i % 4);
    }
    b.oval('R', 11, 16, 7, 4);
    b.oval('o', 10, 14, 5, 3);
    b.oval('y', 9, 13, 3, 1);
    eye(b, 6, 15);
  }),
  coral_moray: eel(['o', 'R', 'p'], (b) => {
    b.dot('C', 7, 9, 9, 11, 11, 13, 13, 14, 17, 14, 19, 11);
    b.line('r', 4, 11, 7, 13, 10, 15);
  }),
  storm_manta: ray(['i', 'B', 'U'], (b) => b.line('Y', 10, 7, 8, 11, 11, 10, 8, 15)),
  hermit_galleon: swim((b, wag) => {
    b.line('d', 8, 14, 5, 17, 3 + wag, 18);
    b.line('d', 11, 15, 10, 19, 7 - wag, 20);
    b.line('r', 8, 14, 5, 14, 3, 11);
    b.poly('o', 2, 10, 4, 10, 5, 12, 2, 13);
    b.oval('d', 14, 12, 6, 5);
    b.line('h', 9, 12, 10, 8, 17, 7, 20, 11, 19, 15);
    b.line('c', 18, 11, 13, 10, 12, 13, 15, 14, 16, 12);
    b.line('b', 14, 7, 14, 3);
    b.poly('r', 15, 3, 20, 4, 15, 5);
    eye(b, 7, 12);
  }),
  glass_scyllarid: swim((b, wag) => {
    b.poly('s', 15, 10, 21, 8 + wag, 20, 12, 21, 15 + wag, 14, 14);
    b.oval('T', 11, 12, 7, 4);
    b.poly('U', 2, 7, 6, 8, 8, 11, 6, 16, 2, 17, 4, 12);
    for (let x = 9; x <= 15; x += 2) {
      b.line('C', x, 9, x + 1, 13);
      b.line('s', x, 14, x - 2, 17 + (x % 3) * wag);
    }
    eye(b, 5, 10);
  }),
  titan_barnacle: swim((b, wag) => {
    b.poly('i', 3, 18, 5, 13, 11, 12, 15, 14, 19, 13, 21, 18, 15, 20, 6, 20);
    for (const [x, y] of [[7, 11], [12, 8], [17, 11]]) {
      b.poly('s', x - 4, 17, x - 2, y, x + 2, y, x + 4, 17);
      b.oval('n', x, y, 2, 1);
      b.line('a', x - 1, y + 2, x - 2, 16);
      b.line('e', x, y, x + wag, y - 3);
    }
  }),
  trench_goblin: swimmer(['m', 'V', 'l'], 'long', (b) => {
    b.poly('l', 1, 9, 7, 8, 9, 11, 5, 11);
    b.line('f', 3, 14, 4, 13, 6, 14, 8, 12);
    b.dot('k', 9, 11, 10, 12, 15, 12);
  }),
  vampire_squid: swim((b, wag) => {
    b.poly('R', 3, 6, 4, 16, 9, 18, 13, 15, 18, 16, 21, 11, 20, 6);
    for (let i = 0; i < 5; i++) {
      b.line('r', 14, 9 + i, 19, 8 + i * 2, 21 + wag, 10 + i * 2);
      b.dot('p', 20 + wag, 10 + i * 2);
    }
    b.oval('m', 8, 11, 5, 5);
    b.oval('R', 8, 9, 4, 3);
    b.line('p', 4, 8, 6, 6, 9, 6);
    eye(b, 5, 11, 'C');
  }),
  hadal_gulper: swim((b, wag) => {
    b.line('i', 12, 14, 16, 17, 21, 15 + 2 * wag);
    b.dot('P', 21, 15 + 2 * wag);
    b.poly('V', 2, 10, 8, 5, 15, 8, 16, 13, 12, 18, 6, 17);
    b.poly('k', 2, 11, 10, 10, 13, 13, 10, 16, 5, 15);
    b.line('l', 2, 11, 6, 10, 11, 10);
    b.dot('c', 4, 11, 7, 11, 10, 11, 6, 15, 8, 15);
    eye(b, 7, 7, 'P');
  }),
  leech_violin: eel(['b', 'm', 'p'], (b) => {
    b.oval('R', 9, 12, 3, 4);
    b.oval('h', 13, 15, 3, 3);
    b.line('c', 7, 10, 11, 13, 15, 15);
    b.dot('k', 11, 12, 10, 15);
  }),
  bog_axolotl: swim((b, wag) => {
    b.poly('P', 13, 11, 20, 7 + wag, 21, 11 + wag, 19, 15, 12, 15);
    for (const [x, y] of [[3, 5], [6, 4], [9, 5]]) {
      b.line('m', 6, 12, x, y);
      b.dot('r', x - 1, y, x + 1, y + 1);
    }
    b.line('m', 9, 13, 8, 17, 6 + wag, 18);
    b.line('m', 13, 13, 14, 17, 12 - wag, 19);
    b.oval('p', 10, 12, 7, 4);
    b.oval('f', 7, 12, 4, 2);
    eye(b, 4, 11, 'w');
  }),
  moss_coffer: swim((b, wag) => {
    b.poly('G', 3, 11, 5, 7, 17, 7, 20, 11, 19, 17, 4, 17);
    b.poly('d', 4, 11, 7, 9, 17, 9, 19, 12, 18, 16, 5, 16);
    b.line('k', 4, 12, 19, 12);
    b.oval('y', 10, 12, 1);
    b.line('g', 5, 8, 8, 8, 10, 10, 14, 9, 18, 11);
    b.line('j', 14, 8, 16, 6 + wag, 18, 5 + wag);
    b.line('G', 5, 17, 3, 19 + wag, 2, 19 + wag);
    b.line('G', 16, 17, 18, 19 - wag, 20, 19 - wag);
  }),
  ember_serpent: eel(['o', 'R', 'Y'], (b) => {
    b.poly('r', 7, 8, 8, 4, 11, 9, 13, 8, 15, 12, 18, 8, 18, 11, 15, 14);
    b.dot('Y', 8, 5, 14, 11, 18, 9);
  }),
  iron_behemoth: swimmer(['s', 'n', 'a'], 'stout', (b) => {
    b.poly('i', 2, 10, 4, 7, 8, 7, 10, 10, 7, 15, 2, 14);
    for (const x of [9, 12, 15]) b.line('i', x, 8, x + 1, 12, x, 15);
    b.dot('o', 8, 12, 11, 12, 14, 12, 17, 12);
  }),
  chronos_marlin: swimmer(['u', 'B', 'C'], 'sail', (b) => {
    b.line('a', 1, 11, 5, 10);
    b.oval('y', 11, 11, 3);
    b.oval('i', 11, 11, 2);
    b.line('c', 11, 9, 11, 11, 13, 12);
  }),
  world_eater_eel: eel(['V', 'k', 'P'], (b) => {
    b.poly('m', 2, 10, 8, 8, 10, 11, 7, 15, 3, 14);
    b.line('k', 2, 12, 7, 12, 8, 11);
    b.dot('c', 3, 12, 5, 12, 7, 12);
    b.dot('l', 10, 12, 14, 16, 17, 14);
  }),
  flying_sardine: swimmer(['s', 'B', 'w'], 'flat', (b, wag) => {
    b.poly('a', 7, 10, 11, 5 + wag, 15, 3 + wag, 14, 8, 11, 12);
    b.poly('U', 7, 13, 14, 13, 13, 16 - wag, 9, 18 - wag);
  }),
  skipjack_runner: swimmer(['u', 'B', 'C'], 'long', (b) => {
    for (const x of [7, 9, 11, 13]) b.line('n', x, 13, x + 1, 15);
    b.line('e', 6, 8, 9, 6, 12, 7);
  }),
  gilt_mackerel: swimmer(['y', 'd', 'Y'], 'long', (b) => {
    for (const x of [8, 11, 14]) b.line('G', x, 9, x + 2, 12);
    b.line('c', 6, 13, 13, 13, 16, 12);
  }),
  ribbon_bonito: swimmer(['P', 'V', 'f'], 'flat', (b, wag) => {
    b.line('l', 6, 10, 10, 6, 14, 5, 18, 6 + wag, 21, 4 + wag);
    b.line('m', 8, 14, 12, 16, 16, 17 - wag, 20, 15 - wag);
  }),
  azure_barracuda: swimmer(['B', 'n', 'U'], 'long', (b) => {
    b.poly('u', 1, 13, 5, 11, 10, 11, 7, 14);
    b.line('k', 2, 12, 7, 12);
    b.dot('w', 3, 13, 5, 13, 7, 13);
    b.dot('C', 10, 10, 12, 11, 15, 10);
  }),
  sailfin_comet: swimmer(['m', 'V', 'P'], 'sail', (b) => {
    b.line('o', 7, 9, 10, 4, 15, 3, 15, 8);
    b.line('Y', 8, 10, 14, 9, 20, 10);
    b.dot('p', 8, 13, 14, 12, 17, 12);
  }),
  bluefin_monarch: swimmer(['u', 'B', 'C'], 'stout', (b) => {
    b.poly('y', 6, 7, 6, 4, 9, 6, 11, 3, 13, 6, 15, 4, 15, 8);
    b.line('c', 7, 14, 12, 15, 16, 13);
    b.dot('Y', 12, 9, 15, 10, 16, 13);
  }),
  tempest_albacore: swimmer(['i', 'n', 'a'], 'stout', (b) => {
    b.poly('B', 8, 8, 14, 4, 13, 8);
    b.line('U', 13, 8, 9, 11, 13, 11, 9, 15);
    b.dot('C', 4, 6, 17, 7, 17, 15);
  }),
  wisp_minnow: swimmer(['t', 'T', 'A'], 'flat', (b, wag) => {
    b.line('A', 12, 11, 16, 10, 19, 12 + wag, 21, 10 + wag);
    b.dot('C', 7, 11, 10, 10, 14, 12);
    b.dot('e', 21, 13 + wag, 22, 7 + wag);
  }),
  paper_flounder: ray(['a', 's', 'w'], (b) => {
    b.poly('w', 6, 12, 9, 9, 14, 12);
    b.line('n', 9, 12, 10, 15);
    b.dot('k', 6, 10, 7, 10);
  }),
  mirror_tetra: swimmer(['l', 'B', 'f'], 'stout', (b) => {
    b.poly('w', 10, 7, 12, 11, 10, 15, 8, 11);
    b.poly('U', 12, 8, 16, 11, 12, 14, 13, 11);
    b.dot('f', 17, 11);
  }),
  fog_lamprey: eel(['s', 'i', 'a'], (b) => {
    b.oval('f', 3, 12, 2, 3);
    b.oval('V', 3, 12, 1, 2);
    b.dot('w', 2, 11, 4, 12, 2, 13, 10, 10, 16, 12);
  }),
  eclipse_ray: ray(['V', 'k', 'l'], (b) => {
    b.oval('y', 10, 12, 3);
    b.oval('k', 9, 11, 2);
  }),
  clockwork_nautilus: swim((b, wag) => {
    for (let i = 0; i < 4; i++) b.line('t', 9, 12 + i, 5, 13 + i, 2, 14 + i + wag);
    b.oval('d', 13, 11, 8, 7);
    b.oval('y', 13, 11, 6, 5);
    b.line('b', 18, 11, 16, 7, 11, 7, 9, 10, 11, 14, 15, 14, 16, 11, 13, 10, 12, 12);
    b.dot('c', 13, 5, 18, 7, 20, 12, 16, 17);
    eye(b, 6, 12, 'A');
  }),
  revenant_orca: swimmer(['n', 'V', 's'], 'stout', (b) => {
    b.poly('n', 9, 7, 12, 2, 13, 8);
    b.oval('w', 8, 11, 2, 1);
    b.poly('a', 3, 14, 8, 14, 14, 12, 13, 15, 8, 17, 5, 16);
    b.dot('l', 4, 10, 11, 13, 14, 12);
  }),
  mirage_leviathan: eel(['V', 'B', 'l'], (b) => {
    b.poly('v', 4, 8, 2, 5, 7, 7, 9, 5, 9, 9);
    b.poly('u', 8, 11, 10, 17, 12, 19, 11, 14);
    b.line('P', 10, 10, 14, 11, 17, 10, 19, 8);
    b.dot('C', 5, 8, 10, 11, 13, 13, 16, 13, 19, 10);
  }),
} satisfies Record<string, SpriteFrames>;
