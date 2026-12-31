import { useEffect, useRef } from 'react';
import { drawBursts, drawWeather, spawnBurstParticles } from '../art/weatherEffects';
import type { LocationId } from '../expansion/types';
import type { VfxBurstEvent } from '../systems/types';

export interface VfxOverlayProps {
  locationId: LocationId;
  isBoss: boolean;
  bursts: VfxBurstEvent[];
  className?: string;
}

export function VfxOverlay({ locationId, isBoss, bursts, className }: VfxOverlayProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const seen = useRef(new Set<number>());
  const particles = useRef<ReturnType<typeof spawnBurstParticles>>([]);
  const wake = useRef<(() => void) | null>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame: number | null = null;
    let previous = 0;
    let elapsed = 0;

    function requestDraw() {
      if (frame === null) frame = requestAnimationFrame(draw);
    }

    function draw(now: number) {
      frame = null;
      if (!ctx) return;
      const dt = previous ? Math.min((now - previous) / 1000, 0.05) : 0;
      previous = now;
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      if (!motion.matches) {
        elapsed += dt;
        drawWeather(ctx, locationId, isBoss, elapsed);
      }
      drawBursts(ctx, particles.current, dt, motion.matches);
      if (!motion.matches || particles.current.length) requestDraw();
      else previous = 0;
    }

    const resize = () => {
      const { clientWidth, clientHeight } = el;
      if (clientWidth && clientHeight) {
        const height = Math.max(1, Math.round(420 * clientHeight / clientWidth));
        if (height !== el.height) {
          for (const p of particles.current) p.y *= height / el.height;
          el.height = height;
        }
      }
      ctx.imageSmoothingEnabled = false;
      requestDraw();
    };
    wake.current = requestDraw;
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    motion.addEventListener('change', requestDraw);
    resize();
    return () => {
      wake.current = null;
      observer.disconnect();
      motion.removeEventListener('change', requestDraw);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [locationId, isBoss]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    for (const event of bursts) {
      if (seen.current.has(event.id)) continue;
      seen.current.add(event.id);
      particles.current.push(...spawnBurstParticles(event, el.width, el.height));
      wake.current?.();
    }
  }, [bursts]);

  return (
    <canvas ref={canvas} className={className} aria-hidden="true" width={420} height={236}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%',
        pointerEvents: 'none', imageRendering: 'pixelated' }} />
  );
}

export default VfxOverlay;
