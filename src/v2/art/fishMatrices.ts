import { brush, type Matrix } from '../../art/palette';
import type { BaitId, BossRuleId, FishSpeciesId, LureId } from '../../types/game';
import type { ChartNodeKind } from '../types/state';
import type {
  CrewId, CurseId, MiniBossId, NpcId, RelicId, TackleModId, TideTagId, V2BaitId, V2BossRuleId,
  V2FishId, V2LureId,
} from '../types/ids';
import type { BossPortraitAnchor } from '../types/ui';

type Brush = ReturnType<typeof brush>;
export type SpriteFrames = readonly [Matrix, Matrix];
export type NewFishId = Exclude<V2FishId, FishSpeciesId>;
type Colors = readonly [body: string, shade: string, shine: string];

function swim(draw: (b: Brush, wag: number) => void): SpriteFrames {
  function frame(wag: number) {
    const b = brush(24);
    draw(b, wag);
    return b.finish();
  }
  return [frame(-1), frame(1)];
}

// Fish face left, matching the legacy sprite sheets.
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

export const fishMatrices = {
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
} satisfies Record<NewFishId, SpriteFrames>;

export type ChampionId = V2BossRuleId | MiniBossId;
export interface ChampionLook { colors: Colors; crest: Crest; lamp: string }
export interface BossChampion {
  frames: SpriteFrames;
  look: ChampionLook;
  /** Coordinates in the unflipped 40×40 sprite. */
  anchors: BossPortraitAnchor & { bodyX: number; bodyY: number };
}

type Crest = 'crown' | 'horn' | 'lamp' | 'sail' | 'shell';
function champion(speciesId: V2FishId, [body, shade, shine]: Colors, crest: Crest, lamp = 'y'): BossChampion {
  function makeFrame(wag: number): Matrix {
    const b = brush(40);
    b.poly(shade, 26, 18, 36, 9 + wag, 34, 19 + wag, 37, 28 + wag, 26, 23);
    b.line(shine, 29, 19, 35, 11 + wag);
    b.line(body, 28, 21, 35, 26 + wag);
    b.poly(shade, 2, 20, 6, 13, 15, 9, 23, 11, 31, 17, 32, 22, 24, 28, 15, 32, 6, 28, 3, 24);
    b.poly(body, 3, 20, 8, 14, 16, 11, 24, 13, 30, 19, 28, 22, 21, 24, 12, 24, 6, 23);
    b.poly(shine, 7, 16, 15, 12, 21, 14, 16, 14, 12, 17);
    b.poly(shade, 14, 22, 21, 23, 24, 29 + wag, 17, 28, 12, 24);
    b.line(body, 17, 24, 22, 27 + wag);
    b.line('k', 3, 22, 10, 22, 15, 20);
    b.dot('c', 5, 23, 8, 23, 11, 22);
    for (let x = 17; x < 29; x += 3) {
      b.line(shade, x, 16 + (x % 4), x - 1, 20 + (x % 3));
      b.dot(shine, x, 17 + (x % 3));
    }
    switch (crest) {
      case 'crown':
        b.poly('y', 9, 13, 8, 7, 13, 9, 17, 4, 20, 9, 25, 7, 23, 14);
        b.line('Y', 10, 12, 22, 12);
        b.dot('P', 17, 9);
        break;
      case 'horn':
        b.poly(shine, 7, 15, 3, 6, 12, 11, 15, 14);
        b.poly(body, 19, 12, 26, 5, 25, 13);
        break;
      case 'lamp':
        b.line(shine, 15, 13, 14, 7, 10, 4, 6, 5, 4, 8);
        b.oval(lamp, 4, 9, 2);
        b.dot('w', 4, 8);
        break;
      case 'sail':
        b.poly(body, 10, 13, 17, 6, 27, 4, 25, 14);
        b.line(shine, 13, 12, 19, 7, 26, 5);
        b.line(shade, 19, 13, 24, 7);
        break;
      case 'shell':
        b.oval(shade, 21, 14, 9, 7);
        b.line(shine, 27, 13, 24, 9, 19, 9, 15, 13, 17, 17, 22, 18, 25, 15, 22, 12, 19, 13, 20, 15);
        break;
    }
    b.oval('k', 9, 18, 2);
    b.dot(shine, 8, 17, 9, 17);
    return b.finish();
  }
  return {
    frames: [makeFrame(-1), makeFrame(1)],
    look: { colors: [body, shade, shine], crest, lamp },
    anchors: { speciesId, mouthX: 3, mouthY: 22, bodyX: 17, bodyY: 21, attackX: crest === 'lamp' ? 4 : 3, attackY: crest === 'lamp' ? 9 : 19 },
  };
}

