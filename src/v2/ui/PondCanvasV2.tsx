import {
  useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject,
} from 'react';
import type { PondFishEntity, RodId } from '../../types/game';
import type { ChampionId } from '../art/fishMatrices';
import { renderPondV2, type PondCast, type PondV2Fish, type PondV2RenderState } from '../art/pondV2Renderer';
import { V2_BOSS_BY_ID } from '../bosses/bosses';
import {
  FAR_Y, HORIZON, landingY, launchCast, NEAR_Y, powerFor, previewCast, pullPower, readLanding, stepCast, TAP_MS,
  type CastFlight,
} from '../fishing/casting';
import type { ActId, DreadTier, V2FishId, V2LocationId } from '../types/ids';
import type { BossFightState, FishingStage, TemptFish } from '../types/state';
import type { V2ReelLiveState } from '../types/ui';
import { getBossArchetype } from './nauticalCopy';

/** Lets keys and buttons cast through the same throw as the pointer. */
export interface CastControl {
  press: () => void;
  release: () => void;
  /** Throws straight at a spot, without the bonus for aiming at a snout. */
  throwAt: (x: number, y: number) => void;
  steer: -1 | 0 | 1;
}

type Throw =
  /** `tapAt` is where the pointer went down, or null when a key is held. */
  | { phase: 'pull'; x: number; startedMs: number; tapAt: { x: number; y: number } | null }
  | { phase: 'whip'; x: number; power: number; leftMs: number; quick: boolean }
  | { phase: 'fly'; flight: CastFlight; quick: boolean };

const WHIP_MS = 130;

export interface PondCanvasV2Props {
  act: ActId;
  locationId: V2LocationId;
  dreadTier: DreadTier;
  rodId: RodId;
  pondFish: readonly PondFishEntity[];
  fishingStage: FishingStage;
  reelLive: V2ReelLiveState | null;
  bossFight: BossFightState | null;
  canCast: boolean;
  hookBait: V2FishId | null;
  feedingSpot: { x: number; y: number } | null;
  /** A click starts the round at once, with no throw. */
  clickToStart: boolean;
  castControl: RefObject<CastControl | null>;
  /** The rod whips forward. */
  onThrow?: () => void;
  /** The cast key was tapped rather than held. */
  onQuickCast?: () => void;
  onClickCast: (
    bobberX: number,
    bobberY: number,
    spotBonus: boolean,
    headSweetSpot: boolean,
    targetedSpeciesId?: V2FishId,
  ) => void;
  onYank?: () => void;
  /** Where the player wants the bait, or null once the keys take over. */
  onBaitAim?: (at: { x: number; y: number }) => void;
  onClickHookBite?: () => void;
  onPointerDepthY?: (y: number | null) => void;
  onReelPumpDown?: () => void;
  onReelPumpUp?: () => void;
  /** Pointer position in the scene during a boss duel, or null when it leaves. */
  onDuelAim?: (at: { x: number; y: number } | null) => void;
  onDuelPress?: () => void;
  /** Text laid over the scene. */
  children?: ReactNode;
}

