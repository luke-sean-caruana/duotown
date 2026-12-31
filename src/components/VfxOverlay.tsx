import { useEffect, useRef } from 'react';
import { drawBursts, drawWeather, spawnBurstParticles } from '../art/weatherEffects';
import type { LocationId } from '../expansion/types';
import type { VfxBurstEvent } from '../systems/types';

const H = 264;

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
      const dt = previous ? Math.min((now - previous) / 1000, 0.05) : 0.016;
      previous = now;
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      elapsed += dt;
      drawWeather(ctx, locationId, isBoss, elapsed, motion.matches);
      drawBursts(ctx, particles.current, dt, motion.matches);
      requestDraw();
    }

    const resize = () => {
      const { clientWidth, clientHeight } = el;
      const nextW = Math.max(360, Math.min(760, Math.round(H * clientWidth / Math.max(1, clientHeight))));
      const { width: oldW, height: oldH } = el;
      if (nextW !== oldW || H !== oldH) {
        for (const p of particles.current) {
          p.x *= nextW / oldW;
          p.y *= H / oldH;
        }
        el.width = nextW;
        el.height = H;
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
      particles.current = [];
      previous = 0;
      observer.disconnect();
      motion.removeEventListener('change', requestDraw);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [locationId, isBoss]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    if (bursts.length === 0) {
      particles.current = [];
      seen.current.clear();
      return;
    }
    for (const event of bursts) {
      if (seen.current.has(event.id)) continue;
      seen.current.add(event.id);
      const spawned = spawnBurstParticles(event, el.width, el.height);
      for (const p of spawned) {
        if (p.label) {
          for (let tries = 0; tries < 6; tries++) {
            const collides = particles.current.some(
              (other) =>
                Boolean(other.label) &&
                Math.abs(other.x - p.x) < 180 &&
                Math.abs(other.y - p.y) < 14,
            );
            if (!collides) break;
            p.y = Math.max(22, p.y - 16);
          }
        }
      }
      particles.current.push(...spawned);
      wake.current?.();
    }
  }, [bursts]);

  return (
    <canvas ref={canvas} className={className} aria-hidden="true" width={420} height={H}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%',
        pointerEvents: 'none', imageRendering: 'pixelated' }} />
  );
}

export default VfxOverlay;