export const bossChampions = {
  snag: champion('titan_barnacle', ['s', 'i', 'j'], 'shell'),
  murk: champion('fog_lamprey', ['s', 'i', 'a'], 'lamp'),
  undertow: champion('storm_manta', ['u', 'n', 'C'], 'sail'),
  famine: champion('trench_goblin', ['d', 'b', 'p'], 'horn'),
  kraken_tax: champion('vampire_squid', ['m', 'V', 'r'], 'crown'),
  heavy_swell: champion('tempest_albacore', ['u', 'B', 'U'], 'sail'),
  rust_hook: champion('iron_behemoth', ['d', 'n', 'o'], 'horn'),
  leviathan: champion('mirage_leviathan', ['V', 'n', 'l'], 'crown'),
  ledger_audit: champion('iron_behemoth', ['d', 'b', 'y'], 'shell'),
  last_light: champion('ember_serpent', ['o', 'R', 'Y'], 'lamp'),
  abyssal_angler: champion('hadal_gulper', ['m', 'V', 'C'], 'lamp', 'r'),
  mb_gull_gang: champion('flying_sardine', ['a', 's', 'w'], 'sail'),
  mb_tollbooth_crab: champion('hermit_galleon', ['r', 'd', 'y'], 'shell'),
  mb_ledger_clerk: champion('clockwork_nautilus', ['h', 'd', 'c'], 'shell'),
  mb_puddlemoss_eel: champion('leech_violin', ['g', 'G', 'J'], 'horn'),
  mb_ghost_trawler: champion('wisp_minnow', ['t', 'T', 'A'], 'sail'),
  mb_bottle_imp: champion('lantern_dace', ['r', 'R', 'P'], 'horn'),
  mb_diver_dan: champion('titan_barnacle', ['s', 'i', 'U'], 'shell'),
  mb_siren_trio: champion('eclipse_ray', ['v', 'm', 'f'], 'crown'),
  mb_iron_lamprey: champion('fog_lamprey', ['i', 'n', 'r'], 'lamp'),
  mb_mirror_carp: champion('mirror_tetra', ['l', 'v', 'w'], 'sail'),
} satisfies Record<ChampionId, BossChampion>;

type Glyph =
  | 'spoon' | 'float' | 'bolt' | 'lantern' | 'anvil' | 'vial' | 'whistle' | 'fang' | 'wrench'
  | 'chest' | 'clock' | 'chart' | 'anchor' | 'hook' | 'magnet' | 'bell' | 'fish' | 'idol'
  | 'chain' | 'weight' | 'die' | 'feather' | 'crown' | 'compass' | 'bug' | 'roe' | 'knife'
  | 'cloth' | 'crystal' | 'worm' | 'heart' | 'gear' | 'net' | 'cup' | 'oar' | 'cloud';

