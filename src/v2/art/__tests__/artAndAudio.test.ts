import { afterEach, describe, expect, it, vi } from 'vitest';
import { palette, type Matrix } from '../../../art/palette';
import { V2SoundEngine } from '../../audio/soundEngine';
import { renderPondV2, type PondV2RenderState } from '../pondV2Renderer';
import * as sprites from '../spriteCache';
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

describe('pond signals', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  function draw(state: PondV2RenderState) {
    const sprite = vi.spyOn(sprites, 'drawV2Sprite').mockReturnValue(true);
    const line: number[][] = [];
    const warnings: number[] = [];
    const ctx = {
      canvas: { width: 400, height: 200 },
      save() {}, restore() {}, fillStyle: '',
      fillRect(x: number, y: number) {
        if (this.fillStyle === '#e8f6d9') line.push([x, y]);
        if (this.fillStyle === '#9e304342') warnings.push(x);
      },
    };
    renderPondV2(ctx as unknown as CanvasRenderingContext2D, state, 0.4);
    return { sprite, line, warnings };
  }

  it.each([
    [0.5, 0.5, 6, -7, 212, 93],
    [0.06, 0.29, -6, -7, 20, 56],
    [0.94, 0.94, 6, 1, 380, 188],
  ])('aligns the line and sprite with the jig ring at (%s, %s)', (x, y, dx, dy, bx, by) => {
    const { sprite, line } = draw({ act: 1, bobber: { x, y }, waitJig: { bobberOffset: { dx, dy } } });
    expect(line.at(-1)).toEqual([bx, by]);
    expect(sprite).toHaveBeenCalledWith(expect.anything(), 'ui_bobber', bx - 7, by - 11, 14);
  });

  it('draws explicit wave warnings without a hooked fish', () => {
    expect(draw({ act: 3, weatherWarning: true }).warnings).toEqual([156]);
  });

  it.each([
    [5, true, 'idle', 1],
    [3, false, 'telegraph', 1],
    [3, false, 'active', 0],
  ] as const)('shows only active warnings in act %i, riptide %s, shock %s', (act, riptideTelegraphing, phase, count) => {
    const reel = {
      fishX: 0.5, fishY: 0.5, lineY: 0.5, lineHeat: 0, currentVx: 0.1, currentVy: 0,
      riptideTelegraphing, lunge: { phase: 'idle' },
      move: { activeKind: 'shock', phase, phaseRemaining: 0.2, inkRemaining: 0 },
    } as PondV2RenderState['reel'];
    expect(draw({ act, reel, cannonWarnings: [] }).warnings).toHaveLength(count);
  });
});

describe('browser audio', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function audioFixture() {
    vi.useFakeTimers();
    const start = vi.fn();
    const param = () => ({
      value: 0, cancelScheduledValues() {}, setTargetAtTime() {},
      setValueAtTime() {}, exponentialRampToValueAtTime() {},
    });
    const node = () => ({
      gain: param(), frequency: param(), Q: param(), start, stop() {},
      connect(target: unknown) { return target; },
    });
    class Context {
      state = 'suspended';
      currentTime = 0;
      sampleRate = 100;
      createGain = node;
      createOscillator = node;
      createDynamicsCompressor = node;
      createBufferSource = node;
      createBiquadFilter = node;
      createBuffer = () => ({ duration: 3.5, getChannelData: () => new Float32Array(350) });
      resume = vi.fn(async () => {});
      close = vi.fn(async () => { this.state = 'closed'; });
    }
    const context = new Context();
    vi.stubGlobal('window', { AudioContext: class { constructor() { return context; } } });
    return { engine: new V2SoundEngine(), context, start };
  }

  it('retries blocked unlocks, schedules each cue and releases the single scheduler and context', async () => {
    const { engine, context, start } = audioFixture();
    context.resume.mockRejectedValueOnce(new Error('blocked'));
    expect(await engine.start()).toBe(false);
    expect(await engine.start()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    context.resume.mockImplementationOnce(async () => { context.state = 'running'; });
    expect(await engine.start()).toBe(true);
    expect(await engine.start()).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    for (const cue of ['cast', 'bite', 'catch', 'parry', 'shock', 'ink', 'snag', 'snap', 'tension', 'win', 'lose'] as const) {
      start.mockClear();
      engine.play(cue);
      expect(start, cue).toHaveBeenCalled();
    }
    await engine.dispose();
    await engine.dispose();
    expect(context.close).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not restart the scheduler if disposed during resume', async () => {
    const { engine, context } = audioFixture();
    context.resume.mockImplementationOnce(async () => { context.state = 'running'; });
    const pending = engine.start();
    await engine.dispose();
    expect(await pending).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
