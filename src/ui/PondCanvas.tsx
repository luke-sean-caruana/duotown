import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { renderPond, type PondScene, type ReelView } from '../art/pondRenderer';
import { CAST_TIMES, swing, windUp, type SceneCast } from '../art/scene/anglerScene';
import { soundEngine } from '../audio/soundEngine';
import {
  FAR_Y, HORIZON, landingY, launchCast, NEAR_Y, powerFor, pullPower, readLanding, stepCast, TAP_MS, waterUnder,
  type CastFlight,
} from '../fishing/casting';
import type { Stage } from '../fishing/game';
import { MAX_Y, MIN_Y, type Pull } from '../fishing/reelPhysics';
import type { PondFish } from '../fishing/swimming';
import { PERFECT_HOOK_MS } from '../fishing/tempt';
import type { WaterId } from '../fishing/waters';

/** Lets keys and buttons cast through the same throw as the pointer. */
export interface CastControl {
  press: () => void;
  release: () => void;
  /** Throws straight at a spot. */
  throwAt: (x: number, y: number) => void;
  steer: Pull;
}

type Throw =
  /** `tapAt` is where the pointer went down, or null when a key is held. */
  | { phase: 'pull'; x: number; startedMs: number; tapAt: { x: number; y: number } | null }
  /** `clock` is how far through the throw the rod is, in seconds. */
  | { phase: 'whip'; x: number; power: number; clock: number; quick: boolean }
  | { phase: 'fly'; flight: CastFlight; power: number; clock: number; quick: boolean };

/** Pointing this close to the middle of the view leans neither way. */
const LEAN_DEADZONE = 0.06;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export interface PondCanvasProps {
  waterId: WaterId;
  pond: readonly PondFish[];
  stage: Stage;
  reel: ReelView | null;
  /** False while a menu is open, which drops any throw in progress. */
  canCast: boolean;
  castControl: RefObject<CastControl | null>;
  /** The cast key was tapped rather than held. */
  onQuickCast: () => void;
  onLand: (x: number, y: number, quick: boolean) => void;
  /** Where the player wants the bait. */
  onBaitAim: (at: { x: number; y: number }) => void;
  onStrike: () => void;
  onReelIn: () => void;
  /** Which side of the view the pointer is on. */
  onLean: (dir: Pull) => void;
  onDepth: (y: number | null) => void;
  onPumpDown: () => void;
  onPumpUp: () => void;
  /** Text laid over the scene. */
  children?: ReactNode;
}

function sceneOf({ stage, pond, waterId, reel }: PondCanvasProps, cast: SceneCast | null, reducedMotion: boolean): PondScene {
  const tempt = stage.kind === 'waiting' || stage.kind === 'bite' ? stage.tempt : null;
  const bite = stage.kind === 'bite' ? stage : null;
  return {
    waterId,
    fish: tempt?.fish ?? pond,
    bait: tempt ?? (stage.kind === 'reeling' ? stage.bait : null),
    cast,
    biterId: 'hooked' in stage ? stage.hooked.id : null,
    biteLeft: bite && bite.remainingMs / bite.windowMs,
    bitePerfect: bite !== null && bite.windowMs - bite.remainingMs <= PERFECT_HOOK_MS,
    reel,
    landed: stage.kind === 'caught',
    reducedMotion,
  };
}