function icon(kind: Glyph, [main, shade, shine]: Colors): Matrix {
  const b = brush(16);
  switch (kind) {
    case 'spoon':
      b.oval(shade, 7, 8, 4, 6); b.line(shine, 5, 5, 6, 3, 8, 3); b.oval(main, 7, 8, 3, 4);
      b.line(shine, 6, 5, 5, 8); b.dot('k', 7, 2, 7, 13); break;
    case 'float':
      b.line(shade, 8, 1, 8, 14); b.oval(shade, 8, 8, 4, 5); b.oval(main, 8, 6, 4, 3);
      b.line(shine, 5, 6, 6, 4, 8, 4); break;
    case 'bolt':
      b.poly(shade, 8, 2, 13, 2, 9, 7, 13, 7, 5, 14, 6, 9, 2, 9);
      b.poly(main, 8, 3, 11, 3, 7, 8, 10, 8, 6, 12, 7, 8, 4, 8); b.dot(shine, 8, 3, 7, 5, 7, 8); break;
    case 'lantern':
      b.oval(shade, 8, 3, 2); b.poly(shade, 4, 4, 11, 4, 12, 13, 3, 13);
      b.poly(main, 5, 6, 10, 6, 10, 11, 5, 11); b.line(shine, 7, 7, 7, 10); b.line('k', 8, 6, 8, 12); break;
    case 'anvil':
      b.poly(shade, 2, 4, 14, 4, 11, 8, 9, 9, 10, 12, 12, 13, 4, 13, 6, 11, 6, 8, 4, 7);
      b.line(main, 3, 5, 12, 5); b.line(shine, 6, 6, 10, 6); break;
    case 'vial':
      b.line(shade, 6, 3, 10, 3); b.poly(shade, 6, 4, 10, 4, 10, 7, 12, 10, 11, 13, 5, 13, 4, 10, 6, 7);
      b.oval(main, 8, 10, 3, 2); b.dot(shine, 6, 9, 8, 11, 7, 6); break;
    case 'whistle':
      b.poly(shade, 3, 5, 10, 5, 13, 8, 12, 11, 8, 12, 5, 10, 5, 8, 3, 8);
      b.line(main, 4, 6, 10, 6, 12, 8, 11, 10); b.oval('k', 9, 8, 1); b.dot(shine, 6, 6); break;
    case 'fang':
      b.poly(shade, 3, 3, 11, 4, 12, 7, 10, 11, 6, 14, 4, 13, 7, 8);
      b.poly(main, 4, 4, 10, 5, 10, 8, 6, 12, 8, 8); b.line(shine, 5, 4, 9, 6); break;
    case 'wrench':
      b.line(shade, 4, 12, 10, 6); b.line(main, 4, 11, 10, 5); b.oval(main, 11, 4, 3);
      b.line('.', 11, 4, 13, 2, 14, 2); b.dot('k', 4, 12); b.dot(shine, 6, 10, 9, 7); break;
    case 'chest':
      b.poly(shade, 2, 6, 5, 4, 11, 4, 13, 6, 13, 12, 2, 12);
      b.poly(main, 3, 6, 12, 6, 12, 11, 3, 11); b.line(shade, 3, 8, 12, 8); b.oval(shine, 8, 8, 1); break;
    case 'clock':
    case 'compass':
      b.oval(shade, 8, 8, 6); b.oval(main, 8, 8, 4);
      if (kind === 'clock') b.line('k', 8, 5, 8, 8, 11, 9);
      else b.poly(shine, 10, 5, 8, 10, 5, 11, 7, 7);
      b.dot(shine, 8, 3, 3, 8, 8, 13, 13, 8); break;
    case 'chart':
      b.poly(shade, 3, 2, 6, 3, 10, 2, 13, 3, 13, 13, 10, 12, 6, 13, 3, 12);
      b.poly(main, 4, 4, 6, 5, 10, 4, 12, 5, 12, 11, 10, 10, 6, 11, 4, 10);
      b.dot(shine, 5, 8, 7, 9, 9, 7, 10, 6); b.dot('k', 10, 7); break;
    case 'hook':
    case 'anchor':
      b.oval(shade, 8, 3, 2); b.dot('.', 8, 3); b.line(main, 8, 5, 8, 12, 6, 13, 4, 12, 3, 9);
      b.line(shine, 8, 6, 8, 10); b.dot(main, 4, 10);
      if (kind === 'anchor') { b.line(main, 8, 12, 10, 13, 12, 12, 13, 9); b.line(shade, 5, 6, 11, 6); }
      break;
    case 'magnet':
      b.line(shade, 3, 5, 3, 10, 5, 12, 11, 12, 13, 10, 13, 5);
      b.line(main, 4, 5, 4, 10, 6, 11, 10, 11, 12, 10, 12, 5);
      b.line(shine, 3, 5, 4, 5); b.line(shine, 12, 5, 13, 5); break;
    case 'bell':
      b.oval(shine, 8, 12, 1); b.poly(shade, 3, 11, 5, 8, 5, 5, 7, 3, 9, 3, 11, 5, 11, 8, 13, 11);
      b.line(main, 4, 10, 12, 10); b.line(shine, 6, 8, 6, 5, 8, 4); break;
    case 'fish':
      b.poly(shade, 9, 7, 13, 4, 12, 8, 13, 11, 9, 9); b.oval(main, 6, 8, 4, 3);
      b.line(shine, 4, 6, 7, 6); b.dot('k', 4, 8); break;
    case 'idol':
      b.poly(shade, 4, 3, 11, 3, 12, 9, 10, 13, 5, 13, 3, 9);
      b.oval(main, 8, 8, 4, 4); b.line(shine, 5, 6, 7, 6); b.line(shine, 9, 6, 11, 6);
      b.line('k', 6, 10, 9, 10); break;
    case 'chain':
      b.oval(shade, 5, 10, 3); b.oval(main, 10, 5, 3); b.oval('.', 5, 10, 1); b.oval('.', 10, 5, 1);
      b.line(shine, 5, 10, 10, 5); break;
    case 'weight':
      b.oval(shade, 8, 4, 2); b.dot('.', 8, 3);
      b.poly(main, 6, 6, 10, 6, 13, 12, 11, 13, 4, 13, 3, 12); b.line(shine, 6, 8, 5, 11);
      b.line(shade, 5, 12, 12, 12); break;
    case 'die':
      b.poly(shade, 3, 5, 8, 3, 13, 5, 13, 11, 8, 13, 3, 11); b.poly(main, 3, 5, 8, 3, 13, 5, 8, 7);
      b.dot(shine, 8, 5, 5, 7, 6, 10, 11, 7, 10, 10); break;
    case 'feather':
      b.poly(main, 3, 12, 5, 6, 8, 3, 13, 2, 12, 7, 9, 10, 7, 9, 7, 12);
      b.line(shade, 3, 13, 11, 4); b.line(shine, 6, 7, 9, 4, 12, 3); break;
    case 'crown':
      b.poly(shade, 2, 5, 5, 8, 8, 3, 10, 8, 13, 5, 12, 12, 3, 12);
      b.line(main, 3, 7, 5, 9, 8, 5, 10, 9, 12, 7); b.line(shine, 4, 10, 11, 10); break;
    case 'bug':
      for (const y of [6, 8, 10]) { b.line(shade, 7, y, 3, y - 1); b.line(shade, 9, y, 13, y - 1); }
      b.oval(main, 8, 8, 3, 5); b.line(shine, 8, 6, 8, 11); b.dot('k', 7, 5, 9, 5); break;
    case 'roe':
      for (const [x, y] of [[6, 6], [10, 6], [8, 10]]) {
        b.oval(shade, x, y, 3); b.oval(main, x, y, 2); b.dot(shine, x - 1, y - 1);
      }
      break;
    case 'knife':
      b.line(shade, 3, 12, 7, 8); b.line(main, 3, 11, 6, 8);
      b.poly(shine, 6, 7, 13, 2, 12, 7, 8, 10); b.line(main, 7, 8, 12, 4); break;
    case 'cloth':
      b.poly(shade, 2, 6, 8, 3, 13, 4, 12, 11, 7, 13, 3, 12);
      b.poly(main, 3, 6, 8, 4, 12, 5, 10, 8, 6, 10); b.line(shine, 5, 7, 9, 5, 11, 5); break;
    case 'crystal':
      b.poly(shade, 3, 9, 6, 3, 10, 2, 13, 8, 9, 13, 5, 12);
      b.poly(main, 4, 9, 7, 4, 10, 3, 9, 8, 6, 11); b.line(shine, 9, 4, 8, 8, 5, 10); break;
    case 'worm':
      b.line(shade, 3, 10, 6, 12, 9, 10, 7, 6, 9, 3, 12, 4);
      b.line(main, 3, 9, 6, 11, 8, 9, 6, 6, 8, 3, 11, 3); b.dot(shine, 6, 10, 7, 6, 10, 3); break;
    case 'heart':
      b.poly(shade, 2, 6, 4, 4, 7, 4, 8, 6, 10, 4, 12, 4, 14, 7, 12, 10, 8, 13, 4, 10);
      b.poly(main, 3, 6, 6, 5, 8, 7, 11, 5, 13, 7, 8, 12); b.dot(shine, 5, 6, 6, 6); break;
    case 'gear':
      b.oval(shade, 8, 8, 4);
      for (const [x, y] of [[8, 3], [8, 13], [3, 8], [13, 8], [4, 4], [12, 4], [4, 12], [12, 12]]) b.oval(main, x, y, 1);
      b.oval(main, 8, 8, 3); b.oval('k', 8, 8, 1); b.dot(shine, 7, 6); break;
    case 'net':
      b.poly(shade, 3, 4, 13, 4, 10, 12, 6, 12); b.line(shine, 3, 4, 13, 4); b.line(main, 5, 7, 11, 7);
      b.line(main, 6, 10, 10, 10); b.line(main, 7, 6, 8, 12); b.line(main, 9, 6, 8, 12); break;
    case 'cup':
      b.poly(shade, 3, 3, 13, 3, 12, 8, 9, 10, 9, 12, 12, 13, 4, 13, 7, 12, 7, 10, 4, 8);
      b.line(main, 4, 4, 12, 4); b.line(shine, 5, 5, 6, 8); b.dot(main, 8, 11); break;
    case 'oar':
      b.line(shade, 3, 13, 11, 5); b.line(shine, 3, 12, 10, 5);
      b.poly(main, 8, 4, 11, 2, 13, 4, 11, 7, 8, 7); b.dot(shine, 10, 4); break;
    case 'cloud':
      b.oval(shade, 5, 9, 3, 2); b.oval(main, 8, 7, 4, 3); b.oval(main, 11, 9, 3, 2);
      b.line(shine, 5, 10, 11, 10); b.dot(shade, 7, 12, 10, 12); break;
  }
  return b.finish();
}

