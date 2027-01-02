import { useEffect, useRef, useState } from 'react';
import { drawTitleScene } from '../art/titleScene';
import { formatBindingPair, formatKeyCode, type HotkeyMap } from '../systems/hotkeys';
import type { RunState } from '../run/run';
import { dayName } from '../run/story';
import { formatMoney } from './format';

function TitleArt({ dive }: { dive: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const diveRef = useRef(dive);
  diveRef.current = dive;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const began = performance.now();
    let pointer: { x: number; y: number } | null = null;
    const onPointer = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer = { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
    };
    window.addEventListener('pointermove', onPointer);
    let depth = diveRef.current;
    let last = 0;
    let frame = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 32) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const scale = Math.max(2, Math.round(canvas.clientHeight / 200));
      if (canvas.clientWidth < 80 || canvas.clientHeight < 80) return;
      const w = Math.max(1, Math.ceil(canvas.clientWidth / scale));
      const h = Math.max(1, Math.ceil(canvas.clientHeight / scale));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const seconds = (now - began) / 1000;
      depth = still.matches ? diveRef.current : depth + (diveRef.current - depth) * (1 - Math.exp(-dt * 6));
      drawTitleScene(ctx, w, h, still.matches ? 2 : seconds, depth, still.matches ? 1 : Math.min(1, seconds / 1.3),
        pointer && { x: pointer.x * w, y: pointer.y * h });
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointer);
    };
  }, []);

  return <canvas ref={canvasRef} className="bt-art" aria-hidden="true" />;
}

export interface TitleScreenProps {
  /** The run in progress, if there is one. */
  saved: RunState | null;
  hotkeys: HotkeyMap;
  onPlay: () => void;
  onNewRun: () => void;
  onOpenJournal: () => void;
  onOpenSettings: () => void;
}

export function TitleScreen({ saved, hotkeys, onPlay, onNewRun, onOpenJournal, onOpenSettings }: TitleScreenProps) {
  const [showHelp, setShowHelp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Each page starts with its main choice focused, so the keyboard works straight away.
  useEffect(() => {
    rootRef.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  }, [showHelp]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root || root.closest('[inert]') || e.defaultPrevented) return;
      if (e.key === 'Escape' && showHelp) {
        e.preventDefault();
        setShowHelp(false);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const stops = [...root.querySelectorAll<HTMLElement>('button')];
        const at = stops.indexOf(document.activeElement as HTMLElement);
        const step = e.key === 'ArrowDown' ? 1 : -1;
        e.preventDefault();
        stops[at < 0 ? 0 : (at + step + stops.length) % stops.length]?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showHelp]);

  return (
    <div className="bt-title" data-testid="title-screen" ref={rootRef}>
      <TitleArt dive={showHelp ? 1 : 0} />

      {showHelp ? (
        <div className="bt-page">
          <header>
            <button type="button" className="bt-back" onClick={() => setShowHelp(false)}>
              Back
            </button>
            <h2>How to play</h2>
          </header>
          <ol className="bt-steps">
            <li>
              <h3>Cast</h3>
              <p>
                Hold the left mouse button or <kbd>{formatBindingPair(hotkeys.castHook)}</kbd> to pull back, and let go to
                throw. Longer goes farther.
              </p>
            </li>
            <li>
              <h3>Tempt a fish</h3>
              <p>
                Land the bait beside a shadow and that fish comes. Ignore the nibbles, then click when it bites. Strike too
                soon and you scare it.
              </p>
            </li>
            <li>
              <h3>Reel it in</h3>
              <p>
                Lean the way the arrows point with the mouse, or <kbd>{formatBindingPair(hotkeys.pullLeft)}</kbd> and{' '}
                <kbd>{formatBindingPair(hotkeys.pullRight)}</kbd>. Click or tap{' '}
                <kbd>{formatKeyCode(hotkeys.reelPump.primary)}</kbd> to reel.
              </p>
            </li>
            <li>
              <h3>Pay up</h3>
              <p>
                Each bite uses a bait, and every dusk a payment is due. Miss one and it grows. Miss two and you lose the
                boat. Pay every night until Sunday to go free.
              </p>
            </li>
          </ol>
          <footer>
            <button type="button" className="bt-primary" data-first onClick={onPlay}>
              Go fishing
            </button>
          </footer>
        </div>
      ) : (
        <div className="bt-front">
          <h1 className="bt-sr">Baitroo</h1>
          <p className="bt-lede">One week. One boat. Your grandfather's debt.</p>
          <nav className="bt-menu" aria-label="Main menu">
            <button type="button" data-first onClick={onPlay} data-testid="btn-play">
              {saved ? 'Continue' : 'Play'}
              {saved && <small>{dayName(saved.day)}, {formatMoney(saved.game.cash)}</small>}
            </button>
            {saved && (
              <button type="button" onClick={onNewRun} data-testid="btn-new-run">
                New run
              </button>
            )}
            <button type="button" onClick={onOpenJournal} data-testid="btn-journal">
              Journal
            </button>
            <button type="button" onClick={() => setShowHelp(true)} data-testid="btn-how-to-play">
              How to play
            </button>
            <button type="button" onClick={onOpenSettings} data-testid="btn-settings">
              Settings
            </button>
          </nav>
        </div>
      )}
    </div>
  );
}
