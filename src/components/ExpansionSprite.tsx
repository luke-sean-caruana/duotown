import { useLayoutEffect, useRef } from 'react';
import { drawExpansionSprite, EXPANSION_SPRITE_DIMENSIONS } from '../expansion/expansionSprites';
import type { ExpansionSpriteId } from '../expansion/types';
import type { Edition } from '../types/game';

interface ExpansionSpriteProps {
  id: ExpansionSpriteId;
  size?: number;
  edition?: Edition;
  className?: string;
  alt?: string;
}

export function ExpansionSprite({
  id, size, edition = 'standard', className, alt,
}: ExpansionSpriteProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { w, h } = EXPANSION_SPRITE_DIMENSIONS[id];

  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const paint = () => {
      ctx.clearRect(0, 0, w, h);
      drawExpansionSprite(ctx, id, 0, 0, w, h, edition);
    };
    paint();
    if (edition === 'standard' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(paint, 100);
    return () => window.clearInterval(timer);
  }, [id, edition, w, h]);

  return (
    <canvas
      ref={ref}
      width={w}
      height={h}
      className={className}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt}
      style={{ imageRendering: 'pixelated', width: size ?? w, height: size ?? h }}
    />
  );
}

export default ExpansionSprite;
