import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type {
  CastTier,
  FishFamily,
  FishSpeciesId,
  FishingSubPhase,
  GachaPullResult,
  MetaProfile,
  RodId,
  RunState,
} from './types/game';
import type { PendingCatchData, ReelLiveState } from './types/components';
import type {
  ExpansionMetaState,
  HatId,
  LocationId,
  MarketFishOffer,
  PendingBossReward,
  RelicRodId,
} from './expansion/types';
import type {
  AchievementDef,
  AchievementState,
  HarborEventDef,
  HarborEventId,
  VfxBurstEvent,
} from './systems/types';
import { BAIT_LIST, ROD_BY_ID, TIDE_TAG_BY_ID } from './data/catalog';
import { FAMILY_LABELS } from './data/fish';
import { LURE_LIST } from './data/lures';
import {
  activateBait,
  advanceFromShop,
  applyCatchToRun,
  applyRelicRodSwap,
  applySkipTagToMeta,
  applySnapToRun,
  buyShopItem,
  createInitialRun,
  enterEndlessMode,
  getEffectiveReelDifficulty,
  getInterestCap,
  getTotalSweetZoneBonus,
  normalizeSweetStreak,
  openShopAfterClear,
  reorderLures,
  rerollShop,
  rollFishForCast,
  rollShopUnlockedGearOffer,
  scaleBlindsForDaily,
  sellLure,
  setAquariumSlot,
  skipBlind,
  startBlind,
  useChum,
  type ExpansionContext,
} from './game/engine';
import {
  GACHA_PULL_COST_1,
  computeAquariumAuras,
  createOwnedLure,
  lureSellValue,
  pullMetaGacha,
} from './game/gacha';
import {
  clearSavedRun,
  clearSession,
  loadMeta,
  loadRun,
  loadSession,
  saveMeta,
  saveRun,
  saveSession,
  type SavedSessionEnvelope,
} from './game/storage';
import {
  isBaitMatchedToLocation,
  pickDailyLocationOffers,
} from './expansion/locations';
import {
  loadExpansionMeta,
  RIVAL_BOSS_BY_RULE,
  saveExpansionMeta,
  unlockBossReward,
} from './expansion/bossUnlocks';
import {
  buildMarketOffers,
  gutFishForChum,
  releaseFishForPearls,
  sellAllMarketFish,
  sellMarketFish,
} from './expansion/fishMarket';
import {
  createRng,
  formatSeedCode,
  getDailyChallenge,
} from './systems/seededRng';
import { pickHarborEvent } from './systems/events';
import {
  evaluateAchievements,
  loadAchievements,
  saveAchievements,
} from './systems/achievements';
import { synth } from './audio/synth';
import { music } from './audio/music';
import { BackgroundCanvas } from './components/BackgroundCanvas';
import { PondCanvas } from './components/PondCanvas';
import { VfxOverlay } from './components/VfxOverlay';
import { TitleScreen } from './components/TitleScreen';
import { LocationSelectView } from './components/LocationSelectView';
import { BlindSelectView } from './components/BlindSelectView';
import { HudSidebar } from './components/HudSidebar';
import { LureTray } from './components/LureTray';
import { ReelBar } from './components/ReelBar';
import { CatchBanner } from './components/CatchBanner';
import { ShopView, type UnlockedGearOffer } from './components/ShopView';
import { FishMarketPanel } from './components/FishMarketPanel';
import { BlindClearModal } from './components/BlindClearModal';
import { BossRewardModal } from './components/BossRewardModal';
import { EventModal } from './components/EventModal';
import { AquariumModal } from './components/AquariumModal';
import { TrophyLockerModal } from './components/TrophyLockerModal';
import { HandbookModal } from './components/HandbookModal';
import { AchievementsModal } from './components/AchievementsModal';
import { RunEndScreen } from './components/RunEndScreen';
import { PixelSprite } from './components/PixelSprite';
import { TutorialOverlay } from './components/TutorialOverlay';
import { HotkeysPage } from './components/HotkeysPage';
import { GachaPage } from './components/GachaPage';
import { TUTORIAL_STEPS } from './data/tutorialSteps';
import {
  formatBindingPair,
  formatKeyCode,
  loadHotkeys,
  matchesHotkey,
  mouseEventToCode,
  resetHotkeys,
  saveHotkeys,
  type HotkeyMap,
} from './systems/hotkeys';
import {
  applyDisplaySettings,
  loadDisplaySettings,
  resetDisplaySettings,
  saveDisplaySettings,
  type DisplaySettings,
  type FontScaleValue,
} from './systems/displaySettings';

type ActiveModal =
  | null
  | 'aquarium'
  | 'locker'
  | 'handbook'
  | 'achievements'
  | 'hotkeys'
  | 'gacha';

function getCastTierCost(tier: CastTier, rodId: RodId): number {
  if (tier === 1) return 0;
  if (tier === 2) return rodId === 'high_roller' ? 0 : 2;
  return rodId === 'high_roller' ? 2 : 5;
}

function getCastTierTooltip(tier: CastTier, cost: number): string {
  if (tier === 1) return 'Standard cast (Free)';
  if (tier === 2) {
    return `Power Cast (${cost > 0 ? `$${cost}` : 'Free'}): +2 Mult and +10% Rare+ luck`;
  }
  return `Trophy Cast ($${cost}): +2 Mult, ×1.4 Mult finisher, and +30% Rare+ luck`;
}

