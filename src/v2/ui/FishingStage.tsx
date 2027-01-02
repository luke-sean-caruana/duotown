import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatKeyCode, matchesHotkey, type HotkeyMap } from '../../systems/hotkeys';
import type { CastTier } from '../../types/game';
import { soundEngine } from '../audio/soundEngine';
import {
  getActiveBossPhaseSpec,
  MINI_BOSS_BY_ID,
  V2_BOSS_BY_ID,
} from '../bosses/bosses';
import { DUEL_DIRS, type DuelDir, type DuelInput } from '../bosses/duels';
import { V2_FAMILY_LABELS, V2_TRAIT_LABELS } from '../content/registry';
import { getV2CastTierCost } from '../engine/index';
import { HOLD_PUMP_COOLDOWN, toV2ReelLiveState } from '../fishing/reelPhysics';
import { actForTide } from '../narrative/campaign';
import type { TackleSkillId, V2FishId } from '../types/ids';
import type { FishingStage as FishingStageState, V2RunState } from '../types/state';
import { BossDuelPanel, DUEL_STAKES, DuelOverlay, DuelRules } from './BossDuelPanel';
import { getBossArchetypeLabel, toNauticalCopy } from './nauticalCopy';
import { HookBaitChip, LiveBaitOverlay, TemptPanel } from './LiveBaitPanel';
import { PondCanvasV2, type CastControl } from './PondCanvasV2';
import { ReelBarV2 } from './ReelBarV2';
import { formatCompact } from './SidebarHud';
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
  onStartDuel: (tier: CastTier, targetedSpeciesId?: V2FishId) => void;
  onTickDuel: (dtSec: number, input: DuelInput) => void;
  onYank: () => void;
  onHookBite: () => void;
  onTickWait: (
    dtMs: number,
    bait: { aimX: number | null; aimY: number | null; steerX: number; steerY: number },
  ) => void;
  onTickReel: (params: {
    dtSec: number;
    pull: -1 | 0 | 1;
    depthInput: -1 | 0 | 1;
    pointerDepthY?: number | null;
    brakeHeld: boolean;
    parryPressed: boolean;
    pumpPressed: boolean;
    holdToPump?: boolean;
    skillPressed?: TackleSkillId | null;
  }) => void;
  onBailCast: () => void;
  onCollectCatch: () => void;
  onTensionChange?: (tension: number) => void;
}