const brass = ['y', 'd', 'c'] as const;
const silver = ['a', 'i', 'w'] as const;
const storm = ['u', 'B', 'C'] as const;
const ghost = ['e', 'T', 'A'] as const;
const venom = ['j', 'G', 'J'] as const;
const cursed = ['r', 'R', 'p'] as const;
const abyss = ['v', 'V', 'l'] as const;
const mythic = ['P', 'm', 'f'] as const;

export const lureMatrices = {
  slipstream_spoon: icon('spoon', storm), ectoplasm_bobber: icon('float', ghost),
  spark_plug: icon('bolt', brass), lantern_cluster: icon('lantern', brass),
  carapace_anvil: icon('anvil', silver), venom_vial: icon('vial', venom),
  pack_whistle: icon('whistle', silver), apex_fang: icon('fang', brass),
  mirror_spoon: icon('spoon', silver), socket_wrench: icon('wrench', silver),
  empty_tackle_box: icon('chest', ['h', 'b', 'y']), crew_whistle: icon('whistle', brass),
  tide_pendulum: icon('weight', storm), barometer_jig: icon('compass', storm),
  market_ticker: icon('chart', brass), spectral_anchor: icon('anchor', ghost),
  headhunter_rig: icon('hook', cursed), salvage_magnet: icon('magnet', cursed),
  abyssal_choir: icon('bell', abyss), sin_eater_jig: icon('fish', abyss),
  blood_treble: icon('hook', ['R', 'b', 'r']), drowned_clock: icon('clock', ghost),
  moth_lantern: icon('lantern', abyss), bone_harvester: icon('fang', silver),
  greedy_maw: icon('fish', brass), hollow_idol: icon('idol', abyss),
  phantom_tether: icon('chain', ghost), iron_lung_sinker: icon('weight', silver),
  hex_dice: icon('die', abyss), void_contract: icon('chart', abyss),
  evo_monolith_lead: icon('anvil', mythic), evo_storm_engine: icon('gear', storm),
  evo_aurora_feather: icon('feather', mythic), evo_grand_choir: icon('bell', mythic),
  evo_sovereign_idol: icon('idol', brass), evo_ouroboros_echo: icon('chain', mythic),
  evo_kraken_mint: icon('crown', mythic), evo_astral_compass: icon('compass', mythic),
  evo_chronos_rig: icon('clock', mythic), evo_reaper_maw: icon('fang', mythic),
} satisfies Record<Exclude<V2LureId, LureId>, Matrix>;

