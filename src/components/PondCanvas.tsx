import { useEffect, useRef, type MouseEvent } from 'react';
import type { PondCanvasProps } from '../types/components';
import { pixelTools, rarityColors } from '../art/palette';
import { drawPixelSprite, getSpriteCanvas } from '../art/spriteRenderer';
import type { FishSpeciesId } from '../types/game';
import { getBiomeTheme } from '../expansion/biomeThemes';
import { drawExpansionSprite, EXPANSION_SPRITE_DIMENSIONS } from '../expansion/expansionSprites';
import type { BiomePalette, BossPortraitId, LocationId } from '../expansion/types';

export interface ExtendedPondCanvasProps extends PondCanvasProps {
  locationId?: LocationId;
  rivalBossPortraitId?: BossPortraitId | null;
}

const W = 420,
  H = 236,
  shore = 54;
type Point = { x: number; y: number };
type Target = Point & {
  size: number;
  speciesId: FishSpeciesId;
  facing: 1 | -1;
  headX: number;
  headY: number;
  rx: number;
  ry: number;
};

function findTargetAt(spot: Point, targets: Target[]) {
  const head = targets.find(t => Math.hypot((spot.x - t.headX) / t.rx, (spot.y - t.headY) / t.ry) <= 1.25);
  const target = head ?? targets.find(t => Math.hypot(spot.x - t.x, (spot.y - t.y) * 1.35) <= t.size * 0.58) ?? null;
  return { hitFish: !!target, speciesId: target?.speciesId, headSweetSpot: !!head, target };
}


const shadows = new Map<string, HTMLCanvasElement>();
function shadow(id: FishSpeciesId, frame: 0 | 1, color: string) {
  const key = id + frame + color;
  let mask = shadows.get(key);
  if (!mask) {
    mask = document.createElement('canvas');
    mask.width = mask.height = 24;
    const ctx = mask.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(getSpriteCanvas(id, frame), 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 24, 24);
    shadows.set(key, mask);
  }
  return mask;
}

function swimmer(
  ctx: CanvasRenderingContext2D, id: FishSpeciesId, frame: 0 | 1, x: number, y: number,
  size: number, facing: 1 | -1, speed: number, time: number, murk: boolean, rim?: string, fighting = false,
) {
  const { rect, line } = pixelTools(ctx);
  const tailX = x - facing * (size * 0.45);
  ctx.save();
  ctx.globalAlpha = speed * (fighting ? 0.96 : murk ? 0.18 : 0.46);
  const foam = fighting ? '#f3ffff' : '#a1ebff';
  for (let i = 0; i < (fighting ? 4 : 2); i++) {
    const u = (time * (fighting ? 2 : 0.85) + i * (fighting ? 0.25 : 0.5)) % 1;
    const dx = tailX - facing * u * speed * (fighting ? 34 : 16);
    const length = speed * (fighting ? 9 : 5);
    for (const side of [-1, 1]) {
      const dy = y + side * (1 + u * (fighting ? 10 : 5));
      line(foam, dx, dy, dx - facing * length, dy + side * length * 0.55);
      line('#8ceaff', dx - facing * 3, dy + side * 3, dx - facing * (4 + length), dy + side * 3);
    }
    rect(foam, dx, y - u * 14, 2, 1);
    rect(foam, dx + 1, y - u * 14 - 1);
    if (fighting) {
      rect('#fff', dx - facing * 5, y - 76 * u * (1 - u), 2, 3);
      rect('#86faff', dx - facing * 12, y - 44 * u * (1 - u), 3, 2);
    }
  }
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(facing > 0 ? -1 : 1, 1);
  function layer(color: string, opacity: number, dx: number, dy: number) {
    ctx.globalAlpha = opacity;
    ctx.drawImage(shadow(id, frame, color), -Math.floor(size / 2) - facing * dx,
      -Math.floor(size * 0.42) + dy, size, Math.round(size * 0.84));
  }
  layer('#030d1a', 0.34, 2, 3);
  // Paint the body over the shifted rim so the center stays dark.
  layer(rim ?? '#8cd8ff', fighting ? 0.95 : (rim ? 0.42 : 0.32) * (murk ? 0.5 : 1), 0, -1);
  layer('#06192e', fighting ? 0.94 : murk ? 0.38 : 0.8, 0, 0);
  ctx.restore();
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string) {
  const { line } = pixelTools(ctx);
  let prev = 0;
  const width = Math.round(rx);
  for (let i = 1; i <= width; i++) {
    const h = ry * Math.sqrt(1 - ((width - i) / width) ** 2);
    for (const side of [-1, 1]) {
      const px = x + side * (width - i);
      line(color, px + side, y - prev, px, y - h);
      line(color, px + side, y + prev, px, y + h);
    }
    prev = h;
  }
}

