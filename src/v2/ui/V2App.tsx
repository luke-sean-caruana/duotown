import { useCallback, useEffect, useRef, useState } from 'react';
import '../../styles/v2.css';
import { CHARM_BY_ID } from '../../game/gacha';
import { loadAchievements } from '../../systems/achievements';
import {
  applyDisplaySettings,
  loadDisplaySettings,
  saveDisplaySettings,
  type DisplaySettings,
  type FontScaleValue,
} from '../../systems/displaySettings';
import {
  loadHotkeys,
  matchesHotkey,
  rebindHotkey,
  resetHotkeys,
  saveHotkeys,
  type HotkeyActionId,
  type HotkeyMap,
} from '../../systems/hotkeys';
import { getDailyChallenge, getTodayDateKey } from '../../systems/seededRng';
import type { DailyChallengeConfig } from '../../systems/types';
import type { ArtSpriteId, CastTier, GachaPullResult } from '../../types/game';
import { soundEngine, type SoundBus, type SoundCue } from '../audio/soundEngine';
import { V2_BAIT_BY_ID, V2_FISH_BY_ID, V2_LURE_BY_ID } from '../content/registry';
import {
  dispatchV2,
  legalV2Actions,
  pullV2MetaGacha,
  type V2TransitionResult,
} from '../engine/index';
import {
  MECHANIC_REVEAL_CAPTIONS,
  MECHANIC_UNLOCK_ORDER,
  MECHANIC_UNLOCK_TIDE,
  type ReelMechanicKey,
} from '../fishing/unlocks';
import { actForTide } from '../narrative/campaign';
import {
  hasContinuableV2Session,
  loadV2GameStateWithReport,
  saveV2GameState,
  type LoadV2Result,
} from '../persistence/saveManager';
import type {
  CharmId,
  CrewId,
  HeatLevel,
  RodId,
  V2BaitId,
  V2FishId,
} from '../types/ids';
import type {
  V2Command,
  V2Event,
  V2GameState,
  V2MetaProfile,
  V2Phase,
} from '../types/state';
import type { LibraryTab, WhisperToast } from '../types/ui';
import { FishingStage } from './FishingStage';
import { LureAndCrewTray } from './LureAndCrewTray';
import { toNauticalCopy } from './nauticalCopy';
import {
  DebtAuditModal,
  DrydockModal,
  EncounterClearModal,
  EventModalV2,
  GachaModalV2,
  LibraryModal,
  LimpHomeModal,
  MenuModal,
  RunEndV2,
  TankDraftModal,
} from './ModalsAndOverlays';
import { SeaChartView } from './SeaChartView';
import { StoryScreen } from './StoryStage';
import { ShopAndBenchView } from './ShopAndBenchView';
import { SidebarHud } from './SidebarHud';
import { TitleScreenV2 } from './TitleScreenV2';

type ActiveOverlay = null | 'library' | 'menu' | 'gacha';

const HOLD_PUMP_STORAGE_KEY = 'baitro_hold_to_pump_v2';
const VALID_SOUND_CUES = new Set<SoundCue>([
  'cast',
  'bite',
  'catch',
  'parry',
  'shock',
  'ink',
  'snag',
  'snap',
  'creak',
  'stinger',
]);

function formatMechanicCaption(key: ReelMechanicKey): string {
  return toNauticalCopy(
    MECHANIC_REVEAL_CAPTIONS[key]
      .replace(/\s*—\s*/g, ': ')
      .replace(/\[1\]/g, '[Q]')
      .replace(/\[2\]/g, '[E]')
      .replace(/\[3\]/g, '[R]'),
  );
}

function formatPearls(count: number): string {
  return `${count} ${count === 1 ? 'Pearl' : 'Pearls'}`;
}

