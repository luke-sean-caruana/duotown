// Core frozen state, content, modifier, command, and event contracts for BAITRO v2.

import type { DuelInput, DuelState } from '../bosses/duels';
import type {
  AquariumBuffKind,
  CastTier,
  CollectionEntry,
  ComboId,
  ComboResult,
  MetaProfile,
  PondFishEntity,
  ScoringStep,
} from '../../types/game';
import type {
  ActId,
  AmendmentId,
  CharmId,
  CreatureMoveKind,
  CrewId,
  CurseId,
  DreadTier,
  Edition,
  EndingId,
  FactionId,
  FishTrait,
  HatId,
  HeatLevel,
  MiniBossId,
  NpcId,
  Rarity,
  RelicId,
  RelicRodId,
  RodId,
  StoryFlag,
  TackleModId,
  TackleModKind,
  TackleSkillId,
  TideTagId,
  V2BaitId,
  V2BossRuleId,
  V2ComboId,
  V2EventId,
  V2FishFamily,
  V2FishId,
  V2LocationId,
  V2LureId,
  V2ReelBehavior,
  WaterType,
} from './ids';
import type { RngState } from '../core/rng';

// ---------------------------------------------------------------------------
// Data-driven ModifierRule & PhysicsMod pipeline
// ---------------------------------------------------------------------------

export type HookPhase =
  | 'run_passive'
  | 'spawn_roll'
  | 'reel_physics'
  | 'pre_score_mutate'
  | 'score_fish'
  | 'score_lure'
  | 'score_board'
  | 'score_finisher'
  | 'score_penalty'
  | 'post_catch'
  | 'market_eval'
  | 'shop_roll';

export type MetricKey =
  | 'money'
  | 'pearls'
  | 'chum'
  | 'baitsHeld'
  | 'sweetStreak'
  | 'aquariumCount'
  | 'curseCount'
  | 'cursedLureCount'
  | 'modCount'
  | 'crewCount'
  | 'totalFishCaught'
  | 'rarityDistinctInBlind'
  | 'weightKg'
  | 'lureEmptySlots'
  | 'fishDifficulty'
  | 'scalingValue'
  | 'bondLevel'
  | 'dread'
  | 'debtOwed';

export type ConditionExpr =
  | { kind: 'always' }
  | { kind: 'family'; in: V2FishFamily[] }
  | { kind: 'trait'; anyOf: FishTrait[] }
  | { kind: 'rarity_at_least'; min: Rarity }
  | { kind: 'rarity_at_most'; max: Rarity }
  | { kind: 'edition'; in: Edition[] }
  | { kind: 'weight'; gte?: number; lte?: number }
  | { kind: 'cast_index'; eq?: number; lte?: number; gte?: number; isLast?: boolean }
  | { kind: 'cast_tier'; in: CastTier[] }
  | { kind: 'water'; in: WaterType[] }
  | { kind: 'combo_count'; gte: number; hasId?: ComboId | string }
  | {
      kind: 'flag';
      key:
        | 'echoActive'
        | 'perfectHook'
        | 'headSweetSpot'
        | 'waterMatched'
        | 'isNewRecord'
        | 'snappedSaved'
        | 'aberrant';
    }
  | { kind: 'stat_cmp'; metric: MetricKey; op: '>=' | '<=' | '==' | 'mod0'; value: number }
  | { kind: 'chance'; baseProb: number; luckyScaled?: boolean }
  | { kind: 'all'; rules: ConditionExpr[] }
  | { kind: 'any'; rules: ConditionExpr[] }
  | { kind: 'not'; rule: ConditionExpr };

export interface ScaledValue {
  base: number;
  per: MetricKey;
  factor: number;
  step?: number;
  cap?: number;
  floor?: number;
}

export type PassiveKey =
  | 'lureSlots'
  | 'baitSlots'
  | 'crewSlots'
  | 'iceHoldSlots'
  | 'maxCasts'
  | 'startingChum'
  | 'interestCap'
  | 'retriggerDepth'
  | 'freeRerolls'
  | 'shopDiscountPct'
  | 'marketPriceMult'
  | 'curseDampenPct'
  | 'rarityLuck'
  | 'editionChance'
  | 'aquariumAuraMult'
  | 'lineWearMult'
  | 'dreadGainMult';

