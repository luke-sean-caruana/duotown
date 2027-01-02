import { HORIZON } from '../fishing/casting';
import { HOT_DRAG_MAX, HOT_DRAG_MIN, type Pull, type SnagBand } from '../fishing/reelPhysics';
import type { TemptFish } from '../fishing/tempt';
import type { WaterId } from '../fishing/waters';
import { drawAmbience } from './atmosphere';
import { pixelTools } from './palette';
import { createAnglerScene, type AnglerScene, type SceneCast, type SceneFish, type SceneSound } from './scene/anglerScene';
import { blend, clamp, rgb, type SeaLook, type Skyline } from './scene/seaView';
import { WATER_THEMES, type WaterTheme } from './waterThemes';

interface Point { x: number; y: number }

/** What the scene and the reel bar show of a fight. */
export interface ReelView {
  pull: Pull;
  fishDir: -1 | 1;
  fishX: number;
  fishY: number;
  lineY: number;
  progress: number;
  counterPulling: boolean;
  turning: boolean;
  pumpSeq: number;
  /** Whether this water uses depth and heat at all. */
  depth: boolean;
  heat: boolean;
  /** 0 to 1: how level the line is with the fish. */
  alignment: number;
  snagBands: readonly SnagBand[];
  inSnagZone: boolean;
  lineHeat: number;
  overheated: boolean;
  braking: boolean;
}

/** A fish in the water, which has a mood once there is bait to think about. */
type SceneSwimmer = SceneFish & Partial<Pick<TemptFish, 'want' | 'seenMs'>>;

export interface PondScene {
  waterId: WaterId;
  fish: readonly SceneSwimmer[];
  /** The bait, once it is on the water. */
  bait: Point | null;
  cast: SceneCast | null;
  /** The fish that has taken the bait. */
  biterId: number | null;
  /** Time left to strike, 1 to 0, or null when nothing has bitten. */
  biteLeft: number | null;
  /** Striking now would be a perfect hook. */
  bitePerfect: boolean;
  reel: ReelView | null;
  /** The catch is being shown off. */
  landed: boolean;
  reducedMotion: boolean;
}

type Pixels = ReturnType<typeof pixelTools>;
const wrap = (n: number, span: number) => ((n % span) + span) % span;
const PUMP_FLASH_SECONDS = 0.16;
/** The scene is drawn this coarsely, however large the canvas. */
const SCENE_ROWS = 140;
const ROD = ['#855f31', '#b87f38', '#f0c878'].map(rgb);
const ROD_WRAP = rgb('#7a3f2c');
/** Every shadow is the same color, so that only size and movement tell fish apart. */
const SHADOW = rgb('#08202f');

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

function ship(px: Pixels, theme: WaterTheme, x: number, y: number, scale: number, t: number) {
  const { rect, line } = px;
  const deck = y - scale * (2 + Math.sin(t * 1.2) * 0.6);
  rect(theme.silhouette, x - 27 * scale, deck - 5 * scale, 54 * scale, 5 * scale);
  rect(theme.silhouette, x - 20 * scale, deck, 40 * scale, 4 * scale);
  const mx = x - 4 * scale;
  line(theme.silhouette, mx, deck, mx, deck - 27 * scale);
  for (let row = 0; row < 15; row++) {
    rect(theme.silhouette, mx - scale, deck - (24 - row) * scale, (9 - Math.abs(7 - row) * 0.45) * scale, Math.max(1, scale));
  }
  rect(theme.light, mx, deck - 27 * scale, 4 * scale, Math.max(1, scale));
}

/** Lines up with the path of light the sea draws. */
const SUN_X = 0.65;

