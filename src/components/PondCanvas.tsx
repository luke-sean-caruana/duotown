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

const H = 264, shore = 68;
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
  const depth = Math.min(1, Math.max(0, (y - shore) / (H - shore)));
  const tailX = x - facing * (size * 0.45);
  ctx.save();
  const wake = speed * (fighting ? 0.96 : murk ? 0.18 : 0.54);
  const foam = fighting ? '#f3ffff' : '#a1ebff';
  for (let i = 0; i < (fighting ? 4 : 2); i++) {
    const u = (time * (fighting ? 2 : 0.85) + i * (fighting ? 0.25 : 0.5)) % 1;
    const dx = tailX - facing * u * speed * (fighting ? 34 : 16);
    const length = speed * (fighting ? 9 : 5);
    for (const side of [-1, 1]) {
      const dy = y + side * (1 + u * (fighting ? 10 : 5));
      ctx.globalAlpha = wake * (1 - u * 0.75);
      line(foam, dx, dy, dx - facing * length, dy + side * length * 0.55);
      ctx.globalAlpha *= 0.45;
      line('#8ceaff', dx - facing * 3, dy + side * 3, dx - facing * (4 + length), dy + side * 3);
    }
    ctx.globalAlpha = wake * (1 - u);
    const pearl = y - u * 19;
    rect('#baffff', dx, pearl, 3);
    rect('#fff', dx + 1, pearl - 2, 2);
    rect(foam, dx + 2, pearl - 1);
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
  layer('#030d1a', 0.22 + depth * 0.22, 2, Math.round(2 + depth * 3));
  // Paint the body over the shifted rim so the center stays dark.
  layer(rim ?? '#8cd8ff', fighting ? 0.95 : (rim ? 0.9 : 0.42 + depth * 0.25) * (murk ? 0.5 : 1), 0, -1);
  layer('#06192e', fighting ? 0.94 : murk ? 0.38 : 0.86 - depth * 0.1, 0, 0);
  ctx.restore();
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, broken = false) {
  const { line } = pixelTools(ctx);
  let prev = 0;
  const width = Math.round(rx);
  for (let i = 1; i <= width; i++) {
    const h = ry * Math.sqrt(1 - ((width - i) / width) ** 2);
    if (broken && (i <= 1 || i >= width - 1)) { prev = h; continue; }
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
    const pulse = active ? 0 : Math.sin(t * 4) * 0.85;
    oval(ctx, x, y, rx + pulse, ry + pulse, color, true);
    rect(active ? '#fff' : color, x, y - ry - pulse, 2);
    for (const side of [-1, 1]) line(color, x + facing * 3, y, x + facing * 5, y + side * 2);
  }
  ctx.globalAlpha = 1;
  if (!hover) return;
  const head = hit?.headSweetSpot && hit.target;
  const x = head ? head.headX : hover.x, y = head ? head.headY : hover.y;
  const color = head ? '#ffc312' : hit?.hitFish ? '#a2ffff' : '#fffab3';
  if (head) {
    const left = Math.max(3, Math.min(ctx.canvas.width - 22, Math.round(x) - 9));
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
  const W = ctx.canvas.width;
  const ink = c.nearHill;
  // Leave a channel below the sun, adding new islands as the view widens.
  function banks(spacing: number) {
    const xs = [];
    for (let i = 0; i * spacing < W; i++) {
      const x = 6 + i * spacing + (i * 17 % 9);
      if (Math.abs(x - W * 0.72) > 37 && Math.abs(x - W * 0.48) > 24) xs.push(x);
    }
    return xs;
  }
  switch (c.id) {
    case 'freshwater_creek':
      for (const layer of [0, 1]) {
        for (const x of banks(layer ? 11 : 7)) {
          const h = Math.round((10 + x * 19 % 23) * (0.4 + Math.abs(x / W - 0.55) * 1.55));
          const y = shore - h - (layer ? 0 : 7);
          const pine = layer ? ink : c.farHill;
          rect(pine, x - 1, y + 4, 2, shore - y - 4);
          for (let j = 0; j < 3; j++) {
            for (let k = 0; k < h / 3; k++) {
              const r = Math.floor(k * (0.5 + j * 0.12));
              const row = y + j * Math.floor(h / 4) + k;
              rect(pine, x - r, row, 2 * r + 1);
              if (k % 3 !== 2) rect(layer ? c.farHill : c.skyBottom + '55', x + r, row);
            }
          }
        }
      }
      break;
    case 'coral_atoll':
      for (const x of banks(57)) {
        const r = 10 + x % 14;
        for (let j = -r; j <= r; j++) {
          const y = shore - 1 - Math.sqrt(r * r - j * j);
          rect(ink, x + j, y, 2, shore - y);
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
      for (const x of banks(44)) {
        const y = 14 + (x % 21);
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
        disc(ctx, x + 13, y + 22, 8, c.lanternGlow + '20');
        disc(ctx, x + 13, y + 22, 5, c.lanternGlow + '45');
        rect(c.lanternGlow, x + 12, y + 20, 3, 4);
        for (let i = 0; i < 5; i++)
          if (Math.sin(t * 2 + i + x) > 0) shine(c.accent, x - 23 + i * 10, 41 + Math.sin(t + i) * 7, 1);
      }
      break;
    case 'midnight_trench':
      for (const x of banks(39)) {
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
      for (const x of banks(23)) {
        if (Math.abs(x - W * 0.31) < 26) continue;
        const y = 44 + (x % 10);
        rect(ink, x, y, 17, shore - y);
        for (let j = 0; j < 7; j++) rect(c.dockWood, x - 2 + j, y - j, 21 - 2 * j);
        for (let j = 0; j < 3; j++) rect(c.lanternGlow, x + 2 + j * 5, y + 3, 2, 4);
      }
      ctx.save();
      ctx.translate(Math.round(W * 0.31), 0);
      for (let i = 0; i < 42; i++) {
        const r = 5 + Math.floor(i / 12);
        rect(c.cloud, -r, 23 + i, 2 * r);
        if (i % 18 < 6) rect('#ba5045', -r, 23 + i, 2 * r);
        rect(ink + '60', -r, 23 + i, r - 1);
      }
      rect(ink, -19, 62, 39, 6);
      rect(ink, -3, 53, 6, 10);
      rect(ink, -9, 21, 18, 3);
      rect(ink, -6, 12, 12, 9);
      for (let i = 0; i < 7; i++) rect(ink, -7 + i, 12 - i, 15 - 2 * i);
      rect(c.lanternGlow, -4, 14, 8, 6);
      disc(ctx, 0, 17, 11, '#ffdf8838');
      shine('#fff6be', 0, 17, 4);
      ctx.restore();
      break;
    case 'storm_shoals':
      for (const x of banks(34)) {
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
  ctx.save();
  ctx.translate(ctx.canvas.width - 60, shore - 54);
  for (let x = 7; x < 60; x += 16) {
    rect(ink, x, 47, 4, 17);
    rect(c.dockWood, x, 47, 4, 2);
    rect(c.waveHighlight, x - 2, 64, 8);
  }
  rect(ink, 0, 52, 60, 5);
  rect(c.dockWood, 0, 51, 60, 2);
  // Wide brim, windblown scarf and a bent rod.
  rect(ink, 16, 27, 10, 12);
  rect(ink, 10, 31, 21, 3);
  rect(c.accent, 16, 30, 10);
  rect(c.lanternGlow, 16, 35, 2);
  rect(ink, 15, 39, 13, 9);
  rect(ink, 16, 48, 4, 3);
  rect(ink, 25, 48, 4, 3);
  line(ink, 18, 42, 7, 38, 3);
  line(c.accent, 16, 38, 33, 36, 2);
  line(c.accent, 33, 36, 39, 39, 2);
  line(ink, 11, 42, -6, 24, 2);
  line(ink, -6, 24, -17, 21, 2);
  const bob = Math.round(2 * Math.sin(t * 2));
  line(c.cloud, -17, 23, -19, 65 + bob);
  rect(c.waveHighlight, -25, 66 + bob, 13);
  rect(ink, -21, 61 + bob, 5, 5);
  rect(c.accent, -20, 61 + bob, 3, 3);
  const { w, h } = EXPANSION_SPRITE_DIMENSIONS[id];
  const x = -26 - w, y = 17 + bob;
  rect(ink, x - 3, y - 3, w + 6, h + 6);
  rect(c.accent, x - 2, y - 2, w + 4, h + 4);
  rect(ink, x - 1, y - 1, w + 2, h + 2);
  drawExpansionSprite(ctx, id, x, y, w, h);
  ctx.restore();
}

// Rebuild the ordered dither only when the palette or backing size changes.
const backgrounds = new WeakMap<HTMLCanvasElement, { id: LocationId; image: HTMLCanvasElement }>();
function backdrop(ctx: CanvasRenderingContext2D, c: BiomePalette) {
  const W = ctx.canvas.width;
  const cached = backgrounds.get(ctx.canvas);
  if (cached?.id === c.id && cached.image.width === W) return cached.image;
  const image = document.createElement('canvas');
  image.width = W;
  image.height = H;
  const brush = image.getContext('2d')!;
  const pixels = brush.createImageData(W, H);
  function gradient(start: number, end: number, colors: string[]) {
    const stops = colors.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
    const bayer = [0, 2, 3, 1];
    for (let y = start; y < end; y++) {
      const pos = (y - start) / (end - start) * (stops.length - 1);
      const band = Math.floor(pos);
      for (let x = 0; x < W; x++) {
        const f = Math.floor((pos - band) * 8 + (bayer[(y % 2) * 2 + x % 2] + 0.5) / 4) / 8;
        const offset = 4 * (y * W + x);
        for (let k = 0; k < 3; k++)
          pixels.data[offset + k] = stops[band][k] * (1 - f) + stops[band + 1][k] * f;
        pixels.data[offset + 3] = 255;
      }
    }
  }
  gradient(0, shore, [c.skyTop, c.id === 'midnight_trench' ? '#253669' : c.id === 'freshwater_creek' ? '#9cdef6' : c.cloudShadow, c.skyBottom]);
  gradient(shore, H, [c.waveHighlight, c.waterTop, c.waterMid, c.waterDeep, c.id === 'midnight_trench' ? '#03051b' : '#091b36']);
  brush.putImageData(pixels, 0, 0);
  backgrounds.set(ctx.canvas, { id: c.id, image });
  return image;
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  const { rect } = pixelTools(ctx);
  for (let j = -radius; j <= radius; j++) {
    const r = Math.floor(Math.sqrt(radius * radius - j * j));
    rect(color, x - r, y + j, r * 2 + 1);
  }
}

function harbor(ctx: CanvasRenderingContext2D, p: ExtendedPondCanvasProps, c: BiomePalette, t: number) {
  const W = ctx.canvas.width;
  const { rect, line, shine } = pixelTools(ctx);
  const sun = Math.round(W * 0.72);
  const night = c.id === 'midnight_trench';
  const storm = c.id === 'storm_shoals';
  const tropical = c.id === 'coral_atoll';
  const sky = backdrop(ctx, c);
  ctx.drawImage(sky, 0, 0);
  if (night) {
    for (let x = 0; x < W; x += 2) {
      const y = 20 + Math.sin(x / 46 + t * 0.4) * 9 + Math.sin(x / 21 - t * 0.2) * 5;
      const height = 7 + Math.cos(x / 13 + t) * 4;
      rect('#4affc91c', x, y - height, 2, height);
      rect('#64ffdb42', x, y, 2, 2);
      rect('#7beeff20', x, y + 2, 2, 4);
    }
    for (let i = 0; i < W / 6; i++) {
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(i + t * 2);
      shine(c.waveHighlight, (i * 0.618034 % 1) * W, (i * i * 7 + i * 13) % 47, i % 9 ? 0 : 1);
    }
    ctx.globalAlpha = 1;
  }
  for (let j = 0; j < 16; j++) rect(c.lanternGlow + '0e', sun - 96 + 5 * j, 38 + j, 192 - j * 10, 30 - j);
  disc(ctx, sun, 28, 27, c.lanternGlow + '20');
  disc(ctx, sun, 28, 19, c.lanternGlow + '45');
  disc(ctx, sun, 28, 13, night ? '#ddffff' : '#fff5be');
  if (c.id === 'misty_bayou') {
    // Reveal the twilight gradient inside the crescent.
    for (let j = -12; j <= 12; j++) {
      const r = Math.floor(Math.sqrt(144 - j * j));
      const x = sun + 5 - r;
      ctx.drawImage(sky, x, 24 + j, r * 2 + 1, 1, x, 24 + j, r * 2 + 1, 1);
    }
  }
  if (!night) {
    const spacing = storm ? 45 : 92;
    for (let i = 0; i < Math.ceil((W + 96) / spacing); i++) {
      const x = (i * spacing + t * (1 + i % 2)) % (W + 96) - 48;
      const y = 12 + i * 19 % 33;
      ctx.globalAlpha = storm ? 0.95 : Math.abs(x - sun) < 49 ? 0.32 : 0.84;
      rect(c.cloudShadow, x - 35, y, 69, 3);
      for (const [dx, r] of [[-19, 8], [-7, tropical ? 18 : 11], [7, 9], [19, 5]]) {
        for (let k = 0; k < r; k++) {
          const w = Math.round(Math.sqrt(r * r - k * k));
          rect(storm ? c.nearHill : c.cloud, x + dx - w, y - k, w * 2);
          rect(storm ? '#e1f0ff' : '#fff9df', x + dx + w - 2, y - k, 2);
        }
      }
      rect(c.cloudShadow, x - 15, y - 2, 22, 3);
      rect(c.cloud, x + 26, y + 4, 17);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < W / 78; i++) {
      const x = ((i * 0.618034 % 1) * W + t * 5 + 49) % W, y = 10 + i * 7 % 22;
      const wing = 1 + Math.sin(t * 3 + i) * 2;
      line(c.nearHill, x - 3, y - wing, x, y);
      line(c.nearHill, x, y, x + 3, y - wing);
    }
  }
  if (c.id === 'freshwater_creek') {
    for (let i = 0; i < W / 74 + 1; i++) {
      const peak = i * 74 + 23, y = 21 + i * 13 % 19;
      for (let j = 0; j < shore - y; j++) {
        const r = Math.round(j * 1.35 + Math.sin(j * 1.6));
        rect('#659ab8', peak - r, y + j, 2 * r + 1);
        rect('#95bdc9', peak + j * 0.3, y + j, r - j * 0.3);
        if (j < 12) {
          // Broken snow line and a long sunlit ridge.
          rect('#edfaf6', peak + r - Math.ceil((12 - j) * 0.55), y + j, Math.ceil((12 - j) * 0.55));
          if (j < 6) rect('#edfaf6', peak - r, y + j, 2 * r + 1);
          else if (j < 9) rect('#cce7ef', peak - r, y + j, 9 - j);
        }
      }
    }
    for (let j = 0; j < 12; j++) rect('#fff0d80b', 0, 36 + j * 2, W, 32 - j * 2);
  }
  for (let layer = 0; layer < 2; layer++)
    for (let x = 0; x < W; x += 2) {
      const edge = Math.abs(x / W - 0.55);
      const height = 8 - layer * 7 + edge * 22 + 5 * Math.sin(x * 0.042 + layer * 4) + 2 * Math.cos(x * 0.1 + layer);
      if (height > 0) rect(layer ? c.nearHill : c.farHill, x, shore - height, 2, height);
    }
  skyline(ctx, c, t);
  if (c.id === 'gilded_wharf') {
    const origin = Math.round(W * 0.31);
    const slope = 0.09 + 0.18 * Math.sin(t * 0.44);
    for (let dx = 0; dx < W - origin; dx += 2) {
      ctx.globalAlpha = 0.3 * (1 - dx / W);
      rect('#fff9b3', origin + dx, 16 + dx * (slope - 0.055), 2, 3 + dx * 0.11);
    }
    ctx.globalAlpha = 1;
  }
  // Sample the completed skyline in reverse, with independent wave offsets.
  for (let j = 0; j < 34; j++) {
    ctx.globalAlpha = 0.42 * (1 - j / 34);
    const shift = Math.round(Math.sin(t * 2 + j * 1.7) * (1 + j / 5));
    ctx.drawImage(ctx.canvas, 0, shore - 1 - Math.floor(j * 1.6), W, 1, shift, shore + j, W, 1);
  }
  ctx.globalAlpha = 1;
  rect(c.waveHighlight, 0, shore, W);
  for (let i = 0; i < 48; i++) {
    const x = sun + Math.sin(i * 72 + t * 0.7) * (7 + i * 0.55);
    ctx.globalAlpha = 0.8 * (1 - i / 48);
    rect(i % 3 ? c.lanternGlow : '#fffbd7', x - 6, shore + 2 + i * 2, 4 + i % 14);
  }
  ctx.globalAlpha = 1;
  for (let j = 0; j < 4; j++) {
    for (let x = 0; x < W; x += 3) {
      const a = Math.sin(x / 17 + j * 4 + t);
      const y = shore + 8 + j * 11 + a * 3 + Math.sin(x / 8 - t) * 2;
      if (a > -0.6) rect(c.waveHighlight + '38', x, y, 3);
    }
  }
  for (let i = 0; i < W / 5; i++) {
    const y = shore + 4 + i * 73 % 184;
    const x = ((i * 0.618034 % 1) * W + Math.sin(t + i) * 5) % W;
    rect(c.waveHighlight + '34', x, y, 6 + i % 19);
    rect(c.waterDeep + '25', x + 6, y + 1, 12);
    if (i % 5 === 0 && Math.sin(t * 2 + i) > 0) shine(c.waveHighlight, x + 5, y, 1);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const x = side < 0 ? i * 8 : W - i * 8;
      const y = i < 4 ? 161 + i * 16 : H - 2;
      const stone = i % 3 + 6;
      disc(ctx, x, y, stone, c.waterDeep);
      rect(c.waterMid + '70', x - 3, y - stone, 6);
      for (let k = 0; k < 7 + i % 6; k++) {
        const stem = x + Math.sin(t + k / 4 + i) * k * 0.5;
        rect(c.vortexB + '44', stem, y - k * 3, 2, 4);
        if (k % 3 === 1) rect((tropical ? c.accent : c.waveHighlight) + '55', stem - k % 2 * 4, y - k * 3, 6, 2);
      }
    }
  }
  if (p.isMurk) {
    rect(c.waterDeep + '80', 0, 0, W, H);
    for (let i = 0; i < 12; i++) rect(c.cloud + '2e', ((i * 83 + t * 6) % (W + 180)) - 180, i * 22, 200, 8);
  }
  if (p.isBoss && p.rivalBossPortraitId) rival(ctx, c, p.rivalBossPortraitId, t);
}

function pond(
  ctx: CanvasRenderingContext2D,
  p: ExtendedPondCanvasProps,
  W: number,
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
  // Mirror the timberwork around the two edges, keeping props in local pixels.
  for (const right of [false, true]) {
    ctx.save();
    if (right) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    for (let i = 0; i < 5; i++) {
      const w = 36 + 9 * i, y = H - 40 + i * 8;
      rect('#261b2c', 0, y, w, 8);
      rect(c.dockWoodDark, 0, y, w - 1, 7);
      rect(c.dockWood, 0, y, w - 3, 5);
      rect(c.lanternGlow + '99', 0, y, w - 3);
      for (let k = 0; k < 4; k++) rect(c.dockWoodDark + '95', (k * 17 + i * 9) % (w - 12), y + 2 + k % 3, 8);
      for (const x of [5, w - 8]) {
        rect('#462739', x, y + 2, 2, 2);
        rect('#e8c89a', x, y + 2);
      }
    }
    for (let i = 0; i < 54; i++) {
      const y = 192 + i * 0.55 + Math.sin(i / 54 * Math.PI) * 17;
      rect(c.dockWoodDark, i, y, 1, 5);
      rect(i % 4 ? '#e6ad65' : '#a87243', i, y + 1, 1, 2);
    }
    for (const [x, y] of [[6, 177], [45, 213]]) {
      rect('#261b2c', x - 2, y - 2, 19, 232 - y);
      rect(c.dockWoodDark, x, y, 15, 229 - y);
      rect(c.dockWood, x + 1, y, 9, 227 - y);
      rect(c.lanternGlow + '72', x + 2, y, 3, 222 - y);
      rect('#e9b578', x, y, 15, 4);
      rect(c.dockWood, x + 3, y + 1, 9, 2);
      for (let j = 0; j < 3; j++) {
        rect('#593233', x - 2, y + 6 + j * 3, 19, 3);
        rect('#e5ae68', x - 1, y + 6 + j * 3, 17, 2);
      }
    }
    if (right) {
      rect('#30202b', 12, 213, 27, 22);
      for (let i = 0; i < 5; i++) {
        rect(i % 2 ? '#995237' : '#ba7041', 13 + i * 5, 214, 5, 19);
        rect('#d99354', 13 + i * 5, 214, 1, 19);
      }
      for (const y of [216, 229]) {
        rect('#343347', 11, y, 29, 3);
        rect('#a3b2b6', 12, y, 26);
      }
      oval(ctx, 25, 214, 13, 3, '#ffc775');
      for (let i = 0; i < 4; i++) {
        oval(ctx, 37, 247 - i * 2, 13 - i, 4, '#583038');
        oval(ctx, 37, 246 - i * 2, 13 - i, 4, '#f4c37a');
      }
    } else {
      for (let i = 0; i < 16; i++) {
        const x = 24 + Math.sin(i * 4 + t) * 6 + i;
        rect(c.lanternGlow + '72', x, 175 + i * 3, 9 - i % 6);
      }
      for (const r of [28, 20, 14]) disc(ctx, 14, 165, r, c.lanternGlow + '21');
      rect('#332333', 7, 154, 14, 22);
      rect(c.lanternGlow, 9, 157, 10, 15);
      rect('#fffad1', 11, 159, 5, 11);
      rect('#9a5234', 13, 156, 1, 17);
      for (let j = 0; j < 6; j++) rect('#382536', 5 + j, 155 - j, 18 - j * 2);
      rect('#f1a450', 7, 155, 14);
      rect('#382536', 12, 147, 4, 4);
    }
    ctx.restore();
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
        ctx.globalAlpha = (1 - u) * 0.85;
        oval(ctx, splash.x, splash.y, 7 + 32 * u, 3 + 11 * u, '#fff');
        for (let i = 0; i < 16; i++) {
          const dx = (i % 2 ? 1 : -1) * (4 + u * (9 + i * 2));
          const sy = splash.y - (65 + (i % 5) * 24) * u * (1 - u);
          rect('#7ae6ff', splash.x + dx, sy, 2, 3);
          rect('#c9f7ff', splash.x + dx, sy, 2, 2);
          rect('#ffffff', splash.x + dx, sy);
        }
        ctx.globalAlpha = 1;
      }
    }
    mouth = { x: x + dir * size * 0.43, y };
    bx = x + dir * 28;
    by = y - 19;
    lean = dir * 6 + live.playerPull * 10;
  } else by += Math.sin(t * 4) * (phase === 'bite' ? 4 : 1.4);
  const strain = phase === 'reeling' ? p.reelTension : phase === 'bite' ? 0.42 : 0;
  const load = phase === 'casting' ? p.castPower : 0;
  const tx = Math.round(78 + W * 0.16) + lean + strain * 26 - load * 37,
    ty = shore + 14 + strain * 57 - load * 29;
  const points = Array.from({ length: 81 }, (_, i) => {
    const u = i / 80;
    return { x: 24 + (tx - 24) * u, y: 272 + (ty - 272) * u - (46 + strain * 137) * u * (1 - u) };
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
  for (let i = 3; i < 14; i++) {
    const { x, y } = points[i];
    line(i % 3 ? '#dfa46b' : '#985339', x - 3, y - 2, x + 2, y + 1, 2);
  }
  ctx.save();
  ctx.translate(Math.round(points[12].x) + 8, Math.round(points[12].y) + 5);
  // Brass fly reel with three recessed ports and a moving crank.
  const spin = phase === 'reeling' ? t * 8 : 0.65;
  for (const r of [13, 11, 9, 8, 6]) {
    const color = r > 11 ? '#17172a' : r > 9 ? '#f1a539' : r > 8 ? '#ffe28a' : r > 6 ? '#544556' : '#21304b';
    disc(ctx, 0, 0, r, color);
  }
  for (let i = 0; i < 3; i++) {
    const a = spin + i * 2.094;
    rect('#8593a5', -1 + Math.cos(a) * 5, -1 + Math.sin(a) * 5, 3, 3);
  }
  const crankX = Math.cos(spin) * 16,
    crankY = Math.sin(spin) * 16;
  line('#181929', -2, -2, crankX - 2, crankY - 2, 5);
  line('#ffd06e', -1, -1, crankX - 1, crankY - 1, 3);
  rect('#201929', crankX - 2, crankY - 3, 8, 7);
  rect('#b9592e', crankX - 1, crankY - 2, 6, 5);
  rect('#f5ae5a', crankX - 1, crankY - 2, 6);
  shine('#fff6be', -7, -8, 2);
  ctx.restore();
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
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.translate(Math.round(bx), Math.round(by + 5));
    ctx.scale(1, -1);
    drawPixelSprite(ctx, 'ui_bobber', -9, -10, 18, 11);
    ctx.restore();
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
  const dimsRef = useRef({ w: 0, h: H });
  const lastPumpSeqRef = useRef(0);
  const hover = useRef<Point | null>(null),
    hits = useRef<Target[]>([]);
  useEffect(() => {
    latest.current = props;
  }, [props]);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    let raf = 0,
      phase = latest.current.subPhase,
      start = performance.now(),
      last = -Infinity;
    const animation: FightAnimation = { kick: 0, splash: null };
    function draw(now: number, force = false) {
      if (phase !== latest.current.subPhase) {
        phase = latest.current.subPhase;
        start = now;
        lastPumpSeqRef.current = 0;
        animation.kick = 0;
        animation.splash = null;
      }
      if (force || now - last >= 30) {
        const live = latest.current.reelLiveState;
        const seq = phase === 'reeling' ? live?.pumpSeq ?? 0 : 0;
        const pumped = seq > lastPumpSeqRef.current;
        lastPumpSeqRef.current = seq;
        if (phase === 'reeling') {
          const freq = 16 - (live?.fatigue ?? 0) * 9;
          animation.kick += Math.min(0.1, (now - last) / 1000) * freq * Math.PI;
        }
        hits.current = pond(
          ctx,
          latest.current,
          dimsRef.current.w,
          now / 1000,
          hover.current,
          (now - start) / 1000,
          animation,
          pumped,
        );
        last = now;
      }
    }
    function resize() {
      const nextW = Math.max(360, Math.min(760, Math.round(H * canvas.clientWidth / Math.max(1, canvas.clientHeight))));
      if (nextW === dimsRef.current.w) return;
      dimsRef.current = { w: nextW, h: H };
      canvas.width = nextW;
      canvas.height = H;
      ctx.imageSmoothingEnabled = false;
      hover.current = null;
      animation.splash = null;
      draw(performance.now(), true);
    }
    function frame(now: number) {
      draw(now);
      raf = requestAnimationFrame(frame);
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    raf = requestAnimationFrame(frame);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);
  function point(e: MouseEvent<HTMLCanvasElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    const { w, h } = dimsRef.current;
    // Match object-fit: contain when the backing width reaches either limit.
    const scale = Math.min(bounds.width / w, bounds.height / h);
    if (!scale || !w) return null;
    const x = (e.clientX - bounds.left - (bounds.width - w * scale) / 2) / scale;
    const y = (e.clientY - bounds.top - (bounds.height - h * scale) / 2) / scale;
    if (x < 0 || x > w || y < 0 || y > h) return null;
    return props.subPhase === 'bite' || (y >= shore && props.subPhase === 'idle') ? { x, y } : null;
  }
  return (
    <canvas
      ref={ref}
      aria-label="Fishing cove"
      className={props.className}
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        imageRendering: 'pixelated',
        cursor:
          props.subPhase === 'idle'
            ? 'crosshair'
            : props.subPhase === 'bite' || props.subPhase === 'reeling'
              ? 'pointer'
              : 'default',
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
        const { w, h } = dimsRef.current;
        if (props.subPhase === 'bite') {
          props.onSelectSpot?.(spot.x / w, spot.y / h, false);
          return;
        }
        const hit = findTargetAt(spot, hits.current);
        props.onSelectSpot?.(spot.x / w, spot.y / h, hit.hitFish, hit.speciesId, hit.headSweetSpot);
      }}
    />
  );
}
export default PondCanvas;
