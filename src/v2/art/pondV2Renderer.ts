import { pixelTools } from '../../art/palette';
import type { RodId } from '../../types/game';
import { V2_FISH_BY_ID } from '../content/fish';
import { HORIZON, waterScale } from '../fishing/casting';
import { HOT_DRAG_MAX, HOT_DRAG_MIN, HUNTER_DASH_TIME, HUNTER_WARNING_TIME } from '../fishing/reelPhysics';
import { HUNTER_WINDUP_MS } from '../fishing/tempt';
import type { ActId, DreadTier, MiniBossId, V2BossRuleId, V2FishFamily, V2FishId, V2LocationId } from '../types/ids';
import type { SnagBand, TemptFish, TemptHunter, WeatherCurrent } from '../types/state';
import type { V2ReelLiveState } from '../types/ui';
import type { DuelState } from '../bosses/duels';
import { getAbyssTheme, getActTheme, type ActTheme } from './actThemes';
import {
  dotRing, drawAbyssTeeth, drawArrivalLightning, drawBeastArena, drawBiomeAmbience, drawDeepEyes,
  drawFalseSun, drawHorizonLanterns, drawRivalSkiff, falseSunTint, lampIntensity, rippleOffset, rippleWater,
} from './atmosphere';
import {
  drawBoatRail, drawFirstPersonRod, easeRodPose, rodCurve, targetRodPose, type RodPose,
} from './firstPersonRod';
import { drawDuelForeground, drawDuelScene, type DuelScene } from './duelRenderer';
import { stepFishAct, type FishAct } from './fishActing';
import { bossChampions, type ChampionId } from './fishMatrices';
import { getFishPose } from './fishPoses';
import {
  drawBait, drawBiteRing, drawFeedingSpot, drawHunter, drawHunterLane, drawInterest, drawNotice,
} from './liveBait';
import { drawV2Sprite, getMatrixCanvas, type SpriteFrame } from './spriteCache';

interface Point { x: number; y: number }

export interface PondV2Fish {
  speciesId: V2FishId;
  /** Center in normalized canvas coordinates. */
  x: number;
  y: number;
  dir: -1 | 1;
  size?: number;
  /** Set while a fish is deciding whether to take the bait. */
  mood?: Pick<TemptFish, 'mode' | 'want' | 'seenMs'>;
}

/** A cast before it lands. */
export interface PondCast {
  /** How far back the rod is drawn, or -1 once it lets go. */
  load: number;
  /** The path of the throw, in scene fractions. */
  preview?: readonly Point[];
  /** Where it would land right now. */
  mark?: { x: number; y: number; onFish: boolean; onSnout: boolean };
  flight?: { x: number; y: number; z: number };
}

export interface CannonWarning {
  /** Horizontal target and radius as fractions of the canvas width. */
  x: number;
  radius: number;
  /** Charge from zero to one. */
  progress: number;
}

export interface PondV2RenderState {
  act: ActId;
  locationId?: V2LocationId;
  dreadTier?: DreadTier;
  fish?: readonly PondV2Fish[];
  bobber?: Point | null;
  /** Styles the rod in the angler's hands. */
  rodId?: RodId;
  reel?: (V2ReelLiveState & { warningProgress?: number }) | null;
  hookedFishId?: V2FishId;
  championId?: ChampionId;
  /** What is on the hook. Null is a bare hook; leave it out to hide the bait. */
  hookBait?: V2FishId | null;
  cast?: PondCast | null;
  feedingSpot?: Point | null;
  hunter?: TemptHunter | null;
  /** Time left to strike, 1 to 0. */
  biteLeft?: number;
  weather?: Pick<WeatherCurrent, 'vx' | 'vy'>;
  /** Explicit wave or current warning. Steady drift alone is not a warning. */
  weatherWarning?: boolean;
  cannonWarnings?: readonly CannonWarning[];
  /** Optional drama, boss arena & UX reticle signals. */
  bossArrivedAtSec?: number | null;
  bossPhaseIndex?: number;
  bossArmorRemaining?: number;
  bossArchetype?: 'rival' | 'beast';
  bossRuleId?: V2BossRuleId | null;
  bossMiniId?: MiniBossId | null;
  bossBadgeColor?: string;
  bossDecreeFamily?: V2FishFamily | null;
  /** Where the idle rod points. */
  aimX?: number | null;
  /** A boss duel in progress. It replaces the fish, the line and the rod. */
  duel?: DuelState | null;
  bossPortraitId?: string;
  castSplashAtSec?: number | null;
  biteActive?: boolean;
  reducedMotion?: boolean;
}

type Pixels = ReturnType<typeof pixelTools>;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const wrap = (n: number, span: number) => ((n % span) + span) % span;

/** The same pixel tools, drawn `dx` pixels to the side. */
function panned(px: Pixels, dx: number): Pixels {
  return {
    ...px,
    rect: (color, x, y, w, h) => px.rect(color, x + dx, y, w, h),
    line: (color, x, y, X, Y, width) => px.line(color, x + dx, y, X + dx, Y, width),
    shine: (color, x, y, r) => px.shine(color, x + dx, y, r),
  };
}

function triangleSkyline(px: Pixels, x: number, bottom: number, height: number, width: number, color: string) {
  for (let row = 0; row < height; row += 2) {
    const radius = (row + 2) * width / (2 * height);
    px.rect(color, x - radius, bottom - height + row, radius * 2, 2);
  }
}

