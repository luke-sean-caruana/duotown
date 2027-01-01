import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getAbyssTheme, getActTheme } from '../art/actThemes';
import { drawOutlook } from '../art/pondV2Renderer';
import { ORIGIN_OPENERS } from '../narrative/campaign';
import { NPCS } from '../narrative/npcs';
import type { ActId, DreadTier, RodId } from '../types/ids';
import type { StoryBeat, StoryBeatLine } from '../types/state';
import { V2Sprite } from './V2Sprite';

const PORTRAIT_GRID = 24;

/** The largest portrait that keeps square pixels and leaves room for the words. */
function portraitSize(): number {
  return Math.max(4, Math.floor(Math.min(innerHeight * 0.62, innerWidth * 0.32) / PORTRAIT_GRID)) * PORTRAIT_GRID;
}

function Outlook({ act, dreadTier, ink, skyline }: { act: ActId; dreadTier: DreadTier; ink: boolean; skyline: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const act0 = getActTheme(act, undefined, dreadTier);
    const theme = ink ? getAbyssTheme(act0) : act0;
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
      drawOutlook(ctx, theme, skyline, still.matches ? 2 : now / 1000);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [act, dreadTier, ink, skyline]);
  return <canvas ref={canvasRef} className="v2-story-view" aria-hidden="true" />;
}

export interface StoryStageProps {
  act: ActId;
  dreadTier: DreadTier;
  /** Sprite id of whoever is speaking. Without one the words get the whole width. */
  portrait?: string | null;
  ink?: boolean;
  /** How much of the height is sky. The words go below it. */
  skyline?: number;
  children: ReactNode;
}

/** The full-window scene every conversation is played on. */
export function StoryStage({ act, dreadTier, portrait, ink = false, skyline = 0.36, children }: StoryStageProps) {
  const [size, setSize] = useState(portraitSize);
  useEffect(() => {
    const onResize = () => setSize(portraitSize());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return (
    <div className={`v2-story ${ink ? 'v2-story-ink' : ''} ${portrait ? '' : 'v2-story-narrated'}`}>
      <Outlook act={act} dreadTier={dreadTier} ink={ink} skyline={skyline} />
      {portrait && (
        <div className="v2-story-portrait" key={portrait}>
          <V2Sprite id={portrait} size={size} />
        </div>
      )}
      <div className="v2-story-words">{children}</div>
    </div>
  );
}

export interface StoryScreenProps {
  beat: Pick<StoryBeat, 'id' | 'title'> & { lines: readonly StoryBeatLine[] };
  act: ActId;
  dreadTier: DreadTier;
  rodId: RodId;
  blocked: boolean;
  onAdvance: () => void;
  onSkip: () => void;
}

/** Plays a story beat one line at a time, filling the window. */
export function StoryScreen({ beat, act, dreadTier, rodId, blocked, onAdvance, onSkip }: StoryScreenProps) {
  const skipRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (blocked) return;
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
  }, [blocked, onAdvance, onSkip]);

  const line = beat.lines[0];
  if (!line) return null;
  const spoken = line.speaker !== 'narrator' && line.speaker !== 'boss';
  const portrait = spoken
    ? NPCS[line.speaker as keyof typeof NPCS].spriteId
    : line.text === ORIGIN_OPENERS[rodId]
      ? `angler_${rodId}`
      : null;

  return (
    <section className="v2-story-screen" aria-label={beat.title} data-testid="v2-story-screen">
      <StoryStage act={act} dreadTier={dreadTier} portrait={portrait} ink={line.isInk}>
        <h2 className="v2-story-title">{beat.title}</h2>
        <div className="v2-story-line" aria-live="polite" key={`${beat.id}-${beat.lines.length}`}>
          {spoken && <h3>{line.speakerName}</h3>}
          <p>{line.text}</p>
        </div>
        <div className="v2-story-actions">
          <button type="button" className="v2-btn v2-btn-ghost" ref={skipRef} onClick={onSkip}>
            Skip story (Esc)
          </button>
          <button type="button" className="v2-btn v2-btn-primary" onClick={onAdvance} data-testid="btn-advance-beat">
            {beat.lines.length > 1 ? 'Next' : 'Continue'}
          </button>
        </div>
      </StoryStage>
    </section>
  );
}
