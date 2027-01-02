import { describe, expect, it } from 'vitest';
import { FAR_Y, NEAR_Y, waterUnder } from '../../../fishing/casting';
import { CAST_TIMES, createAnglerScene, swing, windUp, type SceneFight, type SceneInput } from '../anglerScene';
import { rgb, type SeaLook } from '../seaView';

const W = 250, H = 140;
const quiet: SceneInput = {
  fish: [], fight: null, biterId: null, shadow: rgb('#08202f'), bait: null, biteLeft: null, cast: null,
  landed: false, lineColor: '#ffffff', calm: false,
};
const pulling: SceneFight = {
  fishDir: 1, playerPull: -1, x: 0.5, progress: 22, pumpSeq: 0,
  turning: false, struggling: false,
};
const look: SeaLook = {
  sky: Array(7).fill(rgb('#31557f')), sea: Array(8).fill(rgb('#14465e')),
  deep: rgb('#0f3a52'), foam: rgb('#e6fbf2'), light: rgb('#ffe9a8'), skyline: null, sunless: false,
};
type Scene = ReturnType<typeof createAnglerScene>;
function run(scene: Scene, input: SceneInput, seconds: number, each?: (t: number) => void) {
  for (let t = 0; t < seconds; t += 1 / 60) { scene.step(input, 1 / 60); each?.(t); }
}
function hook(y = 0.5, calm = false) {
  const scene = createAnglerScene(W, H);
  const input = { ...quiet, calm, bait: { x: 0.5, y } };
  run(scene, input, 1);
  return { scene, input: { ...input, fight: pulling } };
}

describe('angler scene', () => {
  it.each([[0.5, FAR_Y], [0.3, 0.5], [0.7, NEAR_Y]])('shows water at (%s, %s) where a pointer finds it', (x, y) => {
    const scene = createAnglerScene(W, H);
    scene.step({ ...quiet, calm: true }, 1 / 60);
    const at = scene.locate(x, y);
    expect(at.x / W).toBeCloseTo(x, 1);
    expect(waterUnder(at.y / H)).toBeCloseTo(y, 1);
  });

  it.each([['near', NEAR_Y], ['mid', 0.55], ['far', FAR_Y]])('keeps a %s fish in view and a good size all through a fight', (_, y) => {
    const { scene, input } = hook(y);
    const moves = new Set<string>();
    for (let leg = 0; leg < 8; leg++) {
      const fight = { ...pulling, fishDir: (leg % 2 ? -1 : 1) as -1 | 1, x: leg % 2 ? 0.2 : 0.8, progress: 15 + leg * 10 };
      run(scene, { ...input, fight }, 2, () => {
        const fish = scene.fishAt();
        expect(fish.x).toBeGreaterThan(0);
        expect(fish.x).toBeLessThan(W);
        expect(fish.size).toBeGreaterThan(W * 0.12);
        moves.add(scene.state().move);
      });
    }
    expect(moves.size).toBeGreaterThan(4);
  });

  it('strikes, is lifted out when landed, then drops away', () => {
    const { scene, input } = hook();
    scene.step(input, 1 / 60);
    expect(scene.state()).toMatchObject({ mode: 'fight', move: 'strike' });
    run(scene, input, 2);
    run(scene, { ...quiet, landed: true }, 1);
    expect(scene.state().mode).toBe('lift');
    expect(scene.fishAt().y).toBeLessThan(H);
    run(scene, quiet, 0.3);
    expect(scene.state().mode).toBe('release');
    run(scene, quiet, 2);
    expect(scene.state().mode).toBe('idle');
  });

  it('carries the fight and the lift through a change of size', () => {
    const { scene, input } = hook();
    scene.step(input, 1 / 60);
    scene.resize(W + 20, H - 30);
    scene.step(input, 1 / 60);
    expect(scene.state().move).toBe('strike');
    run(scene, input, 2);
    scene.resize(W, H);
    run(scene, { ...quiet, landed: true }, 1);
    expect(scene.state().mode).toBe('lift');
    scene.drawSea(look);
    scene.drawActors();
    scene.drawHands([1, 2, 3].map(() => rgb('#885522')), rgb('#ff0000'), 2);
    scene.drawMarks(false);
    expect(scene.bytes).toHaveLength(W * H * 4);
  });

  it('swims off when the line goes, and never leaps with reduced motion', () => {
    const { scene, input } = hook(0.5, true);
    run(scene, input, 12, () => expect(scene.state().move).not.toBe('leap'));
    run(scene, { ...quiet, calm: true }, 0.2);
    expect(scene.state().mode).toBe('lost');
    run(scene, { ...quiet, calm: true }, 2);
    expect(scene.state().mode).toBe('idle');
  });

  it('opens on a fight already under way and draws it', () => {
    const scene = createAnglerScene(W, H);
    scene.step({ ...quiet, bait: { x: 0.5, y: 0.5 }, fight: pulling }, 1 / 60);
    expect(scene.state().move).toBe('run');
    scene.drawSea(look);
    const sea = new Uint32Array(scene.bytes.buffer.slice(0));
    expect(sea.every((c) => c >>> 24 === 255)).toBe(true);
    scene.drawActors();
    scene.drawHands([1, 2, 3].map(() => rgb('#885522')), rgb('#ff0000'), 2);
    scene.drawMarks(false);
    const actors = new Uint32Array(scene.bytes.buffer);
    const drawn = actors.filter(Boolean).length;
    expect(drawn).toBeGreaterThan(200);
    expect(drawn).toBeLessThan(W * H / 2);
  });

  it('brings the rod right back before any throw, however short the pull', () => {
    expect(windUp(0)).toBe(0);
    expect(windUp(1)).toBe(CAST_TIMES.wound);
    let clock = windUp(0.1), wound = false;
    for (let t = 0; clock < CAST_TIMES.release && t < 2; t += 1 / 60) { clock = swing(clock, 1 / 60); wound ||= clock >= CAST_TIMES.wound; }
    expect(wound).toBe(true);
    expect(clock).toBeGreaterThanOrEqual(CAST_TIMES.release);
  });
});