export const baitMatrices = {
  glow_paste: icon('vial', ghost), spark_krill: icon('bug', brass),
  chum_bomb: icon('net', cursed), iron_roe: icon('roe', silver),
  wind_shrimp: icon('bug', storm), wisp_nectar: icon('vial', abyss),
  calm_oil: icon('vial', storm), double_drop: icon('roe', ghost),
  guild_voucher: icon('chart', silver), tackle_kit: icon('chest', silver),
  ice_pack: icon('crystal', storm), fillet_knife: icon('knife', silver),
  polishing_cloth: icon('cloth', silver), purifying_salt: icon('crystal', silver),
  mimic_roe: icon('roe', abyss), gilded_worm: icon('worm', brass),
  blood_pact: icon('chart', cursed), corrupt_ichor: icon('vial', cursed),
  forge_spark: icon('bolt', cursed), abyssal_bell_toll: icon('bell', ['l', 'k', 'P']),
} satisfies Record<Exclude<V2BaitId, BaitId>, Matrix>;

function portrait([coat, shadow, trim]: Colors, skin: string, hat: 'cap' | 'hood' | 'tricorne', eyepatch = false): Matrix {
  const b = brush(24);
  b.poly(shadow, 3, 21, 5, 17, 9, 15, 15, 15, 20, 17, 21, 21);
  b.poly(coat, 4, 21, 6, 18, 10, 17, 13, 20, 16, 17, 20, 19, 20, 21);
  b.oval(skin, 12, 11, 5, 6);
  b.line('b', 15, 12, 15, 15, 13, 16);
  b.dot('k', 9, 11, 13, 11);
  b.line('b', 10, 14, 12, 14);
  b.dot('c', 11, 9);
  if (hat === 'hood') {
    b.line(shadow, 6, 16, 5, 10, 7, 6, 12, 3, 17, 5, 18, 11, 17, 16);
    b.line(coat, 6, 9, 8, 6, 12, 4, 16, 6);
  } else if (hat === 'tricorne') {
    b.poly(shadow, 4, 7, 8, 8, 12, 3, 16, 8, 20, 6, 18, 10, 7, 10);
    b.line(trim, 5, 8, 8, 9, 12, 5, 16, 9, 19, 8);
  } else {
    b.poly(coat, 6, 8, 8, 5, 14, 4, 17, 6, 17, 8, 19, 9, 5, 9);
    b.line(trim, 6, 8, 16, 8);
  }
  if (eyepatch) {
    b.line(shadow, 8, 11, 16, 10);
    b.oval('k', 13, 11, 1);
  }
  b.line(trim, 8, 19, 10, 21);
  b.dot(trim, 16, 20);
  return b.finish();
}

