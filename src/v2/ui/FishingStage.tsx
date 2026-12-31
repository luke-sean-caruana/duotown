import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatKeyCode, matchesHotkey, type HotkeyMap } from '../../systems/hotkeys';
import type { CastTier } from '../../types/game';
import {
  getActiveBossPhaseSpec,
  MINI_BOSS_BY_ID,
  V2_BOSS_BY_ID,
} from '../bosses/bosses';
import { V2_FAMILY_LABELS, V2_TRAIT_LABELS } from '../content/registry';
import { getV2CastTierCost } from '../engine/index';
import { getWaitJigBonuses } from '../fishing/jigging';
import { HOLD_PUMP_COOLDOWN, toV2ReelLiveState } from '../fishing/reelPhysics';
import { actForTide } from '../narrative/campaign';
import type { TackleSkillId, V2FishId } from '../types/ids';
import type { FishingStage as FishingStageState, V2RunState } from '../types/state';
import { PondCanvasV2 } from './PondCanvasV2';
import { ReelBarV2 } from './ReelBarV2';
import { V2Sprite } from './V2Sprite';

export interface FishingStageProps {
  run: V2RunState;
  stage: FishingStageState;
  hotkeys: HotkeyMap;
  holdToPump: boolean;
  modalOpen: boolean;
  mechanicBanner?: string | null;
  onDismissMechanicBanner?: () => void;
  onToggleHoldToPump: () => void;
  onUseChum: () => void;
  onStartCast: (
    tier: CastTier,
    bobberX: number,
    bobberY: number,
    spotBonus: boolean,
    headSweetSpot: boolean,
    targetedSpeciesId?: V2FishId,
  ) => void;
  onJigTap: () => void;
  onHookBite: () => void;
  onTickWait: (dtMs: number) => void;
  onTickReel: (params: {
    dtSec: number;
    pull: -1 | 0 | 1;
    depthInput: -1 | 0 | 1;
    pointerDepthY?: number | null;
    brakeHeld: boolean;
    parryPressed: boolean;
    pumpPressed: boolean;
    skillPressed?: TackleSkillId | null;
  }) => void;
  onBailCast: () => void;
  onCollectCatch: () => void;
  onTensionChange?: (tension: number) => void;
}

const CAST_TIERS: readonly CastTier[] = [1, 2, 3];
const INK_WIGGLE_CLEAR_COUNT = 3;

function formatPearls(count: number): string {
  return `${count} ${count === 1 ? 'Pearl' : 'Pearls'}`;
}

