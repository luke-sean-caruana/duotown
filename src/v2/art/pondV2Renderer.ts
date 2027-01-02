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
import { drawBoatRail, ROD_COLORS } from './firstPersonRod';
import { drawDuelForeground, drawDuelScene, type DuelScene } from './duelRenderer';
import type { ChampionId } from './fishMatrices';
import { drawFeedingSpot, drawHunter, drawHunterLane, drawInterest, drawNotice } from './liveBait';
import { createAnglerScene, type AnglerScene, type SceneCast, type SceneFish, type SceneSound } from './scene/anglerScene';
import { blend, clamp as limit, rgb, type SeaLook, type Skyline } from './scene/seaView';

interface Point { x: number; y: number }

export interface PondV2Fish {
  /** Keeps a fish the same one from frame to frame. */
  id?: string;
  speciesId: V2FishId;
  /** Center in normalized canvas coordinates. */
  x: number;
  y: number;
  dir: -1 | 1;
  size?: number;
  /** Set while a fish is deciding whether to take the bait. */
  mood?: Pick<TemptFish, 'mode' | 'want' | 'seenMs'>;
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
  /** The fish in the water that has bitten or is on the line. */
  biterId?: string | null;
  /** The catch is being shown off. */
  landed?: boolean;
  championId?: ChampionId;
  /** What is on the hook. Null is a bare hook; leave it out to hide the bait. */
  hookBait?: V2FishId | null;
  cast?: SceneCast | null;
  feedingSpot?: Point | null;
  hunter?: TemptHunter | null;
  /** Time left to strike, 1 to 0. */
  biteLeft?: number;
  /** Striking now would be a perfect hook. */
  bitePerfect?: boolean;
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
  /** A boss duel in progress. It replaces the fish, the line and the rod. */
  duel?: DuelState | null;
  bossPortraitId?: string;
  biteActive?: boolean;
  reducedMotion?: boolean;
  onSound?: (sound: SceneSound, volume: number) => void;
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

/** The harbour at sunset. Other waters are mixed from their own theme. */
const HARBOUR: Pick<SeaLook, 'sky' | 'sea'> & { deep: number; light: number } = {
  sky: ['#31557f', '#41688f', '#5b7d98', '#83919a', '#b9a48d', '#e2b27d', '#f6c987'].map(rgb),
  sea: ['#f0c58c', '#8fb09c', '#4f9a98', '#2f8390', '#246f83', '#1d6078', '#18526b', '#14465e'].map(rgb),
  deep: rgb('#0f3a52'),
  light: rgb('#ffe9a8'),
};
const looks = new WeakMap<ActTheme, SeaLook>();
function seaLook(theme: ActTheme): SeaLook {
  let look = looks.get(theme);
  if (look) return look;
  const [sky, glow, water, deep, foam, light] = [theme.sky, theme.horizonGlow, theme.water, theme.deep, theme.foam, theme.light].map(rgb);
  look = {
    sky: [0, 0.1, 0.24, 0.42, 0.62, 0.82, 1].map((k) => blend(sky, glow, k)),
    sea: [
      blend(glow, water, 0.12), blend(glow, water, 0.58), blend(water, foam, 0.2), water,
      ...[0.18, 0.33, 0.47, 0.6].map((k) => blend(water, deep, k)),
    ],
    deep: blend(water, deep, 0.8), foam, light, skyline: null, sunless: theme.horizon === 'abyss',
  };
  if (theme === getActTheme(1)) Object.assign(look, HARBOUR);
  looks.set(theme, look);
  return look;
}

/** Enough of a canvas to draw rectangles into an array, for art that is then bent round the horizon. */
function rectBuffer(w: number, h: number) {
  const data = new Uint32Array(w * h);
  const ctx = {
    fillStyle: '', imageSmoothingEnabled: false,
    fillRect(x: number, y: number, width: number, height: number) {
      const hex = ctx.fillStyle.length === 4 ? ctx.fillStyle.replace(/[^#]/g, '$&$&') : ctx.fillStyle;
      const color = rgb(hex), alpha = hex.length > 7 ? parseInt(hex.slice(7), 16) : 255;
      for (let j = Math.max(0, y); j < Math.min(h, y + height); j++) {
        for (let i = x; i < x + width; i++) {
          const at = j * w + wrap(i, w), under = data[at], had = under >>> 24;
          if (alpha === 255 || had === 0) data[at] = (color & 0xffffff | alpha << 24) >>> 0;
          else data[at] = (blend(under, color, alpha / 255) & 0xffffff | Math.max(had, alpha) << 24) >>> 0;
        }
      }
    },
  };
  return { data, px: pixelTools(ctx as unknown as CanvasRenderingContext2D) };
}

interface Stage {
  scene: AnglerScene;
  /** Canvas pixels to each pixel of the scene. */
  size: number;
  at: number;
  skyline: Skyline | null;
  skylineKey: string;
  layer: HTMLCanvasElement | null;
}
const stages = new WeakMap<CanvasRenderingContext2D, Stage>();
/** The scene is drawn this coarsely, however large the canvas. */
const SCENE_ROWS = 140;

function stageFor(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): Stage {
  const size = Math.max(1, Math.round(h / SCENE_ROWS)), sw = Math.ceil(w / size), sh = Math.ceil(h / size);
  let stage = stages.get(ctx);
  if (!stage) {
    const layer = typeof document === 'undefined' ? null : document.createElement('canvas');
    stages.set(ctx, stage = { scene: createAnglerScene(sw, sh), size, at: t, skyline: null, skylineKey: '', layer });
  } else if (stage.scene.W !== sw || stage.scene.H !== sh) {
    stage.scene.resize(sw, sh);
    stage.skylineKey = '';
  }
  stage.size = size;
  if (stage.layer && (stage.layer.width !== sw || stage.layer.height !== sh)) {
    stage.layer.width = sw;
    stage.layer.height = sh;
  }
  return stage;
}
function show(ctx: CanvasRenderingContext2D, { layer, scene, size }: Stage) {
  const into = layer?.getContext('2d');
  if (!layer || !into) return;
  into.putImageData(new ImageData(scene.bytes, scene.W, scene.H), 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(layer, 0, 0, scene.W * size, scene.H * size);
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
  const waterY = (y: number) => surface + 3 + clamp(y) * Math.max(0, h - surface - 8);

  const stage = stageFor(ctx, w, h, t);
  const { scene, size: dot } = stage;
  const shocked = Boolean(live && (
    (live.move.activeKind === 'shock' && live.move.phase !== 'idle') || live.move.shockStunRemaining > 0
  ));
  const hotDrag = Boolean(live && live.lineHeat >= HOT_DRAG_MIN && live.lineHeat <= HOT_DRAG_MAX);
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
  } else bursts.delete(ctx);
  const flashed = Boolean(live && fx && (t - fx.pump < PUMP_FLASH_SECONDS || t - fx.parry < PUMP_FLASH_SECONDS));
  const biting = Boolean(state.biteActive);

  if (!state.duel) {
    scene.step({
      fish: (state.fish ?? []).map((f, i): SceneFish => ({
        id: f.id ?? String(i), x: f.x, y: f.y, dir: f.dir, size: f.size ?? 1, mode: f.mood?.mode,
      })),
      fight: live ? {
        fishDir: live.fishDir ?? 1, playerPull: live.playerPull ?? 0, x: live.fishX, progress: live.progress ?? 22, pumpSeq: live.pumpSeq ?? 0,
        turning: Boolean(live.telegraphing), lunging: live.lunge.phase === 'windup', stunned: live.lunge.phase === 'stunned',
        struggling: live.move.shockStunRemaining > 0 || Boolean(live.snagged),
      } : null,
      biterId: state.biterId ?? null,
      champion: Boolean(state.championId),
      bait: state.bobber ?? null,
      biteLeft: biting ? state.biteLeft ?? 1 : null,
      cast: state.cast ?? null,
      landed: Boolean(state.landed),
      liveBait: Boolean(state.hookBait),
      lineColor: flashed ? '#ffffff' : shocked ? '#38bdf8' : live?.overheated ? '#ff8569' : hotDrag ? '#fbbf24' : '#f4fbff',
      calm: reducedMotion,
    }, limit(t - stage.at, 0, 0.05));
    for (const [sound, volume] of scene.sounds.splice(0)) state.onSound?.(sound, volume);
  }
  stage.at = t;

  ctx.save();
  const px = pixelTools(ctx);
  const { rect, line, shine } = px;
  const look = seaLook(theme), rival = state.bossArchetype === 'rival' && !state.duel;
  if (look.sky !== HARBOUR.sky) {
    // Distant land is redrawn a few times a second, which is as fast as it moves.
    const key = [theme.horizon, theme.sky, rival, Math.floor(t * 8)].join();
    if (key !== stage.skylineKey) {
      const sw = Math.round(scene.W * 1.15), sh = Math.round(scene.H * HORIZON), strip = rectBuffer(sw, sh);
      horizon(strip.px, theme, sw, sh, t, rival);
      stage.skyline = { data: strip.data, w: sw, h: sh };
      stage.skylineKey = key;
    }
    look.skyline = stage.skyline;
  }
  scene.drawSea(look, motion, Boolean(state.duel));
  show(ctx, stage);

  // Turning to face the fish slides the distance the other way.
  const overscan = Math.round(w * 0.07);
  const farW = w + overscan * 2;
  const pan = -overscan - Math.round(state.duel ? 0 : scene.panned() * dot);
  const far = panned(px, pan);
  if (!reducedMotion && state.bossArrivedAtSec != null) {
    drawArrivalLightning(px, w, surface, t - state.bossArrivedAtSec);
  }
  // Background drama goes here, under every fish, line and warning.
  // The angler's lamp is the only sun, so its darkness gets the deep-sea life.
  drawBiomeAmbience(far, theme, angler ? 'abyss' : theme.horizon, farW, h, surface, motion);
  if (wrongWater) rippleWater(ctx, px, theme, w, h, surface, t);
  if (angler && bossPhase >= 4) drawAbyssTeeth(px, w, h, surface);
  if (bossActive) drawHorizonLanterns(px, theme, w, surface, bossPhase);
  if (wrongWater && !live) drawDeepEyes(px, w, h, surface, t);

  const hero = scene.fishAt();
  const fishX = live ? hero.x * dot : 0;
  const fishY = live ? hero.y * dot : 0;
  const fishSize = hero.size * dot;
  const mouth = { x: hero.mouth.x * dot, y: hero.mouth.y * dot };
  if (beast && !(state.duel && state.bossRuleId === 'kraken_tax')) {
    drawBeastArena(
      px, state.bossRuleId, badge, w, h, surface, live ? fishX : w * 0.6, live ? fishY : waterY(0.5), motion,
    );
  }
  if (rival) drawRivalSkiff(far, badge, farW, h, surface, motion);

  if (state.duel) {
    const duelScene: DuelScene = {
      ctx, px, w, h, surface, t, motion, reducedMotion,
      portraitId: state.bossPortraitId ?? '', rival: !beast, rodId: state.rodId ?? 'bamboo',
    };
    drawDuelScene(duelScene, state.duel);
    drawBoatRail(px, w, h, 0);
    drawDuelForeground(duelScene, state.duel);
    ctx.restore();
    return;
  }

  const spot = (x: number, y: number) => {
    const at = scene.locate(x, y);
    return { x: at.x * dot, y: at.y * dot, scale: at.scale * dot };
  };
  const flicker = lampIntensity(ctx, angler ? state.bossArmorRemaining : undefined, t, reducedMotion);
  let lit: ((x: number, y: number) => string | undefined) | undefined;
  if (angler) {
    const lamp = live ? { x: mouth.x, y: mouth.y - fishSize * 0.16 } : { x: w * 0.62, y: waterY(0.4) };
    const radius = Math.max(36, h * 0.38);
    drawFalseSun(px, lamp.x, lamp.y, radius, flicker);
    lit = (x, y) => falseSunTint(Math.hypot(x - lamp.x, y - lamp.y), radius, flicker);
    for (let i = 0; i < STREAKS; i++) {
      const streak = waterStreak(i, farW, h, surface, t);
      streak.x += pan;
      const tint = lit(streak.x + streak.length / 2, streak.y);
      if (tint) rect(tint, streak.x + (wrongWater ? rippleOffset(streak.y, surface, t) : 0), streak.y, streak.length);
    }
  }
  if (state.bossDecreeFamily != null) {
    for (const fish of state.fish ?? []) {
      if (V2_FISH_BY_ID[fish.speciesId]?.family !== state.bossDecreeFamily) continue;
      const at = spot(fish.x, fish.y), r = at.scale * (fish.size ?? 1);
      dotRing(px, '#ffd65a40', at.x, at.y, r, r * 0.45, 40, 0, 4);
      dotRing(px, '#ffe27a', at.x, at.y, r, r * 0.45, 22, motion * 1.4);
    }
  }
  if (state.feedingSpot && !live) {
    const at = spot(state.feedingSpot.x, state.feedingSpot.y);
    drawFeedingSpot(px, at.x, at.y, waterScale(state.feedingSpot.y), motion);
  }

  const rod = ROD_COLORS[state.rodId ?? 'bamboo'];
  const perfect = biting && Boolean(state.bitePerfect);
  scene.drawActors([blend(rgb(rod.blank), rgb('#0d1522'), 0.3), rgb(rod.blank), rgb(rod.light)], rgb(rod.wrap), live?.mimicDecoyX ?? null, perfect);
  show(ctx, stage);

  const thread = scene.lineAt();
  const tip = { x: thread.tip.x * dot, y: thread.tip.y * dot }, end = { x: thread.end.x * dot, y: thread.end.y * dot };
  if (lit && (live || state.bobber)) {
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, x = tip.x + (end.x - tip.x) * u, y = tip.y + (end.y - tip.y) * u;
      const tint = lit(x, y);
      if (tint) rect(tint, x, y);
    }
  }
  // Shock crackles along the line.
  if (shocked) {
    for (let i = 1; i < 14; i++) {
      if ((i + Math.floor(motion * 18)) % 4 === 0) shine('#8fdcff', tip.x + (end.x - tip.x) * i / 14, tip.y + (end.y - tip.y) * i / 14, 2);
    }
  }
  if ((live?.skills?.anchor.activeRemaining ?? 0) > 0) {
    const top = (tip.y + end.y) / 2;
    dropAnchor(px, (tip.x + end.x) / 2, top, Math.min(h - 14, top + Math.max(18, h * 0.14)), motion);
  }
  if (live?.unlocks?.depthAndSnags) {
    // Your line runs the width of the view. The gold mark is how deep the fish is.
    const mine = waterY(live.lineY), its = waterY(live.fishY);
    depthGuide(px, w, mine, motion);
    rect('#101a2e', fishX - 13, its - 2, 27, 5);
    rect('#ffcf3a', fishX - 12, its - 1, 25, 3);
    rect('#101a2e', fishX - 3, mine - 3, 7, 7);
    rect('#ffffff', fishX - 2, mine - 2, 5, 5);
  }

  for (const fish of state.fish ?? []) {
    if (!fish.mood || fish.mood.mode === 'swim' || biting || live) continue;
    const at = spot(fish.x, fish.y), size = at.scale * 1.5 * (fish.size ?? 1);
    drawInterest(px, at.x, at.y, size, fish.mood.want, fish.mood.mode === 'windup' || fish.mood.mode === 'lunge');
    if (fish.mood.seenMs > 0) drawNotice(px, at.x, at.y - size * 0.5, fish.mood.seenMs / 500);
  }
  if (state.hunter && !live) {
    const { phase, timerMs, dir } = state.hunter;
    const at = spot(state.hunter.x, state.hunter.y);
    const urgency = phase === 'windup' ? 1 - timerMs / HUNTER_WINDUP_MS : phase === 'lunge' ? 1 : 0;
    if (phase === 'windup') drawHunterLane(px, at, end, 6 + urgency * 8, urgency, motion);
    drawHunter(px, at.x, at.y, dir, at.scale * 2.6, phase === 'leave' ? 0 : 0.4 + urgency * 0.6, motion);
  }
  if (live?.hunter && live.hunter.phase !== 'idle') {
    const { phase, timer, side } = live.hunter;
    const edge = side < 0 ? w * 0.04 : w * 0.96;
    const length = h * 0.36;
    if (phase === 'warning') {
      const urgency = 1 - timer / HUNTER_WARNING_TIME;
      drawHunterLane(px, { x: edge, y: fishY }, { x: fishX, y: fishY }, 8 + urgency * 10, urgency, motion);
      drawHunter(px, edge, fishY, side < 0 ? 1 : -1, length, 1, t);
    } else {
      const u = 1 - timer / HUNTER_DASH_TIME;
      const x = edge - side * u * w * 1.3;
      // It only meets the fish if the splashing gave it away.
      const y = fishY + (live.hunter.baited ? 0 : fishSize * 0.5);
      drawHunter(px, x, y, side < 0 ? 1 : -1, length * 1.2, 1, t);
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
      x: live ? fishX / w : state.bobber?.x ?? 0.5,
      radius: 0.11,
      progress: live?.warningProgress ?? 0.6,
    });
  }

  if (live && fx) {
    if (live.telegraphing || live.lunge.phase === 'windup' || live.parryWindowOpen || live.move.phase === 'telegraph') {
      const base = live.parryWindowOpen ? '#aaffef' : live.telegraphKind === 'feint' ? '#f2bdff' : '#ffe38b';
      const r = Math.max(24, fishSize * 0.45);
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
        shine(i % 2 ? '#fff4af' : '#87fff2', mouth.x + Math.cos(a) * spread, mouth.y + Math.sin(a) * spread, parryAge < 0.19 ? 3 : 1);
      }
    }
    const shockAge = t - fx.shock;
    if (live.move.activeKind === 'shock' || live.move.shockStunRemaining > 0 || shockAge < 0.28) {
      for (const sign of [-1, 1]) {
        let prev = mouth;
        for (let i = 1; i <= 5; i++) {
          const x = mouth.x + sign * i * 5;
          const y = mouth.y + Math.sin(Math.floor(t * 28) + i * 4 + sign) * i * 1.7;
          line('#366ac7', prev.x, prev.y, x, y, 3);
          line('#c2ffff', prev.x, prev.y, x, y);
          prev = { x, y };
        }
      }
    }
  }
  ctx.restore();
}

/** What the scene on this canvas is acting out, for tests. */
export const sceneState = (ctx: CanvasRenderingContext2D) => stages.get(ctx)?.scene.state();