// Three-by-five bitmap lettering stays sharp at native canvas resolution.
const sweet = ['111 101 111 111 111', '100 101 100 100 010', '111 111 110 110 010',
  '001 111 100 100 010', '111 101 111 111 010'];

function drawAim(ctx: CanvasRenderingContext2D, targets: Target[], hover: Point | null, t: number, murk: boolean) {
  const { rect, line } = pixelTools(ctx);
  const hit = hover && findTargetAt(hover, targets);
  for (const target of targets) {
    const { headX: x, headY: y, facing, rx, ry } = target;
    const active = hit?.target === target;
    const color = active ? (hit.headSweetSpot ? '#ffc312' : '#a2ffff') : '#ffe875';
    ctx.globalAlpha = active ? 1 : (murk ? 0.24 : 0.62) * (1 + 0.16 * Math.sin(t * 4));
    oval(ctx, x, y, rx, ry, color);
    for (const side of [-1, 1]) line(color, x + facing * 3, y, x + facing * 5, y + side * 2);
  }
  ctx.globalAlpha = 1;
  if (!hover) return;
  const head = hit?.headSweetSpot && hit.target;
  const x = head ? head.headX : hover.x, y = head ? head.headY : hover.y;
  const color = head ? '#ffc312' : hit?.hitFish ? '#a2ffff' : '#fffab3';
  if (head) {
    const left = Math.max(3, Math.min(W - 22, Math.round(x) - 9));
    const top = Math.round(y - head.ry) - 10;
    rect('#101629', left - 2, top - 2, 23, 9);
    rect('#101629', left - 3, top - 1, 25, 7);
    sweet.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === '1') rect('#ffe875', left + i, top + j);
    });
  } else oval(ctx, x, y, 14, 6, color);
  rect(color, x - 4, y, 9);
  rect(color, x, y - 4, 1, 9);
}

type FightAnimation = { kick: number; splash: (Point & { start: number }) | null };

