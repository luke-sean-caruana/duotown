import type { FishId } from '../fishing/fish';
import { fishSprites } from './fishSprites';
import { moreFishSprites, type SpriteFrames } from './moreFishSprites';
import { palette, type Matrix } from './palette';
import { portraitPalette, portraits, type PortraitId } from './portraits';
import { tackleSprites } from './tackleSprites';
import type { TackleId } from '../run/tackle';

export type SpriteFrame = 0 | 1;
export type SpriteId = FishId | TackleId | PortraitId;

const fish: Record<FishId, SpriteFrames> = { ...fishSprites, ...moreFishSprites };
/** Only fish move. */
const still = Object.entries({ ...tackleSprites, ...portraits }).map(([id, matrix]) => [id, [matrix, matrix]]);
const sprites: Record<SpriteId, SpriteFrames> = { ...fish, ...Object.fromEntries(still) };

/** The letters in a sprite's pixels stand for these colors. */
export const paletteFor = (id: SpriteId) => (Object.hasOwn(portraits, id) ? portraitPalette : palette);

/** Sprite pixels, without allocating a canvas. */
export const getSpriteMatrix = (id: SpriteId, frame: SpriteFrame = 0): Matrix => sprites[id][frame];

const canvases = new WeakMap<Matrix, HTMLCanvasElement>();
const urls = new WeakMap<Matrix, string>();

function getSpriteCanvas(matrix: Matrix, colors: Record<string, string>): HTMLCanvasElement {
  const cached = canvases.get(matrix);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = matrix.length;
  const ctx = canvas.getContext('2d')!;
  for (const [y, row] of matrix.entries()) {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '.') continue;
      ctx.fillStyle = colors[row[x]];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  canvases.set(matrix, canvas);
  return canvas;
}

export function getSpriteDataUrl(id: SpriteId): string {
  const matrix = getSpriteMatrix(id);
  let url = urls.get(matrix);
  if (url === undefined) urls.set(matrix, url = getSpriteCanvas(matrix, paletteFor(id)).toDataURL());
  return url;
}