const CAST_TIERS: readonly CastTier[] = [1, 2, 3];
const MAX_INK_DURATION_SEC = 3.0;
/** The catch hangs in front of you for this long before it is scored. */
const SHOW_CATCH_MS = 1500;
/** Presses this soon after landing one are left over from reeling. */
const REEL_PRESS_MS = 450;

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
  onStartDuel,
  onTickDuel,
  onYank,
  onHookBite,
  onTickWait,
  onTickReel,
  onBailCast,
  onCollectCatch,
  onTensionChange,
}: FishingStageProps) {
  const [castTier, setCastTier] = useState<CastTier>(1);
  const [visibleSteps, setVisibleSteps] = useState(0);
  /** The catch has been shown off and its card is up. */
  const [scored, setScored] = useState(false);
  const scoredRef = useRef(scored);
  scoredRef.current = scored;
  const landedAtRef = useRef(0);

  // Live input refs for 60fps reeling loop without re-binding RAF or key listeners.
  // Key holds use Sets so pressing both A+ArrowLeft or ShiftLeft+ShiftRight never cancels on one keyup.
  const heldPullLeftKeysRef = useRef<Set<string>>(new Set());
  const heldPullRightKeysRef = useRef<Set<string>>(new Set());
  const heldDepthUpKeysRef = useRef<Set<string>>(new Set());
  const heldDepthDownKeysRef = useRef<Set<string>>(new Set());
  const heldBrakeKeysRef = useRef<Set<string>>(new Set());
  const heldPumpKeysRef = useRef<Set<string>>(new Set());

  const pointerPullRef = useRef<-1 | 0 | 1>(0);
  /** The side of the scene the mouse is on. Pull keys clear it until it moves again. */
  const leanRef = useRef<-1 | 0 | 1>(0);
  const pointerDepthYRef = useRef<number | null>(null);
  const pointerBrakeRef = useRef(false);
  const pointerPumpHeldRef = useRef(false);
  const keyPumpHeldRef = useRef(false);

  const castControlRef = useRef<CastControl | null>(null);
  const baitAimRef = useRef<{ x: number; y: number } | null>(null);

  const pumpQueuedRef = useRef(false);
  const holdPumpAccumRef = useRef(0);
  const parryQueuedRef = useRef(false);
  const skillQueuedRef = useRef<TackleSkillId | null>(null);

  // Boss duels share the held-key sets above and add a pointer aim and one-shot presses.
  const duelAimRef = useRef<{ x: number; y: number } | null>(null);
  const duelPressRef = useRef(false);
  const duelTapsRef = useRef<DuelDir[]>([]);

  // Transition trackers for reel audio cues
  const prevReelAudioRef = useRef({
    parrySeq: 0,
    shockSeq: 0,
    inkSeq: 0,
    snagged: false,
  });

  // Stable refs for callbacks & render values read inside RAF and key listeners
  const callbacksRef = useRef({
    onUseChum,
    onStartCast,
    onStartDuel,
    onTickDuel,
    onYank,
    onHookBite,
    onTickWait,
    onTickReel,
    onBailCast,
    onCollectCatch,
    onTensionChange,
  });
  callbacksRef.current = {
    onUseChum,
    onStartCast,
    onStartDuel,
    onTickDuel,
    onYank,
    onHookBite,
    onTickWait,
    onTickReel,
    onBailCast,
    onCollectCatch,
    onTensionChange,
  };

  const stageRef = useRef(stage);
  stageRef.current = stage;
  const hotkeysRef = useRef(hotkeys);
  hotkeysRef.current = hotkeys;
  const holdToPumpRef = useRef(holdToPump);
  holdToPumpRef.current = holdToPump;
  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;
  const chumRemainingRef = useRef(run.chumRemaining);
  chumRemainingRef.current = run.chumRemaining;
  const visibleStepsRef = useRef(visibleSteps);
  visibleStepsRef.current = visibleSteps;

  const isTideBoss = Boolean(run.bossFight && !run.bossFight.miniBossId);
  const isTideBossRef = useRef(isTideBoss);
  isTideBossRef.current = isTideBoss;
  const act = actForTide(run.tide);
  const canCast = stage.kind === 'idle' && run.castsRemaining > 0 && !modalOpen;

  const clearHeldInputs = useCallback(() => {
    heldPullLeftKeysRef.current.clear();
    heldPullRightKeysRef.current.clear();
    heldDepthUpKeysRef.current.clear();
    heldDepthDownKeysRef.current.clear();
    heldBrakeKeysRef.current.clear();
    heldPumpKeysRef.current.clear();
    keyPumpHeldRef.current = false;
    pointerPullRef.current = 0;
    leanRef.current = 0;
    pointerDepthYRef.current = null;
    pointerBrakeRef.current = false;
    pointerPumpHeldRef.current = false;
    pumpQueuedRef.current = false;
    holdPumpAccumRef.current = 0;
    parryQueuedRef.current = false;
    skillQueuedRef.current = null;
    duelPressRef.current = false;
    duelTapsRef.current = [];
  }, []);

  const clearPointerHolds = useCallback(() => {
    pointerPullRef.current = 0;
    pointerBrakeRef.current = false;
    pointerPumpHeldRef.current = false;
    if (!keyPumpHeldRef.current) {
      holdPumpAccumRef.current = 0;
    }
  }, []);

  const getTierAffordable = useCallback(
    (tier: CastTier) => {
      const cost = getV2CastTierCost(tier, run.rodId);
      return run.money >= cost.money && run.line.durability > cost.lineWear;
    },
    [run.line.durability, run.money, run.rodId],
  );
  const getTierAffordableRef = useRef(getTierAffordable);
  getTierAffordableRef.current = getTierAffordable;

  // Fall back to tier 1 if current tier is no longer affordable
  useEffect(() => {
    if (castTier > 1 && !getTierAffordable(castTier)) {
      setCastTier(1);
    }
  }, [castTier, getTierAffordable]);

  // A quick cast throws at the first fish, but only an aimed one earns headSweetSpot
  const handleQuickCast = useCallback(() => {
    if (!canCast) return;
    const tier: CastTier = getTierAffordable(castTier) ? castTier : 1;
    const targetFish = run.pondFish[0];
    if (isTideBoss) {
      callbacksRef.current.onStartDuel(tier, targetFish?.speciesId);
      return;
    }
    const x = targetFish
      ? Math.max(0.15, Math.min(0.85, targetFish.x + targetFish.dir * 0.04))
      : 0.5;
    const y = targetFish ? Math.max(0.32, Math.min(0.84, targetFish.y)) : 0.55;
    castControlRef.current?.throwAt(x, y);
  }, [canCast, castTier, getTierAffordable, isTideBoss, run.pondFish]);
  const handleQuickCastRef = useRef(handleQuickCast);
  handleQuickCastRef.current = handleQuickCast;

  // Reset reveal step cascade whenever a new catch is revealed
  const revealUid = stage.kind === 'reveal' ? stage.caught.uid : null;
  const totalRevealSteps = stage.kind === 'reveal' ? stage.breakdown.steps.length : 0;

  useEffect(() => {
    setScored(false);
    if (!revealUid) return;
    landedAtRef.current = performance.now();
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setScored(true), calm ? 0 : SHOW_CATCH_MS);
    return () => window.clearTimeout(timer);
  }, [revealUid]);

  useEffect(() => {
    if (!revealUid || !scored) {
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
  }, [revealUid, scored, totalRevealSteps]);

  // Reset held reel keys when leaving reeling stage or when a modal opens
  useEffect(() => {
    if ((stage.kind !== 'reeling' && stage.kind !== 'duel') || modalOpen) {
      clearHeldInputs();
      duelAimRef.current = null;
      if (stage.kind !== 'reeling') {
        callbacksRef.current.onTensionChange?.(0);
      }
    }
  }, [stage.kind, modalOpen, clearHeldInputs]);

  useEffect(() => {
    baitAimRef.current = null;
  }, [stage.kind]);

  // Live bait sounds: something noticed, a nibble, a hunter, and what it got
  const tempt = stage.kind === 'waiting' ? stage.tempt : null;
  const noticeSeq = tempt?.noticeSeq ?? 0;
  const nibbleSeq = tempt?.nibbleSeq ?? 0;
  const yankSeq = tempt?.yankSeq ?? 0;
  const reelHunter = stage.kind === 'reeling' ? stage.reel.hunter : undefined;
  const hunted = Boolean(tempt?.hunter && tempt.hunter.phase !== 'leave') || reelHunter?.phase === 'warning';
  const biteHits = reelHunter?.hitSeq ?? 0;
  useEffect(() => {
    if (noticeSeq > 0) soundEngine.play('notice', 0.8);
  }, [noticeSeq]);
  useEffect(() => {
    if (nibbleSeq > 0) soundEngine.play('nibble', 1);
  }, [nibbleSeq]);
  useEffect(() => {
    if (yankSeq > 0) soundEngine.play('yank', 0.9);
  }, [yankSeq]);
  useEffect(() => {
    if (hunted) soundEngine.play('hunter', 1);
  }, [hunted]);
  useEffect(() => {
    if (biteHits > 0) soundEngine.play('chomp', 1);
  }, [biteHits]);

  // Fire reel audio cues on state sequence / snag transitions
  useEffect(() => {
    if (stage.kind !== 'reeling') {
      prevReelAudioRef.current = {
        parrySeq: 0,
        shockSeq: 0,
        inkSeq: 0,
        snagged: false,
      };
      return;
    }
    const prev = prevReelAudioRef.current;
    const { reel } = stage;
    if (reel.parrySeq > prev.parrySeq) {
      soundEngine.play('parry', 0.9);
    }
    if (reel.shockSeq > prev.shockSeq) {
      soundEngine.play('shock', 0.9);
    }
    if (reel.inkSeq > prev.inkSeq) {
      soundEngine.play('ink', 0.85);
    }
    const isSnagged = reel.snagLockRemaining > 0;
    if (isSnagged && !prev.snagged) {
      soundEngine.play('snag', 0.85);
    }
    prevReelAudioRef.current = {
      parrySeq: reel.parrySeq,
      shockSeq: reel.shockSeq,
      inkSeq: reel.inkSeq,
      snagged: isSnagged,
    };
  }, [stage]);

  // Duel sounds: a note per choir bell, and a cue for each hit, mistake and warning
  const duel = stage.kind === 'duel' ? stage.duel : null;
  const duelHits = duel?.hitSeq ?? 0;
  const duelHurts = duel?.hurtSeq ?? 0;
  const choirLit = duel?.bossId === 'leviathan' ? duel.vars.lit : -1;
  const sunWarning = duel?.bossId === 'abyssal_angler' && duel.vars.mode === 1;
  const isChoir = duel?.bossId === 'leviathan';
  useEffect(() => {
    if (duelHits > 0 && !isChoir) soundEngine.play('parry', 0.6);
  }, [duelHits, isChoir]);
  useEffect(() => {
    if (duelHurts > 0) soundEngine.play('snag', 1);
  }, [duelHurts]);
  useEffect(() => {
    if (choirLit >= 0) soundEngine.play(`bell${choirLit as 0 | 1 | 2 | 3}`, 0.9);
  }, [choirLit]);
  useEffect(() => {
    if (sunWarning) soundEngine.play('shock', 0.7);
  }, [sunWarning]);

  // Clear stuck inputs on window blur, tab hide, or global pointerup/pointercancel
  useEffect(() => {
    const onBlur = () => clearHeldInputs();
    const onVisibility = () => {
      if (document.hidden) clearHeldInputs();
    };
    const onWindowPointerUp = (e: PointerEvent) => {
      if (e.button === 0) clearPointerHolds();
    };
    const onWindowPointerCancel = () => clearPointerHolds();

    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerCancel);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
    };
  }, [clearHeldInputs, clearPointerHolds]);

  // Stable keyboard bindings for idle, waiting, bite, reeling, reveal (mounts once; never thrashes at 60fps)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpenRef.current) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const curStage = stageRef.current;
      const hk = hotkeysRef.current;
      const cbs = callbacksRef.current;

      if (curStage.kind === 'idle') {
        if (matchesHotkey(e.code, hk.castHook)) {
          e.preventDefault();
          if (e.repeat) return;
          if (isTideBossRef.current) handleQuickCastRef.current();
          else castControlRef.current?.press();
        } else if (matchesHotkey(e.code, hk.pullLeft) || matchesHotkey(e.code, hk.pullRight)) {
          e.preventDefault();
          if (castControlRef.current) castControlRef.current.steer = matchesHotkey(e.code, hk.pullLeft) ? -1 : 1;
        } else if (!e.repeat && matchesHotkey(e.code, hk.useChum)) {
          e.preventDefault();
          if (chumRemainingRef.current > 0) cbs.onUseChum();
        } else if (matchesHotkey(e.code, hk.bet1)) {
          setCastTier(1);
        } else if (matchesHotkey(e.code, hk.bet2) && getTierAffordableRef.current(2)) {
          setCastTier(2);
        } else if (matchesHotkey(e.code, hk.bet3) && getTierAffordableRef.current(3)) {
          setCastTier(3);
        }
        return;
      }

      if (curStage.kind === 'waiting') {
        if (!e.repeat && matchesHotkey(e.code, hk.castHook)) {
          e.preventDefault();
          cbs.onYank();
          return;
        }
        const held = matchesHotkey(e.code, hk.pullLeft)
          ? heldPullLeftKeysRef
          : matchesHotkey(e.code, hk.pullRight)
            ? heldPullRightKeysRef
            : e.code === 'KeyW' || e.code === 'ArrowUp'
              ? heldDepthUpKeysRef
              : e.code === 'KeyS' || e.code === 'ArrowDown'
                ? heldDepthDownKeysRef
                : null;
        if (held) {
          e.preventDefault();
          // Keys take over from the pointer until it moves again.
          baitAimRef.current = null;
          held.current.add(e.code);
        }
        return;
      }

      if (curStage.kind === 'bite') {
        if (!e.repeat && matchesHotkey(e.code, hk.castHook)) {
          e.preventDefault();
          cbs.onHookBite();
        }
        return;
      }

      if (curStage.kind === 'reveal') {
        if (!e.repeat && (matchesHotkey(e.code, hk.castHook) || e.code === 'Enter')) {
          e.preventDefault();
          if (!scoredRef.current) {
            if (performance.now() - landedAtRef.current > REEL_PRESS_MS) setScored(true);
          } else if (visibleStepsRef.current < curStage.breakdown.steps.length) {
            setVisibleSteps(curStage.breakdown.steps.length);
          } else {
            cbs.onCollectCatch();
          }
        }
        return;
      }

      if (curStage.kind === 'duel') {
        const dir: DuelDir | null = matchesHotkey(e.code, hk.pullLeft)
          ? 'left'
          : matchesHotkey(e.code, hk.pullRight)
            ? 'right'
            : e.code === 'KeyW' || e.code === 'ArrowUp'
              ? 'up'
              : e.code === 'KeyS' || e.code === 'ArrowDown'
                ? 'down'
                : null;
        if (dir) {
          e.preventDefault();
          // Keys take over from the pointer until it moves again.
          duelAimRef.current = null;
          [heldPullLeftKeysRef, heldPullRightKeysRef, heldDepthUpKeysRef, heldDepthDownKeysRef][
            DUEL_DIRS.indexOf(dir)
          ].current.add(e.code);
          // Keep only the latest taps, so mashing never leaves a backlog.
          if (!e.repeat) duelTapsRef.current = [...duelTapsRef.current, dir].slice(-3);
        } else if (matchesHotkey(e.code, hk.castHook) || matchesHotkey(e.code, hk.reelPump)) {
          e.preventDefault();
          if (!e.repeat) {
            duelPressRef.current = true;
            heldPumpKeysRef.current.add(e.code);
            keyPumpHeldRef.current = true;
          }
        }
        return;
      }

      if (curStage.kind === 'reeling') {
        // Check rebound hotkeys FIRST so custom bindings always win over hardcoded W/S/Shift/F/Q/E/R defaults
        if (matchesHotkey(e.code, hk.pullLeft) || matchesHotkey(e.code, hk.pullRight)) leanRef.current = 0;
        if (matchesHotkey(e.code, hk.pullLeft)) {
          e.preventDefault();
          heldPullLeftKeysRef.current.add(e.code);
        } else if (matchesHotkey(e.code, hk.pullRight)) {
          e.preventDefault();
          heldPullRightKeysRef.current.add(e.code);
        } else if (matchesHotkey(e.code, hk.reelPump)) {
          e.preventDefault();
          // Guard with !e.repeat so a key held during bite never carries into pump hold
          if (!e.repeat) {
            pumpQueuedRef.current = true;
            heldPumpKeysRef.current.add(e.code);
            keyPumpHeldRef.current = true;
          }
        } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
          e.preventDefault();
          heldDepthUpKeysRef.current.add(e.code);
          pointerDepthYRef.current = null;
        } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
          e.preventDefault();
          heldDepthDownKeysRef.current.add(e.code);
          pointerDepthYRef.current = null;
        } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          heldBrakeKeysRef.current.add(e.code);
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
      if (matchesHotkey(e.code, hk.castHook)) castControlRef.current?.release();
      if (castControlRef.current && (matchesHotkey(e.code, hk.pullLeft) || matchesHotkey(e.code, hk.pullRight))) {
        castControlRef.current.steer = 0;
      }
      heldPullLeftKeysRef.current.delete(e.code);
      heldPullRightKeysRef.current.delete(e.code);
      heldDepthUpKeysRef.current.delete(e.code);
      heldDepthDownKeysRef.current.delete(e.code);
      heldBrakeKeysRef.current.delete(e.code);
      if (heldPumpKeysRef.current.delete(e.code)) {
        keyPumpHeldRef.current = heldPumpKeysRef.current.size > 0;
        if (!keyPumpHeldRef.current && !pointerPumpHeldRef.current) {
          holdPumpAccumRef.current = 0;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Fixed-bound simulation RAF loop for waiting, bite, reeling, and duels (depends ONLY on [stage.kind])
  useEffect(() => {
    if (!['waiting', 'bite', 'reeling', 'duel'].includes(stage.kind)) {
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dtMs = Math.min(50, Math.max(1, now - lastTs));
      lastTs = now;

      if (!modalOpenRef.current) {
        const cur = stageRef.current;
        const cbs = callbacksRef.current;
        const axis = (neg: Set<string>, pos: Set<string>) =>
          (Number(pos.size > 0) - Number(neg.size > 0)) as -1 | 0 | 1;
        if (cur.kind === 'waiting' || cur.kind === 'bite') {
          cbs.onTickWait(dtMs, {
            aimX: baitAimRef.current?.x ?? null,
            aimY: baitAimRef.current?.y ?? null,
            steerX: axis(heldPullLeftKeysRef.current, heldPullRightKeysRef.current),
            steerY: axis(heldDepthUpKeysRef.current, heldDepthDownKeysRef.current),
          });
        } else if (cur.kind === 'duel') {
          const press = duelPressRef.current;
          duelPressRef.current = false;
          cbs.onTickDuel(dtMs / 1000, {
            aimX: duelAimRef.current?.x ?? null,
            aimY: duelAimRef.current?.y ?? null,
            steerX: axis(heldPullLeftKeysRef.current, heldPullRightKeysRef.current),
            steerY: axis(heldDepthUpKeysRef.current, heldDepthDownKeysRef.current),
            hold: keyPumpHeldRef.current || pointerPumpHeldRef.current,
            press,
            tap: duelTapsRef.current.shift() ?? null,
          });
        } else if (cur.kind === 'reeling') {
          const dtSec = dtMs / 1000;
          const leftHeld = heldPullLeftKeysRef.current.size > 0;
          const rightHeld = heldPullRightKeysRef.current.size > 0;
          const keyPull: -1 | 0 | 1 =
            leftHeld && !rightHeld ? -1 : rightHeld && !leftHeld ? 1 : 0;
          const pull: -1 | 0 | 1 = pointerPullRef.current || keyPull || leanRef.current;

          const upHeld = heldDepthUpKeysRef.current.size > 0;
          const downHeld = heldDepthDownKeysRef.current.size > 0;
          const depthInput: -1 | 0 | 1 =
            upHeld && !downHeld ? -1 : downHeld && !upHeld ? 1 : 0;
          const brakeHeld = heldBrakeKeysRef.current.size > 0 || pointerBrakeRef.current;

          let pumpPressed = pumpQueuedRef.current;
          pumpQueuedRef.current = false;

          const pumpHeld = keyPumpHeldRef.current || pointerPumpHeldRef.current;
          // Only auto-fire Hold-to-Pump when actively counter-pulling to prevent wrong-pump penalties
          const canAutoHoldPump =
            pull !== 0 &&
            pull === -cur.reel.fishDir &&
            cur.reel.snagLockRemaining <= 0 &&
            cur.reel.overheatRemaining <= 0 &&
            cur.reel.move.shockStunRemaining <= 0;
          if (holdToPumpRef.current && pumpHeld && canAutoHoldPump) {
            holdPumpAccumRef.current += dtSec;
            if (holdPumpAccumRef.current >= HOLD_PUMP_COOLDOWN) {
              holdPumpAccumRef.current -= HOLD_PUMP_COOLDOWN;
              pumpPressed = true;
            }
          } else if (!pumpHeld) {
            holdPumpAccumRef.current = 0;
          }

          const parryPressed = parryQueuedRef.current;
          parryQueuedRef.current = false;
          const skillPressed = skillQueuedRef.current;
          skillQueuedRef.current = null;

          cbs.onTickReel({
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
            holdToPump: holdToPumpRef.current,
            skillPressed,
          });

          const tension = Math.max(cur.reel.lineHeat, (100 - cur.reel.progress) / 100);
          cbs.onTensionChange?.(tension);
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [stage.kind]);

  const reelLive = useMemo(() => {
    if (stage.kind !== 'reeling') return null;
    const leftHeld = heldPullLeftKeysRef.current.size > 0;
    const rightHeld = heldPullRightKeysRef.current.size > 0;
    const keyPull: -1 | 0 | 1 =
      leftHeld && !rightHeld ? -1 : rightHeld && !leftHeld ? 1 : 0;
    const pull = pointerPullRef.current || keyPull || leanRef.current;
    const brakeHeld = heldBrakeKeysRef.current.size > 0 || pointerBrakeRef.current;
    return toV2ReelLiveState(stage.reel, pull, stage.config, brakeHeld);
  }, [stage]);

  // Smoothly fade ink opacity directly from real engine inkRemaining; never vanishes while penalty persists
  const inkOpacity =
    stage.kind === 'reeling' &&
    stage.config.unlocks.inkAndHarpoon &&
    stage.reel.move.inkRemaining > 0
      ? Math.max(
          0.28,
          Math.min(0.94, 0.28 + (stage.reel.move.inkRemaining / MAX_INK_DURATION_SEC) * 0.66),
        )
      : 0;

  // Boss / Mini-Boss bar metadata
  const bossFight = run.bossFight;
  const bossDef = bossFight ? V2_BOSS_BY_ID[bossFight.bossId] : null;
  const miniDef = bossFight?.miniBossId ? MINI_BOSS_BY_ID[bossFight.miniBossId] : null;
  const bossPhase = bossFight ? getActiveBossPhaseSpec(bossFight) : null;
  const maxArmorForPhase =
    bossFight && miniDef ? Math.max(bossFight.armorPlatesRemaining, miniDef.armorPlates) : 0;
  const bossArchetypeLabel = bossFight
    ? getBossArchetypeLabel(bossFight.bossId, bossFight.miniBossId, bossDef?.archetype)
    : null;
  const resolveLeft = bossFight ? Math.max(0, bossFight.maxResolve - run.roundScore) : 0;

  // Reactive Boss Resolve gold flash + Armor Plate shatter animations
  const prevBossFxRef = useRef({
    bossKey: bossFight ? `${bossFight.bossId}:${bossFight.miniBossId ?? ''}` : null,
    roundScore: run.roundScore,
    armorRemaining: bossFight?.armorPlatesRemaining ?? 0,
  });
  const [bossFx, setBossFx] = useState<{
    resolveSeq: number;
    resolveFlash: boolean;
    shatteringPlates: number[];
  }>({
    resolveSeq: 0,
    resolveFlash: false,
    shatteringPlates: [],
  });
  const bossFxTimersRef = useRef<{ resolve?: number; armor?: number }>({});

  useEffect(() => {
    return () => {
      if (bossFxTimersRef.current.resolve) window.clearTimeout(bossFxTimersRef.current.resolve);
      if (bossFxTimersRef.current.armor) window.clearTimeout(bossFxTimersRef.current.armor);
    };
  }, []);

  useEffect(() => {
    const bossKey = bossFight ? `${bossFight.bossId}:${bossFight.miniBossId ?? ''}` : null;
    const armorRemaining = bossFight?.armorPlatesRemaining ?? 0;
    const prev = prevBossFxRef.current;

    if (!bossKey || bossKey !== prev.bossKey) {
      prevBossFxRef.current = { bossKey, roundScore: run.roundScore, armorRemaining };
      setBossFx({ resolveSeq: 0, resolveFlash: false, shatteringPlates: [] });
      return;
    }

    const resolveHit = run.roundScore > prev.roundScore;
    const newlyBroken: number[] = [];
    if (armorRemaining < prev.armorRemaining) {
      for (let i = armorRemaining; i < prev.armorRemaining; i++) {
        newlyBroken.push(i);
      }
    }

    prevBossFxRef.current = { bossKey, roundScore: run.roundScore, armorRemaining };

    if (!resolveHit && newlyBroken.length === 0) return;

    setBossFx((cur) => ({
      resolveSeq: resolveHit ? cur.resolveSeq + 1 : cur.resolveSeq,
      resolveFlash: resolveHit ? true : cur.resolveFlash,
      shatteringPlates: newlyBroken.length > 0 ? newlyBroken : cur.shatteringPlates,
    }));

    if (resolveHit) {
      if (bossFxTimersRef.current.resolve) window.clearTimeout(bossFxTimersRef.current.resolve);
      bossFxTimersRef.current.resolve = window.setTimeout(() => {
        setBossFx((c) => ({ ...c, resolveFlash: false }));
      }, 360);
    }
    if (newlyBroken.length > 0) {
      if (bossFxTimersRef.current.armor) window.clearTimeout(bossFxTimersRef.current.armor);
      bossFxTimersRef.current.armor = window.setTimeout(() => {
        setBossFx((c) => ({ ...c, shatteringPlates: [] }));
      }, 420);
    }
  }, [bossFight, run.roundScore]);

  const resolveFlashClass = bossFx.resolveFlash
    ? bossFx.resolveSeq % 2 === 0
      ? 'v2-resolve-gold-a'
      : 'v2-resolve-gold-b'
    : '';
  const castKeyLabel = formatKeyCode(hotkeys.castHook.primary);

  return (
    <div
      className="v2-fishing-stage"
      data-testid="v2-fishing-stage"
      onPointerDown={(e) => {
        if (e.button === 2 && stage.kind === 'reeling' && !modalOpen) {
          e.preventDefault();
          parryQueuedRef.current = true;
        }
      }}
      onContextMenu={(e) => {
        if (stage.kind === 'reeling') {
          e.preventDefault();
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
              id={miniDef ? miniDef.id : bossDef.portraitId}
              size={miniDef ? 80 : 72}
              alt={miniDef ? miniDef.name : bossDef.name}
            />
            <div className="v2-boss-meta">
              <div className="v2-boss-title-row">
                <span className="v2-display v2-gold" style={{ fontSize: 'var(--fh-m)' }}>
                  {miniDef ? miniDef.name : bossDef.name}
                </span>
                {bossArchetypeLabel && (
                  <span
                    className={`v2-tag ${
                      bossArchetypeLabel === 'Sea Monster'
                        ? 'v2-tag-cursed'
                        : bossArchetypeLabel === 'Elite Challenger'
                          ? 'v2-tag-warn'
                          : 'v2-tag-parry'
                    }`}
                    data-testid="v2-boss-archetype"
                  >
                    {bossArchetypeLabel}
                  </span>
                )}
              </div>
              <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                {miniDef
                  ? `Phase ${Math.min(2, bossFight.currentPhaseIndex + 1)}/2`
                  : `Phase ${bossPhase.phaseIndex}/${bossDef.phases.length}`}{' '}
                <strong className="v2-teal">{bossPhase.name}</strong>
              </div>
              <div className="v2-boss-mechanic" title={toNauticalCopy(bossPhase.desc)}>
                {toNauticalCopy(bossPhase.desc)}
              </div>
            </div>
          </div>

          <div className="v2-boss-resolve">
            <div className="v2-boss-resolve-head">
              {miniDef ? (
                <span className="v2-teal" title={miniDef.weakPoint.desc}>
                  Weak Point: {miniDef.weakPoint.desc}
                </span>
              ) : (
                <span className="v2-teal">{resolveLeft.toLocaleString()} Resolve left</span>
              )}
              {miniDef && bossFight.currentDecreeFamily && (
                <span className="v2-tag v2-tag-evolved">
                  Decree: {V2_FAMILY_LABELS[bossFight.currentDecreeFamily]}
                </span>
              )}
              {miniDef && (
                <div
                  className="v2-armor-row"
                  title={`${bossFight.armorPlatesRemaining} Armor Plates remaining`}
                >
                  {Array.from({ length: maxArmorForPhase }, (_, idx) => {
                    const isBroken = idx >= bossFight.armorPlatesRemaining;
                    const isShattering = bossFx.shatteringPlates.includes(idx);
                    return (
                      <span
                        key={idx}
                        className={`v2-armor-plate ${isBroken ? 'broken' : ''} ${
                          isShattering ? 'v2-plate-shatter' : ''
                        }`.trim()}
                      />
                    );
                  })}
                </div>
              )}
            </div>

            <div
              className="v2-resolve-track"
              title={`Resolve ${resolveLeft.toLocaleString()} remaining`}
            >
              <div
                className={`v2-resolve-fill ${resolveFlashClass}`}
                style={{
                  width: `${Math.min(100, (resolveLeft / Math.max(1, bossFight.maxResolve)) * 100)}%`,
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
                    title={`Breakbar at ${cap.toLocaleString()} haul`}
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
        rodId={run.rodId}
        pondFish={run.pondFish}
        fishingStage={stage}
        reelLive={reelLive}
        bossFight={bossFight}
        canCast={canCast}
        hookBait={run.hookBait}
        feedingSpot={isTideBoss ? null : run.feedingSpot}
        clickToStart={isTideBoss}
        castControl={castControlRef}
        onThrow={() => {
          soundEngine.play('cast', 0.9);
        }}
        onQuickCast={handleQuickCast}
        onClickCast={(x, y, spotBonus, headSweetSpot, targetedSpeciesId) => {
          const tier: CastTier = getTierAffordable(castTier) ? castTier : 1;
          if (isTideBoss) {
            onStartDuel(tier, targetedSpeciesId);
            return;
          }
          onStartCast(tier, x, y, spotBonus, headSweetSpot, targetedSpeciesId);
        }}
        onYank={onYank}
        onBaitAim={(at) => {
          baitAimRef.current = at;
        }}
        onClickHookBite={onHookBite}
        onPointerDepthY={(y) => {
          pointerDepthYRef.current = y;
        }}
        onReelPumpDown={() => {
          pumpQueuedRef.current = true;
          pointerPumpHeldRef.current = true;
        }}
        onReelPumpUp={() => {
          pointerPumpHeldRef.current = false;
          if (!keyPumpHeldRef.current) {
            holdPumpAccumRef.current = 0;
          }
        }}
        onLean={(dir) => {
          leanRef.current = dir;
        }}
        onSceneSound={(sound, volume) => soundEngine.play(sound, volume)}
        onDuelAim={(at) => {
          duelAimRef.current = at;
        }}
        onDuelPress={() => {
          duelPressRef.current = true;
          pointerPumpHeldRef.current = true;
        }}
      >
        {duel ? <DuelOverlay duel={duel} /> : <LiveBaitOverlay stage={stage} />}
      </PondCanvasV2>

      {/* Bottom Control / ReelBar Frame */}
      {stage.kind === 'reeling' && reelLive ? (
        <ReelBarV2
          live={reelLive}
          anchorFloorProgress={stage.reel.anchorFloorProgress}
          inkOpacity={inkOpacity}
          wrongPumps={stage.reel.wrongPumps}
          overheatRemaining={stage.reel.overheatRemaining}
          hotkeys={hotkeys}
          holdToPump={holdToPump}
          onToggleHoldToPump={onToggleHoldToPump}
          onPointerPull={(dir) => {
            pointerPullRef.current = dir;
          }}
          onPointerPumpDown={() => {
            pumpQueuedRef.current = true;
            pointerPumpHeldRef.current = true;
          }}
          onPointerPumpUp={() => {
            pointerPumpHeldRef.current = false;
            if (!keyPumpHeldRef.current) {
              holdPumpAccumRef.current = 0;
            }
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
      ) : duel && bossDef ? (
        <BossDuelPanel duel={duel} boss={bossDef} hotkeys={hotkeys} onConcede={onBailCast} />
      ) : stage.kind === 'waiting' ? (
        <TemptPanel tempt={stage.tempt} hookBait={run.hookBait} actionKey={castKeyLabel} onYank={onYank} />
      ) : stage.kind === 'bite' ? (
        <div className="v2-panel v2-reelbar-frame" data-testid="v2-bite-panel">
          <div className="v2-ux-guide v2-ux-guide-bite" data-testid="v2-ux-guide">
            It took the bait! Click the water or press [{castKeyLabel}] before the ring closes.
          </div>
          <div className="v2-tempt-row">
            <div className="v2-tempt-meter">
              <div className="v2-progress-meta">
                <span className="v2-display v2-gold" style={{ fontSize: 'var(--fh-m)' }}>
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
                    width: `${Math.max(0, Math.min(100, (stage.biteTimerMs / stage.biteWindowMs) * 100))}%`,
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
              Set Hook [{castKeyLabel}]
            </button>
          </div>
        </div>
      ) : (
        <div className="v2-panel v2-reelbar-frame" data-testid="v2-idle-controls">
          {isTideBoss && bossDef ? (
            <>
              <DuelRules boss={bossDef} hotkeys={hotkeys} />
              <div className="v2-ux-guide v2-duel-stakes" data-testid="v2-ux-guide">{DUEL_STAKES}</div>
            </>
          ) : (
            <div className="v2-ux-guide" data-testid="v2-ux-guide">
              Hold [{castKeyLabel}] or left mouse to pull back, and let go to cast. Aim with the mouse or the pull keys.
              Land on a snout for +20.
            </div>
          )}
          <div className="v2-idle-controls">
            {!isTideBoss && <HookBaitChip species={run.hookBait} />}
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
                          ? 'Power cast: +2 Surge and +10% Rare+ luck'
                          : 'Trophy cast: +2 Surge, ×1.25 Surge finisher, +30% Rare+ luck'
                    }
                  >
                    <span className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                      {label}
                    </span>
                    <span className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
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
                {isTideBoss ? 'Start Round' : 'Cast Line'} [{formatKeyCode(hotkeys.castHook.primary)}]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Catch Reveal Cascade Overlay */}
      {stage.kind === 'reveal' && scored && (
        <div
          className="v2-reveal-overlay"
          data-testid="v2-catch-reveal"
          onClick={() => {
            if (visibleSteps < stage.breakdown.steps.length) {
              setVisibleSteps(stage.breakdown.steps.length);
            }
          }}
        >
          <div className="v2-panel v2-reveal-card v2-reveal-pop" onClick={(e) => e.stopPropagation()}>
            <div className="v2-reveal-head">
              <V2Sprite
                id={stage.caught.speciesId}
                size={72}
                edition={stage.caught.edition}
                alt={stage.caught.name}
              />
              <div style={{ flex: '1 1 0', minWidth: 0 }}>
                <div className="v2-display v2-gold" style={{ fontSize: 'var(--fh-l)' }}>
                  {stage.caught.name}
                </div>
                <div
                  className="v2-muted"
                  style={{
                    fontSize: 'var(--fs-m)',
                    display: 'flex',
                    gap: '0.7rem',
                    rowGap: '0.18rem',
                    flexWrap: 'wrap',
                    marginTop: '0.14rem',
                  }}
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
                <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.24rem', flexWrap: 'wrap' }}>
                  {stage.caught.isChampion && (
                    <span className="v2-tag v2-tag-evolved">Champion</span>
                  )}
                  {stage.caught.isNewSpecies && (
                    <span className="v2-tag v2-tag-evolved">New Species</span>
                  )}
                  {stage.caught.isNewWeightRecord && (
                    <span className="v2-tag v2-tag-parry">Weight Record</span>
                  )}
                  {stage.caught.aberrant && <span className="v2-tag v2-tag-cursed">Aberrant</span>}
                  {run.hookBait !== stage.caught.speciesId && (
                    <span className="v2-tag v2-tag-parry">Your next live bait</span>
                  )}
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
              {stage.breakdown.steps.slice(0, visibleSteps).map((step, idx) => {
                const stepLabel =
                  step.sourceType === 'fish' && step.sourceId === stage.caught.speciesId
                    ? 'Base Catch'
                    : step.sourceType === 'fish' && step.sourceId === 'weight'
                      ? 'Weight Bonus'
                      : step.label.charAt(0).toUpperCase() + step.label.slice(1);
                return (
                <div key={`${step.sourceId}-${idx}`} className="v2-reveal-step">
                  <span className="v2-muted">{stepLabel}</span>
                  <span
                    className="v2-display"
                    style={{ fontSize: 'var(--fh-s)', display: 'flex', gap: '0.45rem' }}
                  >
                    {step.scoreDelta ? (
                      <span style={{ color: '#6cb2ff' }}>
                        {step.scoreDelta > 0 ? '+' : ''}{+step.scoreDelta.toFixed(1)}
                      </span>
                    ) : null}
                    {step.multDelta ? (
                      <span className="v2-crimson">
                        {step.multDelta > 0 ? '+' : ''}{+step.multDelta.toFixed(2)} Surge
                      </span>
                    ) : null}
                    {step.multFactor && step.multFactor !== 1 ? (
                      <span className="v2-gold">×{step.multFactor.toFixed(2)} Surge</span>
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
                );
              })}
            </div>

            {stage.breakdown.combos.length > 0 && (
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                {stage.breakdown.combos.map((combo) => (
                  <span
                    key={combo.id}
                    className="v2-tag v2-tag-evolved"
                    title={toNauticalCopy(combo.shortDesc)}
                  >
                    {combo.name}
                  </span>
                ))}
              </div>
            )}

            <div className="v2-reveal-totals">
              <div className="v2-score-mult" style={{ width: '13.5rem' }}>
                <div className="v2-chip v2-chip-score" title="Base Haul Points">
                  <span className="v2-chip-label">Base</span>
                  <span className="v2-chip-value">
                    {stage.breakdown.finalScore >= 1_000_000_000
                      ? formatCompact(stage.breakdown.finalScore)
                      : stage.breakdown.finalScore.toLocaleString()}
                  </span>
                </div>
                <span className="v2-chip-x">×</span>
                <div className="v2-chip v2-chip-mult" title="Surge Multiplier">
                  <span className="v2-chip-label">Surge</span>
                  <span className="v2-chip-value">
                    {Number.isInteger(stage.breakdown.finalMult)
                      ? stage.breakdown.finalMult
                      : stage.breakdown.finalMult.toFixed(1)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ textAlign: 'right' }}>
                  <div className="v2-display v2-emerald" style={{ fontSize: 'var(--fh-l)' }}>
                    +
                    {stage.breakdown.cappedPoints >= 1_000_000_000
                      ? formatCompact(stage.breakdown.cappedPoints)
                      : stage.breakdown.cappedPoints.toLocaleString()}{' '}
                    pts
                  </div>
                  {(stage.breakdown.moneyEarned > 0 || stage.breakdown.pearlsEarned > 0) && (
                    <div
                      className="v2-muted"
                      style={{
                        fontSize: 'var(--fs-s)',
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: '0.5rem',
                      }}
                    >
                      {stage.breakdown.moneyEarned > 0 && (
                        <span className="v2-gold">+${stage.breakdown.moneyEarned}</span>
                      )}
                      {stage.breakdown.pearlsEarned > 0 && (
                        <span className="v2-pearl">
                          +{formatPearls(stage.breakdown.pearlsEarned)}
                        </span>
                      )}
                    </div>
                  )}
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
