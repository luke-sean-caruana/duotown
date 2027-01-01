// The angler's own rod, hands and boat rail, seen from behind the grip.
import type { pixelTools } from '../../art/palette';
import type { RodId } from '../../types/game';

type Pixels = ReturnType<typeof pixelTools>;
interface Point { x: number; y: number }

export interface RodPose {
  /** -1 faces hard left, 1 hard right. */
  lean: number;
  /** 0 is straight, 1 is bent double. */
  bend: number;
  /** Where the grip sits across the canvas, from 0 to 1. */
  grip: number;
  /** 1 is drawn right back over the shoulder, -1 is whipped forward, 0 is at rest. */
  load?: number;
}

export interface RodCurve { butt: Point; control: Point; tip: Point }

export interface RodSignals {
  reel?: {
    fishDir: -1 | 1;
    fishX: number;
    lineHeat: number;
    counterPulling?: boolean;
    lunge?: { phase: string };
  } | null;
  /** Horizontal point the idle rod aims at, such as the bobber or the cast reticle. */
  aimX?: number | null;
  /** Where the bait is, once it is out over the water. */
  baitX?: number | null;
  biteActive?: boolean;
  /** How far a cast has the rod drawn back, or -1 as it lets go. */
  load?: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Where the rod wants to be. A hooked fish always drags it the way it is pulling. */
export function targetRodPose({ reel, aimX, baitX, biteActive, load = 0 }: RodSignals): RodPose {
  if (reel) {
    const strain = 0.45 + 0.3 * clamp(reel.lineHeat, 0, 1)
      + (reel.counterPulling ? 0.15 : 0) + (reel.lunge?.phase === 'active' ? 0.15 : 0);
    return {
      lean: reel.fishDir < 0 ? -1 : 1,
      bend: Math.min(1, strain),
      // Brace away from the fish so the hands do not cover it.
      grip: 0.5 + (0.5 - clamp(reel.fishX, 0, 1)) * 0.3,
    };
  }
  if (baitX != null) {
    // Held off to the side, so the rod never covers the bait or what is after it.
    const grip = Math.min(0.84, baitX + 0.24);
    return { lean: clamp((baitX - grip) * 2.2, -0.6, 0.6), bend: biteActive ? 0.5 : 0.08, grip, load };
  }
  return {
    lean: aimX == null ? 0.3 : clamp((aimX - 0.55) * 1.3, -0.6, 0.6),
    bend: biteActive ? 0.5 : load > 0 ? 0.06 + load * 0.3 : 0.06,
    grip: 0.55,
    load,
  };
}

/** Eases toward the target at the same speed at any frame rate. */
export function easeRodPose(from: RodPose, to: RodPose, dtSec: number): RodPose {
  // The whip is far quicker than any other move.
  const rate = (to.load ?? 0) < 0 ? 26 : 9;
  const k = 1 - Math.exp(-rate * clamp(dtSec, 0, 0.25));
  return {
    lean: from.lean + (to.lean - from.lean) * k,
    bend: from.bend + (to.bend - from.bend) * k,
    grip: from.grip + (to.grip - from.grip) * k * 0.45,
    load: (from.load ?? 0) + ((to.load ?? 0) - (from.load ?? 0)) * k,
  };
}

export function rodCurve({ lean, bend, grip, load = 0 }: RodPose, w: number, h: number): RodCurve {
  const butt = { x: w * grip, y: h * 1.03 };
  // Keep the lean readable on very wide ponds without leaving narrow ones.
  const reach = Math.min(w * 0.3, h * 0.85);
  // Drawn back, the tip climbs out of view overhead. Whipped forward, it dips at the water.
  const lift = load > 0 ? load * 0.36 : load * 0.12;
  return {
    butt,
    control: { x: butt.x + lean * reach * (0.5 - bend * 0.28), y: h * (0.55 - bend * 0.25 - lift * 0.6) },
    tip: {
      x: clamp(butt.x + lean * reach * (0.8 + bend * 0.2), 4, w - 4),
      y: h * (0.3 + bend * 0.16 - lift),
    },
  };
}

export function pointOnRod({ butt, control, tip }: RodCurve, u: number): Point {
  const v = 1 - u;
  return {
    x: v * v * butt.x + 2 * u * v * control.x + u * u * tip.x,
    y: v * v * butt.y + 2 * u * v * control.y + u * u * tip.y,
  };
}

const ROD_COLORS: Record<RodId, { blank: string; light: string; wrap: string }> = {
  bamboo: { blank: '#b87f38', light: '#f0c878', wrap: '#7a3f2c' },
  gacha_angler: { blank: '#8450b8', light: '#d8a8ff', wrap: '#f070b8' },
  deep_carbon: { blank: '#3c5878', light: '#94c4e8', wrap: '#40c8d0' },
  high_roller: { blank: '#a83038', light: '#f09080', wrap: '#f0b824' },
};
const INK = '#151525';

function disc(px: Pixels, color: string, x: number, y: number, r: number) {
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.sqrt(Math.max(0, (r + 0.4) ** 2 - dy * dy));
    px.rect(color, x - half, y + dy, half * 2 + 1);
  }
}