export function FishingStage({
  run,
  stage,
  hotkeys,
  holdToPump,
  modalOpen,
  mechanicBanner,
  onDismissMechanicBanner,
  onToggleHoldToPump,
  onUseChum,
  onStartCast,
  onJigTap,
  onHookBite,
  onTickWait,
  onTickReel,
  onBailCast,
  onCollectCatch,
  onTensionChange,
}: FishingStageProps) {
  const [castTier, setCastTier] = useState<CastTier>(1);
  const [visibleSteps, setVisibleSteps] = useState(0);
  const [inkWiggles, setInkWiggles] = useState(0);

  // Live input refs for 60fps reeling loop without re-binding RAF
  const keyPullLeftRef = useRef(false);
  const keyPullRightRef = useRef(false);
  const pointerPullRef = useRef<-1 | 0 | 1>(0);
  const depthUpRef = useRef(false);
  const depthDownRef = useRef(false);
  const pointerDepthYRef = useRef<number | null>(null);
  const keyBrakeRef = useRef(false);
  const pointerBrakeRef = useRef(false);
  const pumpQueuedRef = useRef(false);
  const pumpHeldRef = useRef(false);
  const holdPumpAccumRef = useRef(0);
  const parryQueuedRef = useRef(false);
  const skillQueuedRef = useRef<TackleSkillId | null>(null);

  // Ink A/D wiggle tracker (per ink cloud sequence)
  const inkSeqRef = useRef(0);
  const inkWiggleCountRef = useRef(0);
  const lastNonZeroPullRef = useRef<-1 | 0 | 1>(0);

  const stageRef = useRef(stage);
  stageRef.current = stage;
  const hotkeysRef = useRef(hotkeys);
  hotkeysRef.current = hotkeys;
  const holdToPumpRef = useRef(holdToPump);
  holdToPumpRef.current = holdToPump;
  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;

  const act = actForTide(run.tide);
  const canCast = stage.kind === 'idle' && run.castsRemaining > 0 && !modalOpen;

  const clearHeldInputs = useCallback(() => {
    keyPullLeftRef.current = false;
    keyPullRightRef.current = false;
    pointerPullRef.current = 0;
    depthUpRef.current = false;
    depthDownRef.current = false;
    pointerDepthYRef.current = null;
    keyBrakeRef.current = false;
    pointerBrakeRef.current = false;
    pumpQueuedRef.current = false;
    pumpHeldRef.current = false;
    holdPumpAccumRef.current = 0;
    parryQueuedRef.current = false;
    skillQueuedRef.current = null;
  }, []);

  const clearPointerHolds = useCallback(() => {
    pointerPullRef.current = 0;
    pointerBrakeRef.current = false;
    pumpHeldRef.current = false;
    holdPumpAccumRef.current = 0;
  }, []);

  const getTierAffordable = useCallback(
    (tier: CastTier) => {
      const cost = getV2CastTierCost(tier, run.rodId);
      return run.money >= cost.money && run.line.durability > cost.lineWear;
    },
    [run.line.durability, run.money, run.rodId],
  );

  // Fall back to tier 1 if current tier is no longer affordable
  useEffect(() => {
    if (castTier > 1 && !getTierAffordable(castTier)) {
      setCastTier(1);
    }
  }, [castTier, getTierAffordable]);

  // Quick Cast (Space) targets nearest shadow for spotBonus but requires mouse aim for headSweetSpot
  const handleQuickCast = useCallback(() => {
    if (!canCast) return;
    const tier: CastTier = getTierAffordable(castTier) ? castTier : 1;
    const targetFish = run.pondFish[0];
    const bobberX = targetFish
      ? Math.max(0.15, Math.min(0.85, targetFish.x + targetFish.dir * 0.04))
      : 0.5;
    const bobberY = targetFish ? Math.max(0.32, Math.min(0.84, targetFish.y)) : 0.55;
    onStartCast(tier, bobberX, bobberY, Boolean(targetFish), false, targetFish?.speciesId);
  }, [canCast, castTier, getTierAffordable, onStartCast, run.pondFish]);

  // Reset reveal step cascade whenever a new catch is revealed
  const revealUid = stage.kind === 'reveal' ? stage.caught.uid : null;
  const totalRevealSteps = stage.kind === 'reveal' ? stage.breakdown.steps.length : 0;

  useEffect(() => {
    if (!revealUid) {
      setVisibleSteps(0);
      return;
    }
    setVisibleSteps(1);
    if (totalRevealSteps <= 1) return;
    const timer = window.setInterval(() => {
      setVisibleSteps((cur) => {
        if (cur >= totalRevealSteps) {
          window.clearInterval(timer);
          return cur;
        }
        return cur + 1;
      });
    }, 150);
    return () => window.clearInterval(timer);
  }, [revealUid, totalRevealSteps]);

  // Reset held reel keys when leaving reeling stage or when a modal opens
  useEffect(() => {
    if (stage.kind !== 'reeling' || modalOpen) {
      clearHeldInputs();
      if (stage.kind !== 'reeling') {
        inkSeqRef.current = 0;
        inkWiggleCountRef.current = 0;
        lastNonZeroPullRef.current = 0;
        setInkWiggles(0);
        onTensionChange?.(0);
      }
    }
  }, [stage.kind, modalOpen, clearHeldInputs, onTensionChange]);

  // Clear stuck inputs on window blur, tab hide, or global pointerup/pointercancel
  useEffect(() => {
    const onBlur = () => clearHeldInputs();
    const onVisibility = () => {
      if (document.hidden) clearHeldInputs();
    };
    const onWindowPointerUp = () => clearPointerHolds();

    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
    };
  }, [clearHeldInputs, clearPointerHolds]);

  // Keyboard bindings for idle, waiting, bite, reeling, reveal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpenRef.current) return;
      const curStage = stageRef.current;
      const hk = hotkeysRef.current;

      if (curStage.kind === 'idle') {
        if (!e.repeat && matchesHotkey(e.code, hk.castHook)) {
          e.preventDefault();
          handleQuickCast();
        } else if (!e.repeat && matchesHotkey(e.code, hk.useChum)) {
          e.preventDefault();
          if (run.chumRemaining > 0) onUseChum();
        } else if (matchesHotkey(e.code, hk.bet1)) {
          setCastTier(1);
        } else if (matchesHotkey(e.code, hk.bet2) && getTierAffordable(2)) {
          setCastTier(2);
        } else if (matchesHotkey(e.code, hk.bet3) && getTierAffordable(3)) {
          setCastTier(3);
        }
        return;
      }

      if (curStage.kind === 'waiting') {
        if (!e.repeat && (e.code === 'Space' || matchesHotkey(e.code, hk.castHook))) {
          e.preventDefault();
          onJigTap();
        }
        return;
      }

      if (curStage.kind === 'bite') {
        if (!e.repeat && (e.code === 'Space' || matchesHotkey(e.code, hk.castHook))) {
          e.preventDefault();
          onHookBite();
        }
        return;
      }

      if (curStage.kind === 'reveal') {
        if (!e.repeat && (e.code === 'Space' || e.code === 'Enter')) {
          e.preventDefault();
          if (visibleSteps < curStage.breakdown.steps.length) {
            setVisibleSteps(curStage.breakdown.steps.length);
          } else {
            onCollectCatch();
          }
        }
        return;
      }

      if (curStage.kind === 'reeling') {
        if (matchesHotkey(e.code, hk.pullLeft)) {
          e.preventDefault();
          keyPullLeftRef.current = true;
        } else if (matchesHotkey(e.code, hk.pullRight)) {
          e.preventDefault();
          keyPullRightRef.current = true;
        } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
          e.preventDefault();
          depthUpRef.current = true;
          pointerDepthYRef.current = null;
        } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
          e.preventDefault();
          depthDownRef.current = true;
          pointerDepthYRef.current = null;
        } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          keyBrakeRef.current = true;
        } else if (matchesHotkey(e.code, hk.reelPump)) {
          e.preventDefault();
          // Guard with !e.repeat so Space held during bite never carries into pumpHeldRef
          if (!e.repeat) {
            pumpQueuedRef.current = true;
            pumpHeldRef.current = true;
          }
        } else if (!e.repeat && e.code === 'KeyF') {
          e.preventDefault();
          parryQueuedRef.current = true;
        } else if (!e.repeat && e.code === 'KeyQ') {
          e.preventDefault();
          skillQueuedRef.current = 'anchor';
        } else if (!e.repeat && e.code === 'KeyE') {
          e.preventDefault();
          skillQueuedRef.current = 'sonar';
        } else if (!e.repeat && e.code === 'KeyR') {
          e.preventDefault();
          skillQueuedRef.current = 'harpoon';
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const hk = hotkeysRef.current;
      if (matchesHotkey(e.code, hk.pullLeft)) keyPullLeftRef.current = false;
      if (matchesHotkey(e.code, hk.pullRight)) keyPullRightRef.current = false;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') depthUpRef.current = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') depthDownRef.current = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keyBrakeRef.current = false;
      if (matchesHotkey(e.code, hk.reelPump)) {
        pumpHeldRef.current = false;
        holdPumpAccumRef.current = 0;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    getTierAffordable,
    handleQuickCast,
    onCollectCatch,
    onHookBite,
    onJigTap,
    onUseChum,
    run.chumRemaining,
    visibleSteps,
  ]);

  // Fixed-bound simulation RAF loop for waiting, bite, and reeling
  useEffect(() => {
    if (stage.kind !== 'waiting' && stage.kind !== 'bite' && stage.kind !== 'reeling') {
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dtMs = Math.min(50, Math.max(1, now - lastTs));
      lastTs = now;

      if (!modalOpenRef.current) {
        const cur = stageRef.current;
        if (cur.kind === 'waiting' || cur.kind === 'bite') {
          onTickWait(dtMs);
        } else if (cur.kind === 'reeling') {
          const dtSec = dtMs / 1000;
          const keyPull: -1 | 0 | 1 =
            keyPullLeftRef.current && !keyPullRightRef.current
              ? -1
              : keyPullRightRef.current && !keyPullLeftRef.current
                ? 1
                : 0;
          const pull: -1 | 0 | 1 = pointerPullRef.current !== 0 ? pointerPullRef.current : keyPull;
          const depthInput: -1 | 0 | 1 =
            depthUpRef.current && !depthDownRef.current
              ? -1
              : depthDownRef.current && !depthUpRef.current
                ? 1
                : 0;
          const brakeHeld = keyBrakeRef.current || pointerBrakeRef.current;

          // Track A/D wiggle to wipe Ink smear on Tide 7+
          if (cur.reel.move.inkRemaining > 0) {
            if (cur.reel.inkSeq !== inkSeqRef.current) {
              inkSeqRef.current = cur.reel.inkSeq;
              inkWiggleCountRef.current = 0;
              lastNonZeroPullRef.current = pull;
              setInkWiggles(0);
            } else if (pull !== 0) {
              if (lastNonZeroPullRef.current !== 0 && pull !== lastNonZeroPullRef.current) {
                inkWiggleCountRef.current += 1;
                setInkWiggles(inkWiggleCountRef.current);
              }
              lastNonZeroPullRef.current = pull;
            }
          } else if (inkWiggleCountRef.current > 0) {
            inkWiggleCountRef.current = 0;
            lastNonZeroPullRef.current = 0;
            setInkWiggles(0);
          }

          let pumpPressed = pumpQueuedRef.current;
          pumpQueuedRef.current = false;
          // Only auto-fire Hold-to-Pump when actively counter-pulling to prevent wrong-pump penalties
          const canAutoHoldPump =
            pull !== 0 &&
            pull === -cur.reel.fishDir &&
            cur.reel.snagLockRemaining <= 0 &&
            cur.reel.overheatRemaining <= 0 &&
            cur.reel.move.shockStunRemaining <= 0;
          if (holdToPumpRef.current && pumpHeldRef.current && canAutoHoldPump) {
            holdPumpAccumRef.current += dtSec;
            if (holdPumpAccumRef.current >= HOLD_PUMP_COOLDOWN) {
              holdPumpAccumRef.current -= HOLD_PUMP_COOLDOWN;
              pumpPressed = true;
            }
          } else if (!pumpHeldRef.current) {
            holdPumpAccumRef.current = 0;
          }

          const parryPressed = parryQueuedRef.current;
          parryQueuedRef.current = false;
          const skillPressed = skillQueuedRef.current;
          skillQueuedRef.current = null;

          onTickReel({
            dtSec,
            pull,
            depthInput,
            pointerDepthY:
              cur.config.unlocks.depthAndSnags && depthInput === 0
                ? pointerDepthYRef.current
                : null,
            brakeHeld,
            parryPressed,
            pumpPressed,
            skillPressed,
          });

          const tension = Math.max(cur.reel.lineHeat, (100 - cur.reel.progress) / 100);
          onTensionChange?.(tension);
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [stage.kind, onTickReel, onTickWait, onTensionChange]);

  const reelLive = useMemo(() => {
    if (stage.kind !== 'reeling') return null;
    const keyPull: -1 | 0 | 1 =
      keyPullLeftRef.current && !keyPullRightRef.current
        ? -1
        : keyPullRightRef.current && !keyPullLeftRef.current
          ? 1
          : 0;
    const pull = pointerPullRef.current !== 0 ? pointerPullRef.current : keyPull;
    const brakeHeld = keyBrakeRef.current || pointerBrakeRef.current;
    return toV2ReelLiveState(stage.reel, pull, stage.config, brakeHeld);
  }, [stage]);

  const inkOpacity =
    stage.kind === 'reeling' &&
    stage.config.unlocks.inkAndHarpoon &&
    stage.reel.move.inkRemaining > 0 &&
    inkWiggles < INK_WIGGLE_CLEAR_COUNT
      ? Math.max(0, 1 - inkWiggles / INK_WIGGLE_CLEAR_COUNT)
      : 0;

  // Boss / Mini-Boss bar metadata
  const bossFight = run.bossFight;
  const bossDef = bossFight ? V2_BOSS_BY_ID[bossFight.bossId] : null;
  const miniDef = bossFight?.miniBossId ? MINI_BOSS_BY_ID[bossFight.miniBossId] : null;
  const bossPhase = bossFight ? getActiveBossPhaseSpec(bossFight) : null;
  const maxArmorForPhase = bossFight
    ? Math.max(
        bossFight.armorPlatesRemaining,
        miniDef ? miniDef.armorPlates : (bossPhase?.armorPlates ?? 1),
      )
    : 0;

  return (
    <div
      className="v2-fishing-stage"
      data-testid="v2-fishing-stage"
      onContextMenu={(e) => {
        if (stage.kind === 'reeling') {
          e.preventDefault();
          parryQueuedRef.current = true;
        }
      }}
    >
      {/* First-Time Tide 2..9 Mechanic Unlock Caption Banner */}
      {mechanicBanner && (
        <div className="v2-mechanic-banner" role="status" data-testid="v2-mechanic-banner">
          <span className="v2-mechanic-banner-text" title={mechanicBanner}>
            <strong className="v2-teal">New Mechanic: </strong>
            {mechanicBanner}
          </span>
          {onDismissMechanicBanner && (
            <button
              type="button"
              className="v2-btn v2-btn-sm v2-btn-ghost"
              onClick={onDismissMechanicBanner}
            >
              Got it
            </button>
          )}
        </div>
      )}

      {/* Boss / Mini-Boss Header Bar */}
      {bossFight && bossDef && bossPhase && (
        <header className="v2-panel v2-boss-bar" data-testid="v2-boss-bar">
          <div className="v2-boss-id">
            <V2Sprite
              id={bossDef.portraitId}
              size={36}
              alt={miniDef ? miniDef.name : bossDef.name}
            />
            <div>
              <div className="v2-display v2-gold" style={{ fontSize: '1.08rem' }}>
                {miniDef ? miniDef.name : bossDef.name}
              </div>
              <div className="v2-muted" style={{ fontSize: '0.88rem' }}>
                Phase {bossPhase.phaseIndex}/{bossDef.phases.length} {bossPhase.name}
              </div>
            </div>
          </div>

          <div className="v2-boss-resolve">
            <div className="v2-boss-resolve-head">
              <span
                className="v2-teal"
                title={miniDef ? miniDef.weakPoint.desc : bossDef.weakPoint.desc}
              >
                Weak Point: {bossPhase.weakPointDesc}
              </span>
              {bossFight.currentDecreeFamily && (
                <span className="v2-tag v2-tag-evolved">
                  Decree: {V2_FAMILY_LABELS[bossFight.currentDecreeFamily]}
                </span>
              )}
              <div
                className="v2-armor-row"
                title={`${bossFight.armorPlatesRemaining} Armor Plates remaining`}
              >
                {Array.from({ length: maxArmorForPhase }, (_, idx) => (
                  <span
                    key={idx}
                    className={`v2-armor-plate ${idx >= bossFight.armorPlatesRemaining ? 'broken' : ''}`}
                  />
                ))}
              </div>
            </div>

            <div
              className="v2-resolve-track"
              title={`Resolve ${Math.max(0, bossFight.maxResolve - run.roundScore).toLocaleString()} remaining`}
            >
              <div
                className="v2-resolve-fill"
                style={{
                  width: `${Math.max(0, Math.min(100, ((bossFight.maxResolve - run.roundScore) / Math.max(1, bossFight.maxResolve)) * 100))}%`,
                }}
              />
              {bossFight.breakbarThresholds.map((cap, idx) => {
                const remainRatio = Math.max(
                  0,
                  Math.min(
                    100,
                    ((bossFight.maxResolve - cap) / Math.max(1, bossFight.maxResolve)) * 100,
                  ),
                );
                return (
                  <span
                    key={idx}
                    className="v2-breakbar-tick"
                    style={{ left: `${remainRatio}%` }}
                    title={`Breakbar at ${cap.toLocaleString()} score`}
                  />
                );
              })}
            </div>
          </div>

          {bossFight.lastTaunt && (
            <div className="v2-boss-taunt" title={bossFight.lastTaunt}>
              “{bossFight.lastTaunt}”
            </div>
          )}
        </header>
      )}

      {/* Pond Scene Canvas */}
      <PondCanvasV2
        act={act}
        locationId={run.chart.selectedLocationId}
        dreadTier={run.narrative.dreadTier}
        pondFish={run.pondFish}
        fishingStage={stage}
        reelLive={reelLive}
        bossFight={bossFight}
        canCast={canCast}
        onClickCast={(x, y, spotBonus, headSweetSpot, targetedSpeciesId) => {
          const tier: CastTier = getTierAffordable(castTier) ? castTier : 1;
          onStartCast(tier, x, y, spotBonus, headSweetSpot, targetedSpeciesId);
        }}
        onPointerDepthY={(y) => {
          pointerDepthYRef.current = y;
        }}
        onReelPumpDown={() => {
          pumpQueuedRef.current = true;
          pumpHeldRef.current = true;
        }}
        onReelPumpUp={() => {
          pumpHeldRef.current = false;
          holdPumpAccumRef.current = 0;
        }}
      />

      {/* Bottom Control / ReelBar Frame */}
      {stage.kind === 'reeling' && reelLive ? (
        <ReelBarV2
          live={reelLive}
          anchorFloorProgress={stage.reel.anchorFloorProgress}
          inkOpacity={inkOpacity}
          hotkeys={hotkeys}
          holdToPump={holdToPump}
          onToggleHoldToPump={onToggleHoldToPump}
          onPointerPull={(dir) => {
            pointerPullRef.current = dir;
          }}
          onPointerPumpDown={() => {
            pumpQueuedRef.current = true;
            pumpHeldRef.current = true;
          }}
          onPointerPumpUp={() => {
            pumpHeldRef.current = false;
            holdPumpAccumRef.current = 0;
          }}
          onPointerBrake={(held) => {
            pointerBrakeRef.current = held;
          }}
          onTriggerParry={() => {
            parryQueuedRef.current = true;
          }}
          onTriggerSkill={(skill) => {
            skillQueuedRef.current = skill;
          }}
          onBail={onBailCast}
        />
      ) : stage.kind === 'waiting' ? (
        <div className="v2-panel v2-reelbar-frame" data-testid="v2-wait-jig-panel">
          {(() => {
            const { jig } = stage;
            const bonuses = getWaitJigBonuses(jig);
            const halfWindow = jig.pulseWindowMs / 2;
            const spanMs = Math.max(1, jig.pulseIntervalMs + halfWindow);
            const sweetLeftPct = ((jig.pulseIntervalMs - halfWindow) / spanMs) * 100;
            const sweetWidthPct = (jig.pulseWindowMs / spanMs) * 100;
            const sweetCenterPct = (jig.pulseIntervalMs / spanMs) * 100;
            const cursorPct = Math.max(
              0,
              Math.min(
                100,
                ((jig.elapsedMs - jig.nextPulseAtMs + jig.pulseIntervalMs) / spanMs) * 100,
              ),
            );
            const currentPulseId = Math.max(
              1,
              Math.round(jig.nextPulseAtMs / Math.max(1, jig.pulseIntervalMs)),
            );
            const pulseScored = currentPulseId <= jig.lastPulseIdScored;
            const inWindow =
              !pulseScored && Math.abs(jig.elapsedMs - jig.nextPulseAtMs) <= halfWindow;

            return (
              <div className="v2-jig-panel">
                <div className="v2-jig-meter">
                  <div className="v2-progress-meta">
                    <span className="v2-display" style={{ fontSize: '1.04rem' }}>
                      Wait Jigging
                    </span>
                    <span className="v2-teal">
                      Hits {jig.jigHits} Streak {jig.jigStreak} (+
                      {Math.round(bonuses.initialFatigueBonus * 100)}% tire)
                    </span>
                  </div>
                  <div className="v2-jig-track">
                    <div
                      className={`v2-jig-sweet ${pulseScored ? 'scored' : ''}`}
                      style={{
                        left: `${sweetLeftPct}%`,
                        width: `${sweetWidthPct}%`,
                      }}
                    />
                    <div
                      className="v2-jig-center-tick"
                      style={{ left: `${sweetCenterPct}%` }}
                    />
                    <div
                      className="v2-jig-cursor"
                      style={{ left: `${cursorPct}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  className={`v2-btn ${inWindow ? 'v2-btn-primary' : 'v2-btn-gold'}`}
                  onPointerDown={(e) => {
                    if (e.button === 0) {
                      e.preventDefault();
                      onJigTap();
                    }
                  }}
                  onClick={(e) => {
                    if (e.detail === 0) onJigTap();
                  }}
                  data-testid="btn-jig-tap"
                >
                  Jig Ripple [Space]
                </button>
              </div>
            );
          })()}
        </div>
      ) : stage.kind === 'bite' ? (
        <div className="v2-panel v2-reelbar-frame" data-testid="v2-bite-panel">
          <div className="v2-jig-panel">
            <div className="v2-jig-meter">
              <div className="v2-progress-meta">
                <span className="v2-display v2-gold" style={{ fontSize: '1.14rem' }}>
                  Bite
                </span>
                <span className="v2-muted">
                  {Math.max(0, stage.biteTimerMs / 1000).toFixed(2)}s
                </span>
              </div>
              <div className="v2-bar-track">
                <div
                  className="v2-bar-fill v2-bar-fill-danger"
                  style={{
                    width: `${Math.max(0, Math.min(100, (stage.biteTimerMs / 1200) * 100))}%`,
                  }}
                />
              </div>
            </div>
            <button
              type="button"
              className="v2-btn v2-btn-primary"
              onPointerDown={(e) => {
                if (e.button === 0) {
                  e.preventDefault();
                  onHookBite();
                }
              }}
              onClick={(e) => {
                if (e.detail === 0) onHookBite();
              }}
              data-testid="btn-set-hook"
            >
              Set Hook [Space]
            </button>
          </div>
        </div>
      ) : stage.kind === 'casting' ? (
        <div className="v2-panel v2-reelbar-frame">
          <div className="v2-idle-controls">
            <span className="v2-display v2-teal" style={{ fontSize: '1.08rem' }}>
              Casting
            </span>
          </div>
        </div>
      ) : (
        <div className="v2-panel v2-reelbar-frame" data-testid="v2-idle-controls">
          <div className="v2-idle-controls">
            <div className="v2-tier-group" role="group" aria-label="Cast tier">
              {CAST_TIERS.map((tier) => {
                const cost = getV2CastTierCost(tier, run.rodId);
                const affordable = getTierAffordable(tier);
                const label = tier === 1 ? 'Standard ×1' : tier === 2 ? 'Power ×2' : 'Trophy ×3';
                const detail =
                  tier === 1
                    ? 'Free'
                    : `${cost.money > 0 ? `$${cost.money}` : 'Free'} -${cost.lineWear} Line`;
                return (
                  <button
                    key={tier}
                    type="button"
                    className={`v2-tier-btn ${castTier === tier ? 'selected' : ''}`}
                    disabled={!affordable}
                    onClick={() => setCastTier(tier)}
                    aria-pressed={castTier === tier}
                    title={
                      tier === 1
                        ? 'Standard cast with zero extra cost'
                        : tier === 2
                          ? 'Power cast: +2 Mult and +10% Rare+ luck'
                          : 'Trophy cast: +2 Mult, ×1.4 Mult finisher, +30% Rare+ luck'
                    }
                  >
                    <span className="v2-display" style={{ fontSize: '0.98rem' }}>
                      {label}
                    </span>
                    <span className="v2-muted" style={{ fontSize: '0.84rem' }}>
                      {detail}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="v2-reel-controls">
              {run.chumRemaining > 0 && (
                <button
                  type="button"
                  className="v2-btn"
                  disabled={!canCast}
                  onClick={onUseChum}
                  title="Refresh fish shadows and boost Rare+ fish"
                >
                  Throw Chum [{formatKeyCode(hotkeys.useChum.primary)}]
                </button>
              )}
              <button
                type="button"
                className="v2-btn v2-btn-primary"
                disabled={!canCast}
                onClick={handleQuickCast}
                data-testid="btn-cast-line"
              >
                Cast Line [{formatKeyCode(hotkeys.castHook.primary)}]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Catch Reveal Cascade Overlay */}
      {stage.kind === 'reveal' && (
        <div
          className="v2-reveal-overlay"
          data-testid="v2-catch-reveal"
          onClick={() => {
            if (visibleSteps < stage.breakdown.steps.length) {
              setVisibleSteps(stage.breakdown.steps.length);
            }
          }}
        >
          <div className="v2-panel v2-reveal-card" onClick={(e) => e.stopPropagation()}>
            <div className="v2-reveal-head">
              <V2Sprite
                id={stage.caught.speciesId}
                size={56}
                edition={stage.caught.edition}
                alt={stage.caught.name}
              />
              <div style={{ flex: '1 1 0', minWidth: 0 }}>
                <div className="v2-display v2-gold" style={{ fontSize: '1.28rem' }}>
                  {stage.caught.name}
                </div>
                <div
                  className="v2-muted"
                  style={{ fontSize: '0.94rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}
                >
                  <span>{stage.caught.weightKg.toFixed(1)} kg</span>
                  <span>{V2_FAMILY_LABELS[stage.caught.family]}</span>
                  <span>Rank {stage.caught.starRank}/5</span>
                  {stage.caught.traits.map((tr) => (
                    <span key={tr} className="v2-teal">
                      {V2_TRAIT_LABELS[tr]}
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.2rem', flexWrap: 'wrap' }}>
                  {stage.caught.isNewSpecies && (
                    <span className="v2-tag v2-tag-evolved">New Species</span>
                  )}
                  {stage.caught.isNewWeightRecord && (
                    <span className="v2-tag v2-tag-parry">Weight Record</span>
                  )}
                  {stage.caught.aberrant && <span className="v2-tag v2-tag-cursed">Aberrant</span>}
                  {stage.breakdown.weakPointHit && (
                    <span className="v2-tag v2-tag-parry">Weak Point</span>
                  )}
                  {stage.breakdown.armorBlockedPct > 0 && (
                    <span className="v2-tag v2-tag-warn">
                      Armor -{Math.round(stage.breakdown.armorBlockedPct * 100)}%
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="v2-scroll v2-reveal-steps">
              {stage.breakdown.steps.slice(0, visibleSteps).map((step, idx) => (
                <div key={`${step.sourceId}-${idx}`} className="v2-reveal-step">
                  <span className="v2-muted">{step.label}</span>
                  <span
                    className="v2-display"
                    style={{ fontSize: '0.96rem', display: 'flex', gap: '0.45rem' }}
                  >
                    {step.scoreDelta ? (
                      <span style={{ color: '#6cb2ff' }}>
                        {step.scoreDelta > 0 ? `+${step.scoreDelta}` : step.scoreDelta}
                      </span>
                    ) : null}
                    {step.multDelta ? (
                      <span className="v2-crimson">
                        {step.multDelta > 0 ? `+${step.multDelta}` : step.multDelta} Mult
                      </span>
                    ) : null}
                    {step.multFactor && step.multFactor !== 1 ? (
                      <span className="v2-gold">×{step.multFactor.toFixed(2)}</span>
                    ) : null}
                    {step.moneyDelta ? (
                      <span className="v2-gold">
                        {step.moneyDelta > 0
                          ? `+$${step.moneyDelta}`
                          : `-$${Math.abs(step.moneyDelta)}`}
                      </span>
                    ) : null}
                    {step.pearlDelta ? (
                      <span className="v2-pearl">+{formatPearls(step.pearlDelta)}</span>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>

            {stage.breakdown.combos.length > 0 && (
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                {stage.breakdown.combos.map((combo) => (
                  <span key={combo.id} className="v2-tag v2-tag-evolved" title={combo.shortDesc}>
                    {combo.name}
                  </span>
                ))}
              </div>
            )}

            <div className="v2-reveal-totals">
              <div className="v2-score-mult" style={{ width: '13rem' }}>
                <div className="v2-chip v2-chip-score">
                  {stage.breakdown.finalScore.toLocaleString()}
                </div>
                <span className="v2-chip-x">×</span>
                <div className="v2-chip v2-chip-mult">
                  {Number.isInteger(stage.breakdown.finalMult)
                    ? stage.breakdown.finalMult
                    : stage.breakdown.finalMult.toFixed(1)}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ textAlign: 'right' }}>
                  <div className="v2-display v2-emerald" style={{ fontSize: '1.25rem' }}>
                    +{stage.breakdown.cappedPoints.toLocaleString()} pts
                  </div>
                  <div className="v2-muted" style={{ fontSize: '0.88rem' }}>
                    +${stage.breakdown.moneyEarned}
                    {stage.breakdown.pearlsEarned > 0
                      ? `  +${formatPearls(stage.breakdown.pearlsEarned)}`
                      : ''}
                  </div>
                </div>

                <button
                  type="button"
                  className="v2-btn v2-btn-primary"
                  onClick={onCollectCatch}
                  data-testid="btn-collect-catch"
                >
                  Collect
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
