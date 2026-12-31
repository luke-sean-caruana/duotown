import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ReelBarProps, ReelLiveState } from '../types/components';
import { BOSS_RULE_BY_ID } from '../data/catalog';
import { RARITY_COLORS } from '../data/fish';
import {
  applySpacePump,
  computeReelRawStreak,
  createReelPhysicsState,
  stepReelPhysics,
  toReelLiveState,
  type ReelPhysicsConfig,
  type ReelPhysicsState,
} from '../game/reelPhysics';
import {
  DEFAULT_HOTKEYS,
  formatBindingPair,
  formatKeyCode,
  matchesHotkey,
  mouseEventToCode,
  type HotkeyMap,
} from '../systems/hotkeys';
import { PixelSprite } from './PixelSprite';

export interface ExtendedReelBarProps extends ReelBarProps {
  paused?: boolean;
  initialHolding?: boolean;
  hotkeys?: HotkeyMap;
}

type PumpFeedbackKind = 'none' | 'ok' | 'wrong' | 'snagged';

export function ReelBar({
  species,
  bossRuleId,
  sweetZoneBonus,
  turboActive,
  isMuted,
  paused = false,
  initialHolding = false,
  hotkeys = DEFAULT_HOTKEYS,
  onTensionChange,
  onReelStateChange,
  onSuccess,
  onSnap,
  onTickSound,
  onPumpSound,
}: ExtendedReelBarProps) {
  const initialConfig: ReelPhysicsConfig = {
    difficulty: species.reelDifficulty,
    behavior: species.reelBehavior,
    bossRuleId,
    sweetZoneBonus,
    turboActive,
  };

  const [view, setView] = useState<ReelLiveState>(() =>
    toReelLiveState(createReelPhysicsState(initialConfig), 0),
  );
  const [pumpFeedback, setPumpFeedback] = useState<PumpFeedbackKind>('none');

  // Input refs: track keyboard and pointer holds independently so most-recently-pressed wins
  const leftKeyHeldRef = useRef(false);
  const rightKeyHeldRef = useRef(false);
  const leftPtrHeldRef = useRef(false);
  const rightPtrHeldRef = useRef(false);
  const leftMouseHeldRef = useRef(false);
  const rightMouseHeldRef = useRef(false);
  const lastDirRef = useRef<-1 | 1>(1);

  const pausedRef = useRef(Boolean(paused));
  pausedRef.current = Boolean(paused);

  const hotkeysRef = useRef<HotkeyMap>(hotkeys);
  hotkeysRef.current = hotkeys;

  // Preserve initialHolding prop signature for compatibility
  const initialHoldingRef = useRef(Boolean(initialHolding));
  initialHoldingRef.current = Boolean(initialHolding);

  const finishedRef = useRef(false);
  const physicsRef = useRef<ReelPhysicsState | null>(null);
  const configRef = useRef<ReelPhysicsConfig>(initialConfig);
  const feedbackTimerRef = useRef<number | null>(null);

  const callbacksRef = useRef({
    onTensionChange,
    onReelStateChange,
    onSuccess,
    onSnap,
    onTickSound,
    onPumpSound,
    isMuted,
  });
  callbacksRef.current = {
    onTensionChange,
    onReelStateChange,
    onSuccess,
    onSnap,
    onTickSound,
    onPumpSound,
    isMuted,
  };

  const getPlayerPull = useCallback((): -1 | 0 | 1 => {
    const left =
      leftKeyHeldRef.current || leftPtrHeldRef.current || leftMouseHeldRef.current;
    const right =
      rightKeyHeldRef.current ||
      rightPtrHeldRef.current ||
      rightMouseHeldRef.current;
    if (left && right) return lastDirRef.current;
    if (left) return -1;
    if (right) return 1;
    return 0;
  }, []);

  const flashPump = useCallback((kind: 'ok' | 'wrong' | 'snagged') => {
    setPumpFeedback(kind);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(
      () => {
        setPumpFeedback('none');
        feedbackTimerRef.current = null;
      },
      kind === 'ok' ? 160 : 280,
    );
  }, []);

  const finishIfTerminalRef = useRef<(state: ReelPhysicsState) => boolean>(
    () => false,
  );
  finishIfTerminalRef.current = (state: ReelPhysicsState): boolean => {
    if (finishedRef.current) return true;
    if (state.outcome === 'caught') {
      finishedRef.current = true;
      callbacksRef.current.onTensionChange(0);
      callbacksRef.current.onSuccess(computeReelRawStreak(state));
      return true;
    }
    if (state.outcome === 'snapped') {
      finishedRef.current = true;
      callbacksRef.current.onTensionChange(0);
      callbacksRef.current.onSnap();
      return true;
    }
    return false;
  };

  const triggerPumpRef = useRef<() => void>(() => {});
  triggerPumpRef.current = () => {
    if (pausedRef.current || finishedRef.current) return;
    const current = physicsRef.current;
    if (!current) return;

    const pull = getPlayerPull();
    const res = applySpacePump(current, pull, configRef.current);
    physicsRef.current = res.nextState;

    if (res.reason !== 'cooldown' && !callbacksRef.current.isMuted) {
      callbacksRef.current.onPumpSound?.(
        res.pumped,
        res.nextState.progress / 100,
      );
    }

    if (res.pumped) {
      flashPump('ok');
      const live = toReelLiveState(res.nextState, pull);
      setView(live);
      callbacksRef.current.onReelStateChange?.(live);
      finishIfTerminalRef.current(res.nextState);
    } else if (res.reason === 'wrong_dir') {
      flashPump('wrong');
    } else if (res.reason === 'snagged') {
      flashPump('snagged');
    }
  };

  const triggerPump = useCallback(() => {
    triggerPumpRef.current();
  }, []);

  useEffect(() => {
    finishedRef.current = false;
    leftKeyHeldRef.current = false;
    rightKeyHeldRef.current = false;
    leftPtrHeldRef.current = false;
    rightPtrHeldRef.current = false;

    const config: ReelPhysicsConfig = {
      difficulty: species.reelDifficulty,
      behavior: species.reelBehavior,
      bossRuleId,
      sweetZoneBonus,
      turboActive,
    };
    configRef.current = config;

    const initialState = createReelPhysicsState(config);
    physicsRef.current = initialState;

    const initialLive = toReelLiveState(initialState, 0);
    setView(initialLive);
    callbacksRef.current.onReelStateChange?.(initialLive);

    const handleKeyDown = (e: KeyboardEvent) => {
      const hk = hotkeysRef.current;
      const isLeft = matchesHotkey(e.code, hk.pullLeft);
      const isRight = matchesHotkey(e.code, hk.pullRight);
      const isPump = matchesHotkey(e.code, hk.reelPump);

      if (
        isLeft ||
        isRight ||
        isPump ||
        e.code === 'Space' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      if (pausedRef.current || finishedRef.current) return;

      if (isLeft) {
        if (!leftKeyHeldRef.current) {
          leftKeyHeldRef.current = true;
          lastDirRef.current = -1;
        }
      } else if (isRight) {
        if (!rightKeyHeldRef.current) {
          rightKeyHeldRef.current = true;
          lastDirRef.current = 1;
        }
      } else if (isPump && !e.repeat) {
        triggerPumpRef.current();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const hk = hotkeysRef.current;
      if (matchesHotkey(e.code, hk.pullLeft)) {
        leftKeyHeldRef.current = false;
      } else if (matchesHotkey(e.code, hk.pullRight)) {
        rightKeyHeldRef.current = false;
      }
    };

    const mountedAt = performance.now();

    const handlePointerDown = (e: PointerEvent) => {
      if (pausedRef.current || finishedRef.current) return;
      const hk = hotkeysRef.current;
      const code = mouseEventToCode(e.button);
      const isLeft = matchesHotkey(code, hk.pullLeft);
      const isRight = matchesHotkey(code, hk.pullRight);
      const isPump = matchesHotkey(code, hk.reelPump);
      if (!isLeft && !isRight && !isPump) return;

      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="dialog"]')) return;
      if (e.button === 0) {
        if (target?.closest('button, a, input')) return;
        if (performance.now() - mountedAt < 120) return;
      }

      e.preventDefault();
      if (isLeft) {
        leftMouseHeldRef.current = true;
        lastDirRef.current = -1;
      } else if (isRight) {
        rightMouseHeldRef.current = true;
        lastDirRef.current = 1;
      } else if (isPump) {
        triggerPumpRef.current();
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const hk = hotkeysRef.current;
      const code = mouseEventToCode(e.button);
      if (matchesHotkey(code, hk.pullLeft)) {
        leftMouseHeldRef.current = false;
      }
      if (matchesHotkey(code, hk.pullRight)) {
        rightMouseHeldRef.current = false;
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (pausedRef.current || finishedRef.current) return;
      const hk = hotkeysRef.current;
      if (
        matchesHotkey('MouseRight', hk.pullLeft) ||
        matchesHotkey('MouseRight', hk.pullRight) ||
        matchesHotkey('MouseRight', hk.reelPump)
      ) {
        e.preventDefault();
      }
    };

    const handleAuxClick = (e: MouseEvent) => {
      if (pausedRef.current || finishedRef.current) return;
      const hk = hotkeysRef.current;
      const code = mouseEventToCode(e.button);
      if (
        matchesHotkey(code, hk.pullLeft) ||
        matchesHotkey(code, hk.pullRight) ||
        matchesHotkey(code, hk.reelPump)
      ) {
        e.preventDefault();
      }
    };

    const handleBlur = () => {
      leftKeyHeldRef.current = false;
      rightKeyHeldRef.current = false;
      leftPtrHeldRef.current = false;
      rightPtrHeldRef.current = false;
      leftMouseHeldRef.current = false;
      rightMouseHeldRef.current = false;
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('pointerdown', handlePointerDown, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('auxclick', handleAuxClick);
    window.addEventListener('blur', handleBlur);

    let rafId = 0;
    let lastTs = performance.now();
    let lastTickTime = lastTs;
    let lastTensionTime = lastTs;
    let lastEmitTime = lastTs;

    const step = (ts: number) => {
      if (finishedRef.current) return;

      if (pausedRef.current) {
        lastTs = ts;
        rafId = requestAnimationFrame(step);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const current = physicsRef.current;
      if (!current) return;

      const pull = getPlayerPull();
      const next = stepReelPhysics(current, dt, pull, config);
      physicsRef.current = next;

      const live = toReelLiveState(next, pull);

      // Periodic tick sound (~140ms) when actively counter-pulling
      if (ts - lastTickTime >= 140) {
        lastTickTime = ts;
        if (live.counterPulling && !callbacksRef.current.isMuted) {
          callbacksRef.current.onTickSound?.(true, next.progress / 100);
        }
      }

      // Throttled tension update (~50ms)
      if (ts - lastTensionTime >= 50) {
        lastTensionTime = ts;
        const tension = Math.max(
          0,
          Math.min(
            1,
            (live.counterPulling ? 0.62 : pull !== 0 ? 0.42 : 0.16) +
              (live.snagged ? 0.24 : 0) +
              (next.progress / 100) * 0.2,
          ),
        );
        callbacksRef.current.onTensionChange(tension);
      }

      // Emit live state & update React view cleanly (~30-60fps)
      if (ts - lastEmitTime >= 20 || next.outcome !== 'active') {
        lastEmitTime = ts;
        setView(live);
        callbacksRef.current.onReelStateChange?.(live);
      }

      if (finishIfTerminalRef.current(next)) {
        return;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      leftMouseHeldRef.current = false;
      rightMouseHeldRef.current = false;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('auxclick', handleAuxClick);
      window.removeEventListener('blur', handleBlur);
    };
  }, [
    species.id,
    species.reelDifficulty,
    species.reelBehavior,
    bossRuleId,
    sweetZoneBonus,
    turboActive,
  ]);

  const handlePullPointerDown =
    (dir: -1 | 1) => (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      if (pausedRef.current || finishedRef.current) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic pointer events
      }
      if (dir === -1) {
        leftPtrHeldRef.current = true;
      } else {
        rightPtrHeldRef.current = true;
      }
      lastDirRef.current = dir;
    };

  const handlePullPointerUp =
    (dir: -1 | 1) => (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      if (dir === -1) {
        leftPtrHeldRef.current = false;
      } else {
        rightPtrHeldRef.current = false;
      }
    };

  const handlePullPointerLeave =
    (dir: -1 | 1) => (e: React.PointerEvent<HTMLButtonElement>) => {
      let captured = false;
      try {
        captured = e.currentTarget.hasPointerCapture(e.pointerId);
      } catch {
        captured = false;
      }
      if (!captured) {
        if (dir === -1) {
          leftPtrHeldRef.current = false;
        } else {
          rightPtrHeldRef.current = false;
        }
      }
    };

  const requiredPull: -1 | 1 = view.fishDir === -1 ? 1 : -1;
  const isDanger = view.progress < 24 && !view.counterPulling;
  const fatiguePct = Math.round(
    Math.max(0, Math.min(1, view.fatigue)) * 100,
  );
  const progressPct = Math.max(0, Math.min(100, view.progress));
  const fishLeftPct = Math.max(6, Math.min(94, view.fishX * 100));

  const bossRule = bossRuleId ? BOSS_RULE_BY_ID[bossRuleId] : null;
  const rarityColor = RARITY_COLORS[species.rarity] ?? 'var(--rarity-common)';

  const leftActive = view.playerPull === -1;
  const rightActive = view.playerPull === 1;
  const leftRequired = requiredPull === -1 && !view.snagged;
  const rightRequired = requiredPull === 1 && !view.snagged;

  const leftKeyText = formatKeyCode(hotkeys.pullLeft.primary);
  const rightKeyText = formatKeyCode(hotkeys.pullRight.primary);
  const pumpHint = formatBindingPair(hotkeys.reelPump);
  const leftHint = formatBindingPair(hotkeys.pullLeft);
  const rightHint = formatBindingPair(hotkeys.pullRight);

  const statusPillBg = view.snagged
    ? 'var(--mult-red)'
    : view.counterPulling
      ? 'var(--emerald)'
      : 'var(--gold)';
  const statusPillColor = view.snagged ? '#ffffff' : '#08180e';
  const statusPillText = view.snagged
    ? 'Snagged!'
    : view.counterPulling
      ? `Countering — Tap ${pumpHint}!`
      : view.fishDir === -1
        ? `Hold ${rightHint}`
        : `Hold ${leftHint}`;

  const pumpLabel =
    pumpFeedback === 'wrong'
      ? 'Pull opposite!'
      : pumpFeedback === 'snagged'
        ? 'Snagged!'
        : `Tap ${pumpHint}`;

  return (
    <div
      data-tour="reel-controls"
      data-fish-dir={view.fishDir}
      data-player-pull={view.playerPull}
      data-counter-pulling={String(view.counterPulling)}
      data-reel-progress={Math.round(progressPct)}
      data-fatigue={fatiguePct}
      className="pixel-panel"
      style={{
        width: 'min(42rem, 94%)',
        padding: '0.5rem 0.7rem',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: '0.6rem',
        background: 'rgba(14, 25, 38, 0.95)',
        borderColor: isDanger
          ? 'var(--mult-red)'
          : 'var(--border-pixel-dark)',
      }}
    >
      {/* Left / Main Column */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '0.4rem',
        }}
      >
        {/* 1. Compact Status Header + Fish Fatigue Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            minHeight: '1.35rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.38rem',
              minWidth: 0,
              flexWrap: 'wrap',
            }}
          >
            <PixelSprite id="ui_hook" size={18} />
            <span
              className="font-display"
              style={{ fontSize: '0.74rem', color: rarityColor, whiteSpace: 'nowrap' }}
            >
              Hooked
            </span>
            <span
              style={{
                color: 'var(--text-muted)',
                fontSize: '1rem',
                whiteSpace: 'nowrap',
              }}
            >
              {species.reelBehavior}
            </span>
            {turboActive && (
              <span
                className="rarity-badge"
                style={{ background: 'var(--gold)', color: '#1b1100' }}
              >
                Turbo
              </span>
            )}
            {view.snagged && (
              <span
                className="rarity-badge"
                style={{ background: 'var(--mult-red)', color: '#ffffff' }}
              >
                Snag
              </span>
            )}
            {bossRule &&
              (bossRuleId === 'undertow' || bossRuleId === 'snag') && (
                <span
                  className="rarity-badge"
                  style={{
                    background: bossRule.badgeColor,
                    color: '#070e16',
                  }}
                >
                  {bossRule.name}
                </span>
              )}
          </div>

          {/* Fish Fatigue Meter */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.38rem',
              flexShrink: 0,
            }}
          >
            <span
              style={{
                fontSize: '0.94rem',
                color: 'var(--text-muted)',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              Tiredness {fatiguePct}%
            </span>
            <div
              className="pixel-surface"
              style={{
                width: '4.4rem',
                height: '0.55rem',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${fatiguePct}%`,
                  height: '100%',
                  background:
                    'linear-gradient(90deg, var(--emerald) 0%, var(--gold) 100%)',
                  transition: 'width 90ms linear',
                }}
              />
            </div>
          </div>
        </div>

        {/* 2. Pull Direction & Catch Window Track */}
        <div
          className="pixel-surface"
          style={{
            position: 'relative',
            minHeight: '3.2rem',
            padding: '0.28rem 0.55rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '0.2rem',
            overflow: 'hidden',
            borderColor: view.telegraphing
              ? 'var(--gold)'
              : view.snagged
                ? 'var(--mult-red)'
                : 'rgba(52, 78, 105, 0.5)',
            boxShadow: view.telegraphing
              ? 'inset 0 0 0 1px var(--gold)'
              : undefined,
          }}
        >
          {/* Top strip: Directional label + Counter-pull status pill */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
            }}
          >
            <span
              className="font-display"
              style={{
                fontSize: '0.68rem',
                color: view.telegraphing ? 'var(--gold)' : 'var(--text-main)',
                whiteSpace: 'nowrap',
              }}
            >
              {view.fishDir === -1
                ? '<<< Fish Pulling Left'
                : 'Fish Pulling Right >>>'}
            </span>

            <span
              className="font-display"
              style={{
                fontSize: '0.62rem',
                padding: '0.1rem 0.42rem',
                background: statusPillBg,
                color: statusPillColor,
                border: '1px solid #070e16',
                whiteSpace: 'nowrap',
                lineHeight: 1.2,
              }}
            >
              {statusPillText}
            </span>
          </div>

          {/* Bottom lane: Fish position track */}
          <div
            style={{
              position: 'relative',
              height: '1.35rem',
              width: '100%',
              backgroundImage:
                'repeating-linear-gradient(90deg, transparent 0 34px, rgba(92,124,157,0.16) 34px 36px)',
            }}
          >
            {/* Moving pixel fish marker */}
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: `${fishLeftPct}%`,
                transform: `translate(-50%, -50%) scaleX(${view.fishDir === -1 ? -1 : 1})`,
                width: '1.5rem',
                height: '1.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                filter: view.snagged ? 'grayscale(0.75)' : 'none',
              }}
            >
              <PixelSprite id={species.id} size={22} />
            </div>
          </div>
        </div>

        {/* 3. Control Row: 3 equal-height buttons */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1.35fr 1fr',
            gap: '0.45rem',
          }}
        >
          {/* Pull Left */}
          <button
            type="button"
            className={`pixel-btn ${
              leftActive && view.counterPulling
                ? 'pixel-btn-primary'
                : leftRequired
                  ? 'pixel-btn-gold'
                  : ''
            }`}
            onPointerDown={handlePullPointerDown(-1)}
            onPointerUp={handlePullPointerUp(-1)}
            onPointerCancel={handlePullPointerUp(-1)}
            onPointerLeave={handlePullPointerLeave(-1)}
            aria-label={`Pull Left (${leftKeyText})`}
            style={{
              minHeight: '2.3rem',
              padding: '0.28rem 0.45rem',
              fontSize: '0.68rem',
              touchAction: 'none',
              transform: leftActive ? 'translateY(2px)' : undefined,
            }}
          >
            ← Left ({leftKeyText})
          </button>

          {/* Tap Pump */}
          <button
            type="button"
            className={`pixel-btn ${
              pumpFeedback === 'wrong' || pumpFeedback === 'snagged'
                ? 'pixel-btn-red anim-shake'
                : view.counterPulling
                  ? 'pixel-btn-primary'
                  : 'pixel-btn-blue'
            }`}
            onPointerDown={(e) => {
              if (e.button === 0) {
                e.preventDefault();
                triggerPump();
              }
            }}
            onClick={(e) => {
              if (e.detail === 0) triggerPump();
            }}
            aria-label={`Tap ${pumpHint} to reel`}
            style={{
              minHeight: '2.3rem',
              padding: '0.28rem 0.45rem',
              fontSize: pumpHint.length > 8 ? '0.6rem' : '0.68rem',
              whiteSpace: 'nowrap',
              transform:
                pumpFeedback === 'ok' ? 'translateY(-2px)' : undefined,
            }}
          >
            {pumpLabel}
          </button>

          {/* Pull Right */}
          <button
            type="button"
            className={`pixel-btn ${
              rightActive && view.counterPulling
                ? 'pixel-btn-primary'
                : rightRequired
                  ? 'pixel-btn-gold'
                  : ''
            }`}
            onPointerDown={handlePullPointerDown(1)}
            onPointerUp={handlePullPointerUp(1)}
            onPointerCancel={handlePullPointerUp(1)}
            onPointerLeave={handlePullPointerLeave(1)}
            aria-label={`Pull Right (${rightKeyText})`}
            style={{
              minHeight: '2.3rem',
              padding: '0.28rem 0.45rem',
              fontSize: '0.68rem',
              touchAction: 'none',
              transform: rightActive ? 'translateY(2px)' : undefined,
            }}
          >
            Right ({rightKeyText}) →
          </button>
        </div>
      </div>

      {/* Right Column: Dedicated Vertical Catch Progress Bar */}
      <div
        className={isDanger ? 'anim-shake' : undefined}
        style={{
          width: '3.4rem',
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.18rem',
        }}
      >
        <span
          className="font-display"
          style={{
            fontSize: '0.56rem',
            color: 'var(--emerald)',
            lineHeight: 1,
          }}
        >
          Land
        </span>

        {/* Vertical pixel track */}
        <div
          className="pixel-surface"
          style={{
            position: 'relative',
            flex: 1,
            width: '1.8rem',
            minHeight: '4.4rem',
            overflow: 'hidden',
            borderColor:
              pumpFeedback === 'ok'
                ? 'var(--emerald)'
                : isDanger
                  ? 'var(--mult-red)'
                  : 'rgba(52, 78, 105, 0.5)',
          }}
        >
          {/* Bottom danger zone (0..24%) */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: '24%',
              background: 'rgba(201, 42, 56, 0.28)',
              borderTop: '2px solid rgba(201, 42, 56, 0.6)',
              pointerEvents: 'none',
            }}
          />

          {/* Fill rising from bottom 0% to top 100% */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: `${progressPct}%`,
              background:
                pumpFeedback === 'ok'
                  ? '#7dffb3'
                  : isDanger
                    ? 'var(--mult-red)'
                    : 'var(--emerald)',
              transition: 'background-color 90ms ease',
            }}
          />

          {/* Bobbing marker riding at progress% height */}
          <div
            style={{
              position: 'absolute',
              left: '50%',
              bottom: `${Math.max(8, Math.min(92, progressPct))}%`,
              transform: 'translate(-50%, 50%)',
              width: '1.1rem',
              height: '1.1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <PixelSprite id="ui_bobber" size={16} />
          </div>
        </div>

        <span
          className="font-display"
          style={{
            fontSize: '0.56rem',
            color: isDanger ? 'var(--mult-red)' : 'var(--text-dim)',
            lineHeight: 1,
          }}
        >
          Snap
        </span>

        <span
          className="font-display"
          style={{
            fontSize: '0.62rem',
            color: isDanger
              ? 'var(--mult-red)'
              : view.counterPulling
                ? 'var(--emerald)'
                : 'var(--text-main)',
            lineHeight: 1,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {Math.round(progressPct)}%
        </span>
      </div>
    </div>
  );
}

export default ReelBar;