function lighthouse(px: Pixels, theme: ActTheme, w: number, y: number, unit: number, t: number) {
  const x = w * 0.24;
  const lampY = y - 37 * unit;
  const sweep = Math.cos(t * 0.65);
  const direction = Math.sign(sweep);
  const range = Math.abs(sweep) * w * 0.74;
  for (let dx = 0; dx < range; dx += 3) {
    const spread = 2 * unit + dx * 0.09;
    const cy = lampY + dx * Math.sin(t * 0.65) * 0.16;
    px.rect(theme.light + '26', x + direction * dx, cy - spread, 3, spread * 2);
    px.rect(theme.light + '38', x + direction * dx, cy - spread * 0.27, 3, spread * 0.54);
  }
  triangleSkyline(px, x, y, Math.max(2, 15 * unit), 91 * unit, theme.silhouette);
  px.rect(theme.silhouette, x - 5 * unit, lampY - 6 * unit, 10 * unit, 43 * unit);
  px.rect(theme.light, x - 3 * unit, lampY - 2 * unit, 6 * unit, 5 * unit);
  for (let band = 0; band < 3; band++) {
    px.rect(theme.horizonGlow, x - 4 * unit, lampY + (8 + band * 8) * unit, 8 * unit, 2 * unit);
  }
  px.shine(theme.light, x, lampY, Math.max(1, Math.round(3 * unit)));
}

function ship(px: Pixels, theme: ActTheme, x: number, y: number, scale: number, t: number, warship: boolean) {
  const { rect, line } = px;
  const deck = y - scale * (2 + Math.sin(t * 1.2) * 0.6);
  rect(theme.silhouette, x - 27 * scale, deck - 5 * scale, 54 * scale, 5 * scale);
  rect(theme.silhouette, x - 20 * scale, deck, 40 * scale, 4 * scale);
  for (const mast of warship ? [-12, 2, 15] : [-4]) {
    const mx = x + mast * scale;
    line(theme.silhouette, mx, deck, mx, deck - 27 * scale);
    for (let row = 0; row < 15; row++) {
      rect(theme.silhouette, mx - scale, deck - (24 - row) * scale, (9 - Math.abs(7 - row) * 0.45) * scale, Math.max(1, scale));
    }
    rect(theme.light, mx, deck - 27 * scale, 4 * scale, Math.max(1, scale));
  }
  if (warship) {
    for (let i = -19; i <= 20; i += 6) {
      rect(theme.light, x + i * scale, deck - 3 * scale, 2 * scale, Math.max(1, scale));
    }
  }
}

const sunAt = (theme: ActTheme, w: number) => w * (theme.horizon === 'lighthouse' ? 0.76 : 0.65);