export interface PhysicsMod {
  speedMult: number;
  switchIntervalMult: number;
  drainMult: number;
  fatigueGainMult: number;
  pumpGainMult: number;
  sweetZoneAdd: number;
  snagIntervalMult: number;
  undertowDrainAdd: number;
  ghostFlickerAmp: number;
  surgeSpikeMult: number;
  startProgressAdd: number;
  wrongPumpSlipMult: number;
  telegraphAddSec: number;
  snagImmune: boolean;
}

export type EffectOp =
  | { op: 'score_add'; value: number | ScaledValue }
  | { op: 'mult_add'; value: number | ScaledValue }
  | { op: 'mult_x'; value: number | ScaledValue }
  | { op: 'score_x'; value: number }
  | { op: 'money_add'; value: number | ScaledValue }
  | { op: 'pearl_add'; value: number | ScaledValue }
  | { op: 'chum_add'; value: number }
  | { op: 'dread_add'; value: number }
  | { op: 'line_repair'; value: number }
  | { op: 'scale_inc'; delta: number; cap?: number; perTideCap?: number }
  | { op: 'retrigger_fish'; count: number; includeEditionFlat?: boolean }
  | { op: 'retrigger_slot'; target: 'first' | 'left' | 'right' | 'self' | 'random'; count: number }
  | { op: 'copy_slot'; target: 'right' | 'left' }
  | {
      op: 'suppress';
      channel: 'mult_bonus' | 'score_bonus' | 'money_gain' | 'economy_loss';
      scope: 'all' | 'source';
    }
  | { op: 'force_edition'; edition: Edition; cycle?: Edition[] }
  | { op: 'grant_trait'; trait: FishTrait }
  | {
      op: 'convert_to';
      from: 'score' | 'mult' | 'money' | 'chum';
      to: 'score' | 'mult' | 'money' | 'pearls';
      ratio: number;
      cap?: number;
    }
  | { op: 'physics_mod'; patch: Partial<PhysicsMod> }
  | { op: 'passive_mod'; key: PassiveKey; delta: number; mode?: 'add' | 'mult' }
  | { op: 'apply_curse'; curseId: CurseId | 'random' }
  | { op: 'cleanse_curse'; count: number }
  | { op: 'grant_bait'; pool: 'random' | 'alchemical' | 'bench' | 'pact' };

export interface ModifierRule {
  id: string;
  phase: HookPhase;
  when: ConditionExpr;
  ops: EffectOp[];
  priority?: number;
  tags?: string[];
}

// ---------------------------------------------------------------------------
// Content Definitions
// ---------------------------------------------------------------------------

export type V2AquariumBuffKind =
  | AquariumBuffKind
  | 'trait_mult'
  | 'socket_power'
  | 'curse_dampen'
  | 'crew_charge'
  | 'edition_chance';

export interface V2AquariumBuff {
  kind: V2AquariumBuffKind;
  value: number;
  family?: V2FishFamily;
  trait?: FishTrait;
  label: string;
}

export interface V2FishSpecies {
  id: V2FishId;
  name: string;
  family: V2FishFamily;
  traits: FishTrait[];
  rarity: Rarity;
  baseScore: number;
  baseMult: number;
  baseWeightMinKg: number;
  baseWeightMaxKg: number;
  reelDifficulty: number;
  reelBehavior: V2ReelBehavior;
  minTide: number;
  dropWeight: number;
  creatureMoves: CreatureMoveKind[];
  aquariumBuff: V2AquariumBuff;
  flavor: string;
}

export interface V2LureDef {
  id: V2LureId;
  name: string;
  rarity: Rarity;
  price: number;
  sellValue: number;
  category: 'score' | 'mult' | 'xmult' | 'economy' | 'scaling' | 'utility' | 'cursed' | 'evolved';
  shortDesc: string;
  maxSockets: number;
  isCursed?: boolean;
  isEvolved?: boolean;
  mergeRecipe?: [V2LureId, V2LureId];
  mergePearlCost?: number;
  maxScalable?: boolean;
  rules: ModifierRule[];
}

export interface V2BaitDef {
  id: V2BaitId;
  name: string;
  rarity: Rarity;
  price: number;
  targetable: 'cast' | 'lure' | 'instant' | 'blind' | 'market';
  shortDesc: string;
  rules: ModifierRule[];
}