/** Gunwale along the bottom edge. It drops away from the side the angler faces. */
export function drawBoatRail(px: Pixels, w: number, h: number, yaw: number) {
  const depth = Math.max(3, h * 0.045);
  for (let x = 0; x < w; x += 4) {
    const side = x / w * 2 - 1;
    const top = h - depth * (0.75 + side * side * 0.9 - side * yaw * 0.35);
    px.rect(INK, x, top - 1, 4, h - top + 1);
    px.rect('#a86d40', x, top, 4, 2);
    px.rect('#6b432c', x, top + 2, 4, h - top);
  }
}

export function drawFirstPersonRod(
  px: Pixels, curve: RodCurve, h: number, rodId: RodId, crank: number,
) {
  const unit = Math.max(0.7, h / 220);
  const colors = ROD_COLORS[rodId];
  const steps = Math.max(24, Math.round(h * 0.6));
  const width = (u: number) => Math.max(1, (1 - u) ** 1.2 * 7 * unit);

  // Outline first so the whole blank reads against bright water.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const { x, y } = pointOnRod(curve, u);
      const r = width(u);
      if (pass === 0) {
        px.rect(INK, x - r / 2 - 1, y - 1, r + 2, 4);
        continue;
      }
      const cork = u < 0.2;
      px.rect(cork ? '#c89860' : colors.blank, x - r / 2, y, r, 2);
      px.rect(cork ? '#ecc890' : colors.light, x - r / 2, y, Math.max(1, r * 0.3), 2);
    }
  }
  for (const u of [0.22, 0.38, 0.55, 0.71, 0.85, 1]) {
    const { x, y } = pointOnRod(curve, u);
    const r = width(u);
    px.rect(colors.wrap, x - r / 2 - 1, y, r + 2, 2);
    px.rect('#dfe9f2', x - 1, y + 2, 2, Math.max(1, 3 * unit * (1 - u * 0.5)));
  }

  // Reel, hung just above the grip.
  const seat = pointOnRod(curve, 0.19);
  const hub = { x: seat.x + 7 * unit, y: seat.y + 2 * unit };
  disc(px, INK, hub.x, hub.y, 9 * unit);
  disc(px, '#71839c', hub.x, hub.y, 7.5 * unit);
  disc(px, '#c3d0de', hub.x, hub.y, 5 * unit);
  disc(px, colors.wrap, hub.x, hub.y, 2.5 * unit);
  const knob = { x: hub.x + Math.cos(crank) * 11 * unit, y: hub.y + Math.sin(crank) * 7 * unit };
  px.line(INK, hub.x, hub.y, knob.x, knob.y, Math.max(2, 3 * unit));

  const grip = pointOnRod(curve, 0.075);
  drawSleeve(px, { x: grip.x - unit, y: grip.y + 3 * unit }, -1, h, unit);
  drawFist(px, grip, unit);
  drawSleeve(px, { x: knob.x, y: knob.y + 3 * unit }, 1, h, unit);
  drawFist(px, knob, unit);
}

/** A raincoat sleeve running off the bottom of the canvas. */
export function drawSleeve(px: Pixels, hand: Point, side: -1 | 1, h: number, unit: number) {
  const reach = Math.max(1, h + 4 - hand.y);
  for (let dy = 0; dy < reach; dy++) {
    const cx = hand.x + side * dy * 0.9;
    const half = (6.5 + dy / unit * 0.12) * unit;
    px.rect(INK, cx - half - 1, hand.y + dy, half * 2 + 2);
    px.rect(dy < 4 * unit ? '#f0c040' : '#c88c20', cx - half, hand.y + dy, half * 2);
    px.rect('#ffe080', cx - half, hand.y + dy, half * 0.5);
  }
}

export function drawFist(px: Pixels, hand: Point, unit: number) {
  const r = 5.5 * unit;
  disc(px, INK, hand.x, hand.y, r + 1);
  disc(px, '#d89870', hand.x, hand.y, r);
  px.rect('#f4c09a', hand.x - r * 0.6, hand.y - r * 0.7, r * 1.1, Math.max(1, 2 * unit));
  for (const dy of [-0.15, 0.3]) px.rect('#a8684c', hand.x - r * 0.7, hand.y + r * dy, r * 1.3, 1);
}