export default function App() {
  const [meta, setMeta] = useState<MetaProfile>(() => loadMeta());
  const [expMeta, setExpMeta] = useState<ExpansionMetaState>(() =>
    loadExpansionMeta(),
  );
  const [achievements, setAchievements] = useState<AchievementState>(() =>
    loadAchievements(),
  );
  const [savedSession, setSavedSession] = useState<SavedSessionEnvelope | null>(
    () => loadSession(),
  );
  const [savedLegacyRun, setSavedLegacyRun] = useState<RunState | null>(() =>
    loadRun(),
  );
  const [run, setRun] = useState<RunState | null>(null);
  const [selectedRodId, setSelectedRodId] = useState<RodId>('bamboo');

  // Seeded RNG with call-count tracking for exact Continue Run determinism
  const [seed, setSeed] = useState<number>(() => Date.now() >>> 0);
  const rngCallsRef = useRef<number>(0);
  const rngRef = useRef<() => number>(createRng(Date.now() >>> 0));

  const initTrackedRng = useCallback((runSeed: number, fastForwardCalls = 0) => {
    const base = createRng(runSeed >>> 0);
    for (let i = 0; i < fastForwardCalls; i++) {
      base();
    }
    rngCallsRef.current = fastForwardCalls;
    rngRef.current = () => {
      rngCallsRef.current += 1;
      return base();
    };
  }, []);

  // Run expansion state (persisted in SavedSessionEnvelope!)
  const [dailyTargetMult, setDailyTargetMult] = useState<number>(1);
  const [locationId, setLocationId] =
    useState<LocationId>('freshwater_creek');
  const [dailyLocations, setDailyLocations] = useState<
    [LocationId, LocationId, LocationId]
  >(['freshwater_creek', 'coral_atoll', 'gilded_wharf']);
  const [locationPickedForTide, setLocationPickedForTide] = useState<number>(0);
  const [equippedHatId, setEquippedHatId] = useState<HatId | null>(null);
  const [activeRelicRodId, setActiveRelicRodId] = useState<RelicRodId | null>(
    null,
  );
  const [waterMatchedBait, setWaterMatchedBait] = useState<boolean>(false);
  const [bonusChumNextBlind, setBonusChumNextBlind] = useState<number>(0);
  const [runBestWeights, setRunBestWeights] = useState<
    Partial<Record<FishSpeciesId, number>>
  >({});

  // Market, Boss Reward & Shop gear offer
  const [marketOffers, setMarketOffers] = useState<MarketFishOffer[]>([]);
  const [pendingBossReward, setPendingBossReward] =
    useState<PendingBossReward | null>(null);
  const [showBossReward, setShowBossReward] = useState<boolean>(false);
  const [gearOffer, setGearOffer] = useState<UnlockedGearOffer | null>(null);
  const [gearOfferSold, setGearOfferSold] = useState<boolean>(false);

  // Events, Notices & Achievement Toasts
  const [seenEventIds, setSeenEventIds] = useState<HarborEventId[]>([]);
  const [activeEvent, setActiveEvent] = useState<HarborEventDef | null>(null);
  const [eventOutcome, setEventOutcome] = useState<string | null>(null);
  const [pendingPostEventShop, setPendingPostEventShop] = useState(false);
  const [toastQueue, setToastQueue] = useState<AchievementDef[]>([]);
  const [pulledMythicGacha, setPulledMythicGacha] = useState(false);
  const [triggeredBigCombo, setTriggeredBigCombo] = useState(false);
  const [noticeBanner, setNoticeBanner] = useState<{
    text: string;
    tone: 'gold' | 'red' | 'blue';
  } | null>(null);

  // Fishing sub-phase state
  const [subPhase, setSubPhase] = useState<FishingSubPhase>('idle');
  const [castTier, setCastTier] = useState<CastTier>(1);
  const paidCastTierRef = useRef<CastTier>(1);
  const paidCastCostRef = useRef<number>(0);
  const [castPower, setCastPower] = useState(0);
  const [reelTension, setReelTension] = useState(0.5);
  const [reelLiveState, setReelLiveState] = useState<ReelLiveState | null>(null);
  const [bobberTarget, setBobberTarget] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [pendingCatch, setPendingCatch] = useState<PendingCatchData | null>(
    null,
  );
  const [activeCastFish, setActiveCastFish] = useState<
    ReturnType<typeof rollFishForCast> | null
  >(null);
  const [spotHit, setSpotHit] = useState(false);
  const [headSweetSpot, setHeadSweetSpot] = useState(false);
  const targetedSpeciesRef = useRef<FishSpeciesId | undefined>(undefined);
  const [perfectHook, setPerfectHook] = useState(false);

  // Interactive tutorial state
  const [tutorialActive, setTutorialActive] = useState(false);
  const [tutorialStepIndex, setTutorialStepIndex] = useState(0);
  const [tutorialVisible, setTutorialVisible] = useState(false);
  const tutorialSeenRef = useRef({ reeling: false, catch: false, shop: false });
  const [highlightedLureId, setHighlightedLureId] = useState<string | null>(
    null,
  );
  const [liveScore, setLiveScore] = useState(0);
  const [liveMult, setLiveMult] = useState(1);
  const spaceHeldRef = useRef<boolean>(false);
  const [reelInitialHolding, setReelInitialHolding] = useState(false);

  // Overlays & preferences
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [returnToGacha, setReturnToGacha] = useState(false);
  const [hotkeys, setHotkeys] = useState<HotkeyMap>(() => loadHotkeys());
  const hotkeysRef = useRef<HotkeyMap>(hotkeys);
  hotkeysRef.current = hotkeys;
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings>(() =>
    loadDisplaySettings(),
  );
  const crtEnabled = displaySettings.crtEnabled;
  const [sfxMuted, setSfxMuted] = useState(() => synth.isMuted());
  const [bgmMuted, setBgmMuted] = useState(() => music.isMuted());
  const [bursts, setBursts] = useState<VfxBurstEvent[]>([]);
  const burstSeqRef = useRef(1);
  const burstTimersRef = useRef<Set<number>>(new Set());

  const castRafRef = useRef<number | null>(null);
  const castPowerRef = useRef(0);
  const castDirRef = useRef<1 | -1>(1);
  const castLastTsRef = useRef<number>(0);
  const waitTimerRef = useRef<number | null>(null);
  const biteTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const biteStartRef = useRef<number>(0);

  // Holds post-catch transition until CatchBanner finishes (already atomically persisted!)
  const pendingPostRevealRef = useRef<{
    nextRun: RunState;
    nextMeta: MetaProfile;
    nextExp: ExpansionMetaState;
    bossReward: PendingBossReward | null;
    offers: MarketFishOffer[];
    hasBigCombo: boolean;
    caughtWeight: number;
    isPoly: boolean;
  } | null>(null);

  const dailyChallenge = useMemo(() => getDailyChallenge(), []);
  const auras = useMemo(() => computeAquariumAuras(meta), [meta]);
  const seedCode = useMemo(() => formatSeedCode(seed), [seed]);
  const collectionCount = useMemo(
    () => Object.keys(meta.collection).length,
    [meta.collection],
  );
  const isBoss = Boolean(run?.activeBossRuleId);
  const rivalBossPortraitId = run?.activeBossRuleId
    ? RIVAL_BOSS_BY_RULE[run.activeBossRuleId].portraitId
    : null;
  const interestCap = useMemo(
    () => getInterestCap(equippedHatId, meta),
    [equippedHatId, meta],
  );
  const reelSpecies = useMemo(() => {
    if (!activeCastFish) return null;
    return {
      ...activeCastFish.species,
      reelDifficulty: getEffectiveReelDifficulty(
        activeCastFish.species,
        locationId,
      ),
    };
  }, [activeCastFish, locationId]);

  const showNotice = useCallback(
    (text: string, tone: 'gold' | 'red' | 'blue' = 'gold', ms = 2500) => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      setNoticeBanner({ text, tone });
      noticeTimerRef.current = window.setTimeout(() => {
        setNoticeBanner(null);
        noticeTimerRef.current = null;
      }, ms);
    },
    [],
  );

  const clearBursts = useCallback(() => {
    for (const timer of burstTimersRef.current) {
      window.clearTimeout(timer);
    }
    burstTimersRef.current.clear();
    setBursts([]);
  }, []);

  const pushBurst = useCallback((burst: Omit<VfxBurstEvent, 'id'>) => {
    const id = burstSeqRef.current++;
    setBursts((prev) => [...prev.slice(-5), { ...burst, id }]);
    const timer = window.setTimeout(() => {
      burstTimersRef.current.delete(timer);
      setBursts((prev) => prev.filter((item) => item.id !== id));
    }, 1400);
    burstTimersRef.current.add(timer);
  }, []);

  const expansionCtx: ExpansionContext = useMemo(
    () => ({
      locationId,
      equippedHatId,
      activeRelicRodId,
      waterMatchedBait,
      dailyTargetMult,
      runBestWeights,
    }),
    [
      locationId,
      equippedHatId,
      activeRelicRodId,
      waterMatchedBait,
      dailyTargetMult,
      runBestWeights,
    ],
  );

  const buildSessionSnapshot = useCallback(
    (targetRun: RunState): SavedSessionEnvelope => ({
      run: targetRun,
      seed,
      rngCalls: rngCallsRef.current,
      dailyTargetMult,
      locationId,
      dailyLocations,
      locationPickedForTide,
      equippedHatId,
      activeRelicRodId,
      waterMatchedBait,
      bonusChumNextBlind,
      seenEventIds,
      marketOffers,
      gearOffer,
      gearOfferSold,
      pendingBossReward,
      runBestWeights,
    }),
    [
      seed,
      dailyTargetMult,
      locationId,
      dailyLocations,
      locationPickedForTide,
      equippedHatId,
      activeRelicRodId,
      waterMatchedBait,
      bonusChumNextBlind,
      seenEventIds,
      marketOffers,
      gearOffer,
      gearOfferSold,
      pendingBossReward,
      runBestWeights,
    ],
  );

  // Persist meta & expansion meta & achievements
  useEffect(() => {
    saveMeta(meta);
  }, [meta]);
  useEffect(() => {
    saveExpansionMeta(expMeta);
  }, [expMeta]);
  useEffect(() => {
    saveAchievements(achievements);
  }, [achievements]);
  useEffect(() => {
    saveHotkeys(hotkeys);
  }, [hotkeys]);
  useEffect(() => {
    applyDisplaySettings(displaySettings);
    saveDisplaySettings(displaySettings);
  }, [displaySettings]);

  const handleChangeFontScale = useCallback((fontScale: FontScaleValue) => {
    synth.playClick();
    setDisplaySettings((prev) => ({ ...prev, fontScale }));
  }, []);

  const handleToggleCrt = useCallback(() => {
    synth.playClick();
    setDisplaySettings((prev) => ({ ...prev, crtEnabled: !prev.crtEnabled }));
  }, []);

  const handleResetSettings = useCallback(() => {
    synth.playClick();
    setHotkeys(resetHotkeys());
    setDisplaySettings(resetDisplaySettings());
  }, []);

  // Persist full active session whenever meaningful run state changes
  useEffect(() => {
    if (!run || run.phase === 'title' || run.phase === 'gameover') return;
    const pending = pendingPostRevealRef.current;
    const toSave = pending?.nextRun ?? run;
    if (toSave.phase === 'gameover') {
      clearSavedRun();
      clearSession();
      setSavedSession(null);
      setSavedLegacyRun(null);
      return;
    }
    const baseSnap = buildSessionSnapshot(toSave);
    const snap: SavedSessionEnvelope = pending
      ? {
          ...baseSnap,
          waterMatchedBait: false,
          marketOffers: pending.offers.length > 0 ? pending.offers : baseSnap.marketOffers,
          pendingBossReward: pending.bossReward ?? baseSnap.pendingBossReward,
        }
      : baseSnap;
    saveRun(toSave);
    saveSession(snap);
    setSavedSession(snap);
    setSavedLegacyRun(toSave);
  }, [run, buildSessionSnapshot]);

  // Dynamic music sync
  useEffect(() => {
    if (!run || run.phase === 'title') {
      music.setMode('title');
    } else if (run.phase === 'shop' || run.phase === 'blind_clear') {
      music.setMode('shop');
    } else if (run.phase === 'fishing' && run.activeBossRuleId) {
      music.setMode('boss');
    } else {
      music.setMode('fishing');
    }
  }, [run?.phase, run?.activeBossRuleId]);

  // Unlock audio on first gesture + track held Space globally
  useEffect(() => {
    const unlock = () => {
      synth.unlock();
      music.unlock();
    };
    const onDown = (e: KeyboardEvent) => {
      if (matchesHotkey(e.code, hotkeysRef.current.castHook)) {
        spaceHeldRef.current = true;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (matchesHotkey(e.code, hotkeysRef.current.castHook)) {
        spaceHeldRef.current = false;
      }
    };
    const onBlur = () => {
      spaceHeldRef.current = false;
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Toast queue auto-advance (never drops simultaneous badge unlocks!)
  const activeToast = toastQueue[0] ?? null;
  useEffect(() => {
    if (!activeToast) return;
    const t = window.setTimeout(() => {
      setToastQueue((prev) => prev.slice(1));
    }, 2800);
    return () => window.clearTimeout(t);
  }, [activeToast]);

  const clearFishingTimers = useCallback(() => {
    if (castRafRef.current !== null) {
      cancelAnimationFrame(castRafRef.current);
      castRafRef.current = null;
    }
    if (waitTimerRef.current !== null) {
      window.clearTimeout(waitTimerRef.current);
      waitTimerRef.current = null;
    }
    if (biteTimerRef.current !== null) {
      window.clearTimeout(biteTimerRef.current);
      biteTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearFishingTimers();
      for (const timer of burstTimersRef.current) {
        window.clearTimeout(timer);
      }
      burstTimersRef.current.clear();
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, [clearFishingTimers]);

  // Evaluate achievements cleanly
  const checkBadges = useCallback(
    (
      nextRun: RunState | null,
      nextMeta: MetaProfile,
      nextExp: ExpansionMetaState,
      opts?: {
        mythicGacha?: boolean;
        bigCombo?: boolean;
        biggestKg?: number;
        poly?: boolean;
      },
    ) => {
      const biggestEntryKg = Object.values(nextMeta.collection).reduce(
        (max, e) => Math.max(max, e?.bestWeightKg ?? 0),
        opts?.biggestKg ?? 0,
      );
      const hasPoly =
        Boolean(opts?.poly) ||
        Boolean(nextRun?.livewell.some((f) => f.edition === 'polychrome'));

      const evalRes = evaluateAchievements(achievements, {
        totalCatches: nextMeta.totalCatches,
        caughtSpeciesIds: Object.keys(nextMeta.collection),
        biggestWeightKg: biggestEntryKg,
        bestSingleCatchScore: nextMeta.bestSingleCatchScore,
        totalMoneyEarned: nextRun?.totalMoneyEarned ?? 0,
        defeatedBossCount: nextExp.defeatedBosses.length,
        aquariumFilledCount: nextMeta.aquariumSlots.filter(Boolean).length,
        pulledMythicGacha: Boolean(opts?.mythicGacha || pulledMythicGacha),
        highestTide: Math.max(nextMeta.bestRunTide, nextRun?.tide ?? 0),
        wonRun: nextMeta.runsWon > 0 || nextRun?.phase === 'victory',
        triggeredRainbowOrFullCooler: Boolean(
          opts?.bigCombo || triggeredBigCombo,
        ),
        caughtPolychrome: hasPoly,
      });

      if (evalRes.newlyUnlocked.length > 0) {
        setAchievements(evalRes.nextState);
        setToastQueue((prev) => [...prev, ...evalRes.newlyUnlocked]);
        if (evalRes.bonusPearls > 0) {
          setMeta((cur) => ({ ...cur, pearls: cur.pearls + evalRes.bonusPearls }));
          if (nextRun) {
            setRun((cur) =>
              cur ? { ...cur, pearls: cur.pearls + evalRes.bonusPearls } : cur,
            );
          }
        }
        synth.playRarityReveal('legendary');
      }
    },
    [achievements, pulledMythicGacha, triggeredBigCombo],
  );

  // Start new standard or Daily Challenge run
  const startRunWithSeed = useCallback(
    (
      rodId: RodId,
      runSeed: number,
      modifiers?: {
        targetMult?: number;
        moneyBonus?: number;
        pearlsBonus?: number;
        dailyDateKey?: string;
        startingLureId?: RunState['lures'][number]['id'];
      },
    ) => {
      clearFishingTimers();
      synth.unlock();
      music.unlock();
      synth.playClick();

      const nextSeed = runSeed >>> 0;
      setSeed(nextSeed);
      initTrackedRng(nextSeed, 0);
      const rng = rngRef.current;

      const tMult = modifiers?.targetMult ?? 1;
      setDailyTargetMult(tMult);

      let fresh = createInitialRun(rodId, meta, rng);
      if (tMult !== 1) {
        const scaledBlinds = scaleBlindsForDaily(fresh.blinds, tMult);
        fresh = {
          ...fresh,
          blinds: scaledBlinds,
          targetScore: scaledBlinds[fresh.activeBlindIndex].targetScore,
        };
      }
      if (modifiers?.moneyBonus) {
        fresh = { ...fresh, money: fresh.money + modifiers.moneyBonus };
      }
      const dailyPearls = modifiers?.pearlsBonus ?? 0;
      const canClaimDailyPearls =
        dailyPearls > 0 &&
        (!modifiers?.dailyDateKey ||
          meta.claimedDailyDate !== modifiers.dailyDateKey);
      if (canClaimDailyPearls) {
        fresh = { ...fresh, pearls: fresh.pearls + dailyPearls };
        setMeta((cur) => {
          if (
            modifiers?.dailyDateKey &&
            cur.claimedDailyDate === modifiers.dailyDateKey
          ) {
            return cur;
          }
          return {
            ...cur,
            pearls: cur.pearls + dailyPearls,
            ...(modifiers?.dailyDateKey
              ? { claimedDailyDate: modifiers.dailyDateKey }
              : {}),
          };
        });
      }
      if (modifiers?.startingLureId && fresh.lures.length < fresh.lureSlots) {
        fresh = {
          ...fresh,
          lures: [...fresh.lures, createOwnedLure(modifiers.startingLureId)],
        };
      }

      const locChoices = pickDailyLocationOffers(fresh.tide, rng);
      setDailyLocations(locChoices);
      setLocationId(locChoices[0]);
      setLocationPickedForTide(0);
      setEquippedHatId(expMeta.equippedStartHat);
      setActiveRelicRodId(null);
      setWaterMatchedBait(false);
      setBonusChumNextBlind(0);
      setRunBestWeights({});
      setMarketOffers([]);
      setPendingBossReward(null);
      setShowBossReward(false);
      setGearOffer(null);
      setGearOfferSold(false);
      setSeenEventIds([]);
      setActiveEvent(null);
      setEventOutcome(null);
      setPendingCatch(null);
      setActiveCastFish(null);
      setReelLiveState(null);
      setHeadSweetSpot(false);
      pendingPostRevealRef.current = null;
      setSubPhase('idle');
      setCastTier(1);
      paidCastTierRef.current = 1;
      paidCastCostRef.current = 0;
      setLiveScore(0);
      setLiveMult(1);
      setNoticeBanner(null);
      clearBursts();
      setRun(fresh);
    },
    [
      clearFishingTimers,
      clearBursts,
      initTrackedRng,
      meta,
      expMeta.equippedStartHat,
    ],
  );

  const handleStartNewRun = () => {
    setTutorialActive(false);
    setTutorialVisible(false);
    startRunWithSeed(selectedRodId, Date.now() >>> 0);
  };

  const handleStartTutorial = () => {
    setActiveModal(null);
    tutorialSeenRef.current = { reeling: false, catch: false, shop: false };
    setTutorialActive(true);
    setTutorialStepIndex(0);
    setTutorialVisible(true);
    startRunWithSeed('bamboo', 0xba170001);
  };

  const handleStartDaily = () => {
    setActiveModal(null);
    setTutorialActive(false);
    setTutorialVisible(false);
    startRunWithSeed(dailyChallenge.rodId, dailyChallenge.seed, {
      targetMult: dailyChallenge.targetMult,
      moneyBonus: dailyChallenge.startingMoneyBonus,
      pearlsBonus: dailyChallenge.startingPearlsBonus,
      dailyDateKey: dailyChallenge.dateKey,
      startingLureId: dailyChallenge.startingLureId,
    });
  };

  const handleContinueRun = () => {
    synth.playClick();
    if (savedSession) {
      setSeed(savedSession.seed);
      initTrackedRng(savedSession.seed, savedSession.rngCalls);
      setDailyTargetMult(savedSession.dailyTargetMult);
      setLocationId(savedSession.locationId);
      setDailyLocations(savedSession.dailyLocations);
      setLocationPickedForTide(savedSession.locationPickedForTide);
      setEquippedHatId(savedSession.equippedHatId);
      setActiveRelicRodId(savedSession.activeRelicRodId);
      setWaterMatchedBait(savedSession.waterMatchedBait);
      setBonusChumNextBlind(savedSession.bonusChumNextBlind);
      setSeenEventIds(savedSession.seenEventIds);
      setMarketOffers(savedSession.marketOffers);
      setGearOffer(savedSession.gearOffer);
      setGearOfferSold(savedSession.gearOfferSold);
      setPendingBossReward(savedSession.pendingBossReward);
      setRunBestWeights(savedSession.runBestWeights);
      setShowBossReward(
        savedSession.run.phase === 'victory' &&
          savedSession.pendingBossReward !== null,
      );
      setPendingCatch(null);
      setActiveCastFish(null);
      pendingPostRevealRef.current = null;
      setSubPhase('idle');
      clearBursts();
      setRun(savedSession.run);
      return;
    }
    if (!savedLegacyRun) return;
    const locs = pickDailyLocationOffers(savedLegacyRun.tide, rngRef.current);
    setDailyLocations(locs);
    setLocationId(locs[0]);
    setLocationPickedForTide(savedLegacyRun.tide);
    setEquippedHatId(expMeta.equippedStartHat);
    setSubPhase('idle');
    clearBursts();
    setRun(savedLegacyRun);
  };

  const handleSelectLocation = (id: LocationId) => {
    if (!run) return;
    synth.playClick();
    setLocationId(id);
    setLocationPickedForTide(run.tide);
    setWaterMatchedBait(false);
    if (tutorialActive && tutorialStepIndex === 0) {
      setTutorialStepIndex(1);
      setTutorialVisible(true);
    }
  };

  const handlePlayBlind = (index: 0 | 1 | 2) => {
    if (!run) return;
    synth.playClick();
    let started = startBlind(run, index, meta, rngRef.current, expansionCtx);
    if (bonusChumNextBlind > 0) {
      started = {
        ...started,
        chumRemaining: started.chumRemaining + bonusChumNextBlind,
        maxChum: started.maxChum + bonusChumNextBlind,
      };
      setBonusChumNextBlind(0);
    }
    setRun(started);
    setSubPhase('idle');
    setBobberTarget(null);
    setPendingCatch(null);
    setActiveCastFish(null);
    setReelLiveState(null);
    setHeadSweetSpot(false);
    pendingPostRevealRef.current = null;
    setWaterMatchedBait(false);
    setLiveScore(0);
    setLiveMult(1);
    setNoticeBanner(null);
    clearBursts();
    if (tutorialActive && tutorialStepIndex === 1) {
      setTutorialStepIndex(2);
      setTutorialVisible(true);
    }
  };

  const handleSkipBlind = (index: 0 | 1 | 2) => {
    if (!run) return;
    const tagId = run.blinds[index].skipTagId;
    const beforeLevels = { ...run.familyLevels };
    synth.playCoin();
    const skipped = skipBlind(run, index, meta, rngRef.current);
    setRun(skipped);

    if (tagId) {
      setMeta((cur) => applySkipTagToMeta(cur, tagId));
      const tag = TIDE_TAG_BY_ID[tagId];
      if (tagId === 'chart_surge') {
        const leveled = (Object.keys(beforeLevels) as FishFamily[])
          .filter((f) => skipped.familyLevels[f] > beforeLevels[f])
          .map((f) => `${FAMILY_LABELS[f]} Lv.${skipped.familyLevels[f]}`);
        showNotice(`Chart Surge: ${leveled.join(', ')}`, 'blue', 3200);
      } else {
        showNotice(`${tag.name}: ${tag.shortDesc}`, 'gold', 2800);
      }
    }
  };

  const handleUseChum = useCallback(() => {
    if (!run || run.phase !== 'fishing' || subPhase !== 'idle') return;
    if (run.chumRemaining <= 0) return;
    synth.playChum();
    pushBurst({ kind: 'splash', x: 0.52, y: 0.58 });
    setRun(useChum(run, meta, rngRef.current, expansionCtx));
  }, [run, subPhase, meta, expansionCtx, pushBurst]);

  const handleUseBait = useCallback(
    (slotIdx: number) => {
      if (!run || run.phase !== 'fishing' || subPhase !== 'idle') return;
      const baitId = run.baits[slotIdx];
      if (!baitId) return;
      const matched = isBaitMatchedToLocation(baitId, locationId);
      const { nextRun, nextMeta } = activateBait(
        run,
        meta,
        slotIdx,
        rngRef.current,
        expansionCtx,
      );
      if (nextRun === run) return;
      synth.playCoin();
      setRun(nextRun);
      setMeta(nextMeta);
      if (matched) {
        setWaterMatchedBait(true);
        pushBurst({
          kind: 'xmult',
          x: 0.5,
          y: 0.38,
          label: 'Water Match ×1.5',
          color: '#ffc312',
        });
      }
    },
    [run, subPhase, meta, locationId, expansionCtx, pushBurst],
  );

  const startWaitingForBite = useCallback(
    (
      target: { x: number; y: number },
      hitFish: boolean,
      power: number,
      hitSpeciesId?: FishSpeciesId,
      isHeadSweetSpot = false,
    ) => {
      if (!run) return;
      clearFishingTimers();
      const cost = getCastTierCost(castTier, run.rodId);
      const effectiveTier: CastTier = run.money >= cost ? castTier : 1;
      const effectiveCost = getCastTierCost(effectiveTier, run.rodId);

      // Lock the paid tier & cost for the duration of this cast!
      paidCastTierRef.current = effectiveTier;
      paidCastCostRef.current = effectiveCost;
      targetedSpeciesRef.current = hitSpeciesId;

      if (effectiveCost > 0) {
        setRun((cur) =>
          cur ? { ...cur, money: Math.max(0, cur.money - effectiveCost) } : cur,
        );
      }

      setBobberTarget(target);
      setSpotHit(hitFish);
      setHeadSweetSpot(isHeadSweetSpot);
      setSubPhase('waiting');
      setNoticeBanner(null);
      synth.playCast(power);

      if (isHeadSweetSpot) {
        pushBurst({
          kind: 'score',
          x: target.x,
          y: Math.max(0.18, target.y - 0.05),
          label: 'Head Sweet-Spot!',
          color: '#ffc312',
        });
      }

      const waitMs = Math.round(580 + rngRef.current() * 740);
      waitTimerRef.current = window.setTimeout(() => {
        synth.playSplash();
        pushBurst({ kind: 'splash', x: target.x, y: target.y });
        setSubPhase('bite');
        biteStartRef.current = performance.now();
        synth.playBite();

        biteTimerRef.current = window.setTimeout(() => {
          const refund = paidCastCostRef.current;
          paidCastCostRef.current = 0;
          targetedSpeciesRef.current = undefined;
          setHeadSweetSpot(false);
          if (refund > 0) {
            setRun((cur) => (cur ? { ...cur, money: cur.money + refund } : cur));
          }
          setSubPhase('idle');
          setBobberTarget(null);
          showNotice(
            refund > 0
              ? `Too slow! Cast kept and $${refund} refunded.`
              : 'Too slow! Cast kept.',
            'blue',
            2200,
          );
        }, 2100);
      }, waitMs);
    },
    [run, castTier, clearFishingTimers, pushBurst, showNotice],
  );

  const handleBeginCast = useCallback(() => {
    if (!run || run.phase !== 'fishing') return;
    if (subPhase === 'idle') {
      setSubPhase('casting');
      castPowerRef.current = 0.25;
      castDirRef.current = 1;
      castLastTsRef.current = performance.now();
      setCastPower(0.25);

      const step = (ts: number) => {
        const dt = Math.min(
          0.05,
          Math.max(0.001, (ts - castLastTsRef.current) / 1000),
        );
        castLastTsRef.current = ts;
        let p = castPowerRef.current + castDirRef.current * 1.15 * dt;
        if (p >= 1) {
          p = 1;
          castDirRef.current = -1;
        } else if (p <= 0.15) {
          p = 0.15;
          castDirRef.current = 1;
        }
        castPowerRef.current = p;
        setCastPower(p);
        castRafRef.current = requestAnimationFrame(step);
      };
      castRafRef.current = requestAnimationFrame(step);
    } else if (subPhase === 'bite') {
      clearFishingTimers();
      paidCastCostRef.current = 0;
      const reactionMs = performance.now() - biteStartRef.current;
      const isPerfect = reactionMs <= 650;
      setPerfectHook(isPerfect);

      const lockedTier = paidCastTierRef.current;
      const rolled = rollFishForCast(
        run,
        meta,
        spotHit,
        lockedTier,
        rngRef.current,
        {
          ...expansionCtx,
          targetedSpeciesId: targetedSpeciesRef.current,
          headSweetSpot,
        },
      );
      setActiveCastFish(rolled);
      setReelTension(0.5);
      setReelLiveState(null);
      setReelInitialHolding(spaceHeldRef.current);
      setSubPhase('reeling');
      synth.playCatchHook();
      if (isPerfect) {
        pushBurst({
          kind: 'score',
          x: bobberTarget?.x ?? 0.5,
          y: (bobberTarget?.y ?? 0.5) - 0.08,
          label: 'Perfect Hook!',
          color: '#ffc312',
        });
      }
    }
  }, [
    run,
    subPhase,
    meta,
    spotHit,
    headSweetSpot,
    expansionCtx,
    bobberTarget,
    clearFishingTimers,
    pushBurst,
  ]);

  const handleReleaseCast = useCallback(() => {
    if (subPhase !== 'casting') return;
    const power = castPowerRef.current;
    clearFishingTimers();
    const x = 0.34 + rngRef.current() * 0.34;
    const y = 0.42 + (1 - power) * 0.28;
    const nearFish = run?.pondFish.find(
      (f) => Math.hypot(f.x - x, f.y - y) < 0.14,
    );
    const isGoldRelease = power >= 0.72;
    startWaitingForBite(
      { x, y },
      Boolean(nearFish) || isGoldRelease,
      power,
      nearFish?.speciesId,
    );
  }, [subPhase, clearFishingTimers, run, startWaitingForBite]);

  useEffect(() => {
    if (subPhase !== 'casting') return;
    const onGlobalUp = () => handleReleaseCast();
    window.addEventListener('pointerup', onGlobalUp);
    window.addEventListener('pointercancel', onGlobalUp);
    return () => {
      window.removeEventListener('pointerup', onGlobalUp);
      window.removeEventListener('pointercancel', onGlobalUp);
    };
  }, [subPhase, handleReleaseCast]);

  const handleCastPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic/non-capturable pointer events
    }
    handleBeginCast();
  };

  const handlePondSpotClick = useCallback(
    (
      x: number,
      y: number,
      hitFish: boolean,
      hitSpeciesId?: FishSpeciesId,
      isHeadSweetSpot = false,
    ) => {
      if (!run || run.phase !== 'fishing') return;
      if (subPhase === 'idle') {
        startWaitingForBite({ x, y }, hitFish, 0.78, hitSpeciesId, isHeadSweetSpot);
      } else if (subPhase === 'bite') {
        handleBeginCast();
      }
    },
    [run, subPhase, startWaitingForBite, handleBeginCast],
  );

  const handleReelSuccess = useCallback(
    (rawSweetTicks: number) => {
      if (!run || !activeCastFish) return;
      const sweetStreak = normalizeSweetStreak(rawSweetTicks);
      const lockedTier = paidCastTierRef.current;

      const { nextRun, nextMeta, caught, breakdown } = applyCatchToRun(
        run,
        meta,
        activeCastFish,
        {
          perfectHook,
          sweetStreak,
          spotBonus: spotHit,
          headSweetSpot,
          castTier: lockedTier,
        },
        rngRef.current,
        expansionCtx,
      );
      setReelLiveState(null);

      const prevRunBest = runBestWeights[caught.speciesId] ?? 0;
      const updatedRunWeights =
        caught.weightKg > prevRunBest
          ? { ...runBestWeights, [caught.speciesId]: caught.weightKg }
          : runBestWeights;
      setRunBestWeights(updatedRunWeights);

      let nextExp = expMeta;
      let bossReward: PendingBossReward | null = pendingBossReward;
      if (
        (nextRun.phase === 'blind_clear' || nextRun.phase === 'victory') &&
        nextRun.activeBossRuleId
      ) {
        const unlocked = unlockBossReward(expMeta, nextRun.activeBossRuleId);
        nextExp = unlocked.nextMeta;
        bossReward = unlocked.reward;
        saveExpansionMeta(nextExp);
      }
      const nextOffers =
        nextRun.phase === 'blind_clear' || nextRun.phase === 'victory'
          ? buildMarketOffers(
              nextRun.livewell,
              locationId,
              equippedHatId,
              activeRelicRodId,
            )
          : marketOffers;

      saveMeta(nextMeta);
      if (nextRun.phase === 'gameover') {
        clearSavedRun();
        clearSession();
        setSavedSession(null);
        setSavedLegacyRun(null);
      } else {
        const snap: SavedSessionEnvelope = {
          ...buildSessionSnapshot(nextRun),
          waterMatchedBait: false,
          marketOffers: nextOffers,
          pendingBossReward: bossReward,
          runBestWeights: updatedRunWeights,
        };
        saveRun(nextRun);
        saveSession(snap);
        setSavedSession(snap);
        setSavedLegacyRun(nextRun);
      }

      setPendingCatch({ castFish: activeCastFish, caught, breakdown });
      setLiveScore(0);
      setLiveMult(1);
      setSubPhase('reveal');
      synth.playRarityReveal(caught.rarity);

      if (
        caught.rarity === 'rare' ||
        caught.rarity === 'epic' ||
        caught.rarity === 'legendary' ||
        caught.rarity === 'mythic'
      ) {
        pushBurst({
          kind: 'confetti',
          x: 0.5,
          y: 0.36,
          rarity: caught.rarity,
        });
      }

      const hasBigCombo = breakdown.combos.some(
        (c) => c.id === 'rainbow_haul' || c.id === 'full_cooler',
      );
      if (hasBigCombo) setTriggeredBigCombo(true);

      pendingPostRevealRef.current = {
        nextRun,
        nextMeta,
        nextExp,
        bossReward,
        offers: nextOffers,
        hasBigCombo,
        caughtWeight: caught.weightKg,
        isPoly: caught.edition === 'polychrome',
      };
    },
    [
      run,
      meta,
      expMeta,
      pendingBossReward,
      locationId,
      equippedHatId,
      activeRelicRodId,
      marketOffers,
      activeCastFish,
      perfectHook,
      spotHit,
      headSweetSpot,
      expansionCtx,
      runBestWeights,
      buildSessionSnapshot,
      pushBurst,
    ],
  );

  const handleCollectCatch = useCallback(() => {
    const res = pendingPostRevealRef.current;
    pendingPostRevealRef.current = null;
    setPendingCatch(null);
    setActiveCastFish(null);
    setReelLiveState(null);
    setHighlightedLureId(null);
    setBobberTarget(null);
    setWaterMatchedBait(false);
    setHeadSweetSpot(false);
    targetedSpeciesRef.current = undefined;
    setSubPhase('idle');

    if (!res) return;

    if (
      res.nextRun.phase === 'blind_clear' ||
      res.nextRun.phase === 'victory'
    ) {
      if (res.bossReward) {
        setExpMeta(res.nextExp);
        setPendingBossReward(res.bossReward);
        if (res.nextRun.phase === 'victory') {
          setShowBossReward(true);
        }
      }
      setMarketOffers(res.offers);
      synth.playBlindClear();
    } else if (res.nextRun.phase === 'gameover') {
      clearSavedRun();
      clearSession();
      setSavedSession(null);
      setSavedLegacyRun(null);
      synth.playGameOver();
    }

    setRun(res.nextRun);
    setMeta(res.nextMeta);
    checkBadges(res.nextRun, res.nextMeta, res.nextExp, {
      bigCombo: res.hasBigCombo,
      biggestKg: res.caughtWeight,
      poly: res.isPoly,
    });
  }, [checkBadges]);

  const handleReelSnap = useCallback(() => {
    if (!run) return;
    synth.playSnap();
    pushBurst({ kind: 'snap', x: 0.5, y: 0.5, label: 'Snap!' });
    const { nextRun, protectedByLure } = applySnapToRun(run, activeRelicRodId);
    setActiveCastFish(null);
    setReelLiveState(null);
    setBobberTarget(null);
    setHeadSweetSpot(false);
    targetedSpeciesRef.current = undefined;
    if (!protectedByLure) {
      setWaterMatchedBait(false);
    }
    setSubPhase('idle');
    setRun(nextRun);

    if (protectedByLure) {
      showNotice('Snap Insurance saved your cast!', 'gold', 2400);
    } else if (nextRun.phase === 'gameover') {
      clearSavedRun();
      clearSession();
      setSavedSession(null);
      setSavedLegacyRun(null);
      synth.playGameOver();
    } else {
      showNotice('Line snapped! Cast spent.', 'red', 2400);
    }
  }, [run, activeRelicRodId, pushBurst, showNotice]);

  const enterShopDock = useCallback(
    (
      sourceRun: RunState,
      hatOverride: HatId | null = equippedHatId,
      rodOverride: RelicRodId | null = activeRelicRodId,
    ) => {
      const shopRun = openShopAfterClear(sourceRun, meta, rngRef.current);
      clearBursts();
      setRun(shopRun);
      setGearOffer(
        rollShopUnlockedGearOffer(
          expMeta,
          hatOverride,
          rodOverride,
          rngRef.current,
        ),
      );
      setGearOfferSold(false);
    },
    [meta, expMeta, equippedHatId, activeRelicRodId, clearBursts],
  );

  const maybeOpenEventOrShop = useCallback(
    (
      sourceRun: RunState,
      hatOverride: HatId | null = equippedHatId,
      rodOverride: RelicRodId | null = activeRelicRodId,
    ) => {
      const shouldEvent =
        sourceRun.activeBlindIndex === 1 ||
        (sourceRun.activeBlindIndex === 2 && sourceRun.tide % 2 === 0);
      if (shouldEvent) {
        const evt = pickHarborEvent(
          sourceRun.tide,
          seenEventIds,
          rngRef.current,
        );
        setSeenEventIds((prev) => [...prev, evt.id]);
        setActiveEvent(evt);
        setEventOutcome(null);
        setPendingPostEventShop(true);
        setRun(sourceRun);
        return;
      }
      enterShopDock(sourceRun, hatOverride, rodOverride);
    },
    [equippedHatId, activeRelicRodId, seenEventIds, enterShopDock],
  );

  const handleContinueFromBlindClear = () => {
    if (!run) return;
    synth.playClick();
    if (pendingBossReward) {
      setShowBossReward(true);
      return;
    }
    maybeOpenEventOrShop(run);
  };

  const finishBossChest = (
    nextRun: RunState,
    hatOverride: HatId | null,
    rodOverride: RelicRodId | null,
  ) => {
    setShowBossReward(false);
    setPendingBossReward(null);
    if (nextRun.phase === 'victory') {
      setRun(nextRun);
      return;
    }
    maybeOpenEventOrShop(nextRun, hatOverride, rodOverride);
  };

  const handleBossEquipHat = () => {
    if (!pendingBossReward || !run) return;
    synth.playCoin();
    const newHat = pendingBossReward.hatId;
    setEquippedHatId(newHat);
    finishBossChest(run, newHat, activeRelicRodId);
  };

  const handleBossEquipRelicRod = () => {
    if (!pendingBossReward?.relicRodId || !run) return;
    synth.playRarityReveal('legendary');
    const newRod = pendingBossReward.relicRodId;
    const swapped = applyRelicRodSwap(run, newRod);
    setActiveRelicRodId(newRod);
    finishBossChest(swapped, equippedHatId, newRod);
  };

  const handleBossBankReward = () => {
    if (!run) return;
    synth.playCoin();
    const banked: RunState = {
      ...run,
      money: run.money + 8,
      totalMoneyEarned: run.totalMoneyEarned + 8,
      pearls: run.pearls + 2,
    };
    setMeta((cur) => ({ ...cur, pearls: cur.pearls + 2 }));
    finishBossChest(banked, equippedHatId, activeRelicRodId);
  };

  const handleChooseEvent = (choiceId: string) => {
    if (!activeEvent || !run) return;
    const choice = activeEvent.choices.find((c) => c.id === choiceId);
    if (!choice || !choice.canAfford(run)) return;
    const outcome = choice.resolve(run, rngRef.current);
    synth.playCoin();

    let next = { ...run };
    const details: string[] = [];
    let pearlsAdded = 0;

    if (outcome.moneyDelta) {
      next.money = Math.max(0, next.money + outcome.moneyDelta);
      if (outcome.moneyDelta > 0) {
        next.totalMoneyEarned += outcome.moneyDelta;
      }
    }
    if (outcome.pearlDelta) {
      const nextPearls = Math.max(0, next.pearls + outcome.pearlDelta);
      pearlsAdded += nextPearls - next.pearls;
      next.pearls = nextPearls;
    }
    if (outcome.chumDelta) {
      setBonusChumNextBlind((prev) => prev + outcome.chumDelta!);
      details.push(`+${outcome.chumDelta} Chum next water`);
    }
    if (outcome.upgradeRandomFamilies && outcome.upgradeRandomFamilies > 0) {
      const levels = { ...next.familyLevels };
      const fams = Object.keys(levels) as FishFamily[];
      const upgraded: string[] = [];
      for (let i = 0; i < outcome.upgradeRandomFamilies; i++) {
        const pick = fams[Math.floor(rngRef.current() * fams.length)];
        levels[pick] += 1;
        upgraded.push(`${FAMILY_LABELS[pick]} Lv.${levels[pick]}`);
      }
      next.familyLevels = levels;
      details.push(`Upgraded ${upgraded.join(', ')}`);
    }
    if (outcome.sellLeftmostLureDouble && next.lures.length > 0) {
      const [removed, ...rest] = next.lures;
      const gain = lureSellValue(removed.id, removed.edition) * 2;
      const def = LURE_LIST.find((l) => l.id === removed.id);
      next.lures = rest;
      next.money += gain;
      next.totalMoneyEarned += gain;
      details.push(`Sold ${def?.name ?? removed.id} for $${gain}`);
    }
    if (outcome.grantRandomLure && next.lures.length < next.lureSlots) {
      const pick = LURE_LIST[Math.floor(rngRef.current() * LURE_LIST.length)];
      next.lures = [...next.lures, createOwnedLure(pick.id)];
      details.push(`Gained ${pick.name}`);
    }
    if (outcome.grantPolychromeLure && next.lures.length < next.lureSlots) {
      const pick = LURE_LIST[Math.floor(rngRef.current() * LURE_LIST.length)];
      next.lures = [...next.lures, createOwnedLure(pick.id, 'polychrome')];
      details.push(`Gained Polychrome ${pick.name}`);
    }
    if (outcome.grantRandomBait && next.baits.length < next.baitSlots) {
      const pick = BAIT_LIST[Math.floor(rngRef.current() * BAIT_LIST.length)];
      next.baits = [...next.baits, pick.id];
      details.push(`Gained ${pick.name}`);
    }
    if (outcome.grantNextCastPoly) {
      next.activeBuffs = { ...next.activeBuffs, nextCastPoly: true };
      details.push('Next catch is Polychrome');
    }
    if (outcome.freeGachaPulls && outcome.freeGachaPulls > 0) {
      const bonus = outcome.freeGachaPulls * GACHA_PULL_COST_1;
      next.pearls += bonus;
      pearlsAdded += bonus;
      details.push(`+${bonus} Pearls for Gacha`);
    }
    if (pearlsAdded !== 0) {
      setMeta((cur) => ({ ...cur, pearls: Math.max(0, cur.pearls + pearlsAdded) }));
    }

    if (pendingPostEventShop) {
      const shopRun = openShopAfterClear(next, meta, rngRef.current);
      setRun(shopRun);
      setGearOffer(
        rollShopUnlockedGearOffer(
          expMeta,
          equippedHatId,
          activeRelicRodId,
          rngRef.current,
        ),
      );
      setGearOfferSold(false);
      setPendingPostEventShop(false);
    } else {
      setRun(next);
    }
    setEventOutcome(
      details.length > 0
        ? `${outcome.summary} (${details.join(' — ')})`
        : outcome.summary,
    );
  };

  const handleCloseEvent = () => {
    setActiveEvent(null);
    setEventOutcome(null);
    if (pendingPostEventShop && run) {
      setPendingPostEventShop(false);
      enterShopDock(run);
    }
  };

  // Market actions
  const handleSellMarketFish = (uid: string) => {
    if (!run) return;
    const { nextOffers, moneyEarned } = sellMarketFish(marketOffers, uid);
    if (moneyEarned <= 0) return;
    synth.playCoin();
    setMarketOffers(nextOffers);
    const nextRun = {
      ...run,
      money: run.money + moneyEarned,
      totalMoneyEarned: run.totalMoneyEarned + moneyEarned,
    };
    setRun(nextRun);
    checkBadges(nextRun, meta, expMeta);
  };

  const handleSellAllMarketFish = () => {
    if (!run) return;
    const { nextOffers, moneyEarned } = sellAllMarketFish(marketOffers);
    if (moneyEarned <= 0) return;
    synth.playCoin();
    setMarketOffers(nextOffers);
    const nextRun = {
      ...run,
      money: run.money + moneyEarned,
      totalMoneyEarned: run.totalMoneyEarned + moneyEarned,
    };
    setRun(nextRun);
    checkBadges(nextRun, meta, expMeta);
  };

  const handleReleaseMarketFish = (uid: string) => {
    if (!run) return;
    const { nextOffers, pearlsEarned } = releaseFishForPearls(
      marketOffers,
      uid,
    );
    if (pearlsEarned <= 0) return;
    synth.playRarityReveal('rare');
    setMarketOffers(nextOffers);
    setRun({ ...run, pearls: run.pearls + pearlsEarned });
    setMeta((cur) => ({ ...cur, pearls: cur.pearls + pearlsEarned }));
  };

  const handleGutMarketFish = (uid: string) => {
    const { nextOffers, chumEarned } = gutFishForChum(marketOffers, uid);
    if (chumEarned <= 0) return;
    synth.playChum();
    setMarketOffers(nextOffers);
    setBonusChumNextBlind((prev) => prev + chumEarned);
    showNotice(`+${chumEarned} Chum ready for next water`, 'blue', 2000);
  };

  // Shop + Gacha actions
  const handleBuyItem = (itemId: string) => {
    if (!run) return;
    const { nextRun, nextMeta, ok } = buyShopItem(run, meta, itemId);
    if (!ok) return;
    synth.playCoin();
    setRun(nextRun);
    setMeta(nextMeta);
  };

  const handleBuyGearOffer = () => {
    if (!run || !gearOffer || gearOfferSold || run.money < gearOffer.price) {
      return;
    }
    synth.playRarityReveal('epic');
    let nextRun: RunState = { ...run, money: run.money - gearOffer.price };
    if (gearOffer.kind === 'hat') {
      setEquippedHatId(gearOffer.id);
    } else {
      nextRun = applyRelicRodSwap(nextRun, gearOffer.id);
      setActiveRelicRodId(gearOffer.id);
    }
    setRun(nextRun);
    setGearOfferSold(true);
  };

  const handleReroll = () => {
    if (!run) return;
    synth.playClick();
    setRun(rerollShop(run, meta, rngRef.current));
  };

  const handlePullMetaGacha = (count: 1 | 3): GachaPullResult[] | null => {
    const res = pullMetaGacha(meta, count, Math.random);
    if (!res) return null;
    synth.playGachaPull();
    const gotMythic = res.results.some((r) => r.rarity === 'mythic');
    const topRarity = res.results.reduce<GachaPullResult['rarity']>(
      (best, cur) => {
        const order = [
          'common',
          'uncommon',
          'rare',
          'epic',
          'legendary',
          'mythic',
        ];
        return order.indexOf(cur.rarity) > order.indexOf(best)
          ? cur.rarity
          : best;
      },
      'common',
    );
    window.setTimeout(() => synth.playRarityReveal(topRarity), 340);
    if (gotMythic) setPulledMythicGacha(true);
    setMeta(res.nextMeta);
    checkBadges(run, res.nextMeta, expMeta, {
      mythicGacha: gotMythic,
    });
    return res.results;
  };

  const handleNextTide = () => {
    if (!run) return;
    synth.playClick();
    const nextRun = advanceFromShop(run, rngRef.current, dailyTargetMult);
    if (nextRun.tide !== run.tide) {
      const locs = pickDailyLocationOffers(nextRun.tide, rngRef.current);
      setDailyLocations(locs);
      setLocationPickedForTide(0);
    }
    setMarketOffers([]);
    setGearOffer(null);
    setGearOfferSold(false);
    setRun(nextRun);
  };

  const handleEnterEndless = () => {
    if (!run) return;
    synth.playRarityReveal('mythic');
    const endlessRun = enterEndlessMode(run, rngRef.current, dailyTargetMult);
    const locs = pickDailyLocationOffers(endlessRun.tide, rngRef.current);
    setDailyLocations(locs);
    setLocationPickedForTide(0);
    setPendingBossReward(null);
    setShowBossReward(false);
    setRun(endlessRun);
  };

  const handleSetAquariumSlot = (
    slotIdx: number,
    speciesId: FishSpeciesId | null,
  ) => {
    synth.playClick();
    const nextMeta = setAquariumSlot(meta, slotIdx, speciesId);
    setMeta(nextMeta);
    checkBadges(run, nextMeta, expMeta);
  };

  const isActionLocked = run?.phase === 'fishing' && subPhase !== 'idle';

  // Contextual interactive tutorial triggers (reeling, catch cascade, harbor shop)
  useEffect(() => {
    if (!tutorialActive || !run) return;
    if (subPhase === 'reeling' && !tutorialSeenRef.current.reeling) {
      tutorialSeenRef.current.reeling = true;
      setTutorialStepIndex(6);
      setTutorialVisible(true);
    } else if (subPhase === 'reveal' && !tutorialSeenRef.current.catch) {
      tutorialSeenRef.current.catch = true;
      setTutorialStepIndex(7);
      setTutorialVisible(true);
    } else if (run.phase === 'shop' && !tutorialSeenRef.current.shop) {
      tutorialSeenRef.current.shop = true;
      setTutorialStepIndex(8);
      setTutorialVisible(true);
    }
  }, [tutorialActive, run, subPhase]);

  const handleTutorialNext = () => {
    synth.playClick();
    if (tutorialStepIndex === 0) {
      handleSelectLocation(dailyLocations[0]);
      return;
    }
    if (tutorialStepIndex === 1) {
      handlePlayBlind(0);
      return;
    }
    if (tutorialStepIndex >= 2 && tutorialStepIndex <= 4) {
      setTutorialStepIndex((idx) => idx + 1);
      return;
    }
    if (tutorialStepIndex === 5 || tutorialStepIndex === 6 || tutorialStepIndex === 7) {
      setTutorialVisible(false);
      return;
    }
    // Final step (8: harbor shop) finishes tutorial cleanly
    setTutorialActive(false);
    setTutorialVisible(false);
  };

  const handleTutorialBack = () => {
    if (tutorialStepIndex > 2 && tutorialStepIndex <= 5) {
      synth.playClick();
      setTutorialStepIndex((idx) => idx - 1);
    }
  };

  const handleTutorialSkip = () => {
    synth.playClick();
    setTutorialActive(false);
    setTutorialVisible(false);
  };

  const safeOpenModal = (modal: ActiveModal) => {
    if (
      modal === 'gacha' &&
      run &&
      run.phase !== 'title' &&
      run.phase !== 'victory' &&
      run.phase !== 'gameover'
    ) {
      return;
    }
    if (isActionLocked && modal !== 'hotkeys') return;
    setActiveModal(modal);
  };

  // Global keyboard & mouse shortcuts during active fishing
  useEffect(() => {
    if (!run || run.phase !== 'fishing' || activeModal || activeEvent || tutorialVisible) return;

    const handleActionCode = (code: string, preventDefault: () => void) => {
      if (
        matchesHotkey(code, hotkeys.castHook) &&
        (subPhase === 'idle' || subPhase === 'bite')
      ) {
        preventDefault();
        handleBeginCast();
      } else if (matchesHotkey(code, hotkeys.useChum) && subPhase === 'idle') {
        preventDefault();
        handleUseChum();
      } else if (subPhase === 'idle' && matchesHotkey(code, hotkeys.bet1)) {
        preventDefault();
        setCastTier(1);
      } else if (subPhase === 'idle' && matchesHotkey(code, hotkeys.bet2)) {
        preventDefault();
        if (run.money >= getCastTierCost(2, run.rodId)) setCastTier(2);
      } else if (subPhase === 'idle' && matchesHotkey(code, hotkeys.bet3)) {
        preventDefault();
        if (run.money >= getCastTierCost(3, run.rodId)) setCastTier(3);
      } else if (matchesHotkey(code, hotkeys.openAquarium) && subPhase === 'idle') {
        preventDefault();
        setActiveModal('aquarium');
      } else if (matchesHotkey(code, hotkeys.toggleMute)) {
        preventDefault();
        const next = !synth.isMuted();
        synth.setMuted(next);
        setSfxMuted(next);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      handleActionCode(e.code, () => e.preventDefault());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (matchesHotkey(e.code, hotkeys.castHook) && subPhase === 'casting') {
        handleReleaseCast();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="dialog"]')) return;
      if (e.button === 0) {
        if (
          target?.closest('button, a, input, canvas[aria-label="Fishing cove"]')
        ) {
          return;
        }
      }
      handleActionCode(mouseEventToCode(e.button), () => e.preventDefault());
    };
    const onPointerUp = (e: PointerEvent) => {
      if (
        matchesHotkey(mouseEventToCode(e.button), hotkeys.castHook) &&
        subPhase === 'casting'
      ) {
        handleReleaseCast();
      }
    };

    const isFishingMouseBound = (code: string) =>
      matchesHotkey(code, hotkeys.castHook) ||
      matchesHotkey(code, hotkeys.useChum) ||
      matchesHotkey(code, hotkeys.bet1) ||
      matchesHotkey(code, hotkeys.bet2) ||
      matchesHotkey(code, hotkeys.bet3) ||
      matchesHotkey(code, hotkeys.openAquarium) ||
      matchesHotkey(code, hotkeys.toggleMute);

    const onContextMenu = (e: MouseEvent) => {
      if (isFishingMouseBound('MouseRight')) e.preventDefault();
    };
    const onAuxClick = (e: MouseEvent) => {
      if (isFishingMouseBound(mouseEventToCode(e.button))) e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onPointerDown, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('auxclick', onAuxClick);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('auxclick', onAuxClick);
    };
  }, [
    run,
    subPhase,
    activeModal,
    activeEvent,
    tutorialVisible,
    hotkeys,
    handleBeginCast,
    handleReleaseCast,
    handleUseChum,
  ]);

  const unsoldFishCount = marketOffers.filter(
    (o) => !o.sold && !o.keptForTank && !o.guttedForBait,
  ).length;
  const currentRod = run ? ROD_BY_ID[run.rodId] : ROD_BY_ID[selectedRodId];
  const needsLocationPick =
    run !== null &&
    run.phase === 'blind_select' &&
    locationPickedForTide !== run.tide;
  const hasSavedRun = Boolean(savedSession || savedLegacyRun);

  return (
    <div className="app-root">
      {/* Swirling Balatro pixel vortex background */}
      <div className="app-bg-layer">
        <BackgroundCanvas
          tide={run?.tide ?? 1}
          isBoss={isBoss}
          locationId={locationId}
          intensity={subPhase === 'reeling' ? 1.35 : 0.9}
        />
      </div>

      {/* Main Content */}
      <div className="app-content-layer">
        {activeModal === 'gacha' &&
        (!run ||
          run.phase === 'title' ||
          run.phase === 'victory' ||
          run.phase === 'gameover') ? (
          <GachaPage
            meta={meta}
            onPullGacha={handlePullMetaGacha}
            onOpenAquarium={() => {
              synth.playClick();
              setReturnToGacha(true);
              setActiveModal('aquarium');
            }}
            onBack={() => {
              synth.playClick();
              setReturnToGacha(false);
              setActiveModal(null);
            }}
          />
        ) : (!run || run.phase === 'title') && activeModal === 'hotkeys' ? (
          <HotkeysPage
            hotkeys={hotkeys}
            inRun={false}
            fontScale={displaySettings.fontScale}
            onChangeFontScale={handleChangeFontScale}
            crtEnabled={crtEnabled}
            onToggleCrt={handleToggleCrt}
            onChangeHotkeys={(next) => {
              synth.playClick();
              setHotkeys(next);
            }}
            onResetDefaults={handleResetSettings}
            onBack={() => {
              synth.playClick();
              setActiveModal(null);
            }}
          />
        ) : !run || run.phase === 'title' ? (
          <TitleScreen
            selectedRodId={selectedRodId}
            hasSavedRun={hasSavedRun}
            meta={meta}
            onSelectRod={(id) => {
              synth.playClick();
              setSelectedRodId(id);
            }}
            onStartNewRun={handleStartNewRun}
            onStartTutorial={handleStartTutorial}
            onContinueRun={handleContinueRun}
            onOpenAquarium={() => setActiveModal('aquarium')}
            dailyTitle={`${dailyChallenge.title} (${ROD_BY_ID[dailyChallenge.rodId].name}): ${dailyChallenge.ruleDesc}`}
            onStartDaily={handleStartDaily}
            onOpenLocker={() => setActiveModal('locker')}
            onOpenBadges={() => setActiveModal('achievements')}
            onOpenHandbook={() => setActiveModal('handbook')}
            onOpenHotkeys={() => {
              synth.playClick();
              setActiveModal('hotkeys');
            }}
            onOpenGacha={() => {
              synth.playClick();
              setActiveModal('gacha');
            }}
            equippedStartHatId={expMeta.equippedStartHat}
            unlockedHatsCount={expMeta.unlockedHats.length}
            unlockedBadgesCount={achievements.unlockedIds.length}
          />
        ) : (
          <div className="game-layout">
            {/* Left Balatro HUD Sidebar */}
            <HudSidebar
              run={run}
              locationId={locationId}
              locationPicked={!needsLocationPick}
              equippedHatId={equippedHatId}
              activeRelicRodId={activeRelicRodId}
              liveScore={liveScore}
              liveMult={liveMult}
              crtEnabled={crtEnabled}
              sfxMuted={sfxMuted}
              bgmMuted={bgmMuted}
              unlockedBadgesCount={achievements.unlockedIds.length}
              collectionCount={collectionCount}
              bankedPearls={meta.pearls}
              interestCap={interestCap}
              onOpenAquarium={() => safeOpenModal('aquarium')}
              onOpenLocker={() => safeOpenModal('locker')}
              onOpenHandbook={() => safeOpenModal('handbook')}
              onOpenAchievements={() => safeOpenModal('achievements')}
              onOpenHotkeys={() => {
                synth.playClick();
                safeOpenModal('hotkeys');
              }}
              onToggleCrt={handleToggleCrt}
              onToggleSfx={() => {
                const next = !sfxMuted;
                synth.setMuted(next);
                setSfxMuted(next);
              }}
              onToggleBgm={() => {
                const next = !bgmMuted;
                music.setMuted(next);
                setBgmMuted(next);
              }}
              onQuitToTitle={() => {
                clearFishingTimers();
                if (paidCastCostRef.current > 0 && run) {
                  const refunded = {
                    ...run,
                    money: run.money + paidCastCostRef.current,
                  };
                  paidCastCostRef.current = 0;
                  saveRun(refunded);
                  saveSession(buildSessionSnapshot(refunded));
                }
                if (pendingPostRevealRef.current) {
                  handleCollectCatch();
                }
                setTutorialActive(false);
                setTutorialVisible(false);
                setReelLiveState(null);
                clearBursts();
                setRun(null);
              }}
            />

            {/* Right Main Column */}
            <div className="game-main-col">
              {/* Top Joker Lure & Bait Tray */}
              <LureTray
                run={run}
                locationId={locationId}
                highlightedLureId={highlightedLureId}
                canSell={run.phase === 'shop'}
                canUseBait={run.phase === 'fishing' && subPhase === 'idle'}
                onReorderLure={(from, to) => {
                  if (isActionLocked) return;
                  synth.playClick();
                  setRun(reorderLures(run, from, to));
                }}
                onSellLure={(instId) => {
                  synth.playCoin();
                  setRun(sellLure(run, instId));
                }}
                onUseBait={handleUseBait}
              />

              {/* Active Stage Area */}
              <div className="game-stage-area">
                {needsLocationPick ? (
                  <LocationSelectView
                    tide={run.tide}
                    locationIds={dailyLocations}
                    onSelectLocation={handleSelectLocation}
                  />
                ) : run.phase === 'blind_select' ? (
                  <BlindSelectView
                    tide={run.tide}
                    blinds={run.blinds}
                    activeTags={run.pendingTags}
                    onPlayBlind={handlePlayBlind}
                    onSkipBlind={handleSkipBlind}
                  />
                ) : run.phase === 'fishing' || run.phase === 'blind_clear' ? (
                  <div
                    className="pixel-panel"
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '100%',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    {/* Live Harbor Fishing Scene */}
                    <div
                      data-tour="pond-stage"
                      style={{
                        position: 'relative',
                        flex: 1,
                        minHeight: 0,
                        width: '100%',
                        background: '#0b1622',
                      }}
                    >
                      <PondCanvas
                        tide={run.tide}
                        isBoss={isBoss}
                        isMurk={run.activeBossRuleId === 'murk'}
                        pondFish={run.pondFish}
                        subPhase={subPhase}
                        castPower={castPower}
                        reelTension={reelTension}
                        hookedFish={activeCastFish?.species ?? null}
                        bobberTarget={bobberTarget}
                        reelLiveState={subPhase === 'reeling' ? reelLiveState : null}
                        locationId={locationId}
                        rivalBossPortraitId={rivalBossPortraitId}
                        onSelectSpot={handlePondSpotClick}
                      />

                      <VfxOverlay
                        locationId={locationId}
                        isBoss={isBoss}
                        bursts={bursts}
                      />

                      {/* Active Reeling Tension Mini-Game Overlay */}
                      {subPhase === 'reeling' && reelSpecies && (
                        <div
                          style={{
                            position: 'absolute',
                            left: '50%',
                            bottom: '0.85rem',
                            transform: 'translateX(-50%)',
                            zIndex: 30,
                            width: 'min(42rem, 94%)',
                          }}
                        >
                          <ReelBar
                            species={reelSpecies}
                            bossRuleId={run.activeBossRuleId}
                            sweetZoneBonus={getTotalSweetZoneBonus(
                              run,
                              meta,
                              activeRelicRodId,
                            )}
                            turboActive={run.activeBuffs.nextCastTurboReel}
                            isMuted={sfxMuted}
                            paused={Boolean(activeModal || activeEvent || tutorialVisible)}
                            initialHolding={reelInitialHolding}
                            hotkeys={hotkeys}
                            onTensionChange={setReelTension}
                            onReelStateChange={setReelLiveState}
                            onSuccess={handleReelSuccess}
                            onSnap={handleReelSnap}
                            onTickSound={(inSweet, prog) =>
                              synth.playReelTick(inSweet, prog)
                            }
                            onPumpSound={(valid, prog) =>
                              synth.playPump?.(valid, prog)
                            }
                          />
                        </div>
                      )}

                      {/* Active Cast Buff Indicator Chips */}
                      {(waterMatchedBait ||
                        run.activeBuffs.nextCastPoly ||
                        run.activeBuffs.nextCastGuaranteedRare ||
                        run.activeBuffs.nextCastEcho ||
                        run.activeBuffs.nextCastTurboReel) && (
                        <div
                          style={{
                            position: 'absolute',
                            top: '0.7rem',
                            right: '0.7rem',
                            display: 'flex',
                            gap: '0.35rem',
                            flexWrap: 'wrap',
                            zIndex: 20,
                          }}
                        >
                          {waterMatchedBait && (
                            <span
                              className="rarity-badge"
                              style={{ background: 'var(--gold)', color: '#1f1300' }}
                            >
                              Water Match ×1.5
                            </span>
                          )}
                          {run.activeBuffs.nextCastPoly && (
                            <span className="edition-tag edition-polychrome">
                              Next Poly
                            </span>
                          )}
                          {run.activeBuffs.nextCastGuaranteedRare && (
                            <span
                              className="rarity-badge"
                              style={{ background: 'var(--rarity-rare)', color: '#061424' }}
                            >
                              Rare+ Hook
                            </span>
                          )}
                          {run.activeBuffs.nextCastEcho && (
                            <span
                              className="rarity-badge"
                              style={{ background: 'var(--score-blue)', color: '#fff' }}
                            >
                              Echo ×2
                            </span>
                          )}
                          {run.activeBuffs.nextCastTurboReel && (
                            <span
                              className="rarity-badge"
                              style={{ background: 'var(--emerald)', color: '#062112' }}
                            >
                              Turbo Reel
                            </span>
                          )}
                        </div>
                      )}

                      {/* Catch Reveal Banner */}
                      {subPhase === 'reveal' && pendingCatch && (
                        <CatchBanner
                          caught={pendingCatch.caught}
                          breakdown={pendingCatch.breakdown}
                          lures={run.lures}
                          skipHint
                          paused={Boolean(tutorialVisible || activeModal === 'hotkeys')}
                          advanceBinding={hotkeys.castHook}
                          onActiveLureHighlight={setHighlightedLureId}
                          onScoreStep={(idx, _total, isMultX) => {
                            const step = pendingCatch.breakdown.steps[idx];
                            if (step) {
                              setLiveScore(step.runningScore);
                              setLiveMult(step.runningMult);
                            }
                            synth.playScoreStep(idx, isMultX);
                          }}
                          onFastForward={(finalS, finalM) => {
                            setLiveScore(finalS);
                            setLiveMult(finalM);
                          }}
                          onCollect={handleCollectCatch}
                        />
                      )}
                    </div>

                    {/* Bottom Arcade Control Dock (Cast Line is the sole filled primary CTA!) */}
                    <div
                      data-tour="cast-dock"
                      className="pixel-panel-deep"
                      style={{
                        padding: '0.45rem 0.9rem',
                        borderTop: '3px solid var(--border-pixel-dark)',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          maxWidth: '54rem',
                          margin: '0 auto',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.85rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        {/* Cast Tier Selector */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span
                            style={{
                              fontSize: '0.95rem',
                              color: 'var(--text-muted)',
                              marginRight: '0.25rem',
                            }}
                          >
                            Cast Tier
                          </span>
                          {([1, 2, 3] as CastTier[]).map((tier) => {
                            const cost = getCastTierCost(tier, currentRod.id);
                            const disabled =
                              subPhase !== 'idle' || run.money < cost;
                            const selected = castTier === tier;
                            return (
                              <button
                                key={tier}
                                type="button"
                                className="pixel-btn"
                                disabled={disabled}
                                title={getCastTierTooltip(tier, cost)}
                                onClick={() => {
                                  synth.playClick();
                                  setCastTier(tier);
                                }}
                                style={{
                                  padding: '0.38rem 0.65rem',
                                  fontSize: '0.7rem',
                                  boxShadow: selected
                                    ? 'inset 0 0 0 2px var(--gold), 0 4px 0 0 rgba(0,0,0,0.5)'
                                    : undefined,
                                  color: selected
                                    ? 'var(--gold)'
                                    : 'var(--text-main)',
                                }}
                              >
                                ×{tier} {cost > 0 ? `$${cost}` : 'Free'}
                              </button>
                            );
                          })}
                        </div>

                        {/* Center Main Action */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                          {subPhase === 'casting' && (
                            <div
                              style={{
                                width: '8.2rem',
                                height: '0.95rem',
                                background: '#08121d',
                                border: '2px solid #070e16',
                                position: 'relative',
                              }}
                            >
                              <div
                                style={{
                                  position: 'absolute',
                                  top: 0,
                                  bottom: 0,
                                  left: '72%',
                                  right: 0,
                                  background: 'rgba(255, 195, 18, 0.25)',
                                }}
                              />
                              <div
                                style={{
                                  width: `${Math.round(castPower * 100)}%`,
                                  height: '100%',
                                  background:
                                    castPower >= 0.72
                                      ? 'var(--gold)'
                                      : 'var(--emerald)',
                                }}
                              />
                            </div>
                          )}

                          <button
                            type="button"
                            className={`pixel-btn ${
                              subPhase === 'bite'
                                ? 'pixel-btn-red anim-shake'
                                : subPhase === 'waiting'
                                  ? ''
                                  : 'pixel-btn-primary'
                            }`}
                            disabled={
                              subPhase === 'waiting' ||
                              subPhase === 'reeling' ||
                              subPhase === 'reveal'
                            }
                            onPointerDown={handleCastPointerDown}
                            onPointerUp={handleReleaseCast}
                            style={{
                              minWidth: '11.2rem',
                              padding: '0.52rem 1.25rem',
                              fontSize: '0.82rem',
                            }}
                          >
                            <PixelSprite id="ui_hook" size={18} />
                            {subPhase === 'bite'
                              ? 'Set Hook!'
                              : subPhase === 'casting'
                                ? 'Release!'
                                : subPhase === 'waiting'
                                  ? 'Waiting...'
                                  : subPhase === 'reeling'
                                    ? 'Reeling...'
                                    : 'Cast Line'}
                          </button>
                        </div>

                        {/* Chum Action (neutral button; location already shown in sidebar) */}
                        <button
                          type="button"
                          className="pixel-btn"
                          disabled={subPhase !== 'idle' || run.chumRemaining <= 0}
                          title={`Reroll the pond shadows and guarantee at least one Rare+ glint (Key: ${formatKeyCode(hotkeys.useChum.primary)})`}
                          onClick={handleUseChum}
                          style={{ padding: '0.4rem 0.78rem', fontSize: '0.72rem' }}
                        >
                          <PixelSprite id="ui_chum" size={16} />
                          Chum ({run.chumRemaining})
                        </button>
                      </div>
                    </div>
                  </div>
                ) : run.phase === 'shop' ? (
                  <ShopView
                    run={run}
                    meta={meta}
                    onBuyItem={handleBuyItem}
                    onReroll={handleReroll}
                    onOpenAquarium={() => setActiveModal('aquarium')}
                    onNextTide={handleNextTide}
                    hasMarketOffers={marketOffers.length > 0}
                    unsoldFishCount={unsoldFishCount}
                    gearOffer={gearOffer}
                    gearOfferSold={gearOfferSold}
                    onBuyGearOffer={handleBuyGearOffer}
                    marketNode={
                      <FishMarketPanel
                        offers={marketOffers}
                        locationId={locationId}
                        onSellFish={handleSellMarketFish}
                        onSellAll={handleSellAllMarketFish}
                        onReleaseForPearls={handleReleaseMarketFish}
                        onGutForChum={handleGutMarketFish}
                      />
                    }
                  />
                ) : run.phase === 'victory' || run.phase === 'gameover' ? (
                  <RunEndScreen
                    mode={run.phase}
                    run={run}
                    seedCode={seedCode}
                    defeatedBossCount={expMeta.defeatedBosses.length}
                    bankedPearls={meta.pearls}
                    onEnterEndless={
                      run.phase === 'victory' ? handleEnterEndless : undefined
                    }
                    onOpenGacha={() => {
                      synth.playClick();
                      setActiveModal('gacha');
                    }}
                    onNewRun={handleStartNewRun}
                    onBackToTitle={() => setRun(null)}
                  />
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Floating Transient Notice Banner (Skip Tag / Snap / Missed Bite / Gut) */}
      {noticeBanner && (
        <div
          className="pixel-panel anim-step-pop"
          style={{
            position: 'fixed',
            top: '0.9rem',
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '0.45rem 1rem',
            background:
              noticeBanner.tone === 'red'
                ? 'var(--mult-red)'
                : noticeBanner.tone === 'blue'
                  ? 'var(--score-blue)'
                  : 'var(--bg-panel-elevated)',
            color:
              noticeBanner.tone === 'gold' ? 'var(--gold)' : '#ffffff',
            boxShadow:
              noticeBanner.tone === 'gold'
                ? 'inset 0 0 0 2px var(--gold), 0 6px 0 rgba(0,0,0,0.6)'
                : undefined,
            fontFamily: 'var(--font-display)',
            fontSize: '0.75rem',
            zIndex: 850,
            pointerEvents: 'none',
          }}
        >
          {noticeBanner.text}
        </div>
      )}

      {/* Blind Clear Receipt Modal */}
      {run?.phase === 'blind_clear' &&
        run.lastClearSummary &&
        !showBossReward &&
        !activeEvent && (
          <BlindClearModal
            summary={run.lastClearSummary}
            hasBossReward={Boolean(pendingBossReward)}
            onContinue={handleContinueFromBlindClear}
          />
        )}

      {/* Boss Trophy Reward Chest (works on Boss Blind Clear AND Tide 8 Victory!) */}
      {showBossReward && pendingBossReward && (
        <BossRewardModal
          reward={pendingBossReward}
          currentHatId={equippedHatId}
          currentRelicRodId={activeRelicRodId}
          onEquipHat={handleBossEquipHat}
          onEquipRelicRod={
            pendingBossReward.relicRodId ? handleBossEquipRelicRod : undefined
          }
          onBankReward={handleBossBankReward}
        />
      )}

      {/* Harbor Dock Random Event Modal */}
      {activeEvent && run && (
        <EventModal
          event={activeEvent}
          run={run}
          onChoose={handleChooseEvent}
          outcomeText={eventOutcome}
          onContinue={handleCloseEvent}
        />
      )}

      {/* Aquarium Modal */}
      {activeModal === 'aquarium' && (
        <AquariumModal
          meta={meta}
          auras={auras}
          onSetSlot={handleSetAquariumSlot}
          onClose={() => {
            if (returnToGacha) {
              setReturnToGacha(false);
              setActiveModal('gacha');
            } else {
              setActiveModal(null);
            }
          }}
        />
      )}

      {/* Trophy Locker Modal (strictly sets starting hat for next run — no mid-run exploit!) */}
      {activeModal === 'locker' && (
        <TrophyLockerModal
          expMeta={expMeta}
          inRun={Boolean(run)}
          onSelectStartHat={(hatId) => {
            synth.playClick();
            setExpMeta((prev) => ({ ...prev, equippedStartHat: hatId }));
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Run Handbook Modal */}
      {activeModal === 'handbook' && (
        <HandbookModal
          familyLevels={
            run?.familyLevels ?? {
              shoreline: 1,
              reef: 1,
              crustacean: 1,
              deepwater: 1,
              bog: 1,
              leviathan: 1,
            }
          }
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Achievements & Daily Challenge Modal */}
      {activeModal === 'achievements' && (
        <AchievementsModal
          state={achievements}
          dailyChallenge={dailyChallenge}
          onStartDaily={handleStartDaily}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* In-Run Change Hotkeys Page */}
      {run && run.phase !== 'title' && activeModal === 'hotkeys' && (
        <HotkeysPage
          hotkeys={hotkeys}
          inRun
          fontScale={displaySettings.fontScale}
          onChangeFontScale={handleChangeFontScale}
          crtEnabled={crtEnabled}
          onToggleCrt={handleToggleCrt}
          onChangeHotkeys={(next) => {
            synth.playClick();
            setHotkeys(next);
          }}
          onResetDefaults={handleResetSettings}
          onBack={() => {
            synth.playClick();
            setActiveModal(null);
          }}
        />
      )}

      {/* Achievement Unlock Toast Queue */}
      {activeToast && (
        <div
          className="pixel-panel anim-step-pop"
          style={{
            position: 'fixed',
            top: '0.9rem',
            right: '0.9rem',
            zIndex: 900,
            padding: '0.6rem 0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            boxShadow: 'inset 0 0 0 2px var(--gold), 0 6px 0 rgba(0,0,0,0.6)',
          }}
        >
          <PixelSprite id={activeToast.spriteId} size={32} />
          <div>
            <div
              className="font-display"
              style={{ fontSize: '0.68rem', color: 'var(--gold)' }}
            >
              Badge Unlocked
            </div>
            <div className="font-display" style={{ fontSize: '0.78rem' }}>
              {activeToast.name}
            </div>
            <div style={{ fontSize: '0.95rem', color: 'var(--pearl)' }}>
              +{activeToast.rewardPearls}{' '}
              {activeToast.rewardPearls === 1 ? 'Pearl' : 'Pearls'}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Spotlight Tutorial Overlay */}
      {tutorialActive && tutorialVisible && run && (
        <TutorialOverlay
          step={(() => {
            const base = TUTORIAL_STEPS[tutorialStepIndex];
            if (base.id === 'cast') {
              return {
                ...base,
                keycaps: ['Click', formatKeyCode(hotkeys.castHook.primary)],
              };
            }
            if (base.id === 'reeling') {
              return {
                ...base,
                keycaps: [
                  formatBindingPair(hotkeys.pullLeft),
                  formatBindingPair(hotkeys.pullRight),
                  formatBindingPair(hotkeys.reelPump),
                ],
              };
            }
            return base;
          })()}
          stepIndex={tutorialStepIndex}
          totalSteps={TUTORIAL_STEPS.length}
          canGoBack={tutorialStepIndex > 2 && tutorialStepIndex <= 5}
          onBack={handleTutorialBack}
          onNext={handleTutorialNext}
          onSkip={handleTutorialSkip}
        />
      )}

      {/* Optional CRT Scanline Overlay */}
      {crtEnabled && <div className="crt-overlay" />}
    </div>
  );
}
