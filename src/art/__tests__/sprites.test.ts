import { describe, expect, it } from 'vitest';
import { FISH_LIST } from '../../fishing/fish';
import { portraits } from '../portraits';
import { getSpriteMatrix, paletteFor, type SpriteId } from '../spriteCache';
import { tackleSprites } from '../tackleSprites';

const IDS = [...FISH_LIST.map(({ id }) => id), ...Object.keys({ ...portraits, ...tackleSprites })] as SpriteId[];

describe('sprites', () => {
  it('draws everything as its own two square frames in palette colors', () => {
    const designs = new Set<string>();
    for (const id of IDS) {
      for (const frame of [0, 1] as const) {
        const matrix = getSpriteMatrix(id, frame);
        expect(matrix.length, id).toBeGreaterThan(0);
        for (const row of matrix) {
          expect(row, id).toHaveLength(matrix.length);
          for (const color of row) expect(paletteFor(id), id).toHaveProperty([color]);
        }
      }
      designs.add(getSpriteMatrix(id).join());
    }
    expect(designs.size).toBe(IDS.length);
  });
});