function skyline(ctx: CanvasRenderingContext2D, c: BiomePalette, t: number) {
  const { rect, line, shine } = pixelTools(ctx);
  const ink = c.nearHill;
  switch (c.id) {
    case 'freshwater_creek':
      for (let i = 0; i < 28; i++) {
        const x = i < 16 ? 9 * i : W - (i - 16) * 9;
        const y = 9 + ((i * 17) % 21) + Math.min(x, W - x) * 0.09;
        rect(ink, x - 1, y + 6, 3, shore - y - 6);
        for (let j = 0; j < 3; j++)
          for (let k = 0; k < 5 + j; k++) {
            rect(ink, x - k, y + j * 5 + k, 2 * k + 1, 2);
            rect(k === 0 ? c.accent : c.farHill, x - k, y + j * 5 + k, 1);
          }
      }
      break;
    case 'coral_atoll':
      for (const [x, r] of [[35, 29], [100, 20], [154, 12], [386, 26]]) {
        for (let j = -r; j <= r; j++) {
          const y = shore - 1 - Math.sqrt(r * r - j * j);
          rect(ink, x + j, y, 2, Math.min(9, shore - y));
          rect(c.accent, x + j, y, 2, 3);
        }
        for (const side of [-1, 1]) {
          const stem = x + side * Math.floor(r / 2);
          const y = shore - r - 9;
          rect(c.accent, stem, y, 3, 16);
          line(c.accent, stem, y + 7, stem + side * 6, y + 4, 3);
          rect(c.accent, stem + side * 6, y, 3, 5);
          rect(c.skyBottom, stem, y, 3, 2);
        }
      }
      break;
    case 'misty_bayou':
      for (const x of [14, 56, 91, 143, 345, 395]) {
        const y = 9 + (x % 15);
        rect(ink, x - 3, y, 6, shore - y);
        for (const side of [-1, 1]) {
          line(ink, x, y + 19, x + side * 15, y + 4, 3);
          line(ink, x, shore - 11, x + side * 8, shore - 3, 3);
        }
        for (let j = -19; j <= 19; j += 2) {
          const top = y + Math.floor(j * j / 40);
          rect(ink, x + j, top, 3, 5 + ((j + 19) * 7 % 13));
        }
        line(ink, x + 13, y + 7, x + 13, y + 20);
        rect(c.lanternGlow, x + 12, y + 20, 3, 4);
        for (let i = 0; i < 5; i++)
          if (Math.sin(t * 2 + i + x) > 0) shine(c.accent, x - 23 + i * 10, 41 + Math.sin(t + i) * 7, 1);
      }
      break;
    case 'midnight_trench':
      for (const x of [8, 37, 59, 110, 135, 329, 389, 411]) {
        const y = 18 + (x % 21);
        for (let j = 0; j < shore - y; j++) {
          const r = 4 + Math.floor(j * j / 110);
          rect(ink, x - r, y + j, r * 2, 1);
        }
        rect(c.farHill, x - 6, y, 12, 4);
        rect(c.lanternGlow, x - 4, y, 8, 2);
        for (let i = 0; i < 5; i++)
          rect(c.accent, x + Math.sin(t + i + x) * 4, y - 2 - ((t * 5 + i * 4) % 20), 2, 2);
      }
      break;
    case 'gilded_wharf':
      for (const x of [6, 27, 49, 71, 92, 338, 359, 381, 401]) {
        const y = 32 + (x % 10);
        rect(ink, x, y, 17, shore - y);
        for (let j = 0; j < 7; j++) rect(c.dockWood, x - 2 + j, y - j, 21 - 2 * j);
        for (let j = 0; j < 3; j++) rect(c.lanternGlow, x + 2 + j * 5, y + 3, 2, 4);
      }
      rect(ink, 122, 48, 33, 6);
      rect(c.cloud, 133, 25, 9, 24);
      rect(c.skyTop, 133, 32, 9, 5);
      rect(ink, 131, 23, 13, 3);
      rect(ink, 133, 16, 9, 7);
      rect(c.lanternGlow, 135, 17, 5, 5);
      shine(c.accent, 137, 19, 3);
      for (let i = 0; i < 6; i++) rect(ink, 132 + i, 15 - i, 11 - 2 * i, 2);
      rect(ink, 136, 43, 3, 6);
      break;
    case 'storm_shoals':
      for (const x of [5, 39, 64, 90, 129, 158, 327, 371, 400]) {
        const h = 14 + (x % 28);
        for (let j = 0; j < h; j++) {
          const edge = x - Math.floor(j * 0.65);
          rect(ink, edge, shore - h + j, j + 2);
          rect(c.cloudShadow, edge, shore - h + j, 2);
        }
        const crest = shore - 4 + Math.sin(t * 3 + x) * 2;
        line(c.waveHighlight, x - 15, shore - 1, x - 9, crest, 2);
        rect(c.waveHighlight, x - 10, crest, 7, 2);
        rect(c.accent, x - 6, crest - 3, 2);
      }
  }
}