const SURFACE_RATIO = HORIZON;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function PondCanvasV2({
  act,
  locationId,
  dreadTier,
  rodId,
  pondFish,
  fishingStage,
  reelLive,
  bossFight,
  canCast,
  hookBait,
  feedingSpot,
  clickToStart,
  castControl,
  onThrow,
  onQuickCast,
  onClickCast,
  onYank,
  onBaitAim,
  onClickHookBite,
  onPointerDepthY,
  onReelPumpDown,
  onReelPumpUp,
  onDuelAim,
  onDuelPress,
  children,
}: PondCanvasV2Props) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoverRef = useRef<{ x: number; y: number } | null>(null);
  const castSplashRef = useRef<{ prevStage: FishingStage['kind']; atSec: number | null }>({
    prevStage: fishingStage.kind,
    atSec: null,
  });
  const bossArrivalRef = useRef<{ key: string | null; arrivedAtSec: number | null }>({
    key: null,
    arrivedAtSec: null,
  });
  const reducedMotionRef = useRef<boolean>(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  const throwRef = useRef<Throw | null>(null);
  const thumbRef = useRef(false);
  /** Steers the bait by how far the pointer moves, so a low pointer after a pull does not drag it in. */
  const baitAimRef = useRef<{ x: number; y: number; lastX: number; lastY: number } | null>(null);
  const tapRef = useRef<{ x: number; y: number; atMs: number } | null>(null);

  const letGo = () => {
    const cast = throwRef.current;
    thumbRef.current = false;
    if (cast?.phase !== 'pull') return;
    throwRef.current = null;
    const heldMs = performance.now() - cast.startedMs;
    if (heldMs >= TAP_MS) {
      throwRef.current = { phase: 'whip', x: cast.x, power: pullPower(heldMs), leftMs: WHIP_MS, quick: false };
      propsRef.current.onThrow?.();
    } else if (cast.tapAt) castControl.current?.throwAt(cast.tapAt.x, cast.tapAt.y);
    else propsRef.current.onQuickCast?.();
  };

  /** Advances the throw and reports the landing. Runs inside the draw loop. */
  const stepThrow = (dtMs: number): PondCast | null => {
    const cast = throwRef.current;
    const cur = propsRef.current;
    if (!cast) return null;
    if (!cur.canCast) {
      throwRef.current = null;
      return null;
    }
    if (cast.phase === 'pull') {
      cast.x = clamp(cast.x + ((castControl.current?.steer ?? 0) * dtMs) / 2200, 0.06, 0.94);
      const heldMs = performance.now() - cast.startedMs;
      const power = pullPower(heldMs);
      if (heldMs < TAP_MS) return { load: power };
      const y = landingY(power);
      const landing = readLanding(cast.x, y, cur.pondFish);
      return {
        load: power,
        preview: previewCast(cast.x, power),
        mark: { x: cast.x, y, onFish: landing.spotBonus, onSnout: landing.headSweetSpot },
      };
    }
    if (cast.phase === 'whip') {
      cast.leftMs -= dtMs;
      if (cast.leftMs <= 0) {
        throwRef.current = { phase: 'fly', flight: launchCast(cast.x, cast.power), quick: cast.quick };
      }
      return { load: -1 };
    }
    cast.flight = stepCast(cast.flight, dtMs / 1000, thumbRef.current);
    const { x, y, z, landed } = cast.flight;
    const landing = readLanding(x, y, cur.pondFish);
    if (landed) {
      throwRef.current = null;
      thumbRef.current = false;
      baitAimRef.current = null;
      cur.onClickCast(x, y, landing.spotBonus, landing.headSweetSpot && !cast.quick, landing.targetedSpeciesId);
      return null;
    }
    return { load: -0.5, flight: { x, y, z }, mark: { x, y, onFish: landing.spotBonus, onSnout: landing.headSweetSpot } };
  };
  const stepThrowRef = useRef(stepThrow);
  stepThrowRef.current = stepThrow;

  castControl.current = {
    steer: castControl.current?.steer ?? 0,
    press: () => {
      if (throwRef.current) {
        thumbRef.current = throwRef.current.phase !== 'pull';
      } else if (canCast && fishingStage.kind === 'idle') {
        throwRef.current = {
          phase: 'pull', x: hoverRef.current?.x ?? 0.5, startedMs: performance.now(), tapAt: null,
        };
      }
    },
    release: letGo,
    throwAt: (x, y) => {
      if (throwRef.current || !canCast || fishingStage.kind !== 'idle') return;
      throwRef.current = {
        phase: 'whip', x, power: powerFor(clamp(y, FAR_Y, NEAR_Y)), leftMs: WHIP_MS, quick: true,
      };
      onThrow?.();
    },
  };

  // Track prefers-reduced-motion dynamically
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const propsRef = useRef({
    act,
    locationId,
    dreadTier,
    rodId,
    pondFish,
    fishingStage,
    reelLive,
    bossFight,
    canCast,
    hookBait,
    feedingSpot,
    onClickCast,
    onThrow,
    onQuickCast,
  });
  propsRef.current = {
    act,
    locationId,
    dreadTier,
    rodId,
    pondFish,
    fishingStage,
    reelLive,
    bossFight,
    canCast,
    hookBait,
    feedingSpot,
    onClickCast,
    onThrow,
    onQuickCast,
  };

  // Sync pixel backing resolution to container size
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      // Art pixels grow with the window, as they do on the title screen.
      const dot = Math.max(2, Math.round(window.innerHeight / 400));
      const targetW = Math.max(320, Math.round(rect.width / dot));
      const targetH = Math.round(targetW * (rect.height / rect.width));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    resize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(resize);
      observer.observe(wrap);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  // Main animation loop: step any throw in progress, then draw
  useEffect(() => {
    let rafId = 0;
    let lastMs = performance.now();
    const draw = (nowMs: number) => {
      const cast = stepThrowRef.current(clamp(nowMs - lastMs, 0, 50));
      lastMs = nowMs;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const cur = propsRef.current;
        const t = nowMs / 1000;
        const stage = cur.fishingStage;

        const tempt = stage.kind === 'waiting' || stage.kind === 'bite' ? stage.tempt : null;
        const swimmers = tempt?.fish ??
          (stage.kind === 'reeling' ? cur.pondFish.filter((f) => f.id !== stage.tx.pondFishId) : cur.pondFish);
        const fishList: PondV2Fish[] = swimmers.map((f) => ({
          speciesId: f.speciesId,
          x: f.x,
          y: f.y,
          dir: f.dir,
          size: Math.max(16, canvas.height * 0.11 * f.size),
          mood: tempt ? (f as TemptFish) : undefined,
        }));

        let bobber: { x: number; y: number } | null = null;
        let hookedFishId: V2FishId | undefined;
        let championId: ChampionId | undefined;

        if (tempt) {
          bobber = { x: tempt.x, y: tempt.y };
        } else if (stage.kind === 'reeling') {
          bobber = { x: stage.tx.bobberX, y: stage.tx.bobberY };
          hookedFishId = stage.tx.castFish?.species.id ?? stage.tx.targetedSpeciesId;
          if (stage.tx.castFish?.isChampion && cur.bossFight) {
            championId = (cur.bossFight.miniBossId ?? cur.bossFight.bossId) as ChampionId;
          }
        }

        const reel = stage.kind === 'reeling' ? cur.reelLive : null;
        const bossKey = cur.bossFight
          ? `${cur.bossFight.bossId}:${cur.bossFight.miniBossId ?? ''}`
          : null;
        if (bossKey !== bossArrivalRef.current.key) {
          bossArrivalRef.current = {
            key: bossKey,
            arrivedAtSec: bossKey ? t : null,
          };
        }

        const isGustActive = Boolean(
          reel?.unlocks.currentsAndAnchor && Math.hypot(reel.currentVx, reel.currentVy) >= 0.1,
        );
        const isShockWarning = Boolean(
          reel?.unlocks.shockMove &&
            ((reel.move.activeKind === 'shock' && reel.move.phase !== 'idle') ||
              reel.move.shockStunRemaining > 0),
        );
        const weatherWarning = Boolean(
          reel && (reel.riptideTelegraphing || isGustActive || isShockWarning),
        );
        const reducedMotion = reducedMotionRef.current;

        // Track cast splash timestamp on idle -> casting/waiting transitions
        if (stage.kind !== castSplashRef.current.prevStage) {
          if (
            stage.kind === 'waiting' &&
            castSplashRef.current.prevStage === 'idle'
          ) {
            castSplashRef.current.atSec = t;
          } else if (stage.kind === 'idle') {
            castSplashRef.current.atSec = null;
          }
          castSplashRef.current.prevStage = stage.kind;
        }

        const bossArchetype = cur.bossFight ? getBossArchetype(cur.bossFight.bossId) : undefined;
        const bossBadgeColor = cur.bossFight
          ? V2_BOSS_BY_ID[cur.bossFight.bossId]?.badgeColor
          : undefined;

        const renderState: PondV2RenderState = {
          act: cur.act,
          locationId: cur.locationId,
          dreadTier: cur.dreadTier,
          rodId: cur.rodId,
          fish: fishList,
          bobber,
          reel,
          hookedFishId,
          championId,
          hookBait: cur.hookBait,
          cast,
          feedingSpot: cur.feedingSpot,
          hunter: stage.kind === 'waiting' ? stage.tempt.hunter : null,
          biteLeft: stage.kind === 'bite' ? stage.biteTimerMs / stage.biteWindowMs : undefined,
          weather: reel ? { vx: reel.currentVx, vy: reel.currentVy } : undefined,
          weatherWarning,
          bossArrivedAtSec: bossArrivalRef.current.arrivedAtSec,
          bossPhaseIndex: cur.bossFight?.currentPhaseIndex,
          bossArmorRemaining: cur.bossFight?.armorPlatesRemaining,
          bossArchetype,
          bossRuleId: cur.bossFight?.bossId ?? null,
          bossMiniId: cur.bossFight?.miniBossId ?? null,
          bossBadgeColor,
          duel: stage.kind === 'duel' ? stage.duel : null,
          bossPortraitId: cur.bossFight ? V2_BOSS_BY_ID[cur.bossFight.bossId].portraitId : undefined,
          bossDecreeFamily: cur.bossFight?.currentDecreeFamily ?? null,
          aimX: throwRef.current?.phase === 'pull' ? throwRef.current.x
            : stage.kind === 'idle' && cur.canCast ? hoverRef.current?.x : null,
          castSplashAtSec: castSplashRef.current.atSec,
          biteActive: stage.kind === 'bite',
          reducedMotion,
        };

        renderPondV2(ctx, renderState, t);
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const toNormalized = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0.06, 0.94);
    const y = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0.04, 0.94);
    return { x, y };
  };

  /** Unlike a cast, a duel uses the whole scene. */
  const aimDuel = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onDuelAim?.({
      x: clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      y: clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1),
    });
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (fishingStage.kind === 'duel') {
      aimDuel(e);
      return;
    }
    const pos = toNormalized(e);
    hoverRef.current = pos;
    const cast = throwRef.current;
    if (cast?.phase === 'pull') {
      cast.x = pos.x;
      return;
    }
    if (fishingStage.kind === 'waiting') {
      const { tempt } = fishingStage;
      const last = baitAimRef.current ?? { x: tempt.x, y: tempt.y, lastX: pos.x, lastY: pos.y };
      const at = {
        x: clamp(last.x + pos.x - last.lastX, tempt.landX - 0.28, tempt.landX + 0.28),
        y: clamp(last.y + pos.y - last.lastY, tempt.landY, NEAR_Y),
      };
      baitAimRef.current = { ...at, lastX: pos.x, lastY: pos.y };
      onBaitAim?.(at);
    }

    if (
      fishingStage.kind === 'reeling' &&
      reelLive?.unlocks.depthAndSnags &&
      onPointerDepthY
    ) {
      const waterNorm = clamp((pos.y - SURFACE_RATIO) / (1 - SURFACE_RATIO), 0.12, 0.88);
      onPointerDepthY(waterNorm);
    }
  };

  const handlePointerLeave = () => {
    hoverRef.current = null;
    baitAimRef.current = null;
    if (fishingStage.kind === 'reeling' && onPointerDepthY) {
      onPointerDepthY(null);
    }
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;

    if (fishingStage.kind === 'duel') {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
      aimDuel(e);
      onDuelPress?.();
      return;
    }

    // LMB click/hold on pond during reeling triggers Pump (and Hold-to-Pump when enabled)
    if (fishingStage.kind === 'reeling') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
      onReelPumpDown?.();
      return;
    }

    // A press yanks the bait. On a touch screen dragging steers it, so only a quick tap yanks.
    if (fishingStage.kind === 'waiting') {
      e.preventDefault();
      if (e.pointerType === 'touch') {
        tapRef.current = { x: e.clientX, y: e.clientY, atMs: performance.now() };
        baitAimRef.current = null;
      } else onYank?.();
      return;
    }

    // LMB click on pond during bite sets the hook immediately
    if (fishingStage.kind === 'bite') {
      e.preventDefault();
      onClickHookBite?.();
      return;
    }

    if (!canCast || fishingStage.kind !== 'idle') return;
    e.preventDefault();
    if (throwRef.current) {
      // Already in the air: this press thumbs the line.
      thumbRef.current = true;
      return;
    }
    const pos = toNormalized(e);
    if (clickToStart) {
      onClickCast(pos.x, clamp(pos.y, FAR_Y, NEAR_Y), false, false, readLanding(pos.x, pos.y, pondFish).targetedSpeciesId);
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
    throwRef.current = { phase: 'pull', x: pos.x, startedMs: performance.now(), tapAt: pos };
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button === 0) {
      letGo();
      const tap = tapRef.current;
      tapRef.current = null;
      if (
        tap && fishingStage.kind === 'waiting' && performance.now() - tap.atMs < 250 &&
        Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10
      ) onYank?.();
      onReelPumpUp?.();
    }
  };

  const handlePointerCancel = () => {
    if (throwRef.current?.phase === 'pull' && throwRef.current.tapAt) throwRef.current = null;
    onReelPumpUp?.();
  };

  const isClickablePond =
    (canCast && fishingStage.kind === 'idle') ||
    fishingStage.kind === 'waiting' ||
    fishingStage.kind === 'bite' ||
    fishingStage.kind === 'reeling';
  const cursor =
    fishingStage.kind === 'duel'
      ? 'dueling'
      : canCast && fishingStage.kind === 'idle'
        ? 'castable'
        : isClickablePond
          ? 'interactive'
          : '';

  return (
    <div ref={wrapRef} className="v2-pond-wrap" data-testid="v2-pond-canvas-wrap">
      <canvas
        ref={canvasRef}
        className={`v2-pond-canvas ${cursor}`}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handlePointerCancel}
      />
      {children}
    </div>
  );
}
