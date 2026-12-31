// Isolated Wave 3 systems types (daily challenge, harbor events, achievements, VFX, dynamic music).

import type {
  ArtSpriteId,
  LureId,
  Rarity,
  RodId,
  RunState,
} from '../types/game';

export interface DailyChallengeConfig {
  dateKey: string;
  seed: number;
  title: string;
  ruleDesc: string;
  rodId: RodId;
  targetMult: number;
  startingMoneyBonus: number;
  startingPearlsBonus: number;
  startingLureId?: LureId;
}

export type HarborEventId =
  | 'shady_smuggler'
  | 'driftwood_bottle'
  | 'old_mans_wager'
  | 'wishing_well'
  | 'sunken_crate'
  | 'bio_bloom'
  | 'harbor_inspector'
  | 'barnacle_shrine'
  | 'tide_cartographer'
  | 'golden_pelican'
  | 'deep_peddler'
  | 'ghost_wreck';

export interface EventChoiceOutcome {
  summary: string;
  moneyDelta?: number;
  pearlDelta?: number;
  chumDelta?: number;
  upgradeRandomFamilies?: number;
  grantRandomLure?: boolean;
  grantPolychromeLure?: boolean;
  grantRandomBait?: boolean;
  grantNextCastPoly?: boolean;
  sellLeftmostLureDouble?: boolean;
  freeGachaPulls?: number;
}

export interface HarborEventChoice {
  id: string;
  label: string;
  costText?: string;
  riskText?: string;
  rewardText: string;
  canAfford: (run: RunState) => boolean;
  resolve: (run: RunState, rng: () => number) => EventChoiceOutcome;
}

export interface HarborEventDef {
  id: HarborEventId;
  title: string;
  prompt: string;
  spriteId: ArtSpriteId;
  choices: HarborEventChoice[];
}

export type AchievementId =
  | 'first_catch'
  | 'ten_catches'
  | 'fifty_catches'
  | 'big_kahuna'
  | 'choog_believer'
  | 'polychrome_fever'
  | 'combo_master'
  | 'score_5k'
  | 'score_50k'
  | 'first_boss'
  | 'four_bosses'
  | 'all_bosses'
  | 'full_aquarium'
  | 'gacha_mythic'
  | 'tide_4'
  | 'tide_8_win'
  | 'endless_10'
  | 'market_tycoon';

export interface AchievementDef {
  id: AchievementId;
  name: string;
  desc: string;
  rewardPearls: number;
  spriteId: ArtSpriteId;
}

export interface AchievementState {
  unlockedIds: AchievementId[];
  unlockedAt: Partial<Record<AchievementId, number>>;
}

export interface VfxBurstEvent {
  id: number;
  kind:
    | 'score'
    | 'mult'
    | 'xmult'
    | 'coin'
    | 'pearl'
    | 'confetti'
    | 'splash'
    | 'snap';
  x?: number; // normalized 0..1
  y?: number; // normalized 0..1
  label?: string;
  color?: string;
  rarity?: Rarity;
}

export type MusicMode = 'off' | 'title' | 'fishing' | 'boss' | 'shop';

export interface MusicAPI {
  unlock: () => void;
  setMode: (mode: MusicMode) => void;
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
}