export const crewMatrices = {
  deck_mira: portrait(storm, 'h', 'cap'),
  deck_tomas: portrait(brass, 'd', 'tricorne'),
  deck_sable: portrait(abyss, 'p', 'hood'),
  deck_bram: portrait(cursed, 'h', 'tricorne', true),
  deck_nix: portrait(ghost, 'c', 'cap', true),
  deck_kora: portrait(venom, 'd', 'hood'),
  deck_pip: portrait(mythic, 'p', 'cap'),
  deck_olga: portrait(silver, 'h', 'hood', true),
  deck_gideon: portrait(storm, 'p', 'tricorne', true),
  deck_vesper: portrait(abyss, 'c', 'tricorne'),
  deck_hexe: portrait(mythic, 'p', 'hood'),
  deck_barnabas: portrait(venom, 'h', 'cap'),
} satisfies Record<CrewId, Matrix>;

export const tackleModMatrices = {
  hook_barbed: icon('hook', silver), hook_treble: icon('anchor', silver),
  hook_circle: icon('hook', storm), hook_j_sharp: icon('hook', ['w', 'n', 'U']),
  hook_gold_eyed: icon('hook', brass), hook_spectral: icon('hook', ghost),
  hook_harpoon_tip: icon('knife', storm), hook_cursed_claw: icon('fang', cursed),
  sink_split_shot: icon('roe', ['s', 'n', 'a']), sink_pyramid: icon('crystal', brass),
  sink_drop_lead: icon('weight', ['s', 'n', 'a']), sink_bell: icon('bell', brass),
  sink_gyro: icon('gear', brass), sink_tungsten: icon('weight', ['i', 'k', 's']),
  sink_buoy_float: icon('float', cursed), sink_abyss_ball: icon('compass', abyss),
  coat_glitter: icon('crystal', mythic), coat_scent_oil: icon('vial', brass),
  coat_electric: icon('bolt', storm), coat_luminescent: icon('bolt', ghost),
  coat_salted: icon('roe', ['w', 's', 'C']), coat_prismatic: icon('crystal', ['U', 'm', 'Y']),
  coat_soul_ash: icon('cloud', ghost), coat_ichor: icon('vial', ['m', 'V', 'P']),
} satisfies Record<TackleModId, Matrix>;