export interface TackleModDef {
  id: TackleModId;
  name: string;
  kind: TackleModKind;
  rarity: Rarity;
  price: number;
  shortDesc: string;
  isCursed?: boolean;
  rules: ModifierRule[];
}

export type CrewStation = 'bow' | 'reel' | 'galley' | 'stern';

export interface CrewDef {
  id: CrewId;
  name: string;
  station: CrewStation;
  cost: number;
  shortDesc: string;
  activeName: string;
  activeDesc: string;
  pairWithId: CrewId;
  pairBonusDesc: string;
  passiveRules: ModifierRule[];
  pairRules: ModifierRule[];
}

export interface RelicDef {
  id: RelicId;
  name: string;
  rarity: Rarity;
  price: number;
  source: 'shop' | 'boss' | 'pact';
  shortDesc: string;
  rules: ModifierRule[];
}

export interface CurseDef {
  id: CurseId;
  name: string;
  severity: 'mild' | 'medium' | 'severe';
  shortDesc: string;
  rules: ModifierRule[];
}

export interface AmendmentDef {
  id: AmendmentId;
  name: string;
  shortDesc: string;
  dreadCost: number;
  debtRelief: number;
  cashGain: number;
  rules: ModifierRule[];
}

export interface V2LocationDef {
  id: V2LocationId;
  name: string;
  waterType: WaterType;
  actHint: ActId;
  shortDesc: string;
  favoredFamilies: V2FishFamily[];
  matchedBaits: V2BaitId[];
  baitBonusLabel: string;
  marketDemandFamily: V2FishFamily;
  marketPriceMult: number;
  difficultyMod: number;
  dreadPerNode: number;
}

export interface OriginDef {
  rodId: RodId;
  anglerName: string;
  title: string;
  backstory: string;
  startingDebt: number;
  startingDread: number;
  originFlag: StoryFlag;
  perkDesc: string;
}

// ---------------------------------------------------------------------------
// Sea Chart DAG, Bosses, Narrative & Run State
// ---------------------------------------------------------------------------

export type ChartNodeKind =
  | 'water_choice'
  | 'fishing_standard'
  | 'fishing_choppy'
  | 'fishing_elite'
  | 'fishing_trophy'
  | 'harbor_outpost'
  | 'drydock'
  | 'event_shrine'
  | 'tide_boss';

export type ChartNodeState = 'locked' | 'reachable' | 'cleared' | 'skipped';

export interface ChartNode {
  id: string;
  col: 0 | 1 | 2 | 3 | 4;
  row: 0 | 1 | 2;
  kind: ChartNodeKind;
  title: string;
  subtitle: string;
  locationId?: V2LocationId;
  targetScore?: number;
  moneyReward?: number;
  pearlReward?: number;
  dreadDelta?: number;
  bossId?: V2BossRuleId;
  miniBossId?: MiniBossId;
  eventId?: V2EventId;
  skipTagId?: TideTagId;
  state: ChartNodeState;
  nextIds: string[];
}

export interface SeaChart {
  tide: number;
  act: ActId;
  selectedLocationId: V2LocationId;
  nodes: ChartNode[];
  currentNodeId: string | null;
}

export interface CaptainLogEntry {
  id: string;
  tide: number;
  trigger: string;
  clearText: string;
  dreadText: string;
  marginalia?: string;
  recordedAtDread: number;
}

export interface NarrativeRunState {
  originId: RodId;
  dread: number; // 0..100
  dreadTier: DreadTier;
  saltMarks: number; // 0..3
  markOfKrakenCount: number;
  amendments: AmendmentId[];
  flags: StoryFlag[];
  factionStanding: Record<FactionId, number>;
  seenEventIds: V2EventId[];
  queuedFollowupEventIds: V2EventId[];
  log: CaptainLogEntry[];
  unreadLogCount: number;
  pendingBeat: StoryBeat | null;
  chosenEndingId: EndingId | null;
}

export interface StoryBeatLine {
  speaker: NpcId | 'narrator' | 'boss';
  speakerName: string;
  text: string;
  isInk?: boolean;
}

export interface StoryBeat {
  id: string;
  title: string;
  lines: StoryBeatLine[];
}

