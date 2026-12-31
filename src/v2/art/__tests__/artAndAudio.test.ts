import { describe, expect, it } from 'vitest';
import { palette, type Matrix } from '../../../art/palette';
import { V2SoundEngine } from '../../audio/soundEngine';
import { getActTheme } from '../actThemes';
import {
  baitMatrices, bossChampions, bossPortraitMatrices, crewMatrices, curseMatrices,
  fishMatrices, lureMatrices, relicMatrices, tackleModMatrices, tideChartMatrices,
} from '../fishMatrices';
import { getV2SpriteMatrix, hasV2Sprite } from '../spriteCache';

function expectPixels(matrix: Matrix | undefined, size: number) {
  expect(matrix).toHaveLength(size);
  const colors = new Set<string>();
  for (const row of matrix ?? []) {
    expect(row).toHaveLength(size);
    for (const pixel of row) colors.add(pixel);
  }
  expect([...colors].filter((pixel) => !Object.hasOwn(palette, pixel))).toEqual([]);
  expect(colors).toContain('.');
  expect(colors.size).toBeGreaterThan(2);
}

describe('V2 sprite registry', () => {
  const fish = Object.entries(fishMatrices);
  it('contains 34 distinct fish designs', () => {
    expect(fish).toHaveLength(34);
    expect(new Set(fish.map(([, frames]) => frames[0].join(''))).size).toBe(34);
  });

  it.each(fish)('%s resolves two distinct 24×24 frames', (id, frames) => {
    expect(hasV2Sprite(id)).toBe(true);
    expectPixels(getV2SpriteMatrix(id, 0), 24);
    expectPixels(getV2SpriteMatrix(id, 1), 24);
    expect(getV2SpriteMatrix(id, 0)).toBe(frames[0]);
    expect(getV2SpriteMatrix(id, 1)).toBe(frames[1]);
    expect(frames[0]).not.toEqual(frames[1]);
  });

  const groups = [
    { group: 'lures', sprites: lureMatrices, count: 40, size: 16 },
    { group: 'baits', sprites: baitMatrices, count: 20, size: 16 },
    { group: 'crew', sprites: crewMatrices, count: 12, size: 24 },
    { group: 'tackle mods', sprites: tackleModMatrices, count: 24, size: 16 },
    { group: 'relics', sprites: relicMatrices, count: 16, size: 16 },
    { group: 'curses', sprites: curseMatrices, count: 10, size: 16 },
    { group: 'tide charts', sprites: tideChartMatrices, count: 19, size: 16 },
    { group: 'boss portraits', sprites: bossPortraitMatrices, count: 3, size: 24 },
  ];
  it.each(groups)('validates the $count $group icons', ({ sprites, count, size }) => {
    const entries = Object.entries(sprites);
    expect(entries).toHaveLength(count);
    for (const [id, matrix] of entries) {
      expect(hasV2Sprite(id), id).toBe(true);
      expect(getV2SpriteMatrix(id), id).toBe(matrix);
      expectPixels(matrix, size);
    }
  });

  it('covers each tide boss and miniboss', () => {
    expect(Object.keys(bossChampions)).toHaveLength(21);
  });

  it.each(Object.entries(bossChampions))('%s has two champion frames and three valid anchors', (id, champion) => {
    expect(hasV2Sprite(id)).toBe(true);
    expectPixels(getV2SpriteMatrix(id, 0), 40);
    expectPixels(getV2SpriteMatrix(id, 1), 40);
    expect(champion.frames[0]).not.toEqual(champion.frames[1]);
    const { speciesId, mouthX, mouthY, bodyX, bodyY, attackX, attackY } = champion.anchors;
    expect(hasV2Sprite(speciesId)).toBe(true);
    for (const [x, y] of [[mouthX, mouthY], [bodyX, bodyY], [attackX, attackY]]) {
      expect(champion.frames[0][y]?.[x]).toMatch(/^[^.]+$/);
    }
  });

  it('recognizes legacy sprites and rejects unknown IDs', () => {
    expectPixels(getV2SpriteMatrix('ui_bobber'), 16);
    expect(hasV2Sprite('boss_old_foggy')).toBe(true);
    expect(hasV2Sprite('unsupported')).toBe(false);
    expect(getV2SpriteMatrix('unsupported')).toBeUndefined();
  });
});

it('resolves all act horizons and location overrides with a dread tint', () => {
  const acts = [1, 2, 3, 4, 5] as const;
  expect(new Set(acts.map((act) => getActTheme(act).horizon)).size).toBe(5);
  for (const act of acts) {
    expect(getActTheme(act, undefined, 3).water).not.toBe(getActTheme(act).water);
  }
  expect(getActTheme(3, 'tradewind_blue').horizon).toBe('open_sea');
  expect(getActTheme(4, 'drowned_wharf').horizon).toBe('drowned_wharf');
});

it('allows audio preferences and lifecycle calls without browser audio', async () => {
  const engine = new V2SoundEngine();
  engine.setScene(5, 3);
  engine.setTension(0.9);
  engine.setMuted(true, 'music');
  expect(engine.isMuted('music')).toBe(true);
  expect(engine.isMuted('sfx')).toBe(false);
  expect(await engine.start()).toBe(false);
  engine.play('stinger');
  engine.stop();
  await engine.dispose();
});
