import { fishSprites } from '../../art/fishSprites';
import { itemSprites } from '../../art/itemSprites';
import { palette, type Matrix } from '../../art/palette';
import { getSpriteCanvas, getSpriteDataUrl, hasSprite } from '../../art/spriteRenderer';
import {
  expansionPalette, getExpansionSpriteCanvas, getExpansionSpriteDataUrl, hasExpansionSprite,
} from '../../expansion/expansionSprites';
import {
  baitMatrices, bossChampions, bossPortraitMatrices, crewMatrices, curseMatrices,
  fishMatrices, lureMatrices, npcPortraitMatrices, relicMatrices, tackleModMatrices, tideChartMatrices,
  type ChampionId, type SpriteFrames,
} from './fishMatrices';
import { portraits, type PortraitId } from './portraits';

const matrices = {
  ...fishMatrices, ...lureMatrices, ...baitMatrices, ...crewMatrices, ...tackleModMatrices,
  ...relicMatrices, ...curseMatrices, ...tideChartMatrices, ...bossPortraitMatrices,
  ...npcPortraitMatrices,
  ...portraits,
};
const legacyMatrices = { ...fishSprites, ...itemSprites };

/** Portraits are drawn with the boss portraits' colours. */
const paletteFor = (id: string) => (Object.hasOwn(portraits, id as PortraitId) ? expansionPalette : palette);

export type V2SpriteId = keyof typeof matrices | ChampionId | keyof typeof legacyMatrices
  | Parameters<typeof getExpansionSpriteCanvas>[0];
export type SpriteFrame = 0 | 1;

export function hasV2Sprite(id: string): id is V2SpriteId {
  return Object.hasOwn(matrices, id) || Object.hasOwn(bossChampions, id) || hasSprite(id) || hasExpansionSprite(id);
}

function selectFrame(matrix: Matrix | SpriteFrames, frame: SpriteFrame): Matrix {
  return typeof matrix[0] === 'string' ? matrix as Matrix : (matrix as SpriteFrames)[frame];
}

/** Returns V2 or core sprite pixels without allocating a canvas. */
export function getV2SpriteMatrix(id: string, frame: SpriteFrame = 0): Matrix | undefined {
  if (Object.hasOwn(matrices, id)) return selectFrame(matrices[id as keyof typeof matrices], frame);
  if (Object.hasOwn(bossChampions, id)) return bossChampions[id as ChampionId].frames[frame];
  if (hasSprite(id)) return selectFrame(legacyMatrices[id], frame);
  return undefined;
}

const canvases = new WeakMap<Matrix, HTMLCanvasElement>();
const urls = new WeakMap<HTMLCanvasElement, string>();

export function getV2SpriteCanvas(id: string, frame: SpriteFrame = 0): HTMLCanvasElement | undefined {
  if (hasSprite(id)) return getSpriteCanvas(id, frame);
  if (hasExpansionSprite(id)) return getExpansionSpriteCanvas(id);
  const matrix = getV2SpriteMatrix(id, frame);
  return matrix && getMatrixCanvas(matrix);
}

/** A sprite that is not in the registry, such as one pose of a fish. */
export function getMatrixCanvas(matrix: Matrix): HTMLCanvasElement | undefined {
  const cached = canvases.get(matrix);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = matrix.length;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  const colors = paletteFor(id);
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

export function getV2SpriteDataUrl(id: string, frame: SpriteFrame = 0): string | undefined {
  if (hasSprite(id)) return getSpriteDataUrl(id, frame);
  if (hasExpansionSprite(id)) return getExpansionSpriteDataUrl(id);
  const canvas = getV2SpriteCanvas(id, frame);
  if (!canvas) return undefined;
  const cached = urls.get(canvas);
  if (cached !== undefined) return cached;
  const url = canvas.toDataURL();
  urls.set(canvas, url);
  return url;
}

export function drawV2Sprite(
  ctx: CanvasRenderingContext2D, id: string, x: number, y: number,
  width: number, height = width, frame: SpriteFrame = 0, flipX = false,
): boolean {
  const canvas = getV2SpriteCanvas(id, frame);
  if (!canvas) return false;
  const w = Math.round(width);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x) + (flipX ? w : 0), Math.round(y));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(canvas, 0, 0, w, Math.round(height));
  ctx.restore();
  return true;
}