export interface DebtState {
  principal: number;
  currentTideDue: number;
  paidThisTide: number;
  bloodLienActive: boolean;
  lockedLureSlots: number;
  loanTakenThisTide: boolean;
}

export interface LineState {
  durability: number; // 0..100
  maxDurability: number; // 100 or 80 at Heat 2+
  temperedBuffer: number; // temporary bonus shield
  hasSpareSpool: boolean;
}

export interface OwnedV2Lure {
  instanceId: string;
  id: V2LureId;
  edition: Edition;
  scalingValue: number;
  tideGrowthCount: number;
  sockets: TackleModId[];
  maxSockets: number;
  corrupted: boolean;
  rusted: boolean;
}

export interface RecruitedCrew {
  id: CrewId;
  bondLevel: 1 | 2 | 3;
  blindsSurvived: number;
  activeUsedThisBlind: boolean;
}

export interface IceHoldFish {
  uid: string;
  speciesId: V2FishId;
  name: string;
  family: V2FishFamily;
  rarity: Rarity;
  edition: Edition;
  weightKg: number;
  baseSellPrice: number;
  pearlValue: number;
  aberrant: boolean;
  icePacked: boolean;
}

export interface V2CaughtFish {
  uid: string;
  speciesId: V2FishId;
  name: string;
  family: V2FishFamily;
  traits: FishTrait[];
  rarity: Rarity;
  edition: Edition;
  weightKg: number;
  percentile: number;
  starRank: number;
  aberrant: boolean;
  isNewSpecies: boolean;
  isNewWeightRecord: boolean;
  isNewScoreRecord: boolean;
  scoreValue: number;
  moneyEarned: number;
  pearlsEarned: number;
  caughtAtTide: number;
  isChampion?: boolean;
}

export type V2ComboResult = Omit<ComboResult, 'id'> & { id: V2ComboId };

export interface V2ScoringBreakdown {
  steps: ScoringStep[];
  finalScore: number;
  finalMult: number;
  totalPoints: number;
  cappedPoints: number;
  moneyEarned: number;
  pearlsEarned: number;
  combos: V2ComboResult[];
  updatedLures: OwnedV2Lure[];
  armorBlockedPct: number;
  weakPointHit: boolean;
}

export interface BossPhaseSpec {
  phaseIndex: 1 | 2 | 3 | 4;
  name: string;
  thresholdRatio: number; // remaining resolve ratio where this phase begins (1.0, 0.65, 0.30)
  desc: string;
}

/** Mini-bosses are fought on the normal reel, so their phases also carry reel physics and armor. */
export interface MiniBossPhaseSpec extends BossPhaseSpec {
  physicsPatch: Partial<PhysicsMod>;
  armorPlates: number;
  armorPctPerPlate: number;
  weakPointDesc: string;
}

export interface BossFightState {
  bossId: V2BossRuleId;
  miniBossId?: MiniBossId;
  maxResolve: number;
  currentPhaseIndex: number;
  breakbarThresholds: number[]; // cumulative score caps for breakbars
  activeBreakbarIndex: number;
  armorPlatesRemaining: number;
  weakPointTriggeredCount: number;
  championSpawnedInPhase: boolean;
  grudgeActive: boolean;
  taxPaidThisBlind: number;
  currentDecreeFamily?: V2FishFamily;
  durabilityLostThisFight: number;
  lastTaunt: string | null;
}

// ---------------------------------------------------------------------------
// Progressive Fishing State (Live Bait + 2D/Moves/Skills Reel)
// ---------------------------------------------------------------------------

export interface ReelMechanicUnlocks {
  liveBait: boolean; // Tide 1+
  depthAndSnags: boolean; // Tide 2+
  heatAndSlack: boolean; // Tide 3+
  currentsAndAnchor: boolean; // Tide 4+
  lungeParryAndSonar: boolean; // Tide 5+
  shockMove: boolean; // Tide 6+
  inkAndHarpoon: boolean; // Tide 7+
  mimicMove: boolean; // Tide 8+
  riptideAndOverdrive: boolean; // Tide 9+
}

export interface WeatherCurrent {
  vx: number;
  vy: number;
  riptideCycleSec: number | null;
}