function horizon(px: Pixels, theme: ActTheme, w: number, surface: number, t: number, rival: boolean) {
  const { rect, line } = px;
  const y = surface;
  const u = y / 65;
  if (theme.horizon !== 'abyss') {
    const sunX = sunAt(theme, w);
    const radius = Math.max(3, Math.round((theme.horizon === 'reef' ? 17 : 13) * u));
    for (let row = -radius; row <= radius; row++) {
      const half = Math.sqrt(radius ** 2 - row ** 2);
      rect(theme.light + 'db', sunX - half, y - radius - 12 * u + row, half * 2);
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = wrap(i * 133 + t * (2 + i % 2), w + 145) - 80;
    rect(theme.horizonGlow + '65', x, y * (0.24 + (i % 4) * 0.13), 34 + i * 7, 3 * u);
    rect(theme.horizonGlow + '45', x + 12, y * (0.24 + (i % 4) * 0.13) - 2 * u, 29 + i * 5, 2 * u);
  }
  switch (theme.horizon) {
    case 'harbor':
      for (let i = 0; i < 16; i++) {
        const x = w * i / 25;
        const height = (8 + i * 7 % 18) * u;
        const width = w / 27;
        rect(theme.silhouette, x, y - height, width, height);
        triangleSkyline(px, x + width / 2, y - height, Math.max(2, 6 * u), width + 6 * u, theme.silhouette);
        rect(theme.light, x + width * 0.5, y - height + 3 * u, 2 * u, 3 * u);
      }
      if (!rival) ship(px, theme, w * 0.8, y, u * 0.58, t, false);
      break;
    case 'reef':
      for (const [x, height, width] of [[0.06, 30, 170], [0.19, 20, 120], [0.9, 24, 160]]) {
        triangleSkyline(px, w * x, y, height * u, width * u, theme.silhouette);
      }
      for (const x of [w * 0.09, w * 0.15, w * 0.87]) {
        line(theme.silhouette, x, y - 7 * u, x + 5 * u, y - 29 * u, Math.max(1, u * 2));
        for (const angle of [-1, 0, 1]) {
          line(theme.silhouette, x + 5 * u, y - 29 * u, x + (5 + angle * 11) * u, y - (25 + 8 * (angle === 0 ? 1 : 0)) * u, Math.max(1, u * 2));
        }
      }
      break;
    case 'broadside':
      // Sails clear of a rival's skiff, so the two never merge into one shape.
      ship(px, theme, w * (rival ? 0.46 : 0.74), y, u * 1.45, t, true);
      ship(px, theme, w * 0.22, y, u * 0.63, t + 1, true);
      break;
    case 'lighthouse':
      lighthouse(px, theme, w, y, u, t);
      break;
    case 'abyss':
      for (let i = 0; i < 10; i++) {
        const x = w * i / 9;
        triangleSkyline(px, x, y, (11 + i * 31 % 38) * u, (15 + i * 7 % 19) * u, theme.silhouette);
        if (i % 3 === 0) px.shine(theme.light, x + 2, y - (8 + i * 31 % 38) * u);
      }
      break;
    case 'open_sea':
      ship(px, theme, wrap(w * 0.65 + t * 3, w + 65) - 30, y, u * 0.7, t, false);
      break;
    case 'drowned_wharf':
      for (let i = 0; i < 12; i++) {
        const x = w * (0.03 + i * 0.069);
        const height = (12 + i * 11 % 26) * u;
        line(theme.silhouette, x, y + 4 * u, x + u * (i % 2 ? 6 : -3), y - height, Math.max(1, 5 * u));
        if (i % 3 === 0) {
          rect(theme.silhouette, x + 1, y - height + 6 * u, 20 * u, 3 * u);
          px.shine(theme.light + '9c', x, y - height + 3 * u);
        }
      }
      break;
  }
}

/** A wave crest on the water plane. Crests spread out and lengthen toward the boat. */
function waterStreak(i: number, w: number, h: number, surface: number, t: number) {
  const near = (((i * 29) % 61) / 61) ** 1.7;
  return {
    x: wrap(i * w * 0.618 + Math.sin(t * (0.6 + near) + i) * (3 + 14 * near), w),
    y: surface + 3 + near * (h - surface - 5) + Math.sin(t * 1.4 + i * 1.7) * 2.5 * near,
    length: 3 + i % 7 + near * 30,
    near,
  };
}
const STREAKS = 90;
/** Hard steps of color from the horizon to the boat, like the title's sea. */
const BANDS = 9;

function drawWater(px: Pixels, theme: ActTheme, w: number, h: number, surface: number, t: number) {
  px.rect(theme.water, 0, surface, w, h - surface);
  const depth = h - surface;
  for (let band = 0; band < BANDS; band++) {
    const y = Math.floor(surface + band * depth / BANDS);
    const next = Math.floor(surface + (band + 1) * depth / BANDS);
    const alpha = Math.round(190 * (band / (BANDS - 1)) ** 0.8).toString(16).padStart(2, '0');
    px.rect(theme.deep + alpha, 0, y, w, next - y);
  }
  // Sky glow lying on the far water.
  for (let row = 0; row < depth * 0.22; row += 2) {
    const alpha = Math.round(96 * (1 - row / (depth * 0.22))).toString(16).padStart(2, '0');
    px.rect(theme.horizonGlow + alpha, 0, surface + row, w, 2);
  }
  px.rect(theme.foam + '8a', 0, surface, w);
  if (theme.horizon !== 'abyss') {
    // Broken sun path widening toward the boat.
    const sunX = sunAt(theme, w);
    for (let row = 2; row < depth * 0.8; row += 3) {
      const near = row / depth;
      const half = (4 + near * w * 0.07) * (0.55 + 0.45 * Math.sin(t * 2.2 + row * 1.9));
      const alpha = Math.round(120 * (1 - near / 0.8)).toString(16).padStart(2, '0');
      px.rect(theme.light + alpha, sunX + Math.sin(t * 1.3 + row) * (2 + near * 12) - half, surface + row, half * 2, near > 0.35 ? 2 : 1);
    }
  }
  for (let i = 0; i < STREAKS; i++) {
    const { x, y, length, near } = waterStreak(i, w, h, surface, t);
    px.rect(theme.foam + (i % 5 === 0 ? '69' : '30'), x, y, length, near > 0.45 ? 2 : 1);
    if (near > 0.2) px.rect(theme.deep + '60', x + 2, y + 2, length * 0.8, 1 + Math.round(near * 2));
    if (i % 6 === 0) px.rect(theme.foam + '42', x + 3, y - 2, 3 + near * 8);
  }
}

/** Foam trailing away behind a fish swimming toward `dir`. */
function wake(px: Pixels, x: number, y: number, size: number, dir: -1 | 1, t: number) {
  for (let i = 1; i <= 9; i++) {
    const drift = (i + wrap(t * 5, 1)) / 10;
    const alpha = Math.round(190 * (1 - drift * 0.9)).toString(16).padStart(2, '0');
    for (const side of [-1, 1]) {
      px.rect('#e9fbff' + alpha, x - dir * size * (0.3 + drift * 0.95) - 3, y + side * size * (0.08 + drift * 0.26), 4 + drift * 6, 2);
    }
  }
}

function drawGusts(px: Pixels, weather: PondV2RenderState['weather'], w: number, h: number, color: string, t: number) {
  if (!weather) return;
  const magnitude = Math.min(1, Math.hypot(weather.vx, weather.vy) * 5);
  if (magnitude < 0.04) return;
  const alpha = Math.round(magnitude * 122).toString(16).padStart(2, '0');
  for (let i = 0; i < 17; i++) {
    const x = wrap(i * w * 0.618 + weather.vx * t * 130 + 18, w);
    const y = wrap(i * h * 0.382 + weather.vy * t * 105, h);
    px.line(color + alpha, x, y, x - weather.vx * 39, y - weather.vy * 39);
  }
}

const SPLASH_SECONDS = 0.7;
const PUMP_FLASH_SECONDS = 0.16;

/** Water thrown up around the bobber; `age` runs 0 to 1 across one burst. */
function splash(px: Pixels, x: number, y: number, age: number) {
  const fade = 1 - age * 0.75;
  const alpha = Math.round(255 * fade).toString(16).padStart(2, '0');
  dotRing(px, '#e9fbff' + alpha, x, y + 2, 6 + age * 22, 2.5 + age * 8, 30, 0, 1);
  dotRing(px, '#8fe3ff' + alpha, x, y + 2, 3 + age * 13, 1.5 + age * 5, 18, 0, 1);
  for (let i = 0; i < 16; i++) {
    const side = (i / 15) * 2 - 1;
    const rise = (15 + (i * 7) % 13) * 4 * age * (1 - age);
    const dx = x + side * (4 + age * 20);
    const size = i % 3 === 0 ? 3 : 2;
    px.rect((i % 2 ? '#ffffff' : '#9fe8ff') + alpha, dx, y - rise, size, size);
    px.rect('#9fe8ff70', dx - side * 2, y - rise + 3, 1, 3);
  }
}

const acts = new WeakMap<CanvasRenderingContext2D, FishAct>();

/** The hooked fish as it is facing now. Centred on (x, y); `mouth` is where the line meets it. */
function hookedFish(id: V2FishId | ChampionId, { pose }: FishAct, frame: SpriteFrame, dir: -1 | 1, size: number) {
  const champion = Object.hasOwn(bossChampions, id) ? bossChampions[id as ChampionId] : undefined;
  const sideSize = champion ? 40 : 24;
  const flip = dir === 1;
  const sprite = pose === 'side' ? null : getFishPose(id, pose, frame);
  const pixels = sprite?.matrix.length ?? sideSize;
  // Every pose keeps the pixel size of the side view.
  const span = size * pixels / sideSize;
  const at = sprite?.mouth ?? { x: champion?.anchors.mouthX ?? 4, y: champion?.anchors.mouthY ?? 21 };
  const mouthX = ((at.x + 0.5) / pixels - 0.5) * span;
  return {
    mouth: { x: flip ? -mouthX : mouthX, y: ((at.y + 0.5) / pixels - 0.5) * span },
    draw(ctx: CanvasRenderingContext2D, x: number, y: number) {
      if (!sprite) {
        drawV2Sprite(ctx, id, x - span / 2, y - span / 2, span, span, frame, flip);
        return;
      }
      const canvas = getMatrixCanvas(sprite.matrix);
      if (!canvas) return;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(Math.round(x), Math.round(y));
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(canvas, Math.round(-span / 2), Math.round(-span / 2), Math.round(span), Math.round(span));
      ctx.restore();
    },
  };
}

/** Half out of the water: whatever is below `line` shows through it, with foam where it breaks. */
function breach(
  ctx: CanvasRenderingContext2D, px: Pixels, draw: () => void, x: number, line: number, size: number, age: number, t: number,
) {
  const { width, height } = ctx.canvas;
  for (const under of [true, false]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, under ? line : 0, width, under ? height : line);
    ctx.clip();
    if (under) ctx.globalAlpha = 0.5;
    draw();
    ctx.restore();
  }
  const spread = size * (0.3 + Math.min(1, age * 2.5) * 0.24);
  dotRing(px, '#e9fbff', x, line, spread, spread * 0.28, 22, t * 3, 2);
  dotRing(px, '#8fe3ffa0', x, line + 1, spread * 1.4, spread * 0.4, 20, -t * 2, 1);
}

