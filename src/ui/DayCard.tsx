import { useEffect, useRef } from 'react';
import { DAWN_SECONDS, drawDawnScene } from '../art/dawnScene';
import { actOf, dayName } from '../run/story';

const NUMERALS = ['I', 'II', 'III', 'IV', 'V'];
/** How long a card stays up. The first day of an act gets longer, since it has more to read. */
const DAY_SECONDS = 3.4;
const ACT_SECONDS = 4.6;
const FADE_IN = 0.5;
const FADE_OUT = 0.45;

/** The title over each daybreak. It moves on by itself, or at any click or key. */
export function DayCard({ day, paused, onDone }: { day: number; paused: boolean; onDone: () => void }) {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef(0);
  const { number, title, opens } = actOf(day);
  const seconds = opens ? ACT_SECONDS : DAY_SECONDS;

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!root || !canvas || !ctx || paused) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = performance.now();
    let drawn = -1;
    const draw = (now: number) => {
      // A hidden tab does not use the card up.
      clockRef.current += Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      const clock = clockRef.current;
      if (clock >= seconds) return onDone();
      frame = requestAnimationFrame(draw);
      root.style.opacity = String(Math.max(0, Math.min(1, clock / FADE_IN, (seconds - clock) / FADE_OUT)));
      if (drawn >= 0 && clock - drawn < 0.032) return;
      drawn = clock;
      const dot = Math.max(2, Math.round(canvas.clientHeight / 200));
      const w = Math.ceil(canvas.clientWidth / dot);
      const h = Math.ceil(canvas.clientHeight / dot);
      if (w < 2 || h < 2) return;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      drawDawnScene(ctx, w, h, { number, opens }, still.matches ? DAWN_SECONDS : clock);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [number, opens, seconds, paused, onDone]);

  useEffect(() => {
    if (paused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!['Space', 'Enter', 'Escape'].includes(e.code)) return;
      e.preventDefault();
      // The story opens on this very key press, and must not take it as its own.
      e.stopImmediatePropagation();
      if (!e.repeat) onDone();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [paused, onDone]);

  return (
    <div className="day-card" onClick={onDone} data-testid="day-card">
      <section className={`day-card-view ${paused ? 'paused' : ''}`} style={{ opacity: 0 }} ref={rootRef}>
        <canvas ref={canvasRef} aria-hidden="true" />
        <div className="day-card-words" role="status">
          {opens ? (
            <>
              <p>Act {NUMERALS[number - 1]}</p>
              <h1>{title}</h1>
              <p className="day-card-day">{dayName(day)}</p>
            </>
          ) : (
            <h1>{dayName(day)}</h1>
          )}
        </div>
      </section>
    </div>
  );
}