/** A fish during the live-bait phase. `x` and `y` are scene fractions; velocities are scene heights per second. */
export interface TemptFish extends PondFishEntity {
  mode: 'swim' | 'stalk' | 'nibble' | 'windup' | 'lunge';
  timerMs: number;
  /** How won over it is, 0 to 1. It commits at 1. */
  want: number;
  /** Test nibbles left before the real bite. */
  nibbles: number;
  touched: boolean;
  /** Progress of its lap around the bait, for species that circle. */
  lap: number;
  /** Time left on the "it noticed" mark. */
  seenMs: number;
}

export interface TemptHunter {
  phase: 'prowl' | 'windup' | 'lunge' | 'leave';
  x: number;
  y: number;
  dir: -1 | 1;
  timerMs: number;
  targetX: number;
  targetY: number;
  /** Yanked off its aim, so this strike cannot land. */
  fooled: boolean;
}

export interface TemptState {
  elapsedMs: number;
  landX: number;
  landY: number;
  /** The bait. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Rarity rank of the fish on the hook, or -1 for a bare one. */
  baitRank: number;
  frenzy: boolean;
  onlyFishId: string | null;
  minRank: number;
  yankMs: number;
  arrivalMs: number;
  arrivalsLeft: number;
  fish: TemptFish[];
  hunter: TemptHunter | null;
  /** Time until a hunter shows up, or null when none will. */
  hunterMs: number | null;
  /** Nibbles and laps the player sat through. */
  teases: number;
  nibbleSeq: number;
  noticeSeq: number;
  spookSeq: number;
  yankSeq: number;
  dodgeSeq: number;
}

/** Something bigger that comes for the hooked fish. Splashing draws it. */
export interface ReelHunterState {
  phase: 'idle' | 'warning' | 'dash';
  timer: number;
  /** The side it comes from. */
  side: -1 | 1;
  /** Pumped while it was watching. */
  baited: boolean;
  hitSeq: number;
  dodgeSeq: number;
}

export interface SnagBand {
  id: number;
  x: number;
  y: number;
  rx: number;
  ry: number;
  vx: number;
  vy: number;
  phase: 'telegraph' | 'active';
  timer: number;
}

export interface LungeState {
  phase: 'idle' | 'windup' | 'stunned';
  cooldownTimer: number;
  windupRemaining: number;
  stunRemaining: number;
  lungeDir: -1 | 1;
  parryWhiffRemaining: number;
}

export interface ActiveMoveState {
  activeKind: CreatureMoveKind | null;
  cooldownTimer: number;
  phase: 'idle' | 'telegraph' | 'active';
  phaseRemaining: number;
  shockStunRemaining: number;
  inkRemaining: number;
  mimicDecoyX: number | null;
}

export interface SkillSlotState {
  cooldownRemaining: number;
  activeRemaining: number;
}

export interface V2ReelConfig {
  difficulty: number;
  behavior: V2ReelBehavior;
  bossRuleId: V2BossRuleId | null;
  sweetZoneBonus: number;
  turboActive: boolean;
  tide: number;
  dread: number;
  lineDurability: number;
  unlocks: ReelMechanicUnlocks;
  initialFatigueBonus: number;
  creatureMoves: CreatureMoveKind[];
  /** Moves a mini-boss always brings, even before the Tide that unlocks them. */
  signatureMoves?: CreatureMoveKind[];
  current: WeatherCurrent;
  physicsMod: PhysicsMod;
  isChampion?: boolean;
  championStages?: V2ReelBehavior[];
  /** Hunters come for the hooked fish while it is reeled in. */
  hunters?: boolean;
}

export interface V2ReelState {
  fishDir: -1 | 1;
  fishX: number;
  progress: number;
  fatigue: number;
  switchTimer: number;
  telegraphRemaining: number;
  telegraphKind: 'real' | 'feint';
  snagTimer: number;
  snagLockRemaining: number;
  elapsed: number;
  totalTime: number;
  counterPullTime: number;
  validPumps: number;
  wrongPumps: number;
  pumpSeq: number;
  lastPumpElapsed: number;
  outcome: 'active' | 'caught' | 'snapped' | 'bailed';