export const relicMatrices = {
  rel_captains_bunk: icon('cloth', brass), rel_velvet_tray: icon('cloth', mythic),
  rel_brass_vise: icon('anvil', brass), rel_tackle_ledger: icon('chart', ['h', 'b', 'c']),
  rel_salted_hull: icon('oar', brass), rel_gilded_cleat: icon('anchor', brass),
  rel_lucky_albatross: icon('feather', silver), rel_echo_bell: icon('bell', ghost),
  rel_museum_pass: icon('chart', mythic), rel_iron_stomach: icon('cup', silver),
  rel_pact_chalice: icon('cup', cursed), rel_silver_pliers: icon('wrench', ['s', 'i', 'C']),
  rel_ghost_compass: icon('compass', ghost), rel_deep_winch: icon('gear', abyss),
  rel_chum_engine: icon('gear', cursed), rel_crown_of_barbs: icon('crown', cursed),
} satisfies Record<RelicId, Matrix>;

export const curseMatrices = {
  cur_rust_lungs: icon('cloud', cursed), cur_thin_twine: icon('chain', silver),
  cur_empty_pockets: icon('chest', cursed), cur_blind_fog: icon('cloud', abyss),
  cur_tax_hex: icon('die', cursed), cur_dull_foil: icon('spoon', abyss),
  cur_shallow_curse: icon('anchor', abyss), cur_heavy_tide: icon('weight', abyss),
  cur_sinking_heart: icon('heart', abyss), cur_debtors_oar: icon('oar', cursed),
} satisfies Record<CurseId, Matrix>;

export const tideChartMatrices = {
  water_choice: icon('compass', brass), fishing_standard: icon('fish', storm),
  fishing_choppy: icon('float', storm), fishing_elite: icon('anchor', storm),
  fishing_trophy: icon('cup', brass), harbor_outpost: icon('lantern', storm),
  drydock: icon('anvil', storm), event_shrine: icon('idol', ghost),
  tide_boss: icon('crown', abyss),
  mythic_capsule: icon('chest', ['v', 'm', 'C']), free_rerolls: icon('die', ghost),
  poly_next: icon('crystal', ['l', 'B', 'Y']), cash_stash: icon('chest', brass),
  chart_surge: icon('chart', storm), pearl_rain: icon('roe', ['f', 'v', 'w']),
  tradewind_blue: icon('chart', ['U', 'B', 'C']), drowned_wharf: icon('chart', ['s', 'T', 'A']),
  ui_chart_pelagic: icon('chart', ['u', 'T', 'c']), ui_chart_phantom: icon('chart', ['l', 'V', 'C']),
} satisfies Record<ChartNodeKind | TideTagId | 'tradewind_blue' | 'drowned_wharf' | 'ui_chart_pelagic' | 'ui_chart_phantom', Matrix>;

export type NewBossPortraitId = `boss_${Exclude<V2BossRuleId, BossRuleId>}`;
export const bossPortraitMatrices = {
  boss_ledger_audit: portrait(brass, 'a', 'tricorne'),
  boss_last_light: portrait(cursed, 'c', 'hood', true),
  boss_abyssal_angler: portrait(abyss, 's', 'hood', true),
} satisfies Record<NewBossPortraitId, Matrix>;

export type NpcSpriteId = `npc_${NpcId}`;
export const npcPortraitMatrices = {
  npc_vane: portrait(brass, 'a', 'tricorne'),
  npc_marrow: portrait(venom, 'd', 'cap', true),
  npc_oona: portrait(ghost, 'p', 'hood'),
  npc_finch: portrait(storm, 'h', 'tricorne'),
  npc_mags: portrait(silver, 'd', 'hood'),
  npc_the_ink: icon('chart', cursed),
} satisfies Record<NpcSpriteId, Matrix>;
