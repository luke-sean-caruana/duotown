import { useEffect, useRef } from 'react';
import type { BackgroundCanvasProps } from '../types/components';
import { tidePalette } from '../art/palette';
import { getBiomeTheme } from '../expansion/biomeThemes';
import type { LocationId } from '../expansion/types';

export interface ExtendedBackgroundCanvasProps extends BackgroundCanvasProps {
  locationId?: LocationId;
}

const W = 240,
  H = 135;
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
    const ctx = ref.current!.getContext('2d', { alpha: false })!;
    ctx.imageSmoothingEnabled = false;
    const image = ctx.createImageData(W, H);
    const phase = new Float32Array(W * H),
      wave = new Float32Array(W * H);
    for (let i = 0; i < phase.length; i++) {
      const x = ((i % W) - W * 0.45) / H,
        y = (Math.floor(i / W) - H * 0.49) / H;
      const r = Math.hypot(x, y),
        angle = Math.atan2(y, x);
      phase[i] = 3 * angle + 13 * Math.sqrt(r) + 0.6 * Math.sin(6 * angle + 9 * r);
      wave[i] = 7 * x - 4 * y + Math.sin(16 * r + 2 * angle) * 1.4;
    }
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
        const f = Math.sin(swirl) + 0.24 * Math.sin(3 * swirl + wave[i] + t);
        const j = f < -0.54 ? 0 : f < 0.16 ? 3 : f < 0.74 ? 6 : f < 1.12 ? 9 : 12;
        const p = 4 * i;
        image.data[p] = rgb[j];
        image.data[p + 1] = rgb[j + 1];
        image.data[p + 2] = rgb[j + 2];
        image.data[p + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <canvas
      aria-hidden
      ref={ref}
      className={className}
      width={W}
      height={H}
      style={{
        width: '100%',
        height: '100%',
        imageRendering: 'pixelated',
        display: 'block',
        pointerEvents: 'none',
      }}
    />
  );
}
export default BackgroundCanvas;