function loadHoldToPump(): boolean {
  try {
    return window.localStorage.getItem(HOLD_PUMP_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveHoldToPump(enabled: boolean): void {
  try {
    window.localStorage.setItem(HOLD_PUMP_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

function diffGachaResults(
  prev: V2MetaProfile,
  next: V2MetaProfile,
): GachaPullResult[] {
  const results: GachaPullResult[] = [];

  for (const [id, entry] of Object.entries(next.v2Collection)) {
    if (!entry) continue;
    const before = prev.v2Collection[id as V2FishId];
    if (!before || entry.starRank > before.starRank || entry.caughtCount > before.caughtCount) {
      const fish = V2_FISH_BY_ID[id as V2FishId];
      if (!fish) continue;
      results.push({
        kind: 'specimen',
        rarity: fish.rarity,
        itemId: fish.id,
        spriteId: fish.id as ArtSpriteId,
        isNew: !before,
        newStarRank: entry.starRank,
        title: fish.name,
        subtitle: before ? `Star Rank ${entry.starRank}/5` : `New ${fish.rarity} specimen`,
      });
    }
  }

  for (const [id, rank] of Object.entries(next.charms)) {
    if (typeof rank !== 'number') continue;
    const before = prev.charms[id as CharmId] ?? 0;
    if (rank > before) {
      const charm = CHARM_BY_ID[id as CharmId];
      if (!charm) continue;
      results.push({
        kind: 'charm',
        rarity: charm.rarity,
        itemId: charm.id,
        spriteId: charm.spriteId,
        newCharmRank: rank,
        title: charm.name,
        subtitle: toNauticalCopy(`Rank ${rank}/${charm.maxRank}: ${charm.activeDesc(rank)}`),
      });
    }
  }

  return results;
}

export interface BaitoTestHelper {
  getState: () => V2GameState;
  getPhase: () => V2Phase['kind'];
  getRevision: () => number;
  getLegalActions: () => V2Command['type'][];
  getUiState: () => {
    activeOverlay: ActiveOverlay;
    holdToPump: boolean;
    toastCount: number;
    onTitle: boolean;
  };
  dispatch: (command: V2Command) => V2TransitionResult;
}

declare global {
  interface Window {
    __BAITRO_TEST__?: BaitoTestHelper;
  }
}

export function V2App() {
  const initialLoadRef = useRef<LoadV2Result | null>(null);
  if (initialLoadRef.current === null) {
    initialLoadRef.current = loadV2GameStateWithReport();
  }
  const [gameState, setGameState] = useState<V2GameState>(() => initialLoadRef.current!.state);
  const [onTitle, setOnTitle] = useState<boolean>(true);
  const [selectedRodId, setSelectedRodId] = useState<RodId>('bamboo');
  const [selectedHeat, setSelectedHeat] = useState<HeatLevel>(0);

  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay>(null);
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('aquarium');
  const [selectedLureId, setSelectedLureId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<WhisperToast[]>([]);
  const [lastGachaResults, setLastGachaResults] = useState<GachaPullResult[]>([]);
  const [activeMechanicBanner, setActiveMechanicBanner] = useState<ReelMechanicKey | null>(null);

  const [hotkeys, setHotkeys] = useState<HotkeyMap>(() => loadHotkeys());
  const [holdToPump, setHoldToPump] = useState<boolean>(() => loadHoldToPump());
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings>(() =>
    loadDisplaySettings(),
  );
  const [achievements] = useState(() => loadAchievements());
  const [muted, setMuted] = useState<Record<SoundBus | 'master', boolean>>(() => ({
    master: soundEngine.isMuted('master'),
    music: soundEngine.isMuted('music'),
    ambience: soundEngine.isMuted('ambience'),
    sfx: soundEngine.isMuted('sfx'),
  }));

  const stateRef = useRef(gameState);
  stateRef.current = gameState;
  const layoutRef = useRef<HTMLDivElement | null>(null);
  const toastIdRef = useRef(1);
  const audioStartedRef = useRef(false);
  const audioStartingRef = useRef(false);
  const degradedOnLoadRef = useRef(initialLoadRef.current.degraded);
  const hasUserActionRef = useRef(false);
  const lastSaveWarnAtRef = useRef(0);

  const pushToast = useCallback((text: string, tone: 'gold' | 'red' | 'blue') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const persistState = useCallback(
    (nextState: V2GameState, isPassive = false): boolean => {
      if (isPassive && degradedOnLoadRef.current && !hasUserActionRef.current) {
        return false;
      }
      const ok = saveV2GameState(nextState);
      if (ok) {
        degradedOnLoadRef.current = false;
      } else if (!isPassive) {
        const now = Date.now();
        if (now - lastSaveWarnAtRef.current > 8000) {
          lastSaveWarnAtRef.current = now;
          pushToast('Could not save voyage progress to browser storage.', 'red');
        }
      }
      return ok;
    },
    [pushToast],
  );

  // Surface a non-blocking warning toast if both V2 save buffers were corrupt on boot
  useEffect(() => {
    if (initialLoadRef.current?.degraded) {
      pushToast(
        'Saved voyage data was unreadable; started a fresh ledger. Your next action will save.',
        'gold',
      );
    }
  }, [pushToast]);

  const ensureAudioStarted = useCallback(() => {
    if (audioStartedRef.current || audioStartingRef.current) return;
    audioStartingRef.current = true;
    Promise.resolve(soundEngine.start())
      .then((started) => {
        if (started !== false) {
          audioStartedRef.current = true;
        }
      })
      .catch(() => {
        // Retry on next user gesture if audio context resume fails
      })
      .finally(() => {
        audioStartingRef.current = false;
      });
  }, []);

  const handleEngineEvents = useCallback(
    (events: V2Event[]) => {
      for (const evt of events) {
        if (evt.type === 'whisper') {
          pushToast(evt.text, evt.tone);
        } else if (evt.type === 'achievement') {
          pushToast(`${evt.name} (+${formatPearls(evt.pearls)})`, 'gold');
          soundEngine.play('stinger', 0.8);
        } else if (evt.type === 'sfx') {
          const cue = evt.cue as SoundCue;
          if (VALID_SOUND_CUES.has(cue)) {
            soundEngine.play(cue, evt.value ?? (cue === 'catch' ? 0.85 : 1));
          }
        } else if (evt.type === 'phase_change') {
          if (evt.phaseKind === 'victory' || evt.phaseKind === 'gameover') {
            soundEngine.play('stinger', 0.9);
          }
        }
      }
    },
    [pushToast],
  );

  const dispatchCommand = useCallback(
    (command: V2Command): V2TransitionResult => {
      ensureAudioStarted();
      const prevState = stateRef.current;
      const result = dispatchV2(prevState, command);
      if (result.ok) {
        stateRef.current = result.state;
        setGameState(result.state);

        if (command.type === 'fishing.start_cast' || command.type === 'fishing.start_duel') {
          soundEngine.play(command.type === 'fishing.start_cast' ? 'plop' : 'cast', 0.9);
        }
        if (
          prevState.session &&
          result.state.session &&
          result.state.session.run.snapCount > prevState.session.run.snapCount
        ) {
          soundEngine.play('snap', 0.95);
        }

        // Throttle persistence: NEVER save on 60fps tick commands
        const isTick =
          ['fishing.tick_wait', 'fishing.tick_reel', 'fishing.tick_duel'].includes(command.type);
        if (!isTick) {
          hasUserActionRef.current = true;
          persistState(result.state);

          // Detect newly unlocked Tide 2..9 mechanics added to profile.seenMechanics
          const newlyUnlocked = MECHANIC_UNLOCK_ORDER.find(
            (key) =>
              MECHANIC_UNLOCK_TIDE[key] >= 2 &&
              !prevState.profile.seenMechanics.includes(key) &&
              result.state.profile.seenMechanics.includes(key),
          );
          if (newlyUnlocked) {
            setActiveMechanicBanner(newlyUnlocked);
          } else if (
            command.type === 'catch.collect' ||
            command.type === 'run.start' ||
            command.type === 'run.abandon'
          ) {
            setActiveMechanicBanner(null);
          }
        }

        if (command.type === 'run.start') {
          setOnTitle(false);
        } else if (command.type === 'run.abandon') {
          setOnTitle(true);
        }
      }
      if (result.events.length > 0) {
        handleEngineEvents(result.events);
      }
      return result;
    },
    [ensureAudioStarted, handleEngineEvents, persistState],
  );

  // Dispose WebAudio resources cleanly on unmount
  useEffect(() => {
    return () => {
      audioStartedRef.current = false;
      audioStartingRef.current = false;
      void soundEngine.dispose();
    };
  }, []);

  // Persist latest state cleanly on tab close / reload (never clobbering degraded buffers before user action)
  useEffect(() => {
    const flushSave = () => {
      persistState(stateRef.current, true);
    };
    window.addEventListener('beforeunload', flushSave);
    window.addEventListener('pagehide', flushSave);
    return () => {
      window.removeEventListener('beforeunload', flushSave);
      window.removeEventListener('pagehide', flushSave);
    };
  }, [persistState]);

  // Apply display settings (font scale) on mount and updates
  useEffect(() => {
    applyDisplaySettings(displaySettings);
  }, [displaySettings]);

  // Sync audio Act + Dread scene whenever session changes
  const session = gameState.session;
  const run = session?.run ?? null;
  const phase: V2Phase = session && !onTitle ? session.phase : { kind: 'title' };

  useEffect(() => {
    const act = run ? actForTide(run.tide) : 1;
    const dreadTier = run ? run.narrative.dreadTier : 0;
    soundEngine.setScene(act, dreadTier);
  }, [run?.tide, run?.narrative.dreadTier, run]);

  // Global keyboard shortcuts (Escape for menu/close, M for mute, openAquarium for Library Aquarium)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      const isTyping =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.code === 'Escape') {
        if (activeOverlay !== null) {
          e.preventDefault();
          setActiveOverlay(null);
        } else if (!onTitle && run && !run.narrative.pendingBeat) {
          e.preventDefault();
          setActiveOverlay('menu');
        }
      } else if (!e.repeat && !isTyping && matchesHotkey(e.code, hotkeys.toggleMute)) {
        const nextMuted = !soundEngine.isMuted('sfx');
        soundEngine.setMuted(nextMuted, 'sfx');
        setMuted((prev) => ({ ...prev, sfx: nextMuted }));
      } else if (
        !e.repeat &&
        !isTyping &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        matchesHotkey(e.code, hotkeys.openAquarium)
      ) {
        if (activeOverlay === 'library') {
          e.preventDefault();
          setActiveOverlay(null);
          return;
        }
        const canOpenAquarium =
          activeOverlay === null &&
          (phase.kind === 'title' ||
            phase.kind === 'shop' ||
            (phase.kind === 'chart' && !run?.narrative.pendingBeat) ||
            (phase.kind === 'fishing' && phase.stage.kind === 'idle'));
        if (canOpenAquarium) {
          e.preventDefault();
          setLibraryTab('aquarium');
          setActiveOverlay('library');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeOverlay, hotkeys.openAquarium, hotkeys.toggleMute, onTitle, phase, run]);

  // Clear stale selectedLureId if the lure was sold, merged, or run changed
  useEffect(() => {
    if (selectedLureId && (!run || !run.lures.some((l) => l.instanceId === selectedLureId))) {
      setSelectedLureId(null);
    }
  }, [run, selectedLureId]);

  // Expose window.__BAITRO_TEST__ read-only/debug inspection helper
  useEffect(() => {
    const metaEnv = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env;
    const isDevOrTest =
      Boolean(metaEnv?.DEV) ||
      (typeof window !== 'undefined' && window.location.search.includes('test'));
    if (!isDevOrTest) return;

    window.__BAITRO_TEST__ = {
      getState: () => stateRef.current,
      getPhase: () =>
        stateRef.current.session && !onTitle ? stateRef.current.session.phase.kind : 'title',
      getRevision: () => stateRef.current.revision,
      getLegalActions: () => legalV2Actions(stateRef.current),
      getUiState: () => ({
        activeOverlay,
        holdToPump,
        toastCount: toasts.length,
        onTitle,
      }),
      dispatch: (cmd: V2Command) => dispatchCommand(cmd),
    };
    return () => {
      delete window.__BAITRO_TEST__;
    };
  }, [activeOverlay, dispatchCommand, holdToPump, onTitle, toasts.length]);

  // Action handlers
  const handleStartRun = () => {
    if (stateRef.current.session !== null) {
      dispatchCommand({ type: 'run.abandon' });
    }
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    const res = dispatchCommand({
      type: 'run.start',
      rodId: selectedRodId,
      seed,
      heat: selectedHeat,
    });
    if (res.ok) setOnTitle(false);
  };

  const handleStartDaily = (dailyArg?: DailyChallengeConfig) => {
    if (stateRef.current.session !== null) {
      dispatchCommand({ type: 'run.abandon' });
    }
    const daily = dailyArg ?? getDailyChallenge(getTodayDateKey());
    const res = dispatchCommand({
      type: 'run.start',
      rodId: daily.rodId,
      seed: daily.seed,
      heat: selectedHeat,
      dailyTargetMult: daily.targetMult,
      startingMoneyBonus: daily.startingMoneyBonus,
      startingPearlsBonus: daily.startingPearlsBonus,
      startingLureId: daily.startingLureId,
    });
    if (res.ok) setOnTitle(false);
  };

  const handlePullGacha = (count: 1 | 3) => {
    const prevProfile = stateRef.current.profile;
    const res = dispatchCommand({ type: 'meta.pull_gacha', count });
    if (res.ok) {
      const diff = diffGachaResults(prevProfile, res.state.profile);
      setLastGachaResults(diff);
      return;
    }
    const direct = pullV2MetaGacha(prevProfile, count);
    if (direct) {
      const nextState: V2GameState = {
        ...stateRef.current,
        revision: stateRef.current.revision + 1,
        profile: direct.nextProfile,
      };
      stateRef.current = nextState;
      setGameState(nextState);
      hasUserActionRef.current = true;
      persistState(nextState);
      setLastGachaResults(direct.results);
    }
  };

  const handleToggleHoldToPump = () => {
    setHoldToPump((prev) => {
      const next = !prev;
      saveHoldToPump(next);
      return next;
    });
  };

  const handleRebindHotkey = (actionId: HotkeyActionId, code: string) => {
    setHotkeys((prev) => {
      const res = rebindHotkey(prev, actionId, 'primary', code, {
        includeV2Actions: true,
      });
      if (res.rejectedReason) {
        pushToast(res.rejectedReason, 'red');
        return prev;
      }
      saveHotkeys(res.nextMap);
      return res.nextMap;
    });
  };

  const handleResetHotkeys = () => {
    const next = resetHotkeys();
    saveHotkeys(next);
    setHotkeys(next);
  };

  const handleChangeFontScale = (scale: FontScaleValue) => {
    setDisplaySettings((prev) => {
      const next = { ...prev, fontScale: scale };
      saveDisplaySettings(next);
      return next;
    });
  };

  const handleToggleCrt = () => {
    setDisplaySettings((prev) => {
      const next = { ...prev, crtEnabled: !prev.crtEnabled };
      saveDisplaySettings(next);
      return next;
    });
  };

  const handleToggleMute = (bus: SoundBus | 'master') => {
    const nextMuted = !soundEngine.isMuted(bus);
    soundEngine.setMuted(nextMuted, bus);
    setMuted((prev) => ({ ...prev, [bus]: nextMuted }));
  };

  // Derive Balatro Score x Mult readout for SidebarHud
  const displayScore =
    phase.kind === 'fishing' && phase.stage.kind === 'reveal'
      ? phase.stage.breakdown.finalScore
      : run && run.livewell.length > 0
        ? run.livewell[run.livewell.length - 1].scoreValue
        : 0;
  const displayMult =
    phase.kind === 'fishing' && phase.stage.kind === 'reveal'
      ? phase.stage.breakdown.finalMult
      : 1;

  const isFishingIdle = phase.kind === 'fishing' && phase.stage.kind === 'idle';
  const canManageLures = phase.kind === 'shop' || phase.kind === 'chart' || isFishingIdle;
  // Story scenes take the whole window: before a chart opens, and before an ending is summed up.
  const storyBeat =
    run && (phase.kind === 'chart' || phase.kind === 'victory') ? run.narrative.pendingBeat : null;
  const advanceStory = useCallback(() => dispatchCommand({ type: 'story.advance_beat' }), [dispatchCommand]);
  const skipStory = useCallback(() => dispatchCommand({ type: 'story.skip_beat' }), [dispatchCommand]);
  const modalBlockingInput =
    activeOverlay !== null ||
    phase.kind === 'encounter_clear' ||
    phase.kind === 'tank_draft' ||
    phase.kind === 'event' ||
    phase.kind === 'debt_audit' ||
    phase.kind === 'drydock' ||
    phase.kind === 'limp_home' ||
    (phase.kind === 'victory' && !storyBeat) ||
    phase.kind === 'gameover';

  // Dynamic per-bait gating matching engine legality in fishing.ts and shop
  const canUseBaitItem = useCallback(
    (baitId: V2BaitId): boolean => {
      if (!run || modalBlockingInput) return false;
      const def = V2_BAIT_BY_ID[baitId];
      const usableLimit = Math.max(0, run.lureSlots - run.debt.lockedLureSlots);
      const hasActiveLure = run.lures.slice(0, usableLimit).some((l) => !l.rusted);
      if (phase.kind === 'fishing' && phase.stage.kind === 'idle') {
        if (def.targetable === 'lure' && baitId !== 'clone_jar') return hasActiveLure;
        return true;
      }
      if (phase.kind === 'shop') {
        return (
          def.targetable === 'market' ||
          def.targetable === 'instant' ||
          (def.targetable === 'lure' && (baitId === 'clone_jar' || hasActiveLure))
        );
      }
      return false;
    },
    [modalBlockingInput, phase, run],
  );

  // Dynamic per-ability crew gating matching engine legality in fishing.ts
  const canUseCrewMember = useCallback(
    (crewId: CrewId): boolean => {
      if (!run || phase.kind !== 'fishing' || modalBlockingInput) return false;
      const st = phase.stage;
      switch (crewId) {
        case 'deck_mira':
        case 'deck_sable':
          return st.kind === 'idle';
        case 'deck_tomas':
          return st.kind === 'reeling' || st.kind === 'duel';
        case 'deck_kora':
          return st.kind === 'reeling' || (st.kind === 'duel' && st.duel.mistakes > 0);
        case 'deck_gideon':
          return st.kind !== 'reveal' && run.chumRemaining > 0;
        case 'deck_hexe':
          return (
            st.kind !== 'reveal' &&
            run.lures.some((l) => l.corrupted || Boolean(V2_LURE_BY_ID[l.id].isCursed))
          );
        default:
          // deck_bram, deck_pip, deck_olga, deck_vesper, deck_barnabas, deck_nix
          return st.kind !== 'reveal';
      }
    },
    [modalBlockingInput, phase, run],
  );

  const mechanicBannerText =
    activeMechanicBanner && run && run.tide >= MECHANIC_UNLOCK_TIDE[activeMechanicBanner]
      ? formatMechanicCaption(activeMechanicBanner)
      : null;

  const canContinueRun = hasContinuableV2Session(gameState);

  // Sync DOM inert attribute on underlying layout surface while blocking modals are open
  useEffect(() => {
    const el = layoutRef.current;
    if (el) {
      el.inert = modalBlockingInput;
    }
  }, [modalBlockingInput]);

  return (
    <div
      className={`v2-root ${phase.kind === 'fishing' ? 'v2-app--fishing' : ''}`}
      data-testid="v2-app-root"
      onPointerDown={ensureAudioStarted}
    >
      {/* Title Screen OR Active Voyage Shell (marked inert while blocking modals are open) */}
      <div
        ref={layoutRef}
        className="v2-layout-surface game-layout"
        inert={modalBlockingInput}
        aria-hidden={modalBlockingInput || undefined}
      >
      {phase.kind === 'title' || !run ? (
        <TitleScreenV2
          profile={gameState.profile}
          hotkeys={hotkeys}
          selectedRodId={selectedRodId}
          selectedHeat={selectedHeat}
          hasSavedRun={canContinueRun}
          savedRunSummary={
            canContinueRun && session
              ? { tide: session.run.tide, rodId: session.run.rodId, heat: session.run.heat }
              : null
          }
          onSelectRod={setSelectedRodId}
          onSelectHeat={setSelectedHeat}
          onStartRun={handleStartRun}
          onContinueRun={() => setOnTitle(false)}
          onStartDaily={handleStartDaily}
          onOpenGacha={() => setActiveOverlay('gacha')}
          onOpenLibrary={() => {
            setLibraryTab('aquarium');
            setActiveOverlay('library');
          }}
          onOpenSettings={() => setActiveOverlay('menu')}
        />
      ) : storyBeat ? (
        <StoryScreen
          beat={storyBeat}
          act={actForTide(run.tide)}
          dreadTier={run.narrative.dreadTier}
          rodId={run.rodId}
          blocked={activeOverlay !== null}
          onAdvance={advanceStory}
          onSkip={skipStory}
        />
      ) : (
        <div className="v2-shell">
          <SidebarHud
            run={run}
            phaseKind={phase.kind}
            displayScore={displayScore}
            displayMult={displayMult}
            canUseChum={isFishingIdle}
            onUseChum={() => dispatchCommand({ type: 'fishing.use_chum' })}
            onOpenLibrary={() => {
              setLibraryTab(run.narrative.unreadLogCount > 0 ? 'journal' : 'aquarium');
              setActiveOverlay('library');
            }}
            onOpenMenu={() => setActiveOverlay('menu')}
          />

          <div className="v2-main">
            <main className="v2-stage">
              {phase.kind === 'fishing' ? (
                <FishingStage
                  run={run}
                  stage={phase.stage}
                  hotkeys={hotkeys}
                  holdToPump={holdToPump}
                  modalOpen={modalBlockingInput}
                  mechanicBanner={mechanicBannerText}
                  onDismissMechanicBanner={() => setActiveMechanicBanner(null)}
                  onToggleHoldToPump={handleToggleHoldToPump}
                  onUseChum={() => dispatchCommand({ type: 'fishing.use_chum' })}
                  onStartCast={(
                    tier: CastTier,
                    bobberX: number,
                    bobberY: number,
                    spotBonus: boolean,
                    headSweetSpot: boolean,
                    targetedSpeciesId?: V2FishId,
                  ) =>
                    dispatchCommand({
                      type: 'fishing.start_cast',
                      tier,
                      bobberX,
                      bobberY,
                      spotBonus,
                      headSweetSpot,
                      targetedSpeciesId,
                    })
                  }
                  onStartDuel={(tier, targetedSpeciesId) =>
                    dispatchCommand({ type: 'fishing.start_duel', tier, targetedSpeciesId })
                  }
                  onTickDuel={(dtSec, input) =>
                    dispatchCommand({ type: 'fishing.tick_duel', dtSec, input })
                  }
                  onYank={() => dispatchCommand({ type: 'fishing.yank' })}
                  onHookBite={() => dispatchCommand({ type: 'fishing.hook_bite' })}
                  onTickWait={(dtMs, bait) =>
                    dispatchCommand({ type: 'fishing.tick_wait', dtMs, ...bait })
                  }
                  onTickReel={(params) =>
                    dispatchCommand({
                      type: 'fishing.tick_reel',
                      ...params,
                    })
                  }
                  onBailCast={() => dispatchCommand({ type: 'fishing.bail_cast' })}
                  onCollectCatch={() => dispatchCommand({ type: 'catch.collect' })}
                  onTensionChange={(t) => soundEngine.setTension(t)}
                />
              ) : phase.kind === 'shop' ? (
                <ShopAndBenchView
                  run={run}
                  profile={gameState.profile}
                  shop={phase.shop}
                  selectedLureId={selectedLureId}
                  onSelectLure={setSelectedLureId}
                  onUseBait={(slotIdx, targetInstanceId) =>
                    dispatchCommand({ type: 'fishing.use_bait', slotIdx, targetInstanceId })
                  }
                  onBuyOffer={(offerId) => dispatchCommand({ type: 'shop.buy', offerId })}
                  onRecruitCrew={(crewId) => dispatchCommand({ type: 'shop.recruit_crew', crewId })}
                  onReroll={() => dispatchCommand({ type: 'shop.reroll' })}
                  onSocketMod={(lureInstanceId, modId) =>
                    dispatchCommand({ type: 'shop.socket_mod', lureInstanceId, modId })
                  }
                  onUnsocketMod={(lureInstanceId, modIndex) =>
                    dispatchCommand({ type: 'shop.unsocket_mod', lureInstanceId, modIndex })
                  }
                  onMergeLures={(leftInstanceId, rightInstanceId) =>
                    dispatchCommand({ type: 'shop.merge_lures', leftInstanceId, rightInstanceId })
                  }
                  onCleanseCurse={(curseId) =>
                    dispatchCommand({ type: 'shop.cleanse_curse', curseId })
                  }
                  onSellHoldFish={(uid) => dispatchCommand({ type: 'shop.sell_hold_fish', uid })}
                  onSellAllHold={() => dispatchCommand({ type: 'shop.sell_all_hold' })}
                  onReleaseHoldFish={(uid) =>
                    dispatchCommand({ type: 'shop.release_hold_fish', uid })
                  }
                  onRepairLine={(amountPct) =>
                    dispatchCommand({ type: 'shop.repair_line', amountPct })
                  }
                  onPrepayDebt={(amount) => dispatchCommand({ type: 'shop.prepay_debt', amount })}
                  onTakeLoan={() => dispatchCommand({ type: 'shop.take_loan' })}
                  onLeaveShop={() => dispatchCommand({ type: 'shop.leave' })}
                />
              ) : (
                <SeaChartView
                  run={run}
                  modalOpen={modalBlockingInput}
                  onSelectLocation={(locationId) =>
                    dispatchCommand({ type: 'chart.select_location', locationId })
                  }
                  onEnterNode={(nodeId) => dispatchCommand({ type: 'chart.enter_node', nodeId })}
                  onSkipNode={(nodeId) => dispatchCommand({ type: 'chart.skip_node', nodeId })}
                />
              )}
            </main>

            <LureAndCrewTray
              run={run}
              selectedLureId={selectedLureId}
              onSelectLure={setSelectedLureId}
              canUseBait={canUseBaitItem}
              canUseCrew={canUseCrewMember}
              canManageLures={canManageLures}
              onUseBait={(slotIdx, targetInstanceId) =>
                dispatchCommand({ type: 'fishing.use_bait', slotIdx, targetInstanceId })
              }
              onUseCrew={(crewIdx) => dispatchCommand({ type: 'fishing.use_crew', crewIdx })}
              onReorderLures={(fromIdx, toIdx) =>
                dispatchCommand({ type: 'shop.reorder_lures', fromIdx, toIdx })
              }
              onSellLure={(instanceId) => dispatchCommand({ type: 'shop.sell_lure', instanceId })}
            />
          </div>
        </div>
      )}
      </div>

      {/* Single Active Modal / Phase Overlay (Never Nested) */}
      {activeOverlay === 'library' ? (
        <LibraryModal
          profile={gameState.profile}
          run={run}
          achievements={achievements}
          initialTab={libraryTab}
          onSetAquariumSlot={(slotIdx, speciesId) =>
            dispatchCommand({ type: 'meta.set_aquarium', slotIdx, speciesId })
          }
          onEquipCharm={(charmId, slotIdx) =>
            dispatchCommand({ type: 'meta.equip_charm', charmId, slotIdx })
          }
          onMarkLogRead={() => dispatchCommand({ type: 'narrative.mark_log_read' })}
          onClose={() => setActiveOverlay(null)}
        />
      ) : activeOverlay === 'menu' ? (
        <MenuModal
          inRun={Boolean(run) && !onTitle}
          hotkeys={hotkeys}
          holdToPump={holdToPump}
          displaySettings={displaySettings}
          muted={muted}
          onRebindHotkey={handleRebindHotkey}
          onResetHotkeys={handleResetHotkeys}
          onToggleHoldToPump={handleToggleHoldToPump}
          onChangeFontScale={handleChangeFontScale}
          onToggleCrt={handleToggleCrt}
          onToggleMute={handleToggleMute}
          onReturnToTitle={() => {
            setActiveOverlay(null);
            setOnTitle(true);
          }}
          onAbandonRun={() => {
            setActiveOverlay(null);
            dispatchCommand({ type: 'run.abandon' });
          }}
          onClose={() => setActiveOverlay(null)}
        />
      ) : activeOverlay === 'gacha' ? (
        <GachaModalV2
          profile={gameState.profile}
          lastResults={lastGachaResults}
          onPull={handlePullGacha}
          onEquipCharm={(charmId, slotIdx) =>
            dispatchCommand({ type: 'meta.equip_charm', charmId, slotIdx })
          }
          onClose={() => setActiveOverlay(null)}
        />
      ) : storyBeat ? null : run && phase.kind === 'encounter_clear' ? (
        <EncounterClearModal
          run={run}
          summary={phase.summary}
          onPackFish={(uid) => dispatchCommand({ type: 'clear.pack_fish', uid })}
          onGutFish={(uid) => dispatchCommand({ type: 'clear.gut_fish', uid })}
          onReleaseFish={(uid) => dispatchCommand({ type: 'clear.release_fish', uid })}
          onContinue={() => dispatchCommand({ type: 'clear.continue' })}
        />
      ) : run && phase.kind === 'tank_draft' ? (
        <TankDraftModal
          options={phase.options}
          onPick={(speciesId) => dispatchCommand({ type: 'tank.draft_pick', speciesId })}
        />
      ) : run && phase.kind === 'event' ? (
        <EventModalV2
          run={run}
          event={phase.event}
          onChoose={(choiceId) => dispatchCommand({ type: 'event.choose', choiceId })}
          onContinue={() => dispatchCommand({ type: 'event.continue' })}
        />
      ) : run && phase.kind === 'debt_audit' ? (
        <DebtAuditModal
          run={run}
          profile={gameState.profile}
          dueAmount={phase.dueAmount}
          offersAmendment={phase.offersAmendment}
          onPayDebt={() => dispatchCommand({ type: 'audit.pay_debt' })}
          onSignAmendment={(amendmentId) =>
            dispatchCommand({ type: 'audit.sign_amendment', amendmentId })
          }
          onForfeit={() => dispatchCommand({ type: 'audit.forfeit' })}
        />
      ) : run && phase.kind === 'drydock' ? (
        <DrydockModal
          run={run}
          repaired={phase.repaired}
          rested={phase.rested}
          expandedHold={phase.expandedHold}
          onRespool={(paidUpgrade) => dispatchCommand({ type: 'drydock.respool', paidUpgrade })}
          onShoreLeave={() => dispatchCommand({ type: 'drydock.shore_leave' })}
          onExpandHold={() => dispatchCommand({ type: 'drydock.expand_hold' })}
          onCleanseSaltMark={() => dispatchCommand({ type: 'drydock.cleanse_salt_mark' })}
          onLeave={() => dispatchCommand({ type: 'drydock.leave' })}
        />
      ) : run && phase.kind === 'limp_home' ? (
        <LimpHomeModal
          bossName={phase.bossName}
          durabilityCost={phase.durabilityCost}
          dreadCost={phase.dreadCost}
          debtCost={phase.debtCost}
          onAccept={() => dispatchCommand({ type: 'limp_home.accept' })}
          onDecline={() => dispatchCommand({ type: 'limp_home.decline' })}
        />
      ) : run && (phase.kind === 'victory' || phase.kind === 'gameover') ? (
        <RunEndV2
          run={run}
          mode={phase}
          onEnterEndless={() => dispatchCommand({ type: 'run.enter_endless' })}
          onReturnTitle={() => {
            dispatchCommand({ type: 'run.abandon' });
            setOnTitle(true);
          }}
        />
      ) : null}

      {/* Whisper Toast Queue */}
      {toasts.length > 0 && (
        <div className="v2-toast-stack" role="status" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`v2-toast v2-toast-${toast.tone}`}>
              {toast.text}
            </div>
          ))}
        </div>
      )}

      {/* Optional CRT Scanlines Overlay */}
      {displaySettings.crtEnabled && <div className="crt-overlay" aria-hidden="true" />}
    </div>
  );
}

export default V2App;
