import { useEffect, useRef } from 'react';
import type { AquariumCanvasProps } from '../types/components';
import { FISH_BY_ID } from '../data/fish';
import { pixelTools, rarityColors } from '../art/palette';
import { drawPixelSprite } from '../art/spriteRenderer';

function tank(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  { fishIds, compact }: AquariumCanvasProps,
) {
  const { rect, line, shine } = pixelTools(ctx);
  const top = 12,
    floor = h - 17;
  rect('#391e2a', 0, 0, w, h);
  for (let x = 0; x < w; x += 19) {
    rect('#85402c', x + 1, 0, 18, h);
    rect('#b56235', x + 2, 0, 2, h);
    rect('#693021', x + 11, 0, 1, h);
    rect('#ac572d', x + 14, 0, 2, h);
  }
  rect('#251932', 5, 6, w - 10, h - 11);
  rect('#548ea0', 7, 8, w - 14, h - 16);
  rect('#122e4c', 9, 10, w - 18, h - 20);
  for (let y = top; y < floor; y++) {
    const depth = (y - top) / (floor - top);
    rect(
      ['#2fabb0', '#21949e', '#187e91', '#19687e', '#175272', '#174665'][Math.floor(depth * 6)],
      10,
      y,
      w - 20,
    );
  }
  for (let i = 0; i < 14; i++) {
    const x = 11 + (i * (w - 25)) / 14;
    rect('#8bf6da', x, top + Math.sin(t * 2 + i), w / 16, 2);
    rect('#9cf7db55', x + 3, top + 4, w / 32);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(10, top, w - 20, h - top - 10);
  ctx.clip();
  for (let x = 8; x < w + 45; x += 62)
    for (let y = 0; y < floor - top; y++) rect('#a7ffed11', x - y * 0.47, y + top, 14 + y * 0.15);
  for (let x = 8; x < w - 8; x++) {
    const y = floor + Math.sin(x * 0.09) * 1.5;
    rect('#a55f43', x, y, 1, 12);
    rect('#e29e55', x, y, 1, 5);
    rect('#ffdb82', x, y, 1, 2);
    if (x % 3 === 0) rect(['#ffe5a8', '#944e36', '#c37b42'][(x % 7) % 3], x, y + ((x * 17) % 6), 2);
  }
  for (let i = 0; i < 16; i++) {
    const x = (i * 67) % w,
      y = floor + 2 + Math.cos(i * 3);
    rect('#814847', x - 2, y, 6, 2);
    rect('#be7d5b', x - 1, y - 1, 4, 2);
    rect('#f9cb84', x, y - 1, 2);
  }
  function kelp(x: number, length: number, phase: number) {
    for (let j = 0; j < length; j++) {
      const u = x + Math.sin(t * 1.4 + phase + j * 0.18) * (1 + j * 0.07);
      const y = floor - j;
      rect('#0f5448', u - 1, y, 3, 2);
      rect('#5bc446', u, y);
      if (j % 6 === 0) {
        const side = j % 12 ? 1 : -1;
        line('#168755', u, y, u + side * 4, y - 5, 3);
        line('#94df57', u, y, u + side * 4, y - 5);
      }
    }
  }
  for (const f of [0.05, 0.09, 0.19, 0.69, 0.88, 0.94, 0.97])
    kelp(w * f, (floor - top) * (0.25 + Math.abs(Math.sin(f * 49)) * 0.4), f * 10);
  const cx = Math.floor(w * 0.76),
    cy = floor - 1;
  function tower(x: number, y: number, width: number, height: number) {
    rect('#2c314b', x - 1, y - 1, width + 2, height + 2);
    rect('#687493', x, y, width, height);
    rect('#9aa6af', x, y, 2, height);
    rect('#494869', x + width - 3, y, 3, height);
    for (let j = 3; j < height; j += 4) {
      rect('#4d526f', x, y + j, width);
      rect('#4d526f', x + 2 + (j % 8), y + j - 3, 1, 3);
    }
    for (let j = 0; j < width; j += 4) {
      rect('#353950', x + j - 1, y - 4, 4, 4);
      rect('#9595a4', x + j, y - 3, 2, 3);
      rect('#d6c8ab', x + j, y - 3, 2);
    }
    rect('#bdc2bc', x, y, width);
    rect('#182e46', x + Math.floor(width / 2) - 1, y + 3, 2, 4);
  }
  tower(cx - 6, cy - 23, 12, 24);
  tower(cx - 12, cy - 12, 24, 13);
  tower(cx - 16, cy - 17, 8, 19);
  tower(cx + 8, cy - 19, 8, 21);
  rect('#21283d', cx - 4, cy - 6, 8, 8);
  rect('#21283d', cx - 2, cy - 8, 4, 3);
  kelp(cx + 13, 13, 1);
  for (let i = 0; i < 18; i++) {
    const x = 15 + ((i * 59) % (w - 29)) + Math.sin(t * 1.5 + i) * 2;
    const y = floor - ((t * (4 + (i % 4)) + i * 21) % (floor - top));
    rect('#c1fffe99', x, y, 2);
    rect('#c1fffe88', x - 1, y + 1, 1, 2);
    rect('#8ed9eb88', x + 2, y + 1, 1, 2);
    rect('#8ed9eb88', x, y + 3, 2);
    rect('#ffffff', x, y);
  }
  const size = Math.min(compact ? 24 : 36, Math.floor((floor - top) * 0.72));
  const span = w - size - 24;
  fishIds.forEach((id, i) => {
    if (!id) return;
    const start = (i + 0.5) / fishIds.length;
    const distance = (span * (i % 2 ? 2 - start : start) + t * (7 + ((i * 7) % 11))) % (2 * span);
    const x = 12 + span - Math.abs(span - distance);
    const y =
      top +
      3 +
      (0.5 + 0.37 * Math.sin(i * 2.4 + t * 0.32 + 1.2) + 0.09 * Math.sin(i + t * 2)) *
        (floor - top - size - 5);
    const rarity = FISH_BY_ID[id].rarity;
    if (rarity === 'legendary' || rarity === 'mythic') {
      for (let j = 0; j < 4; j++) {
        const a = t * 0.8 + j * 1.57;
        shine(
          rarityColors[rarity],
          x + size * (0.5 + 0.52 * Math.cos(a)),
          y + size * (0.5 + 0.39 * Math.sin(a)),
          1 + (j % 2),
        );
      }
    }
    drawPixelSprite(ctx, id, x, y, size, size, Math.floor(t * 2.6 + i) % 2 ? 1 : 0, distance < span);
  });
  for (const x of [w * 0.23, w * 0.27, w * 0.68, w * 0.9]) {
    for (let y = top; y < h - 10; y++) rect('#e3ffff20', x - (y - top) * 0.56, y, x === w * 0.23 ? 9 : 3);
  }
  ctx.restore();
  rect('#dcffff', 8, 8, w - 16);
  rect('#a8f3ed', 8, 9, 1, h - 19);
  rect('#9dd9d9', w - 9, 9, 1, h - 19);
  for (const y of [1, h - 8]) {
    rect('#482031', 2, y, w - 4, 7);
    rect('#af542e', 3, y + 1, w - 6, 4);
    rect('#f6a153', 3, y + 1, w - 6);
    rect('#773626', 4, y + 4, w - 8);
    for (let x = 6; x < w - 4; x += 32) {
      rect('#542834', x, y + 2, 2, 2);
      rect('#ffc467', x, y + 2);
    }
  }
}

export function AquariumCanvas(props: AquariumCanvasProps) {
  const { width = 620, height = 208, className } = props;
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef(props);
  const w = Math.max(100, Math.round(width / 2)),
    h = Math.max(65, Math.round(height / 2));
  useEffect(() => {
    latest.current = props;
  }, [props]);
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const start = performance.now();
    let raf = 0,
      last = -Infinity,
      previous: AquariumCanvasProps | undefined;
    function draw(now: number) {
      if (previous !== latest.current || (!motion.matches && now - last > 32)) {
        tank(ctx, w, h, motion.matches ? 0 : (now - start) / 1000, latest.current);
        previous = latest.current;
        last = now;
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [w, h]);
  return (
    <canvas
      ref={ref}
      width={w}
      height={h}
      className={className}
      aria-label="Aquarium"
      style={{ width, maxWidth: '100%', height: 'auto', display: 'block', imageRendering: 'pixelated' }}
    />
  );
}
export default AquariumCanvas;
