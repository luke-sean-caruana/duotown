import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  areaOf, frameUrl, outlineUrl, ROOM_FRAMES, ROOM_H, ROOM_W, ROOMS, type Exit, type RoomId, type ShackHour,
} from '../art/shack/rooms';

/** The lamps flicker and the sea moves back and forth through the frames. */
const ORDER = Array.from({ length: ROOM_FRAMES * 2 - 2 }, (_, i) => (i < ROOM_FRAMES ? i : ROOM_FRAMES * 2 - 2 - i));
const FRAME_MS = 260;
const FADE_MS = 180;

const images = new Map<string, Promise<HTMLImageElement>>();
function load(url: string): Promise<HTMLImageElement> {
  let image = images.get(url);
  if (!image) {
    image = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        images.delete(url);
        reject(new Error(`Could not load ${url}`));
      };
      img.src = url;
    });
    images.set(url, image);
  }
  return image;
}
const loadRoom = (room: RoomId, hour: ShackHour) =>
  Promise.all(Array.from({ length: ROOM_FRAMES }, (_, i) => load(frameUrl(room, hour, i))));

/** Home. Each day starts in the loft and sails from the jetty, and each night goes the other way. */
export function ShackScreen({ night, paused, status, onSail, onSleep }: {
  night: boolean;
  paused: boolean;
  /** The day's numbers and the menu buttons. */
  status: ReactNode;
  onSail: () => void;
  onSleep: () => void;
}) {
  const hour: ShackHour = night ? 'evening' : 'morning';
  const [room, setRoom] = useState<RoomId>(night ? 'jetty' : 'loft');
  const [rugUp, setRugUp] = useState(false);
  const [away, setAway] = useState(false);
  const [near, setNear] = useState<Exit | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [frames, setFrames] = useState<HTMLImageElement[] | null>(null);
  const [outline, setOutline] = useState<HTMLImageElement | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tickRef = useRef(0);

  useEffect(() => {
    let gone = false;
    rootRef.current?.focus({ preventScroll: true });
    loadRoom(room, hour).then((next) => {
      if (gone) return;
      setFrames(next);
      setAway(false);
      // Have the next rooms ready before they are asked for.
      for (const { to } of ROOMS[room].exits) if (to !== 'sail' && to !== 'sleep') loadRoom(to, hour).catch(() => {});
    }).catch(() => !gone && setAway(false));
    return () => {
      gone = true;
    };
  }, [room, hour]);

  useEffect(() => {
    setOutline(null);
    if (!near) return;
    let gone = false;
    load(outlineUrl(room, near.id)).then((img) => !gone && setOutline(img)).catch(() => {});
    return () => {
      gone = true;
    };
  }, [room, near]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !frames) return;
    const draw = () => {
      // Blown up by a whole number first, so that every pixel stays square when it is fitted to the window.
      const scale = Math.max(1, Math.ceil((canvas.clientWidth * devicePixelRatio) / ROOM_W - 0.01));
      if (canvas.width !== ROOM_W * scale) {
        canvas.width = ROOM_W * scale;
        canvas.height = ROOM_H * scale;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(frames[ORDER[tickRef.current % ORDER.length]], 0, 0, canvas.width, canvas.height);
      if (outline) ctx.drawImage(outline, 0, 0, canvas.width, canvas.height);
    };
    draw();
    const watcher = new ResizeObserver(draw);
    watcher.observe(canvas);
    const still = paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = still ? 0 : window.setInterval(() => {
      tickRef.current++;
      draw();
    }, FRAME_MS);
    return () => {
      watcher.disconnect();
      window.clearInterval(timer);
    };
  }, [frames, outline, paused]);

  const timerRef = useRef(0);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const take = useCallback(({ to }: Exit) => {
    if (away) return;
    if (to === 'sail') return night ? setNote('Too dark to sail. Get some sleep first.') : onSail();
    if (to === 'sleep') return night ? onSleep() : setNote('You only just got up.');
    if (room === 'main' || room === 'main-open') setRugUp(to === 'main-open' || (to !== 'main' && rugUp));
    setNote(null);
    setNear(null);
    setAway(true);
    timerRef.current = window.setTimeout(() => setRoom(to === 'main' && rugUp && room !== 'main-open' ? 'main-open' : to), FADE_MS);
  }, [away, night, onSail, onSleep, room, rugUp]);

  const { name, exits } = ROOMS[room];
  const label = (exit: Exit) => (exit.to === 'sail' && !night ? 'Set sail' : exit.to === 'sleep' && night ? 'Go to sleep' : exit.label);
  return (
    <section className="shack" aria-label={name} data-testid="shack" data-room={room} ref={rootRef} tabIndex={-1}>
      <div className="shack-stage">
        <canvas ref={canvasRef} className={away || !frames ? 'away' : ''} aria-hidden="true" />
        {exits.map((exit) => {
          const [left, top, right, bottom] = areaOf(room, exit.id);
          return (
            <button
              key={`${room}-${exit.id}`}
              type="button"
              className="shack-exit"
              style={{
                left: `${(left / ROOM_W) * 100}%`,
                top: `${(top / ROOM_H) * 100}%`,
                width: `${((right - left + 1) / ROOM_W) * 100}%`,
                height: `${((bottom - top + 1) / ROOM_H) * 100}%`,
              }}
              aria-label={label(exit)}
              // Not onPointerEnter, which React misses when the last thing under the pointer has just gone.
              onPointerMove={() => !away && setNear(exit)}
              onPointerLeave={() => setNear(null)}
              onFocus={() => setNear(exit)}
              onBlur={() => setNear(null)}
              onClick={() => take(exit)}
              data-testid={`exit-${exit.id}`}
            >
              {near?.id === exit.id && !away && <span>{label(exit)}</span>}
            </button>
          );
        })}
      </div>

      <header className="panel topbar">
        <h1>{name}</h1>
        {status}
      </header>
      <footer>
        <p className="panel" role="status">
          {note ?? (night ? 'Home for the night. Your bed is up in the loft.' : 'A new day. Your boat is tied up at the jetty.')}
        </p>
        {/* For anyone who knows the way by now. */}
        <button type="button" className="btn btn-primary" onClick={night ? onSleep : onSail} data-testid={night ? 'btn-sleep' : 'btn-sail'}>
          {night ? 'Go to sleep' : 'Set sail'}
        </button>
      </footer>
    </section>
  );
}
