import { expect, it } from 'vitest';
import { DAYS } from '../../run/run';
import { actOf } from '../../run/story';
import { DAWN_SECONDS, drawDawnScene } from '../dawnScene';

/** Everything painted for one frame, in order. */
function frame(day: number, t: number): string {
  const painted: string[] = [];
  let color = '';
  const ctx = {
    canvas: {},
    globalAlpha: 1,
    drawImage(_from: unknown, ...box: number[]) {
      if (!box.every(Number.isFinite)) throw new Error(`bad copy on day ${day}: ${box}`);
      painted.push(`copy ${box}`);
    },
    set fillStyle(next: string) {
      expect(next).toMatch(/^#([0-9a-f]{6}|[0-9a-f]{8})$/);
      color = next;
    },
    fillRect(...box: number[]) {
      if (!box.every(Number.isFinite)) throw new Error(`bad box on day ${day}: ${box}`);
      painted.push(`${color} ${box}`);
    },
  };
  drawDawnScene(ctx as unknown as CanvasRenderingContext2D, 320, 200, actOf(day), t);
  return painted.join('\n');
}

it('gives every day a daybreak of its own, which moves', () => {
  const days = Array.from({ length: DAYS }, (_, i) => i + 1);
  expect(new Set(days.map((day) => frame(day, DAWN_SECONDS))).size).toBe(DAYS);
  for (const day of days) expect(frame(day, 0)).not.toBe(frame(day, 1));
});
