// Scatters a tide's stops over the chart, so every voyage gets its own stretch of sea.
import type { ChartNode } from '../types/state';

export interface ChartSpot {
  x: number;
  y: number;
}

/** Shares of the chart that hold a stop's picture with its name below. */
export const SPOT_HEIGHT = 0.19;
const BOUNDS = { left: 0.15, right: 0.875, top: 0.145, bottom: 0.785 };
/** A linked stop always lies clearly further along than the one before it. */
const MIN_STEP = 0.07;

export function spotWidth(node: Pick<ChartNode, 'title'>): number {
  return Math.min(0.17, Math.max(0.075, 0.018 + node.title.length * 0.0078));
}

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Titles and order never change during a tide, so neither does the map. */
function seedOf(nodes: readonly ChartNode[]): number {
  let hash = 2166136261;
  for (const char of nodes.map((n) => n.id + n.title).join('|')) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

type Pin = ChartSpot & { node: ChartNode; w: number };

/** Nudges stops apart until no two names or pictures touch. Returns how much overlap is left. */
function settle(pins: Pin[], rounds: number): number {
  let left = 0;
  for (let round = 0; round < rounds; round++) {
    left = 0;
    for (let i = 0; i < pins.length; i++) {
      for (let j = i + 1; j < pins.length; j++) {
        const a = pins[i];
        const b = pins[j];
        const overX = (a.w + b.w) / 2 + 0.008 - Math.abs(a.x - b.x);
        const overY = SPOT_HEIGHT - Math.abs(a.y - b.y);
        if (overX > 0 && overY > 0) {
          left += overX * overY;
          if (overX < overY * 0.8) {
            const push = (Math.sign(b.x - a.x || 1) * overX) / 2;
            a.x -= push;
            b.x += push;
          } else {
            const push = (Math.sign(b.y - a.y || b.node.row - a.node.row || 1) * overY) / 2;
            a.y -= push;
            b.y += push;
          }
        }
        const step = b.node.col - a.node.col;
        const short = step === 0 ? 0 : MIN_STEP * step - (b.x - a.x);
        if (short > 0) {
          left += short;
          a.x -= short / 2;
          b.x += short / 2;
        }
        // Up and down keys follow the rows, so a column keeps its order.
        const low = step === 0 ? 0.1 * (b.node.row - a.node.row) - (b.y - a.y) : 0;
        if (low > 0) {
          left += low;
          a.y -= low / 2;
          b.y += low / 2;
        }
      }
    }
    for (const pin of pins) {
      pin.x = clamp(pin.x, BOUNDS.left, BOUNDS.right);
      pin.y = clamp(pin.y, BOUNDS.top, BOUNDS.bottom);
    }
    if (left < 1e-6) return 0;
  }
  return left;
}

/** Where each stop's picture is centered, as shares of the chart's width and height. */
export function layoutChart(nodes: readonly ChartNode[]): Map<string, ChartSpot> {
  const random = seeded(seedOf(nodes));
  const ordered = [...nodes].sort((a, b) => a.col - b.col || a.row - b.row);
  let best: Pin[] = [];
  let bestLeft = Infinity;
  for (let attempt = 0; attempt < 60 && bestLeft > 0; attempt++) {
    const pins = ordered.map((node): Pin => {
      const mates = ordered.filter((n) => n.col === node.col).length;
      const spread = mates > 1 ? (node.row / (mates - 1)) * 0.64 : 0.16 + random() * 0.32;
      return {
        node,
        w: spotWidth(node),
        x: 0.17 + node.col * 0.17 + (random() - 0.5) * 0.17,
        y: BOUNDS.top + spread + (random() - 0.5) * 0.2,
      };
    });
    const left = settle(pins, 160);
    if (left < bestLeft) {
      bestLeft = left;
      best = pins;
    }
  }
  return new Map(best.map((pin) => [pin.node.id, { x: pin.x, y: pin.y }]));
}
