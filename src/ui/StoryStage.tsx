import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PortraitId } from '../art/portraits';
import { drawOutlook } from '../art/pondRenderer';
import type { WaterId } from '../fishing/waters';
import { getBeat, portraitOf, SPEAKERS, type Beat } from '../run/story';
import { Sprite } from './Sprite';

const PORTRAIT_GRID = 24;

/** The largest portrait that keeps square pixels and leaves room for the words. */
function portraitSize(): number {
  return Math.max(4, Math.floor(Math.min(innerHeight * 0.62, innerWidth * 0.32) / PORTRAIT_GRID)) * PORTRAIT_GRID;
}

function Outlook({ waterId, skyline }: { waterId: WaterId; skyline: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = -1000;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 50) return;
      last = now;
      const dot = Math.max(2, Math.round(innerHeight / 240));
      const w = Math.ceil(canvas.clientWidth / dot);
      const h = Math.ceil(canvas.clientHeight / dot);
      if (w < 2 || h < 2) return;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      drawOutlook(ctx, waterId, skyline, still.matches ? 2 : now / 1000);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [waterId, skyline]);
  return <canvas ref={canvasRef} className="story-view" aria-hidden="true" />;
}

/** The full-window scene every conversation is played on. */
export function StoryStage({ waterId, portrait, ink = false, skyline = 0.36, children }: {
  waterId: WaterId;
  /** Whoever is speaking. Without one the words get the whole width. */
  portrait: PortraitId | null;
  ink?: boolean;
  /** How much of the height is sky. The words go below it. */
  skyline?: number;
  children: ReactNode;
}) {
  const [size, setSize] = useState(portraitSize);
  useEffect(() => {
    const onResize = () => setSize(portraitSize());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return (
    <div className={`story ${ink ? 'story-ink' : ''} ${portrait ? '' : 'story-narrated'}`}>
      <Outlook waterId={waterId} skyline={skyline} />
      {portrait && (
        <div className="story-portrait" key={portrait}>
          <Sprite id={portrait} size={size} />
        </div>
      )}
      <div className="story-words">{children}</div>
    </div>
  );
}

/** Plays a story beat one line at a time, filling the window. */
export function StoryScreen({ day, beat, at, waterId, paused, onAdvance, onSkip }: {
  day: number;
  beat: Beat;
  /** Which line is showing. */
  at: number;
  waterId: WaterId;
  paused: boolean;
  onAdvance: () => void;
  onSkip: () => void;
}) {
  const skipRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (paused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        if (e.target === skipRef.current) return;
        e.preventDefault();
        // The chart may open on this very key press, and must not take it as its own.
        e.stopImmediatePropagation();
        if (!e.repeat) onAdvance();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) onSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [paused, onAdvance, onSkip]);

  const { title, lines } = getBeat(day, beat);
  const { speaker, text } = lines[at];
  const npc = speaker && speaker !== 'you' ? speaker : null;

  return (
    <section className={`story-screen ${beat === 'open' ? 'story-opening' : ''}`} aria-label={title} data-testid="story-screen">
      <StoryStage
        waterId={waterId}
        portrait={npc ? portraitOf(npc) : speaker === 'you' ? 'angler_bamboo' : null}
        ink={npc === 'the_ink'}
      >
        <h2 className="story-title">{title}</h2>
        <div className="story-line" aria-live="polite" key={`${beat}-${at}`}>
          {npc && <h3>{SPEAKERS[npc]}</h3>}
          <p>{text}</p>
        </div>
        <div className="story-actions">
          <button type="button" className="btn" ref={skipRef} onClick={onSkip}>
            Skip story (Esc)
          </button>
          <button type="button" className="btn btn-primary" onClick={onAdvance} data-testid="btn-next-line">
            {at + 1 < lines.length ? 'Next' : 'Continue'}
          </button>
        </div>
      </StoryStage>
    </section>
  );
}
