// Frozen component and service interface contracts for cross-agent work.

import type {
  AquariumAuraSummary,
  ArtSpriteId,
  BlindOffer,
  BossRuleId,
  CastFishResult,
  CaughtFish,
  Edition,
  FishSpecies,
  FishSpeciesId,
  FishingSubPhase,
  GachaPullResult,
  MetaProfile,
  OwnedLure,
  PondFishEntity,
  Rarity,
  RodId,
  RunState,
  ScoringBreakdown,
} from './game';

export interface PixelSpriteProps {
  id: ArtSpriteId;
  size?: number; // rendered width & height in CSS pixels
  frame?: 0 | 1;
  animate?: boolean; // gentle 2-frame toggle for fish
  edition?: Edition;
  className?: string;
  alt?: string;
}

export interface BackgroundCanvasProps {
  tide: number;
  isBoss?: boolean;
  intensity?: number; // 0.5..1.5 swirl speed
  className?: string;
}

export interface PondCanvasProps {
  tide: number;
  isBoss: boolean;
  isMurk: boolean;
  pondFish: PondFishEntity[];
  subPhase: FishingSubPhase;
  castPower: number; // 0..1 while holding cast
  reelTension: number; // 0..1 while reeling (bends rod!)
  hookedFish: FishSpecies | null;
  bobberTarget: { x: number; y: number } | null;
  onSelectSpot?: (x: number, y: number, hitFish: boolean) => void;
  className?: string;
}

export interface AquariumCanvasProps {
  fishIds: (FishSpeciesId | null)[];
  width?: number;
  height?: number;
  compact?: boolean;
  className?: string;
}

export interface ReelBarProps {
  species: FishSpecies;
  bossRuleId: BossRuleId | null;
  sweetZoneBonus: number; // e.g. from rod + aquarium + turbo bait
  turboActive: boolean;
  isMuted: boolean;
  onTensionChange: (tension: number) => void;
  onSuccess: (sweetStreak: number) => void;
  onSnap: () => void;
  onTickSound?: (inSweet: boolean, progress: number) => void;
}

export interface CatchBannerProps {
  caught: CaughtFish;
  breakdown: ScoringBreakdown;
  lures: OwnedLure[];
  skipHint?: boolean;
  onActiveLureHighlight: (instanceId: string | null) => void;
  onScoreStep?: (stepIndex: number, totalSteps: number, isMultX: boolean) => void;
  onCollect: () => void;
}

export interface ShopViewProps {
  run: RunState;
  meta: MetaProfile;
  onBuyItem: (itemId: string) => void;
  onReroll: () => void;
  onPullGacha: (count: 1 | 3) => GachaPullResult[] | null;
  onOpenAquarium: () => void;
  onNextTide: () => void;
}

export interface AquariumModalProps {
  meta: MetaProfile;
  auras: AquariumAuraSummary;
  onSetSlot: (slotIndex: number, speciesId: FishSpeciesId | null) => void;
  onClose: () => void;
}

export interface BlindSelectViewProps {
  tide: number;
  blinds: [BlindOffer, BlindOffer, BlindOffer];
  activeTags: string[];
  onPlayBlind: (index: 0 | 1 | 2) => void;
  onSkipBlind: (index: 0 | 1 | 2) => void;
}

export interface TitleScreenProps {
  selectedRodId: RodId;
  hasSavedRun: boolean;
  meta: MetaProfile;
  onSelectRod: (rodId: RodId) => void;
  onStartNewRun: () => void;
  onContinueRun: () => void;
  onOpenAquarium: () => void;
}

export interface SynthAPI {
  unlock: () => void;
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  playClick: () => void;
  playCast: (power: number) => void;
  playSplash: () => void;
  playBite: () => void;
  playReelTick: (inSweet: boolean, progress: number) => void;
  playCatchHook: () => void;
  playSnap: () => void;
  playScoreStep: (stepIndex: number, isMultX?: boolean) => void;
  playCoin: () => void;
  playGachaPull: () => void;
  playRarityReveal: (rarity: Rarity) => void;
  playBlindClear: () => void;
  playGameOver: () => void;
  playChum: () => void;
}

export type PendingCatchData = {
  castFish: CastFishResult;
  caught: CaughtFish;
  breakdown: ScoringBreakdown;
};