/** Dark shape beneath a fish near the surface. */
function shadow(px: Pixels, theme: ActTheme, x: number, y: number, size: number) {
  const ry = size * 0.24;
  for (let dy = -ry; dy < ry; dy += 2) {
    const half = size * 0.6 * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2));
    px.rect(theme.deep + '90', x - half, y + dy, half * 2, 2);
  }
}

/** Ripples crossing a fish, so it reads as under the surface rather than on a cutaway. */
function overwash(px: Pixels, theme: ActTheme, x: number, y: number, size: number, t: number) {
  for (let i = 0; i < 4; i++) {
    const shift = Math.sin(t * 2 + i * 2.1 + x * 0.02) * size * 0.1;
    px.rect(theme.foam + '58', x - size * (0.36 - i * 0.05) + shift, y + size * (i * 0.16 - 0.22), size * (0.34 + (i % 2) * 0.2), 1);
  }
}

function depthGuide(px: Pixels, w: number, y: number, t: number) {
  for (let x = -12 + wrap(t * 10, 12); x < w; x += 12) px.rect('#d6f4ff66', x, y, 6, 1);
  for (let i = 0; i < 4; i++) {
    px.rect('#d6f4ffc0', i, y - 3 + i, 1, 7 - i * 2);
    px.rect('#d6f4ffc0', w - 1 - i, y - 3 + i, 1, 7 - i * 2);
  }
}

/** Iron anchor hanging under the line while the Anchor skill holds. */
function dropAnchor(px: Pixels, x: number, top: number, y: number, t: number) {
  for (let cy = top + 3; cy < y - 8; cy += 4) px.rect('#aebfd4', x, cy, 2, 2);
  const shape = (color: string, dx: number, dy: number) => {
    dotRing(px, color, x + dx, y - 6 + dy, 3, 3, 10, 0, 2);
    px.rect(color, x - 1 + dx, y - 4 + dy, 3, 15);
    px.rect(color, x - 6 + dx, y - 1 + dy, 13, 2);
    px.rect(color, x - 7 + dx, y + 9 + dy, 15, 3);
    px.rect(color, x - 9 + dx, y + 5 + dy, 3, 5);
    px.rect(color, x + 7 + dx, y + 5 + dy, 3, 5);
  };
  shape('#0b1120', 1, 1);
  shape('#8fa6c4', 0, 0);
  px.rect('#e6f1ff', x - 1, y - 2, 1, 10);
  if (wrap(t, 1.1) < 0.35) px.shine('#bfe6ff', x + 6, y - 2, 3);
}

// The caller supplies a monotonic clock in seconds, typically RAF time / 1000.
const bursts = new WeakMap<CanvasRenderingContext2D, {
  seq: number; parry: number; inkSeq: number; ink: number; shockSeq: number; shock: number; pumpSeq: number; pump: number;
}>();

const rods = new WeakMap<CanvasRenderingContext2D, { pose: RodPose; at: number }>();

/** The rod swings between poses; reduced motion places it straight away. */
function currentRodPose(ctx: CanvasRenderingContext2D, state: PondV2RenderState, t: number, snap: boolean): RodPose {
  const target = targetRodPose({
    reel: state.reel, baitX: state.bobber?.x ?? state.cast?.flight?.x, aimX: state.aimX,
    biteActive: state.biteActive, load: state.cast?.load,
  });
  const last = rods.get(ctx);
  const pose = last && !snap ? easeRodPose(last.pose, target, t - last.at) : target;
  rods.set(ctx, { pose, at: t });
  return pose;
}

function drawSky(px: Pixels, theme: ActTheme, w: number, surface: number) {
  px.rect(theme.sky, 0, 0, w, surface);
  for (let row = 0; row < surface; row += 3) {
    const alpha = Math.round(255 * (row / surface) ** 2).toString(16).padStart(2, '0');
    px.rect(theme.horizonGlow + alpha, 0, row, w, 3);
  }
}

/** The view with nobody fishing in it, for story scenes. `skyline` is the share of sky. Its water is dark enough to read over. */
export function drawOutlook(ctx: CanvasRenderingContext2D, theme: ActTheme, skyline: number, t: number): void {
  const { width: w, height: h } = ctx.canvas;
  const px = pixelTools(ctx);
  const surface = Math.round(h * skyline);
  drawSky(px, theme, w, surface);
  horizon(px, theme, w, surface, t, false);
  drawWater(px, theme, w, h, surface, t);
  for (let band = 0; band < 6; band++) {
    px.rect('#07182a' + ['55', '90', 'b4', 'c8', 'd4', 'dc'][band], 0, surface + band * 5, w, band === 5 ? h : 5);
  }
}