  // Progressive layers
  fishY: number;
  fishTargetY: number;
  lineY: number;
  snagBands: SnagBand[];
  inSnagZone: boolean;
  lineHeat: number;
  overheatRemaining: number;
  drainFreezeRemaining: number;
  reversalGraceRemaining: number;
  bufferedPumpRemaining: number;
  currentVx: number;
  currentVy: number;
  riptideTimer: number;
  riptideTelegraphRemaining: number;
  lunge: LungeState;
  move: ActiveMoveState;
  skills: Record<TackleSkillId, SkillSlotState>;
  pinRemaining: number;
  anchorFloorProgress: number;
  railContactSec: number;
  parryCount: number;
  feintReadCount: number;
  snaggedPumps: number;

  // Multi-stage Champion / Audio / VFX sequence counters
  stageIndex: number;
  totalStages: number;
  parrySeq: number;
  inkSeq: number;
  shockSeq: number;
  stageBreakSeq: number;
  hunter?: ReelHunterState;
}

// ---------------------------------------------------------------------------
// Shop, Encounter & Top-Level State Machine
// ---------------------------------------------------------------------------

export interface V2ShopOffer {
  offerId: string;
  kind: 'lure' | 'bait' | 'chart' | 'mod' | 'relic' | 'hat' | 'relic_rod';
  refId: string;
  edition?: Edition;
  name: string;
  rarity: Rarity;
  price: number;
  shortDesc: string;
  isCursed?: boolean;
  sold: boolean;
}

export interface V2ShopState {
  offers: V2ShopOffer[];
  crewOffers: CrewId[];
  rerollCost: number;
  rerollsUsed: number;
  freeRerolls: number;
  isDrydock?: boolean;
  prepaidDebtThisVisit: boolean;
}

export interface ActiveCastTransaction {
  tier: CastTier;
  costMoney: number;
  costLineWear: number;
  spotBonus: boolean;
  headSweetSpot: boolean;
  targetedSpeciesId?: V2FishId;
  bobberX: number;
  bobberY: number;
  waterMatchedBait: boolean;
  /** Landed in the feeding frenzy. */
  frenzy?: boolean;
  /** The pond fish that took the bait. */
  pondFishId?: string;
  castFish?: {
    species: V2FishSpecies;
    weightKg: number;
    edition: Edition;
    percentile: number;
    aberrant: boolean;
    isChampion: boolean;
  };
}

export type FishingStage =
  | { kind: 'idle' }
  | { kind: 'waiting'; tx: ActiveCastTransaction; tempt: TemptState }
  | { kind: 'bite'; tx: ActiveCastTransaction; tempt: TemptState; biteTimerMs: number; biteWindowMs: number }
  | { kind: 'reeling'; tx: ActiveCastTransaction; reel: V2ReelState; config: V2ReelConfig }
  | { kind: 'duel'; tx: ActiveCastTransaction; duel: DuelState }
  | {
      kind: 'reveal';
      caught: V2CaughtFish;
      breakdown: V2ScoringBreakdown;
    };

export interface V2EncounterClearSummary {
  nodeTitle: string;
  nodeKind: ChartNodeKind;
  targetScore: number;
  achievedScore: number;
  baseReward: number;
  unusedCastBonus: number;
  pearlsEarned: number;
  dreadDelta: number;
  lineDurability: number;
  livewellChoicesRemaining: boolean;
  fieldActionUsed: boolean;
}

export interface V2EventChoiceView {
  id: string;
  label: string;
  costText?: string;
  riskText?: string;
  rewardText: string;
  badge?: 'ORIGIN' | 'DREAD' | 'DEBT' | 'TRUTH';
  canAfford: boolean;
}

export interface V2ActiveEventState {
  eventId: V2EventId;
  title: string;
  speakerName: string;
  speakerNpc: NpcId;
  prompt: string;
  spriteId: string;
  choices: V2EventChoiceView[];
  outcomeSummary: string | null;
}

export type V2Phase =
  | { kind: 'title' }
  | { kind: 'chart' }
  | { kind: 'fishing'; stage: FishingStage }
  | { kind: 'encounter_clear'; summary: V2EncounterClearSummary }
  | { kind: 'tank_draft'; options: V2FishId[] }
  | { kind: 'event'; event: V2ActiveEventState }
  | { kind: 'debt_audit'; dueAmount: number; paid: boolean; defaulted: boolean; offersAmendment: boolean }
  | { kind: 'shop'; shop: V2ShopState }
  | { kind: 'drydock'; repaired: boolean; rested: boolean; expandedHold: boolean }
  | { kind: 'limp_home'; bossName: string; durabilityCost: number; dreadCost: number; debtCost: number }
  | { kind: 'victory'; endingId: EndingId; secretUnlocked: boolean }
  | { kind: 'gameover'; reason: 'quota_shortfall' | 'line_rupture' | 'debt_impoundment' | 'abyssal_collapse' };

