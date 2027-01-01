import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { PondFishEntity, RodId } from '../../types/game';
import type { ChampionId } from '../art/fishMatrices';
import { renderPondV2, type PondV2Fish, type PondV2RenderState } from '../art/pondV2Renderer';
import { V2_BOSS_BY_ID } from '../bosses/bosses';
import type { ActId, DreadTier, V2FishId, V2LocationId } from '../types/ids';
import type { BossFightState, FishingStage } from '../types/state';
import type { V2ReelLiveState } from '../types/ui';
import { getBossArchetype } from './nauticalCopy';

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
  onClickCast: (
    bobberX: number,
    bobberY: number,
    spotBonus: boolean,
    headSweetSpot: boolean,
    targetedSpeciesId?: V2FishId,
  ) => void;
  onClickJig?: () => void;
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

const SURFACE_RATIO = 0.25;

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
  onClickCast,
  onClickJig,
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

  // Main animation loop calling renderPondV2 + crisp pixel targeting/jig ripples
  useEffect(() => {
    let rafId = 0;
    const draw = (nowMs: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const cur = propsRef.current;
        const t = nowMs / 1000;
        const stage = cur.fishingStage;

        const fishList: PondV2Fish[] = cur.pondFish.map((f) => ({
          speciesId: f.speciesId,
          x: f.x,
          y: f.y,
          dir: f.dir,
          size: Math.max(16, canvas.height * 0.11 * f.size),
        }));

        let bobber: { x: number; y: number } | null = null;
        let hookedFishId: V2FishId | undefined;
        let championId: ChampionId | undefined;
        let waitJig: { bobberOffset: { dx: number; dy: number } } | undefined;

        if (stage.kind === 'casting' || stage.kind === 'waiting' || stage.kind === 'bite') {
          bobber = { x: stage.tx.bobberX, y: stage.tx.bobberY };
          if (stage.kind === 'waiting') {
            waitJig = { bobberOffset: stage.jig.bobberOffset };
          }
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
            (stage.kind === 'casting' || stage.kind === 'waiting') &&
            castSplashRef.current.prevStage === 'idle'
          ) {
            castSplashRef.current.atSec = t;
          } else if (stage.kind === 'idle') {
            castSplashRef.current.atSec = null;
          }
          castSplashRef.current.prevStage = stage.kind;
        }

        // Track hover position & snout sweet-spot lock during idle
        let hoverPos: { x: number; y: number } | null = null;
        let hoverSnoutLock = false;
        if (stage.kind === 'idle' && cur.canCast && hoverRef.current) {
          const hxNorm = hoverRef.current.x;
          const hyNorm = clamp(hoverRef.current.y, SURFACE_RATIO + 0.04, 0.92);
          hoverPos = { x: hxNorm, y: hyNorm };
          let bestDist = Infinity;
          for (const f of cur.pondFish) {
            const dist = Math.hypot(hxNorm - f.x, hyNorm - f.y);
            if (dist < 0.12 && dist < bestDist) {
              bestDist = dist;
              const headX = f.x + f.dir * 0.055;
              hoverSnoutLock = Math.hypot(hxNorm - headX, hyNorm - f.y) < 0.06;
            }
          }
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
          waitJig,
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
          hoverPos,
          hoverSnoutLock,
          castSplashAtSec: castSplashRef.current.atSec,
          biteActive: stage.kind === 'bite',
          reducedMotion,
        };

        renderPondV2(ctx, renderState, t);

        const w = canvas.width;
        const h = canvas.height;
        const surfaceY = Math.round(h * SURFACE_RATIO);

        // Wait jigging ripple rings converging onto bobber
        if (stage.kind === 'waiting' && bobber) {
          const { jig } = stage;
          const bx = Math.round(clamp(bobber.x + jig.bobberOffset.dx * 0.005, 0.05, 0.95) * w);
          const by = Math.round(
            Math.max(
              surfaceY + 4,
              clamp(bobber.y + jig.bobberOffset.dy * 0.005, SURFACE_RATIO + 0.03, 0.94) * h,
            ),
          );
          const distMs = jig.nextPulseAtMs - jig.elapsedMs;
          const ratio = clamp(distMs / Math.max(1, jig.pulseIntervalMs), 0, 1);
          const inWindow = Math.abs(distMs) <= jig.pulseWindowMs / 2;

          ctx.save();
          ctx.strokeStyle = inWindow ? '#7ef9e8' : '#f0b824';
          ctx.lineWidth = inWindow ? 2 : 1;
          const rx = Math.round(6 + ratio * 24);
          const ry = Math.round(3 + ratio * 11);
          ctx.beginPath();
          ctx.ellipse(bx, by + 2, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();

          // Inner sweet target ring
          ctx.strokeStyle = inWindow ? '#ffffff' : 'rgba(126, 249, 232, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(bx, by + 2, 7, 3.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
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

    // LMB click on pond during waiting jigs the ripple
    if (fishingStage.kind === 'waiting') {
      e.preventDefault();
      onClickJig?.();
      return;
    }

    // LMB click on pond during bite sets the hook immediately
    if (fishingStage.kind === 'bite') {
      e.preventDefault();
      onClickHookBite?.();
      return;
    }

    if (!canCast || fishingStage.kind !== 'idle') return;
    const pos = toNormalized(e);
    const bobberY = clamp(pos.y, SURFACE_RATIO + 0.04, 0.92);

    let spotBonus = false;
    let headSweetSpot = false;
    let targetedSpeciesId: V2FishId | undefined;
    let bestDist = Infinity;

    for (const fish of pondFish) {
      const dx = pos.x - fish.x;
      const dy = bobberY - fish.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.12 && dist < bestDist) {
        bestDist = dist;
        spotBonus = true;
        targetedSpeciesId = fish.speciesId;
        const headX = fish.x + fish.dir * 0.055;
        if (Math.hypot(pos.x - headX, bobberY - fish.y) < 0.06) {
          headSweetSpot = true;
        }
      }
    }

    onClickCast(pos.x, bobberY, spotBonus, headSweetSpot, targetedSpeciesId);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button === 0) {
      onReelPumpUp?.();
    }
  };

  const handlePointerCancel = () => {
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