export function renderPondV2(ctx: CanvasRenderingContext2D, state: PondV2RenderState, t: number): void {
  const { width: w, height: h } = ctx.canvas;
  if (w < 2 || h < 2) return;
  const surface = Math.round(h * HORIZON);
  const beast = state.bossArchetype === 'beast';
  const angler = state.championId === 'abyssal_angler' || (beast && state.bossRuleId === 'abyssal_angler');
  const badge = /^#[\da-f]{6}$/i.test(state.bossBadgeColor ?? '') ? state.bossBadgeColor! : '#ff9a3c';
  const actTheme = getActTheme(state.act, state.locationId, state.dreadTier);
  const theme = angler ? getAbyssTheme(actTheme) : actTheme;
  const reducedMotion = state.reducedMotion ?? false;
  const motion = reducedMotion ? 0 : t;
  const wrongWater = state.dreadTier === 3 && !reducedMotion;
  const bossPhase = state.bossPhaseIndex ?? 0;
  const bossActive = Boolean(state.championId) || state.bossArrivedAtSec != null || bossPhase >= 1;
  const live = state.reel;
  const frame: SpriteFrame = Math.floor(t * 6) % 2 === 0 ? 0 : 1;
  const waterY = (y: number) => surface + 3 + clamp(y) * Math.max(0, h - surface - 8);

  const pose = currentRodPose(ctx, state, t, reducedMotion);
  const rod = rodCurve(pose, w, h);
  if (!reducedMotion && (state.biteActive || live)) {
    rod.tip.y += Math.sin(t * 31) * (state.biteActive ? 2 : pose.bend);
  }

  ctx.save();
  const px = pixelTools(ctx);
  // Turning to face the fish slides the distance the other way. Gameplay stays put.
  const overscan = Math.round(w * 0.07);
  const yaw = live && !reducedMotion ? pose.lean : 0;
  const far = panned(px, -overscan - Math.round(yaw * overscan));
  const farW = w + overscan * 2;
  const { rect, line, shine } = px;
  drawSky(px, theme, w, surface);
  if (!reducedMotion && state.bossArrivedAtSec != null) {
    drawArrivalLightning(px, w, surface, t - state.bossArrivedAtSec);
  }
  horizon(far, theme, farW, surface, t, state.bossArchetype === 'rival' && !state.duel);
  drawWater(far, theme, farW, h, surface, t);
  // Background drama goes here, under every fish, line and warning.
  // The angler's lamp is the only sun, so its darkness gets the deep-sea life.
  drawBiomeAmbience(far, theme, angler ? 'abyss' : theme.horizon, farW, h, surface, motion);
  if (wrongWater) rippleWater(ctx, px, theme, w, h, surface, t);
  if (angler && bossPhase >= 4) drawAbyssTeeth(px, w, h, surface);
  if (bossActive) drawHorizonLanterns(px, theme, w, surface, bossPhase);
  if (wrongWater && !live) drawDeepEyes(px, w, h, surface, t);
  if (beast && !(state.duel && state.bossRuleId === 'kraken_tax')) {
    drawBeastArena(
      px, state.bossRuleId, badge, w, h, surface,
      live ? clamp(live.fishX) * w : w * 0.6, live ? waterY(live.fishY) : waterY(0.5), motion,
    );
  }
  if (state.bossArchetype === 'rival' && !state.duel) drawRivalSkiff(far, badge, farW, h, surface, motion);

  if (state.duel) {
    const scene: DuelScene = {
      ctx, px, w, h, surface, t, motion, reducedMotion,
      portraitId: state.bossPortraitId ?? '', rival: !beast, rodId: state.rodId ?? 'bamboo',
    };
    drawDuelScene(scene, state.duel);
    drawBoatRail(px, w, h, 0);
    drawDuelForeground(scene, state.duel);
    ctx.restore();
    return;
  }

  const champion = state.championId && bossChampions[state.championId];
  // The fish looms larger as it is brought to the boat.
  const closeness = clamp((live?.progress ?? 0) / 100);
  const fishSize = Math.max(20, h * (champion ? 0.28 + closeness * 0.08 : 0.16 + closeness * 0.12));
  const fishX = live ? clamp(live.fishX) * w : 0;
  const fishY = live ? waterY(live.fishY) : 0;
  const hook = state.championId ?? state.hookedFishId;
  let act: FishAct | undefined;
  if (live && hook) {
    act = stepFishAct(acts.get(ctx), live, t, reducedMotion);
    acts.set(ctx, act);
  } else acts.delete(ctx);
  // Straining against the line, it thrashes half as fast again.
  const beat: SpriteFrame = Math.floor(motion * (live?.counterPulling ? 9 : 6)) % 2 === 0 ? 0 : 1;
  const catching = live && hook && act ? hookedFish(hook, act, beat, live.fishDir, fishSize) : null;
  const actAge = act ? t - act.since : 0;
  const surfaced = act !== undefined && ['rise', 'belly', 'dive'].includes(act.pose);
  const leap = reducedMotion || !act ? 0
    : act.pose === 'rise' ? Math.sin(Math.min(1, actAge / 0.4) * Math.PI) * 0.2
      : act.pose === 'belly' ? 0.05 : 0;
  const bodyY = fishY - leap * fishSize;
  const anchor = (x: number, y: number) => ({
    x: fishX + ((live?.fishDir === 1 ? 40 - x : x) / 40 - 0.5) * fishSize,
    y: fishY + (y / 40 - 0.5) * fishSize,
  });

  const flicker = lampIntensity(ctx, angler ? state.bossArmorRemaining : undefined, t, reducedMotion);
  let lit: ((x: number, y: number) => string | undefined) | undefined;
  if (angler) {
    const lamp = live && champion
      ? anchor(champion.anchors.attackX, champion.anchors.attackY)
      : { x: w * 0.62, y: waterY(0.4) };
    const radius = Math.max(36, h * 0.38);
    drawFalseSun(px, lamp.x, lamp.y, radius, flicker);
    lit = (x, y) => falseSunTint(Math.hypot(x - lamp.x, y - lamp.y), radius, flicker);
    for (let i = 0; i < STREAKS; i++) {
      const streak = waterStreak(i, farW, h, surface, t);
      streak.x -= overscan + Math.round(yaw * overscan);
      const tint = lit(streak.x + streak.length / 2, streak.y);
      if (tint) rect(tint, streak.x + (wrongWater ? rippleOffset(streak.y, surface, t) : 0), streak.y, streak.length);
    }
  }

  for (const fish of state.fish ?? []) {
    const size = (fish.size ?? Math.max(16, h * 0.12)) * waterScale(fish.y);
    const x = fish.x * w + 4 * Math.sin(t * 1.5 + fish.y * 17);
    const y = Math.max(surface + size / 2, fish.y * h);
    const decreed = state.bossDecreeFamily != null && V2_FISH_BY_ID[fish.speciesId]?.family === state.bossDecreeFamily;
    if (decreed) {
      dotRing(px, '#ffd65a40', x, y, size * 0.62, size * 0.42, 40, 0, 4);
      dotRing(px, '#ffe27a', x, y, size * 0.62, size * 0.42, 22, motion * 1.4);
      px.shine('#ffe27a', x, y - size * 0.55, 2);
    }
    const keen = fish.mood && fish.mood.mode !== 'swim';
    shadow(px, theme, x, y + size * 0.16, size);
    // Under the surface, but still clear enough to pick a species to aim at.
    ctx.globalAlpha = decreed || keen ? 0.9 : 0.52;
    drawV2Sprite(ctx, fish.speciesId, x - size / 2, y - size / 2, size, size, frame, fish.dir === 1);
    ctx.globalAlpha = 1;
    overwash(px, theme, x, y, size, motion);
    if (fish.mood && keen && !state.biteActive) {
      drawInterest(px, x, y, size, fish.mood.want, fish.mood.mode === 'windup' || fish.mood.mode === 'lunge');
      if (fish.mood.seenMs > 0) drawNotice(px, x, y - size * 0.5, fish.mood.seenMs / 500);
    }
  }
  if (state.feedingSpot && !live) {
    drawFeedingSpot(px, state.feedingSpot.x * w, state.feedingSpot.y * h, waterScale(state.feedingSpot.y), motion);
  }

  let fx = bursts.get(ctx);
  if (live) {
    if (!fx) {
      fx = { seq: 0, parry: -Infinity, inkSeq: 0, ink: -Infinity, shockSeq: 0, shock: -Infinity, pumpSeq: 0, pump: -Infinity };
      bursts.set(ctx, fx);
    }
    if (live.parrySeq > fx.seq) fx.parry = t;
    if (live.inkSeq > fx.inkSeq) fx.ink = t;
    if (live.shockSeq > fx.shockSeq) fx.shock = t;
    if (live.pumpSeq > fx.pumpSeq) fx.pump = t;
    fx.pumpSeq = live.pumpSeq ?? 0;
    fx.seq = live.parrySeq;
    fx.inkSeq = live.inkSeq;
    fx.shockSeq = live.shockSeq;
  } else {
    bursts.delete(ctx);
  }

  if (live && live.mimicDecoyX !== null && state.hookedFishId && act) {
    ctx.globalAlpha = 0.46;
    hookedFish(state.hookedFishId, act, beat, live.fishDir, fishSize * 0.85).draw(ctx, live.mimicDecoyX * w, fishY);
    ctx.globalAlpha = 1;
  }

  const target = state.bobber;
  const mouth = catching ? { x: fishX + catching.mouth.x, y: bodyY + catching.mouth.y } : { x: fishX, y: fishY };
  // The line meets the lip exactly when it is at the fish's depth.
  let bobberX = mouth.x;
  let bobberY = live ? waterY(live.lineY) + mouth.y - fishY : 0;
  if (!live && target) {
    bobberX = clamp(target.x) * w;
    bobberY = Math.max(surface + 3, clamp(target.y) * h);
  }
  if (live?.unlocks?.depthAndSnags) depthGuide(px, w, waterY(live.lineY), motion);
  if (live || target) {
    const { tip } = rod;
    const sag = live ? 6 * (1 - clamp(live.lineHeat)) : 21;
    let previous = { x: tip.x, y: tip.y };
    const shocked = Boolean(live && (
      (live.move.activeKind === 'shock' && live.move.phase !== 'idle') || live.move.shockStunRemaining > 0
    ));
    const hotDrag = Boolean(live && live.lineHeat >= HOT_DRAG_MIN && live.lineHeat <= HOT_DRAG_MAX);
    const flashed = Boolean(live && fx && (t - fx.pump < PUMP_FLASH_SECONDS || t - fx.parry < PUMP_FLASH_SECONDS));
    const lineColor = flashed ? '#ffffff'
      : shocked ? '#38bdf8'
        : live?.overheated ? '#ff8569'
          : hotDrag ? '#fbbf24' : '#e8f6d9';
    const glow = flashed ? '#ffffff70' : shocked ? '#38bdf860' : hotDrag ? '#f9731660' : null;
    const anchored = (live?.skills?.anchor.activeRemaining ?? 0) > 0;
    for (let segment = 1; segment <= 14; segment++) {
      const u = segment / 14;
      const x = tip.x * (1 - u) + bobberX * u;
      const y = tip.y * (1 - u) + bobberY * u + sag * 4 * u * (1 - u);
      if (glow) line(glow, previous.x - 1, previous.y - 1, x - 1, y - 1, hotDrag || flashed ? 4 : 3);
      line('#131f35', previous.x, previous.y + 1, x, y + 1, 2);
      line(lineColor, previous.x, previous.y, x, y);
      // Shock crackles along the line.
      if (shocked && (segment + Math.floor(motion * 18)) % 4 === 0) px.shine('#8fdcff', x, y, 2);
      const tint = lit?.((previous.x + x) / 2, (previous.y + y) / 2);
      if (tint) line(tint, previous.x, previous.y, x, y);
      previous = { x, y };
    }
    if (live) line('#caf6f7cc', bobberX, bobberY, mouth.x, mouth.y);
    if (anchored) {
      const x = (tip.x + bobberX) / 2;
      const top = (tip.y + bobberY) / 2 + sag;
      dropAnchor(px, x, top, Math.min(h - 14, top + Math.max(18, h * 0.14)), motion);
    }
    if (live || state.hookBait === undefined) drawV2Sprite(ctx, 'ui_bobber', bobberX - 7, bobberY - 11, 14);
    else if (!state.biteActive) {
      const size = h * 0.085 * waterScale(target!.y);
      dotRing(px, '#e9fbff80', bobberX, bobberY + 1, size * 0.5 + Math.sin(motion * 5), size * 0.2, 18, 0, 1);
      drawBait(ctx, px, state.hookBait, { x: bobberX, y: bobberY }, Math.max(14, size), motion);
    }
  }
  const hunterLength = (y: number) => h * 0.34 * waterScale(y / h);
  if (state.hunter && !live) {
    const { phase, timerMs, dir } = state.hunter;
    const at = { x: state.hunter.x * w, y: state.hunter.y * h };
    const urgency = phase === 'windup' ? 1 - timerMs / HUNTER_WINDUP_MS : phase === 'lunge' ? 1 : 0;
    if (phase === 'windup') {
      drawHunterLane(px, at, { x: bobberX, y: bobberY }, 6 + urgency * 8, urgency, motion);
    }
    drawHunter(px, at.x, at.y, dir, hunterLength(at.y), phase === 'leave' ? 0 : 0.4 + urgency * 0.6, motion);
  }
  if (live && catching && act) {
    wake(px, fishX, fishY, fishSize, live.fishDir, motion);
    if (surfaced) {
      breach(ctx, px, () => catching.draw(ctx, fishX, bodyY), fishX, Math.round(fishY + fishSize * 0.24), fishSize, actAge, motion);
      if (!reducedMotion && actAge < 0.5) splash(px, fishX, fishY + fishSize * 0.24, actAge / 0.5);
    } else {
      catching.draw(ctx, fishX, bodyY);
      overwash(px, theme, fishX, fishY, fishSize, motion);
    }
    // The line runs right to the lip, over the fish.
    px.rect('#ffffff', mouth.x - 1, mouth.y - 1, 2, 2);
  }
  if (live?.hunter && live.hunter.phase !== 'idle') {
    const { phase, timer, side } = live.hunter;
    const edge = side < 0 ? w * 0.04 : w * 0.96;
    if (phase === 'warning') {
      const urgency = 1 - timer / HUNTER_WARNING_TIME;
      drawHunterLane(px, { x: edge, y: fishY }, { x: fishX, y: fishY }, 8 + urgency * 10, urgency, motion);
      drawHunter(px, edge, fishY, side < 0 ? 1 : -1, hunterLength(fishY), 1, t);
    } else {
      const u = 1 - timer / HUNTER_DASH_TIME;
      const x = edge - side * u * w * 1.3;
      // It only meets the fish if the splashing gave it away.
      const y = fishY + (live.hunter.baited ? 0 : fishSize * 0.75);
      drawHunter(px, x, y, side < 0 ? 1 : -1, hunterLength(fishY) * 1.2, 1, t);
      if (live.hunter.baited) splash(px, fishX, fishY, reducedMotion ? 0.4 : u);
    }
  }

  if (live && fx) {
    const inkAge = t - fx.ink;
    if (live.move.inkRemaining > 0 || inkAge < 0.42) {
      ctx.globalAlpha = Math.min(0.85, Math.max(live.move.inkRemaining * 2, 1 - inkAge / 0.42));
      for (let i = 0; i < 28; i++) {
        const a = i * 2.399 + t * 0.12;
        const spread = fishSize * (0.12 + (i % 7) * 0.09);
        const x = fishX + Math.cos(a) * spread;
        const y = fishY + Math.sin(a) * spread * 0.65;
        const size = 5 + i % 6 * 2;
        rect(i % 3 ? '#201332' : '#492556', x - size / 2, y - size / 3, size, size * 0.72);
      }
      ctx.globalAlpha = 1;
    }
  }
  drawGusts(px, state.weather ?? (live && { vx: live.currentVx, vy: live.currentVy }) ?? undefined, w, h, theme.foam, t);

  drawBoatRail(px, w, h, yaw);
  // Each pump turns the crank; between pumps it creeps with the line.
  const crank = live ? (live.pumpSeq ?? 0) * 1.9 + closeness * 12 : 0.6;
  const { cast } = state;
  if (cast?.preview) {
    for (const [i, at] of cast.preview.entries()) {
      const alpha = Math.round(235 * (1 - (i / cast.preview.length) * 0.6)).toString(16).padStart(2, '0');
      const size = i < 5 ? 3 : 2;
      rect('#101a2e' + alpha, at.x * w, at.y * h + 1, size, size);
      rect((i % 2 ? '#f0b824' : '#ffffff') + alpha, at.x * w, at.y * h, size, size);
    }
  }
  if (cast?.mark) {
    const { x, y, onFish, onSnout } = cast.mark;
    const near = waterScale(y);
    const color = onSnout ? '#4ade80' : onFish ? '#ffd65a' : '#e9fbff';
    dotRing(px, '#101a2e90', x * w, y * h + 1, 10 * near, 5 * near, 22, 0, 3);
    dotRing(px, color, x * w, y * h, 10 * near, 5 * near, 22, motion * 2);
  }
  if (cast?.flight) {
    const { x, y, z } = cast.flight;
    const at = { x: x * w, y: (y - z) * h };
    const near = waterScale(y);
    const sag = h * 0.05;
    let from = rod.tip;
    for (let i = 1; i <= 16; i++) {
      const u = i / 16;
      const to = {
        x: rod.tip.x + (at.x - rod.tip.x) * u,
        y: rod.tip.y + (at.y - rod.tip.y) * u - sag * 4 * u * (1 - u),
      };
      line('#131f35', from.x, from.y + 1, to.x, to.y + 1, 2);
      line('#e8f6d9', from.x, from.y, to.x, to.y);
      from = to;
    }
    drawBait(ctx, px, state.hookBait ?? null, at, Math.max(14, h * 0.1 * near), t * 2);
  }
  drawFirstPersonRod(px, rod, h, state.rodId ?? 'bamboo', crank);
  if (!live && !target && state.hookBait !== undefined) {
    // Between casts the bait swings from the rod tip.
    const swing = Math.sin(motion * 1.7) * 3;
    const end = { x: rod.tip.x + swing, y: rod.tip.y + h * 0.13 };
    line('#131f35', rod.tip.x, rod.tip.y + 1, end.x, end.y + 1, 2);
    line('#e8f6d9', rod.tip.x, rod.tip.y, end.x, end.y);
    drawBait(ctx, px, state.hookBait, end, h * 0.12, motion);
  }

  const dread = state.dreadTier ?? 0;
  if (dread > 0) {
    // Tier 3 breathes by up to 2px.
    const breath = wrongWater ? 1 + Math.sin(t * 1.8) : 0;
    for (let i = 0; i < 7; i++) {
      const edge = Math.round((7 - i) * (0.8 + dread * 0.9) + breath);
      rect('#160c22' + (23 + dread * 5).toString(16), 0, 0, w, edge);
      rect('#160c22' + (23 + dread * 5).toString(16), 0, h - edge, w, edge);
      rect('#160c22' + (23 + dread * 5).toString(16), 0, edge, edge, h - edge * 2);
      rect('#160c22' + (23 + dread * 5).toString(16), w - edge, edge, edge, h - edge * 2);
    }
  }

  // Keep signals above the ink, wind and dread layers.
  if (!live && target) {
    const age = state.castSplashAtSec == null ? -1 : (t - state.castSplashAtSec) / SPLASH_SECONDS;
    if (age >= 0 && age < 1) splash(px, bobberX, bobberY, reducedMotion ? 0.4 : age);
    else if (state.biteActive) splash(px, bobberX, bobberY, reducedMotion ? 0.4 : wrap(t * 1.6, 1));
    if (state.biteActive) drawBiteRing(px, bobberX, bobberY, state.biteLeft ?? 1);
  }
  const snag = (band: SnagBand) => {
    const x = band.x * w;
    const y = waterY(band.y);
    const rx = Math.max(2, band.rx * w);
    const ry = Math.max(2, band.ry * (h - surface));
    const active = band.phase === 'active';
    const color = active ? '#ffa35c' : '#f9d591';
    for (let dy = -ry; dy <= ry; dy += 3) {
      const extent = rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2));
      rect(color + (active ? '38' : '20'), x - extent, y + dy, 2 * extent);
    }
    for (let i = 0; i < 48; i++) {
      if (!active && i % 4 > 1) continue;
      const a = i * Math.PI / 24;
      rect(color, x + rx * Math.cos(a), y + ry * Math.sin(a), 2, 2);
    }
  };
  for (const band of live?.snagBands ?? []) snag(band);

  const drawWarning = (warning: CannonWarning) => {
    const x = clamp(warning.x) * w;
    const rx = Math.max(4, clamp(warning.radius) * w);
    const color = warning.progress >= 0.8 ? '#fff0cc' : '#ff825d';
    const y = surface + 5;
    rect('#9e304342', x - rx, y, rx * 2, h - y);
    for (let row = y; row < h - 2; row += 7) {
      rect(color, x - rx, row, 2, 3);
      rect(color, x + rx, row, 2, 3);
    }
    rect('#351c29', x - rx, y, rx * 2, 5);
    rect(color, x - rx, y, rx * 2 * clamp(warning.progress), 3);
    line(color, x - 4, y + 9, x, y + 13);
    line(color, x, y + 13, x + 4, y + 9);
  };
  for (const warning of state.cannonWarnings ?? []) drawWarning(warning);
  const shockWarning = live?.move.activeKind === 'shock' && live.move.phase === 'telegraph';
  if (state.weatherWarning || live?.riptideTelegraphing || shockWarning) {
    drawWarning({
      x: live?.fishX ?? target?.x ?? 0.5,
      radius: 0.11,
      progress: live?.warningProgress ?? 0.6,
    });
  }

  if (live && fx) {
    const attack = anchor(champion ? champion.anchors.attackX : 5, champion ? champion.anchors.attackY : 20);
    if (live.telegraphing || live.lunge.phase === 'windup' || live.parryWindowOpen || live.move.phase === 'telegraph') {
      const base = live.parryWindowOpen ? '#aaffef' : live.telegraphKind === 'feint' ? '#f2bdff' : '#ffe38b';
      const r = fishSize * 0.38;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const x = fishX + r * sx;
        const y = fishY + r * 0.65 * sy;
        line('#20142b', x - sx * 8, y, x, y, 3);
        line('#20142b', x, y, x, y - sy * 6, 3);
        line(base, x - sx * 8, y, x, y);
        line(base, x, y, x, y - sy * 6);
      }
    }
    const parryAge = t - fx.parry;
    if (parryAge < 0.38) {
      const spread = 5 + parryAge * 65;
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5;
        shine(i % 2 ? '#fff4af' : '#87fff2', attack.x + Math.cos(a) * spread, attack.y + Math.sin(a) * spread, parryAge < 0.19 ? 3 : 1);
      }
    }
    const shockAge = t - fx.shock;
    if (live.move.activeKind === 'shock' || live.move.shockStunRemaining > 0 || shockAge < 0.28) {
      for (const sign of [-1, 1]) {
        let prev = attack;
        for (let i = 1; i <= 5; i++) {
          const x = attack.x + sign * i * 5;
          const y = attack.y + Math.sin(Math.floor(t * 28) + i * 4 + sign) * i * 1.7;
          line('#366ac7', prev.x, prev.y, x, y, 3);
          line('#c2ffff', prev.x, prev.y, x, y);
          prev = { x, y };
        }
      }
    }
  }

  ctx.restore();
}
