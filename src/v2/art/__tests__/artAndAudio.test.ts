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
    [0.5, 0.5, 200, 100],
    [0.06, 0.29, 24, 58],
    [0.94, 0.9, 376, 180],
  ])('runs the line to the live bait at (%s, %s)', (x, y, bx, by) => {
    const { sprite, line } = draw({ act: 1, bobber: { x, y }, hookBait: 'bass' });
    expect(line.at(-1)).toEqual([bx, by]);
    const bait = sprite.mock.calls.find((call) => call[1] === 'bass')!;
    expect(bait[2] + bait[4] / 2).toBeCloseTo(bx);
    expect(sprite.mock.calls.some((call) => call[1] === 'ui_bobber')).toBe(false);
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
    const tones: { type: string; hz: number; when: number }[] = [];
    const param = () => ({
      value: 0, cancelScheduledValues() {}, setTargetAtTime() {},
      setValueAtTime(value: number) { this.value = value; }, exponentialRampToValueAtTime() {},
    });
    const node = () => ({
      gain: param(), frequency: param(), Q: param(), type: '', stop() {},
      start(when = 0) { start(); tones.push({ type: this.type, hz: this.frequency.value, when }); },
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
    return { engine: new V2SoundEngine(), context, start, tones };
  }

  const midi = (note: number) => 440 * 2 ** ((note - 69) / 12);

  it('plays catch as a rising triad over a splash', async () => {
    const { engine, context, tones } = audioFixture();
    context.resume.mockImplementationOnce(async () => { context.state = 'running'; });
    await engine.start();
    tones.length = 0;
    engine.play('catch');
    const triad = tones.filter((tone) => tone.type === 'triangle');
    expect(triad.map((tone) => tone.hz)).toEqual([midi(69), midi(73), midi(76)]);
    expect(triad[0].when).toBeLessThan(triad[2].when);
    expect(tones.filter((tone) => tone.type === '')).toHaveLength(2);
    await engine.dispose();
  });

  it('keeps act changes silent before audio starts', async () => {
    const { engine, context, tones } = audioFixture();
    engine.setScene(3, 0);
    expect(tones).toEqual([]);
    context.resume.mockImplementationOnce(async () => { context.state = 'running'; });
    await engine.start();
    // Only the ambience beds and the first loop step: act III opens on A2.
    expect(tones.some((tone) => tone.hz === midi(33))).toBe(true);
    await engine.dispose();
  });

  it.each([
    [2, 'sine', [midi(81), midi(86), midi(84)], 1],
    [5, 'triangle', [midi(68), midi(63)], 2 ** (-35 / 1200)],
  ] as const)('announces act %i alone on its lead voice', async (act, lead, notes, detune) => {
    const { engine, context, tones } = audioFixture();
    context.resume.mockImplementationOnce(async () => { context.state = 'running'; });
    await engine.start();
    tones.length = 0;
    engine.setScene(act, 0);
    expect(tones.map((tone) => tone.type)).toEqual(notes.map(() => lead));
    tones.forEach((tone, i) => expect(tone.hz).toBeCloseTo(notes[i] * detune, 6));
    tones.length = 0;
    engine.setScene(act, 1);
    vi.advanceTimersByTime(52);
    expect(tones).toEqual([]);
    await engine.dispose();
  });

  it('adds a double thump only at dread 3', async () => {
    const { engine, context, tones } = audioFixture();
    context.resume.mockImplementationOnce(async () => { context.state = 'running'; });
    await engine.start();
    const thumps = () => tones.filter((tone) => tone.hz === 74 || tone.hz === 64);
    engine.setScene(1, 2);
    vi.advanceTimersByTime(52);
    expect(thumps()).toEqual([]);
    engine.setScene(1, 3);
    vi.advanceTimersByTime(26);
    expect(thumps().map((tone) => tone.hz)).toEqual([74, 64]);
    context.currentTime = 1.3;
    vi.advanceTimersByTime(26);
    expect(thumps()).toHaveLength(4);
    engine.stop();
    tones.length = 0;
    context.currentTime = 4;
    vi.advanceTimersByTime(100);
    expect(thumps()).toEqual([]);
    await engine.dispose();
  });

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
    for (const cue of ['cast', 'bite', 'catch', 'parry', 'shock', 'ink', 'snag', 'snap', 'tension', 'win', 'lose', 'plop', 'notice', 'nibble', 'yank', 'hunter', 'chomp'] as const) {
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

describe('atmosphere', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  function scene(width = 400, height = 200) {
    vi.spyOn(sprites, 'drawV2Sprite').mockReturnValue(true);
    vi.spyOn(sprites, 'getMatrixCanvas').mockReturnValue(undefined);
    let rects: { color: string; x: number; y: number; w: number; h: number }[] = [];
    const shifts: number[] = [];
    const ctx = {
      canvas: { width, height },
      save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillStyle: '',
      drawImage(...args: number[]) { shifts.push(args[5]); },
      fillRect(x: number, y: number, w: number, h: number) {
        expect([x, y, w, h].every(Number.isFinite)).toBe(true);
        expect(this.fillStyle).toMatch(/^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/);
        rects.push({ color: this.fillStyle, x, y, w, h });
      },
    };
    const draw = (state: PondV2RenderState, t: number) => {
      rects = [];
      shifts.length = 0;
      renderPondV2(ctx as unknown as CanvasRenderingContext2D, state, t);
      const frame = rects;
      const tagged = (prefix: string) => frame.filter((rect) => rect.color.startsWith(prefix));
      return { shifts: [...shifts], tagged };
    };
    return draw;
  }

  const reel = {
    fishX: 0.5, fishY: 0.5, lineY: 0.5, lineHeat: 0, currentVx: 0, currentVy: 0, fishDir: -1,
    mimicDecoyX: null, parrySeq: 0, inkSeq: 0, shockSeq: 0, snagBands: [], lunge: { phase: 'idle' },
    move: { activeKind: null, phase: 'idle', inkRemaining: 0, shockStunRemaining: 0 },
  } as unknown as NonNullable<PondV2RenderState['reel']>;

  it('ripples tier 3 water by at most 2px, and only with motion allowed', () => {
    const draw = scene();
    const { shifts } = draw({ act: 2, dreadTier: 3 }, 1);
    expect(shifts.length).toBeGreaterThan(10);
    expect(Math.max(...shifts.map(Math.abs))).toBe(2);
    expect(draw({ act: 2, dreadTier: 2 }, 1).shifts).toEqual([]);
    expect(draw({ act: 2, dreadTier: 3, reducedMotion: true }, 1).shifts).toEqual([]);
  });

  it('surfaces eyes briefly, never while reeling or with reduced motion', () => {
    const draw = scene();
    const eyes = (state: Partial<PondV2RenderState>, t: number) =>
      draw({ act: 2, dreadTier: 3, ...state }, t).tagged('#d9f6ec').length;
    expect(eyes({}, 5.15)).toBe(4);
    expect(eyes({}, 13.15)).toBe(4);
    expect(eyes({}, 5.4)).toBe(0);
    expect(eyes({ reel }, 5.15)).toBe(0);
    expect(eyes({ reducedMotion: true }, 5.15)).toBe(0);
    expect(eyes({ dreadTier: 2 }, 5.15)).toBe(0);
  });

  it('breathes the tier 3 vignette unless motion is reduced', () => {
    const draw = scene();
    const edge = (t: number, reducedMotion: boolean) =>
      draw({ act: 1, dreadTier: 3, reducedMotion }, t).tagged('#160c2226')[0].h;
    const quarter = Math.PI / 2 / 1.8;
    expect(edge(quarter, false) - edge(quarter * 3, false)).toBe(2);
    expect(edge(quarter, true)).toBe(edge(quarter * 3, true));
  });

  it('flashes once for a boss arrival with a sky lift that only fades', () => {
    const draw = scene();
    const flash = (t: number, reducedMotion = false) => {
      const { tagged } = draw({ act: 3, bossArrivedAtSec: 10, reducedMotion }, t);
      return { bolt: tagged('#fffbe8').length, sky: parseInt(tagged('#fff1d6')[0]?.color.slice(7) ?? '0', 16) };
    };
    const levels = [10, 10.3, 10.6, 10.9, 11.19].map((t) => flash(t));
    expect(levels.every((level) => level.bolt > 0)).toBe(true);
    levels.slice(1).forEach((level, i) => expect(level.sky).toBeLessThan(levels[i].sky));
    for (const quiet of [flash(9.9), flash(11.3), flash(10.3, true)]) expect(quiet).toEqual({ bolt: 0, sky: 0 });
  });

  it('dims one horizon lantern per boss phase past the first', () => {
    const draw = scene();
    const lanterns = (state: Partial<PondV2RenderState>) => {
      const { tagged } = draw({ act: 3, ...state }, 1);
      return { lit: tagged('#ffb452').filter((r) => r.color === '#ffb452'), out: tagged('#5c3b3a') };
    };
    expect(lanterns({}).lit).toHaveLength(0);
    expect(lanterns({ bossArrivedAtSec: null }).lit).toHaveLength(0);
    expect(lanterns({ championId: 'snag' }).lit).toHaveLength(6);
    expect(lanterns({ bossPhaseIndex: 1 }).lit).toHaveLength(6);
    const third = lanterns({ bossPhaseIndex: 3, reducedMotion: true });
    expect(third.lit).toHaveLength(4);
    expect(third.out).toHaveLength(2);
    expect(Math.max(...third.out.map((r) => r.x))).toBeLessThan(Math.min(...third.lit.map((r) => r.x)));
  });

  it('lights the angler water and line, dips the lamp on armor loss and bares teeth in phase 4', () => {
    const draw = scene();
    const state: PondV2RenderState = {
      act: 5, championId: 'abyssal_angler', reel, bossPhaseIndex: 3, bossArmorRemaining: 3,
    };
    const lamp = (next: Partial<PondV2RenderState>, t: number) => draw({ ...state, ...next }, t);
    const glow = (frame: ReturnType<typeof lamp>) => parseInt(frame.tagged('#ff3870')[0].color.slice(7), 16);

    const calm = lamp({}, 2);
    const lit = calm.tagged('#ff3870').filter((r) => ['#ff3870be', '#ff387069'].includes(r.color));
    expect(lit.some((r) => r.w > 1)).toBe(true);
    expect(lit.some((r) => r.w === 1)).toBe(true);
    expect(calm.tagged('#030107')).toEqual([]);
    expect(glow(lamp({ bossArmorRemaining: 2 }, 2.1))).toBeLessThan(glow(calm));
    expect(glow(lamp({ bossArmorRemaining: 2 }, 2.6))).toBe(glow(calm));
    expect(glow(lamp({ bossArmorRemaining: 1, reducedMotion: true }, 3))).toBe(glow(calm));
    expect(lamp({ bossPhaseIndex: 4 }, 4).tagged('#030107').length).toBeGreaterThan(0);
    expect(draw({ act: 5, championId: 'snag', bossPhaseIndex: 4 }, 4).tagged('#ff3870')).toEqual([]);
  });

  it.each([[2, 2], [320, 160], [960, 540]])('renders every effect at once on a %i×%i canvas', (w, h) => {
    const draw = scene(w, h);
    for (const reducedMotion of [false, true]) {
      for (const active of [reel, null]) {
        expect(() => draw({
          act: 5, dreadTier: 3, championId: 'abyssal_angler', reel: active, bossArrivedAtSec: 5,
          bossPhaseIndex: 4, bossArmorRemaining: 0, reducedMotion,
        }, 5.15)).not.toThrow();
      }
    }
  });
});