function rival(ctx: CanvasRenderingContext2D, c: BiomePalette, id: BossPortraitId, t: number) {
  const { rect, line } = pixelTools(ctx);
  const ink = c.waterDeep;
  for (let x = 367; x < W; x += 16) {
    rect(ink, x, 47, 4, 17);
    rect(c.dockWood, x, 47, 4, 2);
    rect(c.waveHighlight, x - 2, 64, 8);
  }
  rect(ink, 360, 52, 60, 5);
  rect(c.dockWood, 360, 51, 60, 2);
  // Wide brim, windblown scarf and a bent rod.
  rect(ink, 376, 27, 10, 12);
  rect(ink, 370, 31, 21, 3);
  rect(c.accent, 376, 30, 10);
  rect(c.lanternGlow, 376, 35, 2);
  rect(ink, 375, 39, 13, 9);
  rect(ink, 376, 48, 4, 3);
  rect(ink, 385, 48, 4, 3);
  line(ink, 378, 42, 367, 38, 3);
  line(c.accent, 376, 38, 393, 36, 2);
  line(c.accent, 393, 36, 399, 39, 2);
  line(ink, 371, 42, 354, 24, 2);
  line(ink, 354, 24, 343, 21, 2);
  const bob = Math.round(2 * Math.sin(t * 2));
  line(c.cloud, 343, 23, 341, 65 + bob);
  rect(c.waveHighlight, 335, 66 + bob, 13);
  rect(ink, 339, 61 + bob, 5, 5);
  rect(c.accent, 340, 61 + bob, 3, 3);
  const { w, h } = EXPANSION_SPRITE_DIMENSIONS[id];
  const x = 334 - w, y = 17 + bob;
  rect(ink, x - 3, y - 3, w + 6, h + 6);
  rect(c.accent, x - 2, y - 2, w + 4, h + 4);
  rect(ink, x - 1, y - 1, w + 2, h + 2);
  drawExpansionSprite(ctx, id, x, y, w, h);
}

function harbor(ctx: CanvasRenderingContext2D, p: ExtendedPondCanvasProps, c: BiomePalette, t: number) {
  const { rect, line, shine } = pixelTools(ctx);
  rect(c.skyTop, 0, 0, W, shore);
  for (let i = 1; i <= 5; i++) {
    ctx.globalAlpha = i / 5;
    rect(c.skyBottom, 0, i * 9, W, 9);
  }
  ctx.globalAlpha = 1;
  for (let j = -15; j <= 15; j++) {
    const r = Math.sqrt(225 - j * j);
    rect(c.lanternGlow, 299 - r, 23 + j, 2 * r);
  }
  for (let i = 0; i < 7; i++) {
    const x = ((i * 83 + t * (2 + (i % 2))) % 525) - 78,
      y = 7 + ((i * 17) % 24);
    rect(c.cloudShadow, x, y, 61, 4);
    rect(c.cloud, x + 6, y - 3, 48, 5);
    rect(c.cloud, x + 14, y - 7, 28, 6);
    rect(c.cloud, x + 21, y - 10, 14, 4);
    rect(c.cloud, x + 56, y, 12, 2);
  }
  for (let i = 0; i < 3; i++) {
    const x = 175 + i * 14 + (t % 80),
      y = 13 + Math.sin(t + i) * 2 + (i % 2) * 5;
    line(c.nearHill, x - 3, y - 2, x, y);
    line(c.nearHill, x, y, x + 3, y - 2);
  }
  for (let layer = 0; layer < 2; layer++)
    for (let x = 0; x < W; x += 3) {
      const edge = Math.abs(x - W * 0.55) / 220;
      const height = Math.round(8 - layer * 7 + edge * 12 + 5 * Math.sin(x * 0.042 + layer * 4) + 2 * Math.cos(x * 0.1 + layer));
      if (height > 0) rect(layer ? c.nearHill : c.farHill, x, shore - height, 3, height);
    }
  skyline(ctx, c, t);
  for (let y = shore; y < H; y++) {
    const depth = (y - shore) / (H - shore) + 0.03 * Math.sin(y * 0.46 + t);
    rect(depth < 0.23 ? c.waterTop : depth < 0.62 ? c.waterMid : c.waterDeep, 0, y, W);
  }
  rect(c.waveHighlight, 0, shore, W, 2);
  for (let i = 0; i < 330; i++) {
    const y = shore + 2 + ((i * 73) % 180),
      x = ((i * 137) % W) + Math.sin(t * 1.4 + i) * 5;
    rect(i % 3 ? c.waterDeep + '36' : c.waveHighlight + '45', x, y, 4 + (i % 23), 1 + (i % 2));
    if (i % 7 === 0) rect(c.waveHighlight + '66', x + 4, y - 1, 5);
  }
  for (let i = 0; i < 55; i++) {
    const x = 299 + Math.sin(i * 72 + t * 0.7) * (12 + i * 0.9);
    rect(c.lanternGlow + '80', x, 56 + i * 2, 3 + (i % 13));
  }
  if (!p.isBoss)
    for (let i = 0; i < 4; i++)
      for (let y = shore; y < H; y++)
        rect(c.lanternGlow + '0b', 285 + i * 19 - (y - shore) * (0.82 - i * 0.08), y, 6 + (y - shore) * 0.14);
  for (let i = 0; i < 35; i++)
    if (Math.sin(t * 2 + i * 7) > 0.47) shine(c.waveHighlight, (i * 93) % W, 60 + ((i * 47) % 152), 1 + (i % 2));
  if (p.isMurk) {
    rect(c.waterDeep + '80', 0, 0, W, H);
    for (let i = 0; i < 12; i++) rect(c.cloud + '2e', ((i * 83 + t * 6) % 600) - 180, i * 19, 200, 8);
  }
  if (p.isBoss && p.rivalBossPortraitId) rival(ctx, c, p.rivalBossPortraitId, t);
}

