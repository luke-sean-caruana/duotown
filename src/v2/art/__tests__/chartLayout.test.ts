import { describe, expect, it } from 'vitest';
import { generateSeaChart } from '../../engine/seaChart';
import { layoutChart, SPOT_HEIGHT, spotWidth } from '../chartLayout';

/** A small repeatable random source. */
function rng(seed: number) {
  let n = seed;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

const charts = Array.from({ length: 120 }, (_, i) => generateSeaChart(1 + (i % 12), rng(i * 977 + 13)));

describe('chart layout', () => {
  it('never lets two stops touch, and keeps them all on the paper', () => {
    for (const { nodes } of charts) {
      const spots = layoutChart(nodes);
      for (const [i, a] of nodes.entries()) {
        const p = spots.get(a.id)!;
        expect(p.x > 0.14 && p.x < 0.88 && p.y > 0.14 && p.y < 0.79).toBe(true);
        for (const b of nodes.slice(i + 1)) {
          const q = spots.get(b.id)!;
          const clear =
            Math.abs(p.x - q.x) >= (spotWidth(a) + spotWidth(b)) / 2 || Math.abs(p.y - q.y) >= SPOT_HEIGHT - 0.001;
          expect(clear, `${a.title} / ${b.title}`).toBe(true);
        }
      }
    }
  });

  it('always sails onward along a course, and keeps rows in order', () => {
    for (const { nodes } of charts) {
      const spots = layoutChart(nodes);
      for (const a of nodes) {
        for (const id of a.nextIds) expect(spots.get(id)!.x).toBeGreaterThan(spots.get(a.id)!.x + 0.05);
        for (const b of nodes) {
          if (b.col === a.col && b.row > a.row) expect(spots.get(b.id)!.y).toBeGreaterThan(spots.get(a.id)!.y);
        }
      }
    }
  });

  it('stays put while the tide is played, and differs between tides', () => {
    const { nodes } = charts[0];
    const sailed = nodes.map((n) => ({ ...n, state: 'cleared' as const }));
    expect(layoutChart(sailed)).toEqual(layoutChart(nodes));
    const shapes = charts.map((c) => JSON.stringify([...layoutChart(c.nodes).values()]));
    expect(new Set(shapes).size).toBeGreaterThan(100);
  });
});