function horizon(px: Pixels, theme: WaterTheme, w: number, surface: number, t: number) {
  const { rect, line } = px;
  const y = surface;
  const u = y / 65;
  if (theme.horizon !== 'abyss') {
    const sunX = w * SUN_X;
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
    case 'abyss':
      for (let i = 0; i < 10; i++) {
        const x = w * i / 9;
        triangleSkyline(px, x, y, (11 + i * 31 % 38) * u, (15 + i * 7 % 19) * u, theme.silhouette);
        if (i % 3 === 0) px.shine(theme.light, x + 2, y - (8 + i * 31 % 38) * u);
      }
      break;
    case 'open_sea':
      ship(px, theme, wrap(w * 0.65 + t * 3, w + 65) - 30, y, u * 0.7, t);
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

/** The creek's harbor at sunset. Other waters are mixed from their own theme. */
const HARBOR: SeaLook = {
  sky: ['#31557f', '#41688f', '#5b7d98', '#83919a', '#b9a48d', '#e2b27d', '#f6c987'].map(rgb),
  sea: ['#f0c58c', '#8fb09c', '#4f9a98', '#2f8390', '#246f83', '#1d6078', '#18526b', '#14465e'].map(rgb),
  deep: rgb('#0f3a52'),
  foam: rgb(WATER_THEMES.freshwater_creek.foam),
  light: rgb('#ffe9a8'),
  skyline: null,
  sunless: false,
};
/** The same harbor by moonlight. */
const HARBOR_NIGHT: SeaLook = {
  sky: ['#0e1a34', '#122340', '#172c4c', '#1c3658', '#234264', '#2b4e70', '#345c7c'].map(rgb),
  sea: ['#4c7c90', '#2f5a74', '#234a66', '#1b3e5a', '#173550', '#132d46', '#10263d', '#0d2035'].map(rgb),
  deep: rgb('#0a1a2e'),
  foam: rgb('#7fb4c0'),
  light: rgb('#d4ece4'),
  skyline: null,
  town: rgb('#0c1426'),
  cloud: rgb('#3c5a78'),
  sunless: false,
};
const mixHex = (from: string, to: string, k: number) => '#' + [1, 3, 5].map((at) => {
  const a = parseInt(from.slice(at, at + 2), 16), b = parseInt(to.slice(at, at + 2), 16);
  return Math.round(a + (b - a) * k).toString(16).padStart(2, '0');
}).join('');
const afterDark = (theme: WaterTheme): WaterTheme => ({
  horizon: theme.horizon,
  sky: mixHex(theme.sky, '#0c1830', 0.8),
  horizonGlow: mixHex(theme.horizonGlow, '#2c5070', 0.8),
  silhouette: mixHex(theme.silhouette, '#0a1222', 0.7),
  water: mixHex(theme.water, '#143450', 0.7),
  deep: mixHex(theme.deep, '#081628', 0.6),
  foam: mixHex(theme.foam, '#6c9cb0', 0.6),
  light: mixHex(theme.light, '#d4ece4', 0.8),
});
const NIGHT_THEMES = Object.fromEntries(
  Object.entries(WATER_THEMES).map(([id, theme]) => [id, afterDark(theme)]),
) as Record<WaterId, WaterTheme>;

const looks = new Map<WaterTheme, SeaLook>([
  [WATER_THEMES.freshwater_creek, HARBOR], [NIGHT_THEMES.freshwater_creek, HARBOR_NIGHT],
]);
function seaLook(theme: WaterTheme): SeaLook {
  let look = looks.get(theme);
  if (!look) {
    const [sky, glow, water, deep, foam, light] =
      [theme.sky, theme.horizonGlow, theme.water, theme.deep, theme.foam, theme.light].map(rgb);
    look = {
      sky: [0, 0.1, 0.24, 0.42, 0.62, 0.82, 1].map((k) => blend(sky, glow, k)),
      sea: [
        blend(glow, water, 0.12), blend(glow, water, 0.58), blend(water, foam, 0.2), water,
        ...[0.18, 0.33, 0.47, 0.6].map((k) => blend(water, deep, k)),
      ],
      deep: blend(water, deep, 0.8), foam, light, skyline: null, sunless: theme.horizon === 'abyss',
    };
    looks.set(theme, look);
  }
  return look;
}

/** Enough of a canvas to draw rectangles into an array, for art that is then bent round the horizon. */
function rectBuffer(w: number, h: number) {
  const data = new Uint32Array(w * h);
  const ctx = {
    fillStyle: '', imageSmoothingEnabled: false,
    fillRect(x: number, y: number, width: number, height: number) {
      const color = rgb(ctx.fillStyle);
      const alpha = ctx.fillStyle.length > 7 ? parseInt(ctx.fillStyle.slice(7), 16) : 255;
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

/** What each canvas remembers between frames. */
interface Stage {
  scene: AnglerScene;
  /** Canvas pixels to each pixel of the scene. */
  size: number;
  at: number;
  skyline: Skyline | null;
  skylineKey: string;
  layer: HTMLCanvasElement;
  pumpSeq: number;
  pumpedAt: number;
}
const stages = new WeakMap<CanvasRenderingContext2D, Stage>();

function stageFor(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): Stage {
  const size = Math.max(1, Math.round(h / SCENE_ROWS)), sw = Math.ceil(w / size), sh = Math.ceil(h / size);
  let stage = stages.get(ctx);
  if (!stage) {
    stage = {
      scene: createAnglerScene(sw, sh), size, at: t, skyline: null, skylineKey: '',
      layer: document.createElement('canvas'), pumpSeq: 0, pumpedAt: -Infinity,
    };
    stages.set(ctx, stage);
  } else if (stage.scene.W !== sw || stage.scene.H !== sh) {
    stage.scene.resize(sw, sh);
    stage.skylineKey = '';
  }
  stage.size = size;
  return stage;
}

/** Copies the scene's own pixels onto the canvas. */
function show(
  ctx: CanvasRenderingContext2D, { layer, scene, size }: Stage, picture: Pick<AnglerScene, 'bytes' | 'W' | 'H'> = scene,
) {
  if (layer.width !== picture.W) layer.width = picture.W;
  if (layer.height !== picture.H) layer.height = picture.H;
  layer.getContext('2d')?.putImageData(new ImageData(picture.bytes, picture.W, picture.H), 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(layer, 0, 0, scene.W * size, scene.H * size);
}

/** A ring that fills clockwise as a fish is won over. */
function drawInterest(px: Pixels, x: number, y: number, size: number, want: number, ready: boolean) {
  const count = 28;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (i / count) * Math.PI * 2;
    const lit = i / count < want;
    px.rect(lit ? (ready ? '#ffd23f' : '#f4fbff') : '#0c1a3070', x + Math.cos(a) * size * 0.66 - 1, y + Math.sin(a) * size * 0.46 - 1, 2, 2);
  }
}

/** The "it noticed" mark. `age` runs 1 to 0. */
function drawNotice(px: Pixels, x: number, y: number, age: number) {
  const top = y - 9 - Math.sin(age * Math.PI) * 4;
  px.rect('#101a2e', x - 2, top - 1, 5, 12);
  px.rect('#ffd23f', x - 1, top, 3, 6);
  px.rect('#ffd23f', x - 1, top + 8, 3, 2);
}

function depthGuide(px: Pixels, w: number, y: number, t: number) {
  for (let x = -12 + wrap(t * 10, 12); x < w; x += 12) px.rect('#d6f4ff66', x, y, 6, 1);
  for (let i = 0; i < 4; i++) {
    px.rect('#d6f4ffc0', i, y - 3 + i, 1, 7 - i * 2);
    px.rect('#d6f4ffc0', w - 1 - i, y - 3 + i, 1, 7 - i * 2);
  }
}

/** Dashed while a snag is forming, solid once it catches the line. */
function drawSnag(px: Pixels, band: SnagBand, x: number, y: number, rx: number, ry: number) {
  const active = band.phase === 'active';
  const color = active ? '#ffa35c' : '#f9d591';
  for (let dy = -ry; dy <= ry; dy += 3) {
    const extent = rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2));
    px.rect(color + (active ? '38' : '20'), x - extent, y + dy, 2 * extent);
  }
  for (let i = 0; i < 48; i++) {
    if (!active && i % 4 > 1) continue;
    const a = i * Math.PI / 24;
    px.rect(color, x + rx * Math.cos(a), y + ry * Math.sin(a), 2, 2);
  }
}

/** Corner brackets around a fish that is about to turn. */
function turnWarning(px: Pixels, x: number, y: number, size: number) {
  const r = size * 0.38;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const cx = x + r * sx;
    const cy = y + r * 0.65 * sy;
    for (const [color, width] of [['#20142b', 3], ['#ffe38b', 1]] as const) {
      px.line(color, cx - sx * 8, cy, cx, cy, width);
      px.line(color, cx, cy, cx, cy - sy * 6, width);
    }
  }
}

/** Puts land on the horizon. The creek's harbor has its own. */
function raiseSkyline(look: SeaLook, stage: Stage, waterId: WaterId, t: number, night = false) {
  if (look === HARBOR || look === HARBOR_NIGHT) return;
  // Distant land is redrawn a few times a second, which is as fast as it moves.
  const key = [waterId, night, Math.floor(t * 8)].join();
  if (key !== stage.skylineKey) {
    const { W, H } = stage.scene;
    const sw = Math.round(W * 1.15), sh = Math.round(H * HORIZON), strip = rectBuffer(sw, sh);
    horizon(strip.px, (night ? NIGHT_THEMES : WATER_THEMES)[waterId], sw, sh, t);
    stage.skyline = { data: strip.data, w: sw, h: sh };
    stage.skylineKey = key;
  }
  look.skyline = stage.skyline;
}

/** Strings of coloured lamps across the sky. */
function lights(ctx: CanvasRenderingContext2D, w: number, surface: number, t: number): void {
  const { rect } = pixelTools(ctx);
  for (const [row, from] of [0.5, 0.66].entries()) {
    const span = w / (3 - row * 0.5);
    for (let x = 0; x < w; x += 2) {
      const along = ((x + row * span * 0.4) % span) / span;
      const y = surface * (from + 0.16 * Math.sin(along * Math.PI)) + Math.sin(t * 1.2 + x * 0.02) * 0.8;
      rect('#0c1426', x, y, 2, 1);
      if (x % 12) continue;
      const color = ['#ff6d6d', '#ffe08a', '#7fe0b0', '#8fc8ff'][(x / 12 + row) % 4];
      const bright = Math.sin(t * 2.4 + x * 0.7) > -0.5;
      rect(color + (bright ? '40' : '18'), x - 2, y, 6, 6);
      rect(color + (bright ? 'ff' : 'a0'), x, y + 1, 2, 3);
    }
  }
}

/** The view with nobody fishing in it. `skyline` is the share of sky. Its water is dark enough to read over. */
export function drawOutlook(ctx: CanvasRenderingContext2D, waterId: WaterId, skyline: number, t: number, night = false, party = false): void {
  const { width: w, height: h } = ctx.canvas;
  const stage = stageFor(ctx, w, h, t);
  const look = seaLook((night ? NIGHT_THEMES : WATER_THEMES)[waterId]);
  raiseSkyline(look, stage, waterId, t, night);
  stage.scene.drawSea(look, t);
  const surface = Math.round(h * skyline);
  ctx.save();
  // Moving the horizon would leave a gap above or below, so the scene is stretched to fit.
  const fit = Math.max(skyline / HORIZON, (1 - skyline) / (1 - HORIZON));
  // At night it is mirrored, which puts the moon behind whoever is speaking, where their light comes from.
  const across = night ? -fit : fit;
  ctx.setTransform(across, 0, 0, fit, (w - w * across) / 2, surface - h * HORIZON * fit);
  show(ctx, stage);
  ctx.restore();
  if (party) lights(ctx, w, surface, t);
  for (const [band, shade] of ['55', '90', 'b4', 'c8', 'd4', 'dc'].entries()) {
    ctx.fillStyle = '#07182a' + shade;
    ctx.fillRect(0, surface + band * 5, w, band === 5 ? h : 5);
  }
}

/** Steps and paints the whole scene. `t` is a steady clock in seconds. */
export function renderPond(
  ctx: CanvasRenderingContext2D, pond: PondScene, t: number, onSound?: (sound: SceneSound, volume: number) => void,
): void {
  const { width: w, height: h } = ctx.canvas;
  if (w < 2 || h < 2) return;
  const surface = Math.round(h * HORIZON);
  const theme = WATER_THEMES[pond.waterId];
  const motion = pond.reducedMotion ? 0 : t;
  const { reel } = pond;
  const waterY = (y: number) => surface + 3 + clamp(y) * Math.max(0, h - surface - 8);

  const stage = stageFor(ctx, w, h, t);
  const { scene, size: dot } = stage;
  const pumpSeq = reel?.pumpSeq ?? 0;
  if (pumpSeq > stage.pumpSeq) stage.pumpedAt = t;
  stage.pumpSeq = pumpSeq;
  const flashed = Boolean(reel && t - stage.pumpedAt < PUMP_FLASH_SECONDS);
  const hot = Boolean(reel && reel.lineHeat >= HOT_DRAG_MIN && reel.lineHeat <= HOT_DRAG_MAX);
  scene.step({
    fish: pond.fish,
    fight: reel && {
      fishDir: reel.fishDir, playerPull: reel.pull, x: reel.fishX, progress: reel.progress, pumpSeq,
      turning: reel.turning, struggling: reel.inSnagZone,
    },
    biterId: pond.biterId,
    shadow: SHADOW,
    bait: pond.bait,
    biteLeft: pond.biteLeft,
    cast: pond.cast,
    landed: pond.landed,
    lineColor: flashed ? '#ffffff' : reel?.overheated ? '#ff8569' : hot ? '#fbbf24' : '#f4fbff',
    calm: pond.reducedMotion,
  }, clamp(t - stage.at, 0, 0.05));
  stage.at = t;
  for (const [sound, volume] of scene.sounds.splice(0)) onSound?.(sound, volume);

  ctx.save();
  const px = pixelTools(ctx);
  const look = seaLook(theme);
  raiseSkyline(look, stage, pond.waterId, t);
  scene.drawSea(look, motion);
  show(ctx, stage);

  // Turning to face the fish slides the distance the other way.
  const overscan = Math.round(w * 0.07);
  const far = panned(px, -overscan - Math.round(scene.panned() * dot));
  drawAmbience(far, theme, w + overscan * 2, h, surface, motion);

  scene.drawActors();
  show(ctx, stage);
  // One scene pixel covers several canvas pixels. The hands use them all.
  show(ctx, stage, scene.drawHands(ROD, ROD_WRAP, dot));
  scene.drawMarks(pond.bitePerfect);
  show(ctx, stage);

  const hero = scene.fishAt();
  const fishX = hero.x * dot, fishY = hero.y * dot;
  if (reel?.depth) {
    // Your line runs the width of the view. The gold mark is how deep the fish is.
    const mine = waterY(reel.lineY), its = waterY(reel.fishY);
    depthGuide(px, w, mine, motion);
    px.rect('#101a2e', fishX - 13, its - 2, 27, 5);
    px.rect('#ffcf3a', fishX - 12, its - 1, 25, 3);
    px.rect('#101a2e', fishX - 3, mine - 3, 7, 7);
    px.rect('#ffffff', fishX - 2, mine - 2, 5, 5);
  }
  for (const fish of pond.fish) {
    if (!fish.mode || fish.mode === 'swim' || pond.biteLeft !== null || reel) continue;
    const at = scene.locate(fish.x, fish.y), x = at.x * dot, y = at.y * dot, size = at.scale * dot * 1.5 * fish.size;
    drawInterest(px, x, y, size, fish.want ?? 0, fish.mode === 'windup' || fish.mode === 'lunge');
    if (fish.seenMs) drawNotice(px, x, y - size * 0.5, fish.seenMs / 500);
  }
  for (const band of reel?.snagBands ?? []) {
    drawSnag(px, band, band.x * w, waterY(band.y), Math.max(2, band.rx * w), Math.max(2, band.ry * (h - surface)));
  }
  if (reel?.turning) turnWarning(px, fishX, fishY, hero.size * dot);
  ctx.restore();
}