function pond(
  ctx: CanvasRenderingContext2D,
  p: ExtendedPondCanvasProps,
  t: number,
  hover: Point | null,
  age: number,
  animation: FightAnimation,
  pumped: boolean,
) {
  const { rect, line, shine } = pixelTools(ctx);
  const { subPhase: phase } = p;
  const c = getBiomeTheme(p.locationId);
  harbor(ctx, p, c, t);
  const hits: Target[] = [];
  for (const fish of p.pondFish) {
    // Keep each swimmer in its spawn lane. At mid-lane its speed is |vx|.
    const cycle = t * (Math.abs(fish.vx) || 0.035) * W / 20 + fish.phase;
    const x = fish.x * W + Math.sin(cycle) * 20 * fish.dir;
    const y = Math.max(shore + 7, fish.y * H + Math.cos(cycle * 1.4) * (3 + fish.vy * H));
    const size = Math.round(28 * fish.size);
    const facing: 1 | -1 = Math.cos(cycle) * fish.dir >= 0 ? 1 : -1;
    const speedMag = Math.abs(Math.cos(cycle));
    hits.push({ x, y, size, facing, speciesId: fish.speciesId, headX: x + facing * (size * 0.54),
      headY: y, rx: Math.max(9, size * 0.34), ry: Math.max(6, size * 0.21) });
    // Integrate a cos² speed envelope so turns slow the wag without skipping frames.
    const wag = cycle * 7 + 2.5 * Math.sin(2 * cycle);
    swimmer(ctx, fish.speciesId, Math.sin(wag) > 0 ? 1 : 0, x, y, size, facing, speedMag,
      t + fish.phase, p.isMurk, fish.glint ? rarityColors[fish.rarity] : undefined);
    if (fish.glint) {
      ctx.globalAlpha = p.isMurk ? 0.28 : 0.92;
      shine(rarityColors[fish.rarity], x + size * 0.27, y - size * 0.26, Math.sin(cycle * 4) > 0 ? 3 : 1);
      ctx.globalAlpha = 1;
    }
  }
  function ring(x: number, y: number, r: number, color: string) {
    for (let i = 0; i < r * 6; i++) {
      const a = (i / r) * 1.0472;
      rect(color, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.35, 2);
    }
  }
  // Tarred pier posts, hemp rope and plank ends.
  for (const side of [0, 1]) {
    const X = (x: number) => (side ? W - 1 - x : x);
    for (let i = 0; i < 4; i++) {
      const w = 42 + i * 15;
      rect(c.dockWoodDark, side ? W - w : 0, 209 + i * 7, w, 7);
      rect(c.dockWood, side ? W - w : 0, 210 + i * 7, w, 5);
      rect(c.lanternGlow, side ? W - w : 0, 210 + i * 7, w, 1);
    }
    for (let i = 0; i < 60; i++) {
      const y = 185 + i * 0.35 + Math.sin((i / 60) * Math.PI) * 15;
      rect(c.dockWoodDark, X(i), y, 1, 5);
      rect(c.lanternGlow, X(i), y + 1, 1, 2);
    }
    for (const [offset, y] of [
      [12, 166],
      [55, 196],
    ]) {
      const x = X(offset) - 8;
      rect(c.dockWoodDark, x - 2, y - 2, 20, 59);
      rect(c.dockWood, x, y, 16, 55);
      rect(c.lanternGlow + '64', x + 2, y, 5, 55);
      rect(c.dockWoodDark, x + 12, y, 3, 55);
      rect(c.lanternGlow, x, y, 16, 5);
      rect(c.dockWood, x + 3, y + 1, 10, 2);
      for (let j = 0; j < 3; j++) {
        rect(c.dockWoodDark, x - 2, y + 10 + j * 4, 20, 4);
        rect(c.lanternGlow, x - 1, y + 10 + j * 4, 18, 2);
      }
    }
  }
  const target = p.bobberTarget ?? { x: 0.56, y: 0.58 };
  let bx = target.x * W, by = Math.max(shore + 4, target.y * H);
  let mouth: Point | null = null;
  let lean = 0;
  if (phase === 'reeling' && p.hookedFish) {
    const live = p.reelLiveState ?? {
      fishX: 0.5 + 0.22 * Math.sin(t * 2), fishDir: Math.cos(t * 2) >= 0 ? 1 as const : -1 as const,
      fatigue: 0, progress: 0, playerPull: 0, telegraphing: false,
    };
    const dir = live.fishDir;
    const x = Math.max(48, Math.min(W - 48, bx + (live.fishX - 0.5) * 136));
    const deep = Math.min(H - 58, by + 26);
    const y = deep + (Math.max(shore + 18, by - 14) - deep) * live.progress / 100;
    const size = 46 + Math.round(2 * Math.sin(animation.kick));
    swimmer(ctx, p.hookedFish.id, Math.sin(animation.kick) > 0 ? 1 : 0, x, y, size, dir,
      1 - live.fatigue * 0.45, t, false, rarityColors[p.hookedFish.rarity], true);
    if (live.telegraphing) oval(ctx, x, y, 29 + Math.sin(t * 36) * 2, 17, '#fff4a7');
    const arrow = live.telegraphing ? '#fff' : '#ffce36';
    for (const [ink, width] of [['#071d38', 5], [arrow, 3]] as const) {
      const ax = x + dir * 7 - Math.floor(width / 2), ay = y + 19 - Math.floor(width / 2);
      line(ink, ax - dir * 15, ay, ax, ay, width);
      for (const side of [-1, 1]) line(ink, ax, ay, ax - dir * 5, ay + side * 5, width);
    }
    if (pumped) animation.splash = { x, y, start: age };
    const splash = animation.splash;
    if (splash) {
      const u = (age - splash.start) / 0.35;
      if (u >= 1) animation.splash = null;
      else {
        oval(ctx, splash.x, splash.y, 7 + 32 * u, 3 + 11 * u, '#fff');
        for (let i = 0; i < 16; i++) {
          const dx = (i % 2 ? 1 : -1) * (4 + u * (9 + i * 2));
          rect('#fff', splash.x + dx, splash.y - (65 + (i % 5) * 24) * u * (1 - u), 2, 3);
        }
      }
    }
    mouth = { x: x + dir * size * 0.43, y };
    bx = x + dir * 28;
    by = y - 19;
    lean = dir * 6 + live.playerPull * 10;
  } else by += Math.sin(t * 4) * (phase === 'bite' ? 4 : 1.4);
  const strain = phase === 'reeling' ? p.reelTension : phase === 'bite' ? 0.42 : 0;
  const load = phase === 'casting' ? p.castPower : 0;
  const tx = 146 + lean + strain * 26 - load * 37,
    ty = 68 + strain * 57 - load * 29;
  const points = Array.from({ length: 81 }, (_, i) => {
    const u = i / 80;
    return { x: 24 + (tx - 24) * u, y: 242 + (ty - 242) * u - (46 + strain * 137) * u * (1 - u) };
  });
  for (const [color, offset] of [
    ['#170f20', 3],
    ['#854424', 1],
    ['#f8b957', 0],
  ] as const) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      const width = Math.round((1 - i / 80) * 5) + offset + 1;
      line(color, a.x - width / 2, a.y - width / 2, b.x - width / 2, b.y - width / 2, width);
    }
  }
  for (const i of [9, 12, 26, 42, 59, 72, 79]) {
    const a = points[i];
    line('#46202a', a.x - 3, a.y - 2, a.x + 3, a.y + 2, 2);
    line('#ffde66', a.x - 3, a.y - 3, a.x + 3, a.y + 1);
    rect('#212137', a.x + 2, a.y, 3, 4);
    rect('#f4ebc3', a.x + 3, a.y + 1);
  }
  // Brass fly reel with three recessed ports and a moving crank.
  const spin = phase === 'reeling' ? t * 8 : 0.65;
  for (let r = 13; r >= 0; r--) {
    const color = r > 11 ? '#17172a' : r > 9 ? '#f1a539' : r > 8 ? '#ffe28a' : r > 6 ? '#544556' : '#21304b';
    for (let j = -r; j <= r; j++) {
      const d = Math.floor(Math.sqrt(r * r - j * j));
      rect(color, 53 - d, 209 + j, 2 * d + 1);
    }
  }
  for (let i = 0; i < 3; i++) {
    const a = spin + i * 2.094;
    rect('#8593a5', 52 + Math.cos(a) * 5, 208 + Math.sin(a) * 5, 3, 3);
  }
  const crankX = 53 + Math.cos(spin) * 16,
    crankY = 209 + Math.sin(spin) * 16;
  line('#181929', 51, 207, crankX - 2, crankY - 2, 5);
  line('#ffd06e', 52, 208, crankX - 1, crankY - 1, 3);
  rect('#201929', crankX - 2, crankY - 3, 8, 7);
  rect('#b9592e', crankX - 1, crankY - 2, 6, 5);
  rect('#f5ae5a', crankX - 1, crankY - 2, 6);
  if (phase === 'casting') ring(bx, by, 9 + ((age * 18) % 13), '#e7fff7');
  if (phase === 'waiting' || phase === 'bite' || phase === 'reeling') {
    if (mouth) line('#bdfaff', bx, by, mouth.x, mouth.y);
    const steps = Math.ceil(Math.max(150, Math.abs(bx - tx), Math.abs(by - ty - 5)));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      rect(
        strain > 0.82 ? '#ff9473' : '#faffdf',
        tx + (bx - tx) * u,
        ty + (by - ty - 5) * u + u * (1 - u) * (1 - strain) * (mouth ? 12 : 45),
        2,
      );
    }
    for (let i = 0; i < 2; i++) ring(bx, by + 2, 6 + ((t * 12 + 9 * i) % 18), '#cdfffcbb');
    drawPixelSprite(ctx, 'ui_bobber', bx - 9, by - 13, 18, 18);
    if (phase !== 'waiting')
      for (let i = 0; i < 10; i++) {
        const u = (t * 2 + i * 0.31) % 1;
        rect('#fff', bx + (i % 2 ? -1 : 1) * (6 + u * 15), by - 46 * u * (1 - u), 2, 3);
      }
    if (phase === 'bite') {
      const y = by - 41 + Math.sin(t * 10) * 3;
      rect('#40162d', bx - 5, y, 10, 22);
      rect(Math.sin(t * 15) > 0 ? '#ffec4f' : '#ff5346', bx - 3, y + 2, 6, 12);
      rect('#fff', bx - 2, y + 16, 4, 4);
    }
  }
  if (phase === 'reveal' && p.hookedFish) {
    const jump = Math.min(1, age / 0.78),
      y = Math.max(32, by - 28 - 58 * Math.sin(jump * Math.PI));
    ring(bx, by, 12 + 18 * jump, '#faffff');
    for (let i = 0; i < 8; i++)
      shine('#ffe35b', bx + 34 * Math.cos(i * 0.785 + t), y + 33 * Math.sin(i * 0.785 + t));
    drawPixelSprite(ctx, p.hookedFish.id, bx - 30, y - 30, 60, 60, Math.floor(t * 5) % 2 ? 1 : 0);
  }
  if (phase === 'idle') drawAim(ctx, hits, hover, t, p.isMurk);
  return hits;
}