export interface ActiveRunBuff {
  id: string;
  name: string;
  expires: 'cast' | 'blind' | 'shop' | 'run';
  rules: ModifierRule[];
}

export interface V2RunState {
  runId: string;
  heat: HeatLevel;
  rodId: RodId;
  tide: number;
  endless: boolean;
  dailyTargetMult: number;
  chart: SeaChart;
  activeNodeId: string | null;

  roundScore: number;
  targetScore: number;
  castsRemaining: number;
  maxCasts: number;
  chumRemaining: number;
  maxChum: number;

  money: number;
  pearls: number;
  lureSlots: number;
  baitSlots: number;
  crewSlots: number;
  iceHoldSlots: number;
  shipboardTankSlots: number;

  lures: OwnedV2Lure[];
  baits: V2BaitId[];
  looseMods: TackleModId[];
  crew: RecruitedCrew[];
  relics: RelicId[];
  curses: CurseId[];
  familyLevels: Record<V2FishFamily, number>;
  speciesRunMastery: Partial<Record<V2FishId, number>>;
  livewell: V2CaughtFish[];
  iceHold: IceHoldFish[];
  shipboardTank: (V2FishId | null)[];
  pendingTags: TideTagId[];
  activeEffects: ActiveRunBuff[];

  equippedHatId: HatId | null;
  activeRelicRodId: RelicRodId | null;

  pondFish: PondFishEntity[];
  /** Where gulls are working over feeding fish. */
  feedingSpot: { x: number; y: number } | null;
  /** The last catch, now bait for the next cast. Null is a bare hook. */
  hookBait: V2FishId | null;
  caughtPondSpecies: V2FishId[];
  lastCaughtSpeciesId: V2FishId | null;

  debt: DebtState;
  line: LineState;
  narrative: NarrativeRunState;
  bossFight: BossFightState | null;
  bossDurabilityLostMap: Partial<Record<V2BossRuleId, number>>;

  // Stats
  totalFishCaught: number;
  bestCatchScore: number;
  bestCatchSpeciesId: V2FishId | null;
  totalMoneyEarned: number;
  snapCount: number;
  runBestWeights: Partial<Record<V2FishId, number>>;
  catchesByRarity: Record<Rarity, number>;
  estimatedPlaySeconds: number;
}

export interface LastRunSummary {
  endedAtTide: number;
  won: boolean;
  endingId?: EndingId;
  killerBossId?: V2BossRuleId;
  rodId: RodId;
  reason?: string;
}

export type V2CollectionEntry = Omit<CollectionEntry, 'speciesId'> & { speciesId: V2FishId };

export interface V2MetaProfile extends MetaProfile {
  v2Collection: Partial<Record<V2FishId, V2CollectionEntry>>;
  v2AquariumSlots: (V2FishId | null)[];
  equippedCharms: CharmId[]; // max 3 notch points total
  unlockedEndings: EndingId[];
  highestHeatCleared: HeatLevel;
  seenMechanics: string[];
  lastRunSummary: LastRunSummary | null;
  totalSimTimeSec: number;
}

export interface V2SessionState {
  run: V2RunState;
  phase: V2Phase;
  rng: RngState;
  nextEntityId: number;
  tickCount: number;
}

export interface V2GameState {
  readonly schemaVersion: 2;
  readonly rulesVersion: string;
  readonly revision: number;
  readonly profile: V2MetaProfile;
  readonly session: V2SessionState | null;
}

// ---------------------------------------------------------------------------
// Deterministic Game Commands & Events
// ---------------------------------------------------------------------------

