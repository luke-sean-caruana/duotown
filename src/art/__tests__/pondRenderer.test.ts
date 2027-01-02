import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WATERS } from '../../fishing/waters';
import { renderPond, type PondScene, type ReelView } from '../pondRenderer';

const quiet: PondScene = {
  waterId: 'freshwater_creek', fish: [], bait: null, cast: null, biterId: null, biteLeft: null, bitePerfect: false,
  reel: null, landed: false, reducedMotion: true,
};
const reel: ReelView = {
  pull: 1, fishDir: -1, fishX: 0.4, fishY: 0.5, lineY: 0.5, progress: 40, counterPulling: true, turning: false,
  pumpSeq: 0, depth: true, heat: true, alignment: 1, snagBands: [], inSnagZone: false, lineHeat: 0.2,
  overheated: false, braking: false,
};

describe('renderPond', () => {
  let sea: string[];
  beforeEach(() => {
    sea = [];
    vi.stubGlobal('ImageData', class {
      constructor(bytes: Uint8ClampedArray) { sea.push(bytes.slice(0, 400).join()); }
    });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ putImageData() {} }) }) });
  });
  afterEach(() => vi.unstubAllGlobals());

  /** Plays scenes one after another on a canvas that only records the colors it is given. */
  function colorsOf(...scenes: PondScene[]): Set<string> {
    const colors = new Set<string>();
    const ctx = {
      canvas: { width: 480, height: 270 },
      set fillStyle(color: string) { colors.add(color); },
      fillRect(x: number, y: number, w: number, h: number) {
        expect([x, y, w, h].every(Number.isFinite)).toBe(true);
      },
      drawImage() {}, save() {}, restore() {},
    };
    scenes.forEach((scene, i) => renderPond(ctx as unknown as CanvasRenderingContext2D, scene, 1 + i / 60));
    return colors;
  }

  it('paints every water differently, from the cast to the catch', () => {
    const bait = { x: 0.5, y: 0.5 };
    const skies = WATERS.map(({ id }) => {
      const at = { ...quiet, waterId: id };
      colorsOf(at, { ...at, bait }, { ...at, bait, reel }, { ...at, landed: true });
      return sea.splice(0)[0];
    });
    expect(new Set(skies).size).toBe(WATERS.length);
  });

  it('marks a fish that is about to turn', () => {
    const scene = (turning: boolean) => ({ ...quiet, bait: { x: 0.5, y: 0.5 }, reel: { ...reel, turning } });
    expect(colorsOf(scene(false))).not.toContain('#ffe38b');
    expect(colorsOf(scene(true))).toContain('#ffe38b');
  });

  it('shows how far each keen fish has been won over', () => {
    const fish = { id: 1, x: 0.5, y: 0.5, dir: 1 as const, size: 1, mode: 'stalk' as const, seenMs: 0 };
    const scene = (want: number) => ({ ...quiet, bait: { x: 0.5, y: 0.5 }, fish: [{ ...fish, want }] });
    expect(colorsOf(scene(0))).not.toContain('#f4fbff');
    expect(colorsOf(scene(0.5))).toContain('#f4fbff');
  });
});
