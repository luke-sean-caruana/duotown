import { useEffect, useRef } from 'react';
import type { PixelSpriteProps } from '../types/components';
import { drawPixelSprite, getSpriteCanvas } from '../art/spriteRenderer';

export function PixelSprite({
  id,
  size = 48,
  frame = 0,
  animate = false,
  edition = 'standard',
  alt = '',
  className = '',
}: PixelSpriteProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const n = (canvas.width = canvas.height = getSpriteCanvas(id).width);
    const ctx = canvas.getContext('2d')!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;
    function render() {
      const toggle = animate && !motion.matches && Math.floor(performance.now() / 420) % 2;
      ctx.clearRect(0, 0, n, n);
      drawPixelSprite(ctx, id, 0, 0, n, n, toggle ? (frame ? 0 : 1) : frame, false, edition);
    }
    function start() {
      window.clearInterval(timer);
      render();
      if (!motion.matches && (animate || edition !== 'standard'))
        timer = window.setInterval(render, edition === 'standard' ? 420 : 105);
    }
    start();
    motion.addEventListener('change', start);
    return () => {
      window.clearInterval(timer);
      motion.removeEventListener('change', start);
    };
  }, [id, animate, frame, edition]);
  return (
    <canvas
      ref={ref}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt}
      className={'pixel-sprite ' + className}
      style={{ width: size, height: size, imageRendering: 'pixelated', verticalAlign: 'middle' }}
    />
  );
}
export default PixelSprite;