export type V2Command =
  | {
      type: 'run.start';
      rodId: RodId;
      seed: number;
      heat?: HeatLevel;
      dailyTargetMult?: number;
      startingMoneyBonus?: number;
      startingPearlsBonus?: number;
      startingLureId?: V2LureId;
    }
  | { type: 'run.abandon' }
  | { type: 'run.enter_endless' }
  | { type: 'chart.select_location'; locationId: V2LocationId }
  | { type: 'chart.enter_node'; nodeId: string }
  | { type: 'chart.skip_node'; nodeId: string }
  | { type: 'fishing.use_chum' }
  | { type: 'fishing.use_bait'; slotIdx: number; targetInstanceId?: string }
  | { type: 'fishing.use_crew'; crewIdx: number }
  | { type: 'fishing.start_cast'; tier: CastTier; bobberX: number; bobberY: number; spotBonus: boolean; headSweetSpot: boolean; targetedSpeciesId?: V2FishId }
  | { type: 'fishing.yank' }
  | { type: 'fishing.hook_bite' }
  | {
      type: 'fishing.tick_wait';
      dtMs: number;
      aimX?: number | null;
      aimY?: number | null;
      steerX?: number;
      steerY?: number;
    }
  | {
      type: 'fishing.tick_reel';
      dtSec: number;
      pull: -1 | 0 | 1;
      depthInput: -1 | 0 | 1;
      pointerDepthY?: number | null;
      brakeHeld: boolean;
      parryPressed: boolean;
      pumpPressed: boolean;
      holdToPump?: boolean;
      skillPressed?: TackleSkillId | null;
    }
  | { type: 'fishing.start_duel'; tier: CastTier; targetedSpeciesId?: V2FishId }
  | { type: 'fishing.tick_duel'; dtSec: number; input: DuelInput }
  | { type: 'fishing.bail_cast' }
  | { type: 'catch.collect' }
  | { type: 'clear.pack_fish'; uid: string }
  | { type: 'clear.gut_fish'; uid: string }
  | { type: 'clear.release_fish'; uid: string }
  | { type: 'clear.continue' }
  | { type: 'tank.draft_pick'; speciesId: V2FishId | null }
  | { type: 'event.choose'; choiceId: string }
  | { type: 'event.continue' }
  | { type: 'audit.pay_debt' }
  | { type: 'audit.sign_amendment'; amendmentId: AmendmentId }
  | { type: 'audit.forfeit' }
  | { type: 'limp_home.accept' }
  | { type: 'limp_home.decline' }
  | { type: 'shop.buy'; offerId: string }
  | { type: 'shop.recruit_crew'; crewId: CrewId }
  | { type: 'shop.reroll' }
  | { type: 'shop.sell_lure'; instanceId: string }
  | { type: 'shop.reorder_lures'; fromIdx: number; toIdx: number }
  | { type: 'shop.socket_mod'; lureInstanceId: string; modId: TackleModId }
  | { type: 'shop.unsocket_mod'; lureInstanceId: string; modIndex: number }
  | { type: 'shop.merge_lures'; leftInstanceId: string; rightInstanceId: string }
  | { type: 'shop.cleanse_curse'; curseId: CurseId }
  | { type: 'shop.sell_hold_fish'; uid: string }
  | { type: 'shop.sell_all_hold' }
  | { type: 'shop.release_hold_fish'; uid: string }
  | { type: 'shop.repair_line'; amountPct: number }
  | { type: 'shop.prepay_debt'; amount: number }
  | { type: 'shop.take_loan' }
  | { type: 'shop.leave' }
  | { type: 'drydock.respool'; paidUpgrade: boolean }
  | { type: 'drydock.shore_leave' }
  | { type: 'drydock.expand_hold' }
  | { type: 'drydock.cleanse_salt_mark' }
  | { type: 'drydock.leave' }
  | { type: 'story.advance_beat' }
  | { type: 'story.skip_beat' }
  | { type: 'narrative.mark_log_read' }
  | { type: 'meta.set_aquarium'; slotIdx: number; speciesId: V2FishId | null }
  | { type: 'meta.equip_charm'; charmId: CharmId; slotIdx: number }
  | { type: 'meta.pull_gacha'; count: 1 | 3 };

export type V2Event =
  | { type: 'whisper'; text: string; tone: 'gold' | 'red' | 'blue' }
  | { type: 'sfx'; cue: string; value?: number }
  | { type: 'achievement'; id: string; name: string; pearls: number }
  | { type: 'phase_change'; phaseKind: V2Phase['kind'] }
  | { type: 'boss_taunt'; text: string }
  | { type: 'log_added'; entryId: string };