export function PondCanvas(props: ExtendedPondCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef(props);
  const lastPumpSeqRef = useRef(0);
  const hover = useRef<Point | null>(null),
    hits = useRef<Target[]>([]);
  useEffect(() => {
    latest.current = props;
  }, [props]);
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    let raf = 0,
      phase = latest.current.subPhase,
      start = performance.now(),
      last = -Infinity;
    const animation: FightAnimation = { kick: 0, splash: null };
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function draw(now: number) {
      if (phase !== latest.current.subPhase) {
        phase = latest.current.subPhase;
        start = now;
        lastPumpSeqRef.current = 0;
        animation.kick = 0;
        animation.splash = null;
      }
      if (now - last >= 30) {
        const live = latest.current.reelLiveState;
        const seq = phase === 'reeling' ? live?.pumpSeq ?? 0 : 0;
        const pumped = seq > lastPumpSeqRef.current;
        lastPumpSeqRef.current = seq;
        if (phase === 'reeling' && !motion.matches) {
          const freq = 16 - (live?.fatigue ?? 0) * 9;
          animation.kick += Math.min(0.1, (now - last) / 1000) * freq * Math.PI;
        }
        hits.current = pond(
          ctx,
          latest.current,
          motion.matches ? 0 : now / 1000,
          hover.current,
          motion.matches ? 1 : (now - start) / 1000,
          animation,
          pumped && !motion.matches,
        );
        last = now;
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  function point(e: MouseEvent<HTMLCanvasElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - bounds.left) * W) / bounds.width,
      y = ((e.clientY - bounds.top) * H) / bounds.height;
    return props.subPhase === 'bite' || (y >= shore && props.subPhase === 'idle') ? { x, y } : null;
  }
  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      aria-label="Fishing cove"
      className={props.className}
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        imageRendering: 'pixelated',
        cursor: props.subPhase === 'idle' ? 'crosshair' : props.subPhase === 'bite' ? 'pointer' : 'default',
      }}
      onMouseMove={(e) => {
        hover.current = point(e);
      }}
      onMouseLeave={() => {
        hover.current = null;
      }}
      onClick={(e) => {
        const spot = point(e);
        if (!spot) return;
        if (props.subPhase === 'bite') {
          props.onSelectSpot?.(spot.x / W, spot.y / H, false);
          return;
        }
        const hit = findTargetAt(spot, hits.current);
        props.onSelectSpot?.(spot.x / W, spot.y / H, hit.hitFish, hit.speciesId, hit.headSweetSpot);
      }}
    />
  );
}
export default PondCanvas;
