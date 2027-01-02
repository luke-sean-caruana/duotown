// Icons for everything on Marrow's shelves.
import type { TackleId } from '../run/tackle';
import { brush, type Matrix } from './palette';

type Glyph = 'gear' | 'roe' | 'hook' | 'weight' | 'fang' | 'anchor' | 'vial' | 'float' | 'knife' | 'bell';
type Colors = readonly [main: string, shade: string, shine: string];

function icon(kind: Glyph, [main, shade, shine]: Colors): Matrix {
  const b = brush(16);
  switch (kind) {
    case 'float':
      b.line(shade, 8, 1, 8, 14); b.oval(shade, 8, 8, 4, 5); b.oval(main, 8, 6, 4, 3);
      b.line(shine, 5, 6, 6, 4, 8, 4); break;
    case 'vial':
      b.line(shade, 6, 3, 10, 3); b.poly(shade, 6, 4, 10, 4, 10, 7, 12, 10, 11, 13, 5, 13, 4, 10, 6, 7);
      b.oval(main, 8, 10, 3, 2); b.dot(shine, 6, 9, 8, 11, 7, 6); break;
    case 'fang':
      b.poly(shade, 3, 3, 11, 4, 12, 7, 10, 11, 6, 14, 4, 13, 7, 8);
      b.poly(main, 4, 4, 10, 5, 10, 8, 6, 12, 8, 8); b.line(shine, 5, 4, 9, 6); break;
    case 'hook':
    case 'anchor':
      b.oval(shade, 8, 3, 2); b.dot('.', 8, 3); b.line(main, 8, 5, 8, 12, 6, 13, 4, 12, 3, 9);
      b.line(shine, 8, 6, 8, 10); b.dot(main, 4, 10);
      if (kind === 'anchor') { b.line(main, 8, 12, 10, 13, 12, 12, 13, 9); b.line(shade, 5, 6, 11, 6); }
      break;
    case 'bell':
      b.oval(shine, 8, 12, 1); b.poly(shade, 3, 11, 5, 8, 5, 5, 7, 3, 9, 3, 11, 5, 11, 8, 13, 11);
      b.line(main, 4, 10, 12, 10); b.line(shine, 6, 8, 6, 5, 8, 4); break;
    case 'weight':
      b.oval(shade, 8, 4, 2); b.dot('.', 8, 3);
      b.poly(main, 6, 6, 10, 6, 13, 12, 11, 13, 4, 13, 3, 12); b.line(shine, 6, 8, 5, 11);
      b.line(shade, 5, 12, 12, 12); break;
    case 'roe':
      for (const [x, y] of [[6, 6], [10, 6], [8, 10]]) {
        b.oval(shade, x, y, 3); b.oval(main, x, y, 2); b.dot(shine, x - 1, y - 1);
      }
      break;
    case 'knife':
      b.line(shade, 3, 12, 7, 8); b.line(main, 3, 11, 6, 8);
      b.poly(shine, 6, 7, 13, 2, 12, 7, 8, 10); b.line(main, 7, 8, 12, 4); break;
    case 'gear':
      b.oval(shade, 8, 8, 4);
      for (const [x, y] of [[8, 3], [8, 13], [3, 8], [13, 8], [4, 4], [12, 4], [4, 12], [12, 12]]) b.oval(main, x, y, 1);
      b.oval(main, 8, 8, 3); b.oval('k', 8, 8, 1); b.dot(shine, 7, 6); break;
  }
  return b.finish();
}

const brass = ['y', 'd', 'c'] as const;
const storm = ['u', 'B', 'C'] as const;
const cursed = ['r', 'R', 'p'] as const;
const abyss = ['v', 'V', 'l'] as const;

export const tackleSprites: Record<TackleId, Matrix> = {
  deep_winch: icon('gear', abyss),
  chum_engine: icon('gear', cursed),
  gilded_cleat: icon('anchor', brass),
  salted_wax: icon('roe', ['w', 's', 'C']),
  gold_eyed_hook: icon('hook', brass),
  drop_lead: icon('weight', ['s', 'n', 'a']),
  scent_oil: icon('vial', brass),
  buoy_float: icon('float', cursed),
  harpoon_tip: icon('knife', storm),
  split_shot: icon('roe', ['s', 'n', 'a']),
  tungsten_weight: icon('weight', ['i', 'k', 's']),
  bell_sinker: icon('bell', brass),
  cursed_claw: icon('fang', cursed),
};
