import { useEffect, useRef } from 'react';
import type { BackgroundCanvasProps } from '../types/components';
import { tidePalette } from '../art/palette';
import { getBiomeTheme } from '../expansion/biomeThemes';
import type { LocationId } from '../expansion/types';

export interface ExtendedBackgroundCanvasProps extends BackgroundCanvasProps {
  locationId?: LocationId;
}

const H = 150;
// Center the 2×2 Bayer thresholds around each band boundary.
const bayer = [-0.06, 0.02, 0.06, -0.02];

function channels(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function colors(tide: number, boss: boolean, locationId?: LocationId) {
  if (!locationId) return tidePalette(tide, boss).flatMap(channels);
  const { vortexA, vortexB, vortexC } = getBiomeTheme(locationId);
  const deep = channels(vortexC);
  const bands = [
    deep.map((v) => v * 0.22),
    deep.map((v) => v * 0.55),
    deep,
    channels(vortexB),
    channels(vortexA),
  ].flat();
  if (!boss) return bands;
  const crimson = ['#10051b', '#310923', '#790d35', '#cb173c', '#ff5749'].flatMap(channels);
  return bands.map((v, i) => v * 0.24 + crimson[i] * 0.76);
}

export function BackgroundCanvas({
  tide, isBoss = false, intensity = 1, className, locationId,
}: ExtendedBackgroundCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const params = useRef({ target: colors(tide, isBoss, locationId), intensity });
  useEffect(() => {
    params.current = { target: colors(tide, isBoss, locationId), intensity };
  }, [tide, isBoss, intensity, locationId]);
  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext('2d', { alpha: false })!;
    let w = 0;
    let image: ImageData;
    let phase: Float32Array, wave: Float32Array, shade: Float32Array, dither: Float32Array;
    const resize = () => {
      const { clientWidth, clientHeight } = el;
      const nextW = Math.max(200, Math.min(460, Math.round(H * clientWidth / Math.max(1, clientHeight))));
      if (nextW === w) return;
      el.width = w = nextW;
      ctx.imageSmoothingEnabled = false;
      image = ctx.createImageData(w, H);
      phase = new Float32Array(w * H);
      wave = new Float32Array(w * H);
      shade = new Float32Array(w * H);
      dither = new Float32Array(w * H);
      for (let row = 0; row < H; row++) {
        for (let col = 0; col < w; col++) {
          const i = row * w + col;
          const x = (col - w * 0.45) / H;
          const y = (row - H * 0.49) / H;
          const r = Math.hypot(x, y);
          const angle = Math.atan2(y, x);
          phase[i] = 3 * angle + 13 * Math.sqrt(r) + 0.6 * Math.sin(6 * angle + 9 * r);
          wave[i] = 7 * x - 4 * y + Math.sin(16 * r + 2 * angle) * 1.4;
          const edge = (col / w - 0.5) ** 2 + (row / H - 0.5) ** 2;
          shade[i] = 1 - edge * edge;
          dither[i] = bayer[(row & 1) * 2 + (col & 1)];
        }
      }
      staticTarget = undefined;
    };
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const rgb = params.current.target.slice();
    let raf = 0,
      prev = performance.now(),
      t = 0,
      staticTarget: number[] | undefined;
    function draw(now: number) {
      if (motion.matches && staticTarget === params.current.target) {
        raf = requestAnimationFrame(draw);
        return;
      }
      staticTarget = motion.matches ? params.current.target : undefined;
      const dt = Math.min(0.06, (now - prev) / 1000);
      prev = now;
      if (!motion.matches) t += dt * params.current.intensity * 0.45;
      const { target } = params.current;
      for (let i = 0; i < rgb.length; i++) rgb[i] += (target[i] - rgb[i]) * (motion.matches ? 1 : dt * 4);
      for (let i = 0; i < phase.length; i++) {
        const swirl = phase[i] + t + 1.25 * Math.sin(wave[i] - t * 0.8);
        const f = Math.sin(swirl) + 0.24 * Math.sin(3 * swirl + wave[i] + t) + dither[i];
        const j = f < -0.54 ? 0 : f < 0.16 ? 3 : f < 0.74 ? 6 : f < 1.12 ? 9 : 12;
        const p = 4 * i;
        image.data[p] = rgb[j] * shade[i];
        image.data[p + 1] = rgb[j + 1] * shade[i];
        image.data[p + 2] = rgb[j + 2] * shade[i];
        image.data[p + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
      raf = requestAnimationFrame(draw);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    raf = requestAnimationFrame(draw);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <canvas
      aria-hidden
      ref={ref}
      className={className}
      width={267}
      height={H}
      style={{
        width: '100%',
        height: '100%',
        // Crop beyond the width limits so even 32:9 keeps square pixels.
        objectFit: 'cover',
        imageRendering: 'pixelated',
        display: 'block',
        pointerEvents: 'none',
      }}
    />
  );
}
export default BackgroundCanvas;
