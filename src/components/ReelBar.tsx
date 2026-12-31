import React, { useEffect, useRef, useState } from 'react';
import type { ReelBarProps } from '../types/components';
import { BOSS_RULE_BY_ID } from '../data/catalog';
import { RARITY_COLORS } from '../data/fish';
import { PixelSprite } from './PixelSprite';

interface ReelSnapshot {
  bobberPos: number; // 0..1
  sweetCenter: number; // 0..1
  sweetWidth: number; // 0.14..0.56
  progress: number; // 0..100
  inSweet: boolean;
  holding: boolean;
  snagged: boolean;
  flawless: boolean;
}

export interface ExtendedReelBarProps extends ReelBarProps {
  paused?: boolean;
  initialHolding?: boolean;
}

const STARTING_PROGRESS = 32;
const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function ReelBar({
  species,
  bossRuleId,
  sweetZoneBonus,
  turboActive,
  isMuted,
  paused = false,
  initialHolding = false,
  onTensionChange,
  onSuccess,
  onSnap,
  onTickSound,
}: ExtendedReelBarProps) {
  const baseWidth = Math.max(
    0.16,
    0.34 - (species.reelDifficulty - 1) * 0.017,
  );
  const initialSweetWidth = Math.max(
    0.14,
    Math.min(0.56, baseWidth + sweetZoneBonus + (turboActive ? 0.08 : 0)),
  );

  const [view, setView] = useState<ReelSnapshot>({
    bobberPos: 0.5,
    sweetCenter: 0.5,
    sweetWidth: initialSweetWidth,
    progress: STARTING_PROGRESS,
    inSweet: true,
    holding: Boolean(initialHolding),
    snagged: false,
    flawless: false,
  });

  const holdingRef = useRef(Boolean(initialHolding));
  const initialHoldingRef = useRef(Boolean(initialHolding));
  initialHoldingRef.current = Boolean(initialHolding);
  const pausedRef = useRef(Boolean(paused));
  pausedRef.current = Boolean(paused);
  const finishedRef = useRef(false);

  // Keep latest callbacks in refs so RAF loop stays stable
  const callbacksRef = useRef({
    onTensionChange,
    onSuccess,
    onSnap,
    onTickSound,
    isMuted,
  });
  callbacksRef.current = {
    onTensionChange,
    onSuccess,
    onSnap,
    onTickSound,
    isMuted,
  };

  useEffect(() => {
    finishedRef.current = false;
    holdingRef.current = initialHoldingRef.current;

    const sweetWidth = initialSweetWidth;
    const halfW = sweetWidth / 2;
    const minCenter = halfW + 0.02;
    const maxCenter = 1 - halfW - 0.02;

    const state = {
      bobberPos: 0.5,
      bobberVel: 0,
      sweetCenter: 0.5,
      sweetVel: 0.16,
      sweetTarget: 0.5,
      aiTimer: 0.45,
      elapsed: 0,
      progress: STARTING_PROGRESS,
      sweetStreak: 0,
      bestSweetStreak: 0,
      ticksTotal: 0,
      ticksInSweet: 0,
      snagTimer: 1.9,
      snagLockRemaining: 0,
      lastTickTime: 0,
      lastTensionTime: 0,
    };

    const diff = species.reelDifficulty;
    const isUndertow = bossRuleId === 'undertow';
    const isSnagBoss = bossRuleId === 'snag';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        holdingRef.current = true;
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        holdingRef.current = false;
      }
    };
    const handleBlur = () => {
      holdingRef.current = false;
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp, { passive: false });
    window.addEventListener('blur', handleBlur);

    let rafId = 0;
    let lastTs = performance.now();

    const step = (ts: number) => {
      if (finishedRef.current) return;

      if (pausedRef.current) {
        lastTs = ts;
        rafId = requestAnimationFrame(step);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      state.elapsed += dt;

      // Boss Snag rule: periodic brief line lock
      if (isSnagBoss) {
        if (state.snagLockRemaining > 0) {
          state.snagLockRemaining = Math.max(0, state.snagLockRemaining - dt);
        } else {
          state.snagTimer -= dt;
          if (state.snagTimer <= 0) {
            state.snagLockRemaining = 0.34;
            state.snagTimer = 2.2 + Math.random() * 1.1;
          }
        }
      }

      const snagged = state.snagLockRemaining > 0;

      // Update bobber physics
      const pullAccel = turboActive ? 2.55 : 2.25;
      const dragAccel = -1.92;
      const undertowAccel = isUndertow ? -0.44 : 0;

      if (snagged) {
        // Line snagged: heavily damped movement
        state.bobberVel *= Math.pow(0.08, dt);
      } else {
        const accel =
          (holdingRef.current ? pullAccel : dragAccel) + undertowAccel;
        state.bobberVel += accel * dt;
        state.bobberVel *= Math.pow(0.28, dt); // smooth water damping
        const maxVel = 0.92;
        state.bobberVel = Math.max(-maxVel, Math.min(maxVel, state.bobberVel));
      }

      state.bobberPos += state.bobberVel * dt;
      if (state.bobberPos < 0.02) {
        state.bobberPos = 0.02;
        state.bobberVel = Math.max(0, -state.bobberVel * 0.25);
      } else if (state.bobberPos > 0.98) {
        state.bobberPos = 0.98;
        state.bobberVel = Math.min(0, -state.bobberVel * 0.25);
      }

      // Update sweet-zone fish tug physics by species.reelBehavior
      const speedScale = 0.72 + diff * 0.095;
      switch (species.reelBehavior) {
        case 'calm': {
          const span = (maxCenter - minCenter) * 0.36;
          state.sweetCenter =
            0.5 + Math.sin(state.elapsed * 1.25 * speedScale) * span;
          break;
        }
        case 'darting': {
          state.aiTimer -= dt;
          if (state.aiTimer <= 0) {
            state.sweetTarget =
              minCenter + Math.random() * (maxCenter - minCenter);
            state.aiTimer = Math.max(0.42, 1.15 - diff * 0.055);
          }
          const delta = state.sweetTarget - state.sweetCenter;
          state.sweetCenter +=
            delta * Math.min(1, dt * (3.6 + diff * 0.25));
          break;
        }
        case 'thrashing': {
          state.aiTimer -= dt;
          if (state.aiTimer <= 0) {
            const dir = Math.random() < 0.5 ? -1 : 1;
            state.sweetVel = dir * (0.28 + diff * 0.042);
            state.aiTimer = Math.max(0.28, 0.7 - diff * 0.03);
          }
          state.sweetCenter += state.sweetVel * dt;
          if (state.sweetCenter <= minCenter) {
            state.sweetCenter = minCenter;
            state.sweetVel = Math.abs(state.sweetVel);
          } else if (state.sweetCenter >= maxCenter) {
            state.sweetCenter = maxCenter;
            state.sweetVel = -Math.abs(state.sweetVel);
          }
          break;
        }
        case 'heavy': {
          const heavyMax = Math.min(maxCenter, 0.68);
          const mid = (minCenter + heavyMax) * 0.5;
          const amp = (heavyMax - minCenter) * 0.45;
          state.sweetCenter =
            mid + Math.sin(state.elapsed * 0.95 * speedScale) * amp;
          break;
        }
        case 'erratic': {
          state.aiTimer -= dt;
          if (state.aiTimer <= 0) {
            state.sweetTarget =
              minCenter + Math.random() * (maxCenter - minCenter);
            state.aiTimer = Math.max(0.26, 0.62 - diff * 0.028);
          }
          const surge = 1 + 0.45 * Math.sin(state.elapsed * 5.2);
          const delta = state.sweetTarget - state.sweetCenter;
          state.sweetCenter +=
            delta * Math.min(1, dt * (3.2 + diff * 0.28) * surge);
          break;
        }
      }

      state.sweetCenter = Math.max(
        minCenter,
        Math.min(maxCenter, state.sweetCenter),
      );

      // Generous 0.022 forgiveness margin on sweet zone
      const inSweet =
        Math.abs(state.bobberPos - state.sweetCenter) <= halfW + 0.022;

      // Progress fill / drain
      const fillRate =
        (turboActive ? 38 : 28) - (diff - 1) * 0.95;
      const drainRate = 10.5 + (diff - 1) * 1.15;

      if (inSweet) {
        state.progress = Math.min(100, state.progress + fillRate * dt);
      } else {
        state.progress = Math.max(0, state.progress - drainRate * dt);
      }

      // Periodic audio tick (~90ms)
      if (ts - state.lastTickTime >= 90) {
        state.lastTickTime = ts;
        state.ticksTotal += 1;
        if (inSweet) {
          state.ticksInSweet += 1;
          state.sweetStreak += 1;
          if (state.sweetStreak > state.bestSweetStreak) {
            state.bestSweetStreak = state.sweetStreak;
          }
        } else {
          state.sweetStreak = 0;
        }
        if (!callbacksRef.current.isMuted) {
          callbacksRef.current.onTickSound?.(inSweet, state.progress / 100);
        }
      }

      // Throttled tension reporting (~50ms)
      if (ts - state.lastTensionTime >= 50) {
        state.lastTensionTime = ts;
        const tension = Math.max(
          0,
          Math.min(
            1,
            (holdingRef.current ? 0.45 : 0.15) +
              state.bobberPos * 0.35 +
              (inSweet ? 0.15 : 0),
          ),
        );
        callbacksRef.current.onTensionChange(tension);
      }

      const flawless =
        state.ticksInSweet / Math.max(1, state.ticksTotal) >= 0.9 &&
        state.progress > 65;

      setView({
        bobberPos: state.bobberPos,
        sweetCenter: state.sweetCenter,
        sweetWidth,
        progress: state.progress,
        inSweet,
        holding: holdingRef.current,
        snagged,
        flawless,
      });

      if (state.progress >= 100) {
        finishedRef.current = true;
        callbacksRef.current.onTensionChange(0);
        const effectiveStreak = Math.max(
          state.bestSweetStreak,
          Math.round((state.ticksInSweet / Math.max(1, state.ticksTotal)) * 38),
        );
        callbacksRef.current.onSuccess(effectiveStreak);
        return;
      }

      if (state.progress <= 0) {
        finishedRef.current = true;
        callbacksRef.current.onTensionChange(0);
        callbacksRef.current.onSnap();
        return;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [
    species.id,
    species.reelDifficulty,
    species.reelBehavior,
    bossRuleId,
    initialSweetWidth,
    turboActive,
  ]);

  const isWarning = view.progress < 24 && !view.inSweet;
  const sweetLeftPct = (view.sweetCenter - view.sweetWidth / 2) * 100;
  const sweetWidthPct = view.sweetWidth * 100;
  const bobberLeftPct = view.bobberPos * 100;
  const progressOffset =
    RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(100, view.progress)) / 100);

  const bossRule = bossRuleId ? BOSS_RULE_BY_ID[bossRuleId] : null;
  const rarityColor = RARITY_COLORS[species.rarity] ?? 'var(--rarity-common)';

  const handlePressStart = (e: React.PointerEvent) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    holdingRef.current = true;
  };

  const handlePressEnd = (e: React.PointerEvent) => {
    e.preventDefault();
    holdingRef.current = false;
  };

  return (
    <div
      className={`pixel-panel ${isWarning ? 'anim-shake' : ''}`}
      style={{
        width: 'min(640px, 94%)',
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        background: 'rgba(14, 25, 38, 0.94)',
        borderColor: isWarning ? 'var(--mult-red)' : 'var(--border-pixel-dark)',
      }}
    >
      {/* Top status row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <PixelSprite id="ui_hook" size={22} />
          <span
            className="font-display"
            style={{ fontSize: 13, color: rarityColor }}
          >
            HOOKED!
          </span>
          <span style={{ color: 'var(--text-muted)', fontSize: 18 }}>
            {species.reelBehavior} fight
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {turboActive && (
            <span
              className="rarity-badge"
              style={{ background: 'var(--gold)', color: '#1b1100' }}
            >
              TURBO
            </span>
          )}
          {view.snagged && (
            <span
              className="rarity-badge"
              style={{ background: 'var(--mult-red)', color: '#fff' }}
            >
              SNAG!
            </span>
          )}
          {bossRule && (bossRuleId === 'undertow' || bossRuleId === 'snag') && (
            <span
              className="rarity-badge"
              style={{ background: bossRule.badgeColor, color: '#070e16' }}
            >
              {bossRule.name}
            </span>
          )}
          <span
            className="font-display"
            style={{
              fontSize: 13,
              color: isWarning
                ? 'var(--mult-red)'
                : view.inSweet
                  ? 'var(--emerald)'
                  : 'var(--text-main)',
              minWidth: 46,
              textAlign: 'right',
            }}
          >
            {Math.round(view.progress)}%
          </span>
        </div>
      </div>

      {/* Main horizontal tension track + circular REEL button */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {/* Tension Track */}
          <div
            className="pixel-panel-deep"
            style={{
              position: 'relative',
              height: 40,
              overflow: 'hidden',
              background: '#08131f',
            }}
          >
            {/* Subtle water tick marks */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundImage:
                  'repeating-linear-gradient(90deg, transparent 0 38px, rgba(92,124,157,0.16) 38px 40px)',
                pointerEvents: 'none',
              }}
            />

            {/* Sweet Zone Bar */}
            <div
              style={{
                position: 'absolute',
                top: 3,
                bottom: 3,
                left: `${sweetLeftPct}%`,
                width: `${sweetWidthPct}%`,
                background: view.inSweet
                  ? 'linear-gradient(180deg, #ffe26a 0%, #ffc312 100%)'
                  : 'linear-gradient(180deg, #e0a619 0%, #a87400 100%)',
                border: '2px solid #070e16',
                boxShadow: view.inSweet
                  ? 'inset 0 2px 0 rgba(255,255,255,0.55), 0 0 0 2px rgba(46,213,115,0.75)'
                  : 'inset 0 2px 0 rgba(255,255,255,0.28)',
              }}
            />

            {/* Moving Bobber Indicator */}
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: `${bobberLeftPct}%`,
                transform: 'translate(-50%, -50%)',
                width: 28,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                filter: view.snagged ? 'grayscale(0.7)' : 'none',
              }}
            >
              <PixelSprite id="ui_bobber" size={28} />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 16,
              color: 'var(--text-muted)',
            }}
          >
            <span>Hold SPACE or REEL to pull right</span>
            <span
              style={{
                color: isWarning
                  ? 'var(--mult-red)'
                  : view.flawless || view.inSweet
                    ? 'var(--emerald)'
                    : 'var(--text-dim)',
              }}
            >
              {isWarning
                ? 'Line snapping!'
                : view.flawless
                  ? 'Flawless!'
                  : view.inSweet
                    ? 'In sweet zone'
                    : 'Keep bobber on gold'}
            </span>
          </div>
        </div>

        {/* Chunky Circular REEL Button with SVG Progress Ring */}
        <button
          type="button"
          onPointerDown={handlePressStart}
          onPointerUp={handlePressEnd}
          onPointerCancel={handlePressEnd}
          onPointerLeave={handlePressEnd}
          aria-label="Hold to reel"
          style={{
            position: 'relative',
            width: 86,
            height: 86,
            flexShrink: 0,
            borderRadius: '50%',
            background: view.holding
              ? 'var(--gold)'
              : isWarning
                ? 'var(--mult-red)'
                : 'var(--emerald)',
            border: '4px solid var(--border-pixel-dark)',
            boxShadow: view.holding
              ? 'inset 0 3px 0 rgba(0,0,0,0.3), 0 1px 0 rgba(0,0,0,0.5)'
              : 'inset 0 3px 0 rgba(255,255,255,0.35), inset 0 -4px 0 rgba(0,0,0,0.35), 0 4px 0 rgba(0,0,0,0.55)',
            transform: view.holding ? 'translateY(3px)' : 'translateY(0)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            touchAction: 'none',
            padding: 0,
          }}
        >
          <svg
            width={82}
            height={82}
            viewBox="0 0 82 82"
            style={{
              position: 'absolute',
              inset: -2,
              transform: 'rotate(-90deg)',
              pointerEvents: 'none',
            }}
          >
            <circle
              cx={41}
              cy={41}
              r={RING_RADIUS}
              fill="none"
              stroke="rgba(7, 14, 22, 0.45)"
              strokeWidth={6}
            />
            <circle
              cx={41}
              cy={41}
              r={RING_RADIUS}
              fill="none"
              stroke={
                isWarning
                  ? '#ffffff'
                  : view.inSweet
                    ? '#fff5b8'
                    : '#d7e6f5'
              }
              strokeWidth={6}
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={progressOffset}
            />
          </svg>
          <span
            className="font-display"
            style={{
              position: 'relative',
              zIndex: 1,
              fontSize: 13,
              color: isWarning ? '#ffffff' : '#071c10',
              letterSpacing: '0.04em',
            }}
          >
            REEL
          </span>
        </button>
      </div>
    </div>
  );
}

export default ReelBar;
