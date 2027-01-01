// UI render contracts for BAITRO v2 components.

import type {
  ActiveMoveState,
  LungeState,
  ReelHunterState,
  ReelMechanicUnlocks,
  SkillSlotState,
  SnagBand,
  StoryBeat,
} from './state';
import type { CreatureMoveKind, TackleSkillId, V2FishId } from './ids';

export interface V2ReelLiveState {
  fishDir: -1 | 1;
  playerPull: -1 | 0 | 1;
  fishX: number;
  fishY: number;
  lineY: number;
  depthAlignment: number;
  progress: number;
  fatigue: number;
  lineHeat: number;
  overheated: boolean;
  brakeActive: boolean;
  counterPulling: boolean;
  pumpSeq: number;
  parrySeq: number;
  inkSeq: number;
  shockSeq: number;
  snagged: boolean;
  inSnagZone: boolean;
  snagBands: SnagBand[];
  telegraphing: boolean;
  telegraphKind: 'real' | 'feint';
  currentVx: number;
  currentVy: number;
  riptideTelegraphing: boolean;
  lunge: LungeState;
  move: ActiveMoveState;
  mimicDecoyX: number | null;
  hunter?: ReelHunterState;
  skills: Record<TackleSkillId, SkillSlotState>;
  unlocks: ReelMechanicUnlocks;
  creatureMoves: CreatureMoveKind[];
  parryWindowOpen: boolean;
  feintExposed?: boolean;
  steamParryReady?: boolean;
  inkWipeBoost?: number;
  stageIndex: number;
  totalStages: number;
}

export interface WhisperToast {
  id: number;
  text: string;
  tone: 'gold' | 'red' | 'blue';
}

export type LibraryTab = 'aquarium' | 'locker' | 'badges' | 'guide' | 'journal';

export type ShopRightTab = 'market' | 'tackle' | 'tavern' | 'ledger';

export interface V2BeatFooterProps {
  beat: StoryBeat;
  onAdvance: () => void;
  onSkip: () => void;
}

export interface BossPortraitAnchor {
  speciesId: V2FishId;
  mouthX: number;
  mouthY: number;
  attackX: number;
  attackY: number;
}
