import type { ArtSpriteId, Edition } from '../types/game';
import { fishSprites } from './fishSprites';
import { itemSprites } from './itemSprites';
import { palette, type Matrix } from './palette';

const sprites: Record<ArtSpriteId, Matrix | [Matrix, Matrix]> = { ...fishSprites, ...itemSprites };
const cache = new Map<string, HTMLCanvasElement>();
const urls = new Map<HTMLCanvasElement, string>();
export function hasSprite(id: string): id is ArtSpriteId {
  return Object.hasOwn(sprites, id);
}

export function getSpriteCanvas(id: ArtSpriteId, frame: 0 | 1 = 0) {
  const sprite = sprites[id];
  const fish = sprite.length === 2;
  const key = fish ? id + frame : id;
  let canvas = cache.get(key);
  if (!canvas) {
    const pixels = (fish ? sprite[frame] : sprite) as Matrix;
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = pixels.length;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    pixels.forEach((row, y) =>
      [...row].forEach((code, x) => {
        if (code === '.') return;
        ctx.fillStyle = palette[code];
        ctx.fillRect(x, y, 1, 1);
      }),
    );
    cache.set(key, canvas);
  }
  return canvas;
}
export function getSpriteDataUrl(id: ArtSpriteId, frame: 0 | 1 = 0) {
  const canvas = getSpriteCanvas(id, frame);
  let url = urls.get(canvas);
  if (!url) {
    url = canvas.toDataURL();
    urls.set(canvas, url);
  }
  return url;
}

const rainbow = ['#f9497e', '#ff9d32', '#fff568', '#6df38f', '#33daff', '#846cff', '#fa74ff'];
const variants = new Map<string, HTMLCanvasElement>();
function shimmer(id: ArtSpriteId, frame: 0 | 1, edition: Edition) {
  const base = getSpriteCanvas(id, frame);
  if (edition === 'standard') return base;
  const step = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 5
    : Math.floor(performance.now() / 105) % 16;
  const key = id + edition + frame + '-' + step;
  const cached = variants.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  const n = (canvas.width = canvas.height = base.width);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const band = (x + y + 32 - step * 2) % 32;
      if (edition === 'foil') ctx.fillStyle = band < 2 ? '#efffffba' : band < 5 ? '#84caff80' : '#6299ff24';
      else if (edition === 'holo')
        ctx.fillStyle = (y + step) % 5 === 0 ? '#ffb4ff9c' : band < 14 ? '#ff38c54d' : '#3afaff55';
      else ctx.fillStyle = rainbow[Math.floor((band * 7) / 32)] + '80';
      ctx.fillRect(x, y, 1, 1);
    }
  if (variants.size >= 256) variants.delete(variants.keys().next().value!);
  variants.set(key, canvas);
  return canvas;
}
export function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  id: ArtSpriteId,
  x: number,
  y: number,
  width: number,
  height: number,
  frame: 0 | 1 = 0,
  flipX = false,
  edition: Edition = 'standard',
) {
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.translate(Math.round(x) + (flipX ? Math.round(width) : 0), Math.round(y));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(shimmer(id, frame, edition), 0, 0, Math.round(width), Math.round(height));
  ctx.restore();
}