export function PondCanvas(props: PondCanvasProps) {
  const { waterId, stage, reel, canCast, castControl, children } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoverRef = useRef<{ x: number; y: number } | null>(null);
  const throwRef = useRef<Throw | null>(null);
  /** Thumbing the line, which drops a flying bait short. */
  const thumbRef = useRef(false);
  /** Steers the bait by how far the pointer moves, so a low pointer after a pull does not drag it in. */
  const baitAimRef = useRef<{ x: number; y: number; lastX: number; lastY: number } | null>(null);
  const tapRef = useRef<{ x: number; y: number; atMs: number } | null>(null);
  const ready = canCast && stage.kind === 'idle';

  const throwAt = (x: number, y: number) => {
    if (throwRef.current || !ready) return;
    throwRef.current = { phase: 'whip', x, power: powerFor(clamp(y, FAR_Y, NEAR_Y)), clock: 0, quick: true };
  };
  const release = () => {
    const cast = throwRef.current;
    thumbRef.current = false;
    if (cast?.phase !== 'pull') return;
    throwRef.current = null;
    const heldMs = performance.now() - cast.startedMs;
    if (heldMs >= TAP_MS) {
      const power = pullPower(heldMs);
      throwRef.current = { phase: 'whip', x: cast.x, power, clock: windUp(power), quick: false };
    } else if (cast.tapAt) throwAt(cast.tapAt.x, waterUnder(cast.tapAt.y));
    else props.onQuickCast();
  };
  const press = () => {
    if (throwRef.current) thumbRef.current = throwRef.current.phase !== 'pull';
    else if (ready) {
      throwRef.current = { phase: 'pull', x: hoverRef.current?.x ?? 0.5, startedMs: performance.now(), tapAt: null };
    }
  };
  castControl.current = { steer: castControl.current?.steer ?? 0, press, release, throwAt };

  /** Moves the throw on and reports the landing. Runs inside the draw loop. */
  const stepThrow = (dtMs: number): SceneCast | null => {
    const cast = throwRef.current;
    if (!cast) return null;
    if (!ready) {
      throwRef.current = null;
      return null;
    }
    const markAt = (x: number, y: number) => {
      const { fish, onSnout } = readLanding(x, y, props.pond);
      return { x, y, onFish: fish !== null, onSnout };
    };
    if (cast.phase === 'pull') {
      cast.x = clamp(cast.x + ((castControl.current?.steer ?? 0) * dtMs) / 2200, 0.06, 0.94);
      const heldMs = performance.now() - cast.startedMs;
      const power = pullPower(heldMs);
      return {
        phase: 'pull', clock: windUp(power), power,
        mark: heldMs < TAP_MS ? undefined : markAt(cast.x, landingY(power)),
      };
    }
    const before = cast.clock;
    cast.clock = swing(cast.clock, dtMs / 1000);
    if (before < CAST_TIMES.whoosh && cast.clock >= CAST_TIMES.whoosh) soundEngine.play('cast', 0.9);
    if (cast.phase === 'whip') {
      if (cast.clock >= CAST_TIMES.release) {
        throwRef.current = { ...cast, phase: 'fly', flight: launchCast(cast.x, cast.power) };
      }
      return { phase: 'whip', clock: cast.clock, power: cast.power };
    }
    cast.flight = stepCast(cast.flight, dtMs / 1000, thumbRef.current);
    const { x, y, z, landed } = cast.flight;
    if (landed) {
      throwRef.current = null;
      thumbRef.current = false;
      baitAimRef.current = null;
      props.onLand(x, y, cast.quick);
      return null;
    }
    return { phase: 'fly', clock: cast.clock, power: cast.power, flight: { x, y, z }, mark: markAt(x, y) };
  };

  // The draw loop reads the latest values here, so it never needs to be set up again.
  const now = { props, stepThrow };
  const nowRef = useRef(now);
  nowRef.current = now;

  useEffect(() => {
    const wrap = wrapRef.current!;
    const canvas = canvasRef.current!;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const dot = Math.max(1, Math.round(rect.height / 270));
      const w = Math.max(320, Math.round(rect.width / dot));
      const h = Math.round(w * (rect.height / rect.width));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const ctx = canvasRef.current!.getContext('2d');
    if (!ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = performance.now();
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      const cast = nowRef.current.stepThrow(clamp(time - last, 0, 50));
      last = time;
      const { props } = nowRef.current;
      renderPond(ctx, sceneOf(props, cast, still.matches), time / 1000, (sound, volume) => soundEngine.play(sound, volume));
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  const pointAt = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left) / rect.width, 0.06, 0.94),
      y: clamp((e.clientY - rect.top) / rect.height, 0.04, 0.94),
    };
  };
  const leanTo = (x: number) => props.onLean(Math.abs(x - 0.5) < LEAN_DEADZONE ? 0 : x < 0.5 ? -1 : 1);

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const at = pointAt(e);
    hoverRef.current = at;
    const cast = throwRef.current;
    if (cast?.phase === 'pull') {
      cast.x = at.x;
    } else if (stage.kind === 'waiting') {
      const { tempt } = stage;
      const from = baitAimRef.current ?? { x: tempt.x, y: tempt.y, lastX: at.x, lastY: at.y };
      const aim = {
        x: clamp(from.x + at.x - from.lastX, tempt.landX - 0.28, tempt.landX + 0.28),
        y: clamp(from.y + at.y - from.lastY, tempt.landY, NEAR_Y),
      };
      baitAimRef.current = { ...aim, lastX: at.x, lastY: at.y };
      props.onBaitAim(aim);
    } else if (stage.kind === 'reeling') {
      leanTo(at.x);
      if (reel?.depth) props.onDepth(clamp((at.y - HORIZON) / (1 - HORIZON), MIN_Y, MAX_Y));
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2 && stage.kind === 'waiting') props.onReelIn();
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const touch = e.pointerType === 'touch';
    const at = pointAt(e);
    if (stage.kind === 'idle') {
      if (throwRef.current) thumbRef.current = true;
      else if (ready) throwRef.current = { phase: 'pull', x: at.x, startedMs: performance.now(), tapAt: at };
    } else if (stage.kind === 'waiting' && touch) {
      // On a touch screen dragging steers the bait, so only a quick tap strikes.
      tapRef.current = { x: e.clientX, y: e.clientY, atMs: performance.now() };
      baitAimRef.current = null;
    } else if (stage.kind === 'waiting') {
      props.onStrike();
    } else if (stage.kind === 'bite') {
      if (!touch) leanTo(at.x);
      props.onStrike();
    } else if (stage.kind === 'reeling') {
      // A mouse leans by where it is. A finger only leans by dragging.
      if (!touch) leanTo(at.x);
      props.onPumpDown();
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    release();
    const tap = tapRef.current;
    tapRef.current = null;
    if (
      tap && stage.kind === 'waiting' && performance.now() - tap.atMs < 250 &&
      Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10
    ) props.onStrike();
    props.onPumpUp();
  };

  const onPointerCancel = () => {
    const cast = throwRef.current;
    if (cast?.phase === 'pull' && cast.tapAt) throwRef.current = null;
    props.onPumpUp();
  };

  return (
    <div ref={wrapRef} className="pond">
      <canvas
        ref={canvasRef}
        className={ready ? 'castable' : stage.kind === 'caught' ? '' : 'interactive'}
        data-testid="pond"
        data-water={waterId}
        onPointerMove={onPointerMove}
        onPointerLeave={() => {
          hoverRef.current = null;
          baitAimRef.current = null;
          props.onDepth(null);
        }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
      />
      {children}
    </div>
  );
}
