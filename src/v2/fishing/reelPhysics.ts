// Deterministic progressive 2D reel physics for BAITRO v2.
// Preserves v1 baseline fairness rules (minimum 0.18s turn warning, pure RNG-injected transitions)
// while layering Tide 1..9+ mechanics, all 10 V2ReelBehavior curves, skills, and Champion stages.

import type { CreatureMoveKind, TackleSkillId, V2ReelBehavior } from '../types/ids';
import type {
  ActiveMoveState,
  LungeState,
  SkillSlotState,
  SnagBand,
  V2ReelConfig,
  V2ReelState,
} from '../types/state';
import type { V2ReelLiveState } from '../types/ui';

export const START_PROGRESS = 22;
export const MAX_STEP = 0.1;
/** Gentle enough that a fight lasts through several of the fish's moves. */
export const COUNTER_DRAIN_BASE = 4.5;
export const COUNTER_DRAIN_PER_LEVEL = 0.6;
export const PUMP_GAIN_BASE = 3;
const SWEET_PUMP_GAIN = 9.5;
const TURBO_PUMP_GAIN = 1.6;
/** The hook going in startles it, so nothing is lost while it first breaks the surface. */
export const HOOK_SET_TIME = 1;
export const MIN_X = 0.08;
export const MAX_X = 0.92;
export const MIN_Y = 0.12;
export const MAX_Y = 0.88;
export const TELEGRAPH_TIME = 0.18;
const RIPTIDE_WARNING_TIME = 0.8;
const MOVE_WARNING_TIME = 0.7;
export const SNAG_LOCK_TIME = 0.36;
export const PUMP_COOLDOWN = 0.12;
export const HOLD_PUMP_COOLDOWN = 0.20;
export const REVERSAL_GRACE_TIME = 0.35;
export const PUMP_BUFFER_TIME = 0.10;
export const PUMP_FATIGUE = 0.025;
export const WRONG_PUMP_SLIP = 0.6;
export const FATIGUE_DECAY = 0.02;
export const UNDERTOW_DRAIN = 3.2;
export const HOT_DRAG_MIN = 0.60;
export const HOT_DRAG_MAX = 0.90;
/** Hot Drag rewards: pump progress gain and fatigue gain multipliers. */
export const HOT_DRAG_PUMP_MULT = 1.15;
export const HOT_DRAG_FATIGUE_MULT = 1.2;
/** Heat added per valid pump (Tide 3+). Brake never adds pump heat. */
export const PUMP_HEAT = 0.045;
export const SNAG_PUMP_HEAT = 0.03;
export const WRONG_PUMP_HEAT = 0.1;
/** Holding Brake [Shift] cools the line and slows passive drain (Tide 3+). */
export const BRAKE_COOL_RATE = 0.52;
export const BRAKE_DRAIN_MULT = 0.65;
export const OVERHEAT_DURATION = 1.4;
export const MAX_SWEET_STREAK = 10;
/** Lockout after a parry press that hit nothing. Must stay well below LUNGE_WINDUP_TIME. */
export const PARRY_WHIFF_LOCKOUT = 0.2;
export const LUNGE_WINDUP_TIME = 0.58;
export const LUNGE_WINDUP_TIME_SONAR = 0.72;
/** Steam Parry (Tide 9+) needs at least this much line heat. */
export const STEAM_PARRY_MIN_HEAT = 0.65;
/** Ink Cloud wipe: rapid A/D flips build a boost that shaves ink faster. */
export const INK_WIPE_FLIP_GAIN = 0.3;
export const INK_WIPE_FLIP_SHAVE = 0.08;
export const INK_WIPE_DECAY = 1.5;
export const INK_WIPE_RATE_MULT = 1.5;

/** Red eyes show for this long before a hunter strikes. */
export const HUNTER_WARNING_TIME = 1.1;
/** Pumps this soon after the eyes appear are forgiven. */
export const HUNTER_GRACE_TIME = 0.5;
export const HUNTER_DASH_TIME = 0.4;
export const HUNTER_BITE = 10;
const HUNTER_BITE_FLOOR = 6;

const DEPTH_STEER_SPEED = 0.62;
const POINTER_SLEW_SPEED = 1.4;
const UNDERTOW_WAKE_PERIOD_SEC = 3.5;
const UNDERTOW_WAKE_AMP = 0.16;
const ROGUE_ROLLER_DURATION = 0.65;
const ROGUE_ROLLER_SPEED_MULT = 1.55;
const RUST_OVERLOAD_HEAT_THRESHOLD = 0.7;
const RUST_OVERLOAD_HEAT_MULT = 1.15;
const ABYSSAL_DEEP_VX = 0.16;
const ABYSSAL_DEEP_VY = 0.09;

export const SKILL_DURATIONS: Record<TackleSkillId, number> = {
  anchor: 3.5,
  sonar: 4.0,
  harpoon: 2.0,
};

export const SKILL_COOLDOWNS: Record<TackleSkillId, number> = {
  anchor: 10.0,
  sonar: 11.0,
  harpoon: 12.0,
};

export interface V2ReelInput {
  pull: -1 | 0 | 1;
  depthInput?: -1 | 0 | 1;
  pointerDepthY?: number | null;
  brakeHeld?: boolean;
  parryPressed?: boolean;
  pumpPressed?: boolean;
  holdToPump?: boolean;
  skillPressed?: TackleSkillId | null;
}

export type PumpRejectReason =
  | 'ok'
  | 'wrong_dir'
  | 'grace'
  | 'snagged'
  | 'overheated'
  | 'shocked'
  | 'cooldown';

export interface BehaviorCurveSpec {
  speed: number;
  switchMin: number;
  switchMax: number;
  verticalFreq: number;
  depthBias: number; // 0.5 centered, >0.5 deeper
}

export const V2_BEHAVIORS: Record<V2ReelBehavior, BehaviorCurveSpec> = {
  calm: { speed: 0.16, switchMin: 1.65, switchMax: 2.35, verticalFreq: 0.6, depthBias: 0.5 },
  heavy: { speed: 0.14, switchMin: 1.4, switchMax: 2.1, verticalFreq: 0.5, depthBias: 0.58 },
  darting: { speed: 0.27, switchMin: 0.9, switchMax: 1.5, verticalFreq: 1.15, depthBias: 0.48 },
  thrashing: { speed: 0.3, switchMin: 0.72, switchMax: 1.28, verticalFreq: 1.45, depthBias: 0.5 },
  erratic: { speed: 0.32, switchMin: 0.65, switchMax: 1.8, verticalFreq: 1.6, depthBias: 0.5 },
  burst: { speed: 0.18, switchMin: 0.95, switchMax: 1.65, verticalFreq: 1.1, depthBias: 0.5 },
  pendulum: { speed: 0.25, switchMin: 1.15, switchMax: 1.45, verticalFreq: 1.25, depthBias: 0.5 },
  phase_shift: { speed: 0.22, switchMin: 0.85, switchMax: 1.55, verticalFreq: 1.8, depthBias: 0.5 },
  surging: { speed: 0.22, switchMin: 0.9, switchMax: 1.5, verticalFreq: 0.95, depthBias: 0.52 },
  sinking: { speed: 0.19, switchMin: 1.2, switchMax: 1.9, verticalFreq: 0.75, depthBias: 0.76 },
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/**
 * Physics-only fields carried on the reel state object. They are optional so
 * states built from the shared `V2ReelState` contract (saves, tests) stay valid.
 */
interface ReelInternals {
  /** Keep the original press mode across frames while the pump is queued. */
  bufferedHoldToPump?: boolean;
  /** Last non-neutral pull direction, used to detect A/D flips. */
  lastPullDir?: -1 | 0 | 1;
  /** 0..1 Ink Cloud wipe boost built by rapid A/D flips. */
  inkWipeBoost?: number;
  /** Remaining duration of Captain Swellbeard's post-reversal Rogue Roller surge. */
  rollerSurgeRemaining?: number;
}

type InternalReelState = V2ReelState & ReelInternals;

/** Extra UI signals layered on top of the shared `V2ReelLiveState` contract. */
export interface V2ReelLiveExtras {
  /** Charge of the most imminent riptide or shock warning. */
  warningProgress: number;
  /** True while Sonar exposes an in-progress Mimic feint telegraph. */
  feintExposed: boolean;
  /** True only when a Steam Parry (Tide 9+) would actually land. */
  steamParryReady: boolean;
  /** 0..1 Ink Cloud wipe boost from rapid A/D flips. */
  inkWipeBoost: number;
}

const rollSnagTimer = (config: V2ReelConfig, rng: () => number): number =>
  (2.3 + rng() * 1.1) * Math.max(0.4, config.physicsMod.snagIntervalMult);

const rollSnagBandTimer = (config: V2ReelConfig, rng: () => number): number =>
  (2.6 + rng() * 1.4) * Math.max(0.4, config.physicsMod.snagIntervalMult);

function getActiveBehavior(state: V2ReelState, config: V2ReelConfig): V2ReelBehavior {
  if (config.isChampion && config.championStages && config.championStages.length > 0) {
    return config.championStages[clamp(state.stageIndex, 0, config.championStages.length - 1)];
  }
  return config.behavior;
}

function getEffectiveTelegraphTime(config: V2ReelConfig): number {
  // v1 baseline fairness: never shorten the 0.18s turn warning.
  return Math.max(TELEGRAPH_TIME, TELEGRAPH_TIME + config.physicsMod.telegraphAddSec);
}

function rollV2SwitchTimer(
  behavior: V2ReelBehavior,
  config: V2ReelConfig,
  fatigue: number,
  rng: () => number,
): number {
  const { switchMin, switchMax } = V2_BEHAVIORS[behavior];
  const interval = switchMin + rng() * (switchMax - switchMin);
  const diffScale = 1 + (Math.max(1, config.difficulty) - 1) * 0.045;
  return (interval / diffScale) * (1 + fatigue * 0.85) * Math.max(0.4, config.physicsMod.switchIntervalMult);
}

function rollFishTargetY(behavior: V2ReelBehavior, rng: () => number): number {
  const spec = V2_BEHAVIORS[behavior];
  const spread = behavior === 'sinking' ? 0.16 : 0.34;
  return clamp(spec.depthBias + (rng() * 2 - 1) * spread, MIN_Y, MAX_Y);
}

function isSkillUnlocked(skillId: TackleSkillId, config: V2ReelConfig): boolean {
  if (skillId === 'anchor') return config.unlocks.currentsAndAnchor;
  if (skillId === 'sonar') return config.unlocks.lungeParryAndSonar;
  return config.unlocks.inkAndHarpoon;
}

const canShock = (config: V2ReelConfig): boolean =>
  config.unlocks.shockMove || config.bossRuleId === 'rust_hook' || Boolean(config.signatureMoves?.includes('shock'));

const hasBossCurrent = (config: V2ReelConfig): boolean =>
  config.bossRuleId === 'undertow' || config.bossRuleId === 'abyssal_angler';

function getAvailableMoves(config: V2ReelConfig): CreatureMoveKind[] {
  return config.creatureMoves.filter((m) => {
    if (config.signatureMoves?.includes(m)) return true;
    if (m === 'shock') {
      return config.unlocks.shockMove || config.bossRuleId === 'rust_hook' || config.bossRuleId === 'last_light';
    }
    if (m === 'ink') {
      return (
        config.unlocks.inkAndHarpoon ||
        config.bossRuleId === 'murk' ||
        config.bossRuleId === 'kraken_tax' ||
        config.bossRuleId === 'last_light'
      );
    }
    if (m === 'mimic') {
      return config.unlocks.mimicMove || config.bossRuleId === 'abyssal_angler' || config.bossRuleId === 'last_light';
    }
    return false;
  });
}

function createInitialLungeState(rng: () => number): LungeState {
  return {
    phase: 'idle',
    cooldownTimer: 3.8 + rng() * 1.8,
    windupRemaining: 0,
    stunRemaining: 0,
    lungeDir: 1,
    parryWhiffRemaining: 0,
  };
}

function createInitialMoveState(rng: () => number): ActiveMoveState {
  return {
    activeKind: null,
    cooldownTimer: 3.2 + rng() * 1.8,
    phase: 'idle',
    phaseRemaining: 0,
    shockStunRemaining: 0,
    inkRemaining: 0,
    mimicDecoyX: null,
  };
}

function createInitialSkills(): Record<TackleSkillId, SkillSlotState> {
  return {
    anchor: { cooldownRemaining: 0, activeRemaining: 0 },
    sonar: { cooldownRemaining: 0, activeRemaining: 0 },
    harpoon: { cooldownRemaining: 0, activeRemaining: 0 },
  };
}

function cloneState(state: V2ReelState): V2ReelState {
  return {
    ...state,
    snagBands: state.snagBands.map((b) => ({ ...b })),
    lunge: { ...state.lunge },
    move: { ...state.move },
    ...(state.hunter && { hunter: { ...state.hunter } }),
    skills: {
      anchor: { ...state.skills.anchor },
      sonar: { ...state.skills.sonar },
      harpoon: { ...state.skills.harpoon },
    },
  };
}

const rollHunterTimer = (rng: () => number) => 3.5 + rng() * 4;

/** Runs after the pump, so it sees whether the player splashed while it was watching. */
function stepReelHunter(next: V2ReelState, step: number, pumped: boolean, rng: () => number): void {
  const h = next.hunter;
  if (!h) return;
  h.timer -= step;
  if (h.phase === 'idle') {
    // Never on top of another warning the player has to answer.
    const busy = next.lunge.phase !== 'idle' || next.move.phase !== 'idle' ||
      next.move.shockStunRemaining > 0 || next.riptideTelegraphRemaining > 0;
    if (h.timer > 0 || busy) return;
    h.phase = 'warning';
    h.timer = HUNTER_WARNING_TIME;
    h.side = next.fishX < 0.5 ? 1 : -1;
    h.baited = false;
  } else if (h.phase === 'warning') {
    if (pumped && h.timer < HUNTER_WARNING_TIME - HUNTER_GRACE_TIME) h.baited = true;
    if (h.timer > 0) return;
    h.phase = 'dash';
    h.timer = HUNTER_DASH_TIME;
    if (h.baited) {
      h.hitSeq += 1;
      // A bite sets the fight back but never ends it alone.
      next.progress = Math.min(next.progress, Math.max(HUNTER_BITE_FLOOR, next.progress - HUNTER_BITE));
    } else {
      h.dodgeSeq += 1;
      next.fatigue = clamp(next.fatigue + 0.08, 0, 1);
    }
  } else if (h.timer <= 0) {
    h.phase = 'idle';
    h.timer = rollHunterTimer(rng);
  }
}

export function isCounterPulling(state: V2ReelState, playerPull: -1 | 0 | 1): boolean {
  return (
    state.snagLockRemaining <= 0 &&
    state.move.shockStunRemaining <= 0 &&
    playerPull !== 0 &&
    playerPull === -state.fishDir
  );
}

/** 0..1 alignment score between player's vertical line position and the fish depth. */
export function computeDepthAlignment(state: V2ReelState, config: V2ReelConfig): number {
  if (!config.unlocks.depthAndSnags) return 1;
  const dist = Math.abs(state.lineY - state.fishY);
  return clamp(1 - dist / 0.48, 0, 1);
}

/** True while lineHeat sits inside the Tide 3+ Hot Drag bonus band (0.60..0.90). */
export function isInHotDragZone(state: V2ReelState, config: V2ReelConfig): boolean {
  return (
    config.unlocks.heatAndSlack &&
    state.overheatRemaining <= 0 &&
    state.lineHeat >= HOT_DRAG_MIN &&
    state.lineHeat <= HOT_DRAG_MAX
  );
}

/**
 * Tide 9+ Steam Parry is live only when the line is hot (>= 0.65) AND there is
 * something to vent into: a predator lunge windup or an overheat surge.
 * Plain Hot Drag alone never opens a parry window.
 */
export function isSteamParryReady(state: V2ReelState, config: V2ReelConfig): boolean {
  return (
    config.unlocks.riptideAndOverdrive &&
    state.lineHeat >= STEAM_PARRY_MIN_HEAT &&
    (state.lunge.phase === 'windup' || state.overheatRemaining > 0)
  );
}

/** True while an in-progress Mimic feint telegraph is exposed by an active Sonar pulse. */
export function isFeintExposed(state: V2ReelState): boolean {
  return (
    state.telegraphRemaining > 0 &&
    state.telegraphKind === 'feint' &&
    state.skills.sonar.activeRemaining > 0
  );
}

/** Current 0..1 Ink Cloud wipe boost built by rapid A/D direction flips. */
export function getInkWipeBoost(state: V2ReelState): number {
  return clamp((state as InternalReelState).inkWipeBoost ?? 0, 0, 1);
}

function computeBehaviorSpeedMultiplier(
  state: V2ReelState,
  behavior: V2ReelBehavior,
  config: V2ReelConfig,
): number {
  switch (behavior) {
    case 'burst': {
      const wave = Math.sin(state.elapsed * 2.6);
      return wave > 0.4 ? 2.35 : 0.85;
    }
    case 'pendulum': {
      const centerDist = Math.abs(state.fishX - 0.5);
      return clamp(1.38 - centerDist * 1.45, 0.55, 1.38);
    }
    case 'phase_shift': {
      const pulse = 0.8 + 0.55 * Math.abs(Math.sin(state.elapsed * 3.1));
      return pulse * (1 + config.physicsMod.ghostFlickerAmp * 0.25);
    }
    case 'surging': {
      const legProgress = clamp(1 - state.switchTimer / 1.4, 0, 1);
      return (0.78 + legProgress * 0.82) * Math.max(0.5, config.physicsMod.surgeSpikeMult);
    }
    case 'sinking':
      return 0.92;
    default:
      return 1;
  }
}

function isPointInSnagBand(x: number, y: number, band: SnagBand): boolean {
  if (band.phase !== 'active') return false;
  const nx = (x - band.x) / Math.max(0.02, band.rx);
  const ny = (y - band.y) / Math.max(0.02, band.ry);
  return nx * nx + ny * ny <= 1;
}

function getDrainPerSecond(
  state: V2ReelState,
  playerPull: -1 | 0 | 1,
  brakeHeld: boolean,
  config: V2ReelConfig,
): number {
  if (state.drainFreezeRemaining > 0 || state.pinRemaining > 0 || state.lunge.phase === 'stunned') {
    return 0;
  }

  const level = Math.max(0, config.difficulty - 1);
  const bossUndertow = config.bossRuleId === 'undertow' ? UNDERTOW_DRAIN : 0;
  const undertow = bossUndertow + config.physicsMod.undertowDrainAdd;

  let drain: number;
  if (isCounterPulling(state, playerPull)) {
    drain = (COUNTER_DRAIN_BASE + level * COUNTER_DRAIN_PER_LEVEL) * (1 - state.fatigue * 0.35);
  } else {
    const inGrace = state.reversalGraceRemaining > 0 && playerPull === state.fishDir;
    const pullingWithFish =
      state.snagLockRemaining <= 0 &&
      state.move.shockStunRemaining <= 0 &&
      !inGrace &&
      playerPull === state.fishDir;
    const base = pullingWithFish ? 16 + level * 1.2 : 11 + level;
    drain = base * (1 - state.fatigue * 0.2);
  }

  if (config.unlocks.depthAndSnags) {
    const align = computeDepthAlignment(state, config);
    drain *= 1 + (1 - align) * 0.25;
  }
  if (state.inSnagZone) {
    drain += 4.5;
  }
  if (config.unlocks.heatAndSlack) {
    if (state.overheatRemaining > 0) {
      drain *= 1.35;
    } else if (brakeHeld) {
      drain *= BRAKE_DRAIN_MULT;
    }
  }
  if ((config.unlocks.currentsAndAnchor || hasBossCurrent(config)) && state.skills.anchor.activeRemaining <= 0) {
    // Headwind current opposing counter-pull adds slight tension pressure.
    if (state.currentVx !== 0 && Math.sign(state.currentVx) === state.fishDir) {
      drain += Math.abs(state.currentVx) * 6.5;
    }
  }

  drain = drain * Math.max(0.1, config.physicsMod.drainMult) + undertow;
  if (state.skills.anchor.activeRemaining > 0) {
    drain *= 0.25;
  }
  return Math.max(0, drain);
}

function applyProgressGainOrStageAdvance(
  next: V2ReelState,
  delta: number,
  config: V2ReelConfig,
): void {
  const newProgress = next.progress + delta;
  if (newProgress >= 100) {
    if (config.isChampion && next.stageIndex + 1 < next.totalStages) {
      next.stageIndex += 1;
      next.stageBreakSeq += 1;
      next.progress = 38;
      next.fatigue = clamp(next.fatigue * 0.5, 0, 1);
      next.lineHeat = Math.max(0, next.lineHeat - 0.3);
      next.overheatRemaining = 0;
      next.drainFreezeRemaining = Math.max(next.drainFreezeRemaining, 0.8);
      next.anchorFloorProgress = Math.min(next.anchorFloorProgress, next.progress);
      next.outcome = 'active';
      return;
    }
    next.progress = 100;
    next.outcome = 'caught';
    return;
  }
  next.progress = clamp(newProgress, 0, 100);
}

/** Creates an initial deterministic V2 reel physics state. */
export function createV2ReelState(
  config: V2ReelConfig,
  rng: () => number = Math.random,
): V2ReelState {
  const initialBehavior =
    config.isChampion && config.championStages && config.championStages.length > 0
      ? config.championStages[0]
      : config.behavior;
  const totalStages = config.isChampion
    ? Math.max(2, config.championStages?.length ?? 2)
    : 1;
  const initialFatigue = clamp(config.initialFatigueBonus, 0, 0.5);
  const startProgress = clamp(START_PROGRESS + config.physicsMod.startProgressAdd, 5, 90);
  const startY = clamp(V2_BEHAVIORS[initialBehavior].depthBias, MIN_Y, MAX_Y);

  return {
    fishDir: rng() < 0.5 ? -1 : 1,
    fishX: 0.5,
    progress: startProgress,
    fatigue: initialFatigue,
    switchTimer: rollV2SwitchTimer(initialBehavior, config, initialFatigue, rng),
    telegraphRemaining: 0,
    telegraphKind: 'real',
    snagTimer: rollSnagTimer(config, rng),
    snagLockRemaining: 0,
    elapsed: 0,
    totalTime: 0,
    counterPullTime: 0,
    validPumps: 0,
    wrongPumps: 0,
    pumpSeq: 0,
    lastPumpElapsed: -1,
    outcome: 'active',

    fishY: startY,
    fishTargetY: rollFishTargetY(initialBehavior, rng),
    lineY: startY,
    snagBands: [],
    inSnagZone: false,
    lineHeat: 0,
    overheatRemaining: 0,
    drainFreezeRemaining: HOOK_SET_TIME,
    reversalGraceRemaining: 0,
    bufferedPumpRemaining: 0,
    currentVx:
      config.bossRuleId === 'undertow'
        ? UNDERTOW_WAKE_AMP
        : config.bossRuleId === 'abyssal_angler'
          ? Math.abs(config.current.vx) >= ABYSSAL_DEEP_VX
            ? config.current.vx
            : config.current.vx < 0
              ? -ABYSSAL_DEEP_VX
              : ABYSSAL_DEEP_VX
          : config.unlocks.currentsAndAnchor
            ? config.current.vx
            : 0,
    currentVy:
      config.bossRuleId === 'abyssal_angler'
        ? Math.max(config.current.vy, ABYSSAL_DEEP_VY)
        : config.unlocks.currentsAndAnchor
          ? config.current.vy
          : 0,
    riptideTimer:
      config.unlocks.riptideAndOverdrive && config.current.riptideCycleSec
        ? config.current.riptideCycleSec
        : 0,
    riptideTelegraphRemaining: 0,
    lunge: createInitialLungeState(rng),
    move: createInitialMoveState(rng),
    skills: createInitialSkills(),
    pinRemaining: 0,
    anchorFloorProgress: 0,
    railContactSec: 0,
    parryCount: 0,
    feintReadCount: 0,
    snaggedPumps: 0,

    stageIndex: 0,
    totalStages,
    parrySeq: 0,
    inkSeq: 0,
    shockSeq: 0,
    stageBreakSeq: 0,
    ...(config.hunters && {
      hunter: { phase: 'idle', timer: rollHunterTimer(rng), side: 1, baited: false, hitSeq: 0, dodgeSeq: 0 },
    }),
  };
}

/** Activates one of the Tide 4/5/7 Tackle Skills (`anchor`, `sonar`, `harpoon`). */
export function triggerTackleSkill(
  state: V2ReelState,
  skillId: TackleSkillId,
  config: V2ReelConfig,
): { nextState: V2ReelState; activated: boolean; reason: 'ok' | 'locked' | 'cooldown' | 'inactive' } {
  if (state.outcome !== 'active') {
    return { nextState: state, activated: false, reason: 'inactive' };
  }
  if (!isSkillUnlocked(skillId, config)) {
    return { nextState: state, activated: false, reason: 'locked' };
  }
  const slot = state.skills[skillId];
  if (slot.cooldownRemaining > 0) {
    return { nextState: state, activated: false, reason: 'cooldown' };
  }

  const next = cloneState(state);
  next.skills[skillId] = {
    activeRemaining: SKILL_DURATIONS[skillId],
    cooldownRemaining: SKILL_COOLDOWNS[skillId],
  };

  if (skillId === 'anchor') {
    next.anchorFloorProgress = next.progress;
    next.currentVx = 0;
    next.currentVy = 0;
  } else if (skillId === 'sonar') {
    next.move.inkRemaining = 0;
    next.move.mimicDecoyX = null;
    (next as InternalReelState).inkWipeBoost = 0;
    // A feint stays a feint: Sonar exposes it (see isFeintExposed) and never
    // turns it into a real reversal that would punish a held counter-pull.
  } else if (skillId === 'harpoon') {
    next.pinRemaining = SKILL_DURATIONS.harpoon;
    next.drainFreezeRemaining = Math.max(next.drainFreezeRemaining, SKILL_DURATIONS.harpoon);
    next.fatigue = clamp(next.fatigue + 0.12, 0, 1);
    applyProgressGainOrStageAdvance(next, 12, config);
  }

  return { nextState: next, activated: true, reason: 'ok' };
}

/** Executes one Space pump attempt. Never mutates `state`. */
export function applyV2Pump(
  state: V2ReelState,
  playerPull: -1 | 0 | 1,
  config: V2ReelConfig,
  options: { holdToPump?: boolean; brakeHeld?: boolean } = {},
): { nextState: V2ReelState; pumped: boolean; reason: PumpRejectReason } {
  if (state.outcome !== 'active') {
    return { nextState: state, pumped: false, reason: 'cooldown' };
  }
  const cooldown = options.holdToPump ? HOLD_PUMP_COOLDOWN : PUMP_COOLDOWN;
  // Fixed steps can land a fraction of a nanosecond below the cooldown.
  if (state.elapsed - state.lastPumpElapsed + 1e-9 < cooldown) {
    return { nextState: state, pumped: false, reason: 'cooldown' };
  }
  if (state.snagLockRemaining > 0) {
    return { nextState: state, pumped: false, reason: 'snagged' };
  }
  if (config.unlocks.heatAndSlack && state.overheatRemaining > 0) {
    return { nextState: state, pumped: false, reason: 'overheated' };
  }
  if (state.move.shockStunRemaining > 0) {
    return { nextState: state, pumped: false, reason: 'shocked' };
  }

  if (!isCounterPulling(state, playerPull)) {
    // Reversal grace protects recent direction flips from accidental wrong-pump slip.
    if (state.reversalGraceRemaining > 0 && playerPull === state.fishDir) {
      return { nextState: state, pumped: false, reason: 'grace' };
    }
    // Hold-to-Pump auto-fires on a timer, so a held Space during a wrong or
    // neutral pull is simply skipped instead of slipping progress or heating.
    if (options.holdToPump) {
      return { nextState: state, pumped: false, reason: 'wrong_dir' };
    }
    const next = cloneState(state);
    const slip =
      playerPull === state.fishDir
        ? WRONG_PUMP_SLIP * Math.max(0.25, config.physicsMod.wrongPumpSlipMult)
        : 0;
    const minFloor = next.skills.anchor.activeRemaining > 0 ? next.anchorFloorProgress : 0;
    next.progress = Math.max(minFloor, next.progress - slip);
    next.wrongPumps += 1;
    next.lastPumpElapsed = state.elapsed;
    if (config.unlocks.heatAndSlack) {
      next.lineHeat = clamp(next.lineHeat + WRONG_PUMP_HEAT, 0, 1);
      if (next.lineHeat >= 1) {
        next.overheatRemaining = OVERHEAT_DURATION;
      }
    }
    if (next.progress <= 0) {
      next.progress = 0;
      next.outcome = 'snapped';
    }
    return { nextState: next, pumped: false, reason: 'wrong_dir' };
  }

  const next = cloneState(state);
  const sweetBonus = Math.max(0, config.sweetZoneBonus + config.physicsMod.sweetZoneAdd);
  let gain =
    (PUMP_GAIN_BASE + sweetBonus * SWEET_PUMP_GAIN + (config.turboActive ? TURBO_PUMP_GAIN : 0)) *
    (1 - (Math.max(1, config.difficulty) - 1) * 0.04) *
    (1 + next.fatigue * 0.22) *
    Math.max(0.25, config.physicsMod.pumpGainMult);

  if (config.unlocks.depthAndSnags) {
    const alignment = computeDepthAlignment(next, config);
    gain *= 0.7 + 0.3 * alignment;
  }

  if (next.inSnagZone) {
    gain *= 0.55;
    next.snaggedPumps += 1;
  }

  if (isInHotDragZone(next, config)) {
    gain *= HOT_DRAG_PUMP_MULT;
  }

  if (next.lunge.phase === 'stunned' || next.pinRemaining > 0) {
    gain *= 1.35;
  }

  if (next.move.inkRemaining > 0) {
    gain *= 0.9;
  }

  next.fishX = clamp(next.fishX + (0.5 - next.fishX) * 0.14, MIN_X, MAX_X);
  const fatigueBoost =
    PUMP_FATIGUE *
    Math.max(0.25, config.physicsMod.fatigueGainMult) *
    (isInHotDragZone(next, config) ? HOT_DRAG_FATIGUE_MULT : 1);
  next.fatigue = clamp(next.fatigue + fatigueBoost, 0, 1);
  next.validPumps += 1;
  next.pumpSeq += 1;
  next.lastPumpElapsed = state.elapsed;
  next.bufferedPumpRemaining = 0;

  if (config.unlocks.heatAndSlack) {
    // Brake never adds pump heat; it is the cooling tool.
    let heatDelta = PUMP_HEAT + (next.inSnagZone ? SNAG_PUMP_HEAT : 0);
    if (
      config.bossRuleId === 'rust_hook' &&
      next.lineHeat > RUST_OVERLOAD_HEAT_THRESHOLD &&
      !options.brakeHeld
    ) {
      heatDelta *= RUST_OVERLOAD_HEAT_MULT;
    }
    next.lineHeat = clamp(next.lineHeat + heatDelta, 0, 1);
    if (next.lineHeat >= 1) {
      next.overheatRemaining = OVERHEAT_DURATION;
    }
  }

  applyProgressGainOrStageAdvance(next, gain, config);
  return { nextState: next, pumped: true, reason: 'ok' };
}

/** Ends the reel attempt cleanly via bailout. */
export function bailV2Reel(state: V2ReelState): V2ReelState {
  if (state.outcome !== 'active') return state;
  const next = cloneState(state);
  next.outcome = 'bailed';
  return next;
}

function stepSnagBands(
  next: V2ReelState,
  step: number,
  config: V2ReelConfig,
  rng: () => number,
): void {
  if (!config.unlocks.depthAndSnags || config.physicsMod.snagImmune) {
    next.snagBands = [];
    next.inSnagZone = false;
    return;
  }

  const updated: SnagBand[] = [];
  for (const band of next.snagBands) {
    const b = { ...band };
    b.timer -= step;
    if (b.phase === 'telegraph') {
      if (b.timer <= 0) {
        b.phase = 'active';
        b.timer = 2.1;
      }
      updated.push(b);
    } else if (b.timer > 0) {
      b.x = clamp(b.x + b.vx * step, MIN_X, MAX_X);
      b.y = clamp(b.y + b.vy * step, MIN_Y, MAX_Y);
      updated.push(b);
    }
  }

  next.snagTimer -= step;
  if (next.snagTimer <= 0 && updated.length < 2) {
    const nextId = updated.reduce((maxId, b) => Math.max(maxId, b.id), 0) + 1;
    updated.push({
      id: nextId,
      x: clamp(MIN_X + 0.1 + rng() * (MAX_X - MIN_X - 0.2), MIN_X, MAX_X),
      y: clamp(MIN_Y + 0.08 + rng() * (MAX_Y - MIN_Y - 0.16), MIN_Y, MAX_Y),
      rx: 0.16,
      ry: 0.11,
      vx: (rng() - 0.5) * 0.05,
      vy: (rng() - 0.5) * 0.04,
      phase: 'telegraph',
      timer: 0.85,
    });
    next.snagTimer = rollSnagBandTimer(config, rng);
  }

  next.snagBands = updated;
  next.inSnagZone = updated.some((b) => isPointInSnagBand(next.fishX, next.lineY, b));
}

function stepHeat(
  next: V2ReelState,
  step: number,
  playerPull: -1 | 0 | 1,
  brakeHeld: boolean,
  config: V2ReelConfig,
): void {
  if (!config.unlocks.heatAndSlack) {
    next.lineHeat = 0;
    next.overheatRemaining = 0;
    return;
  }

  if (next.overheatRemaining > 0) {
    next.overheatRemaining = Math.max(0, next.overheatRemaining - step);
    next.lineHeat = clamp(next.lineHeat - 0.32 * step, 0.55, 1);
    if (next.overheatRemaining === 0) {
      next.lineHeat = Math.min(next.lineHeat, 0.55);
    }
    return;
  }

  let heatRate = 0;
  if (brakeHeld) {
    // Brake bleeds heat off the line so Hot Drag can be held on purpose.
    heatRate -= BRAKE_COOL_RATE;
  } else if (playerPull === 0) {
    heatRate -= 0.38;
  } else if (isCounterPulling(next, playerPull)) {
    heatRate += 0.14;
  } else {
    heatRate -= 0.18;
  }

  if (next.inSnagZone) heatRate += 0.08;
  next.lineHeat = clamp(next.lineHeat + heatRate * step, 0, 1);
  if (next.lineHeat >= 1) {
    next.overheatRemaining = OVERHEAT_DURATION;
  }
}

function stepLungeAndParry(
  next: V2ReelState,
  step: number,
  parryPressed: boolean,
  config: V2ReelConfig,
  rng: () => number,
): void {
  if (next.lunge.parryWhiffRemaining > 0) {
    next.lunge.parryWhiffRemaining = Math.max(0, next.lunge.parryWhiffRemaining - step);
  }

  if (parryPressed && next.lunge.parryWhiffRemaining <= 0) {
    const canSteamParry = isSteamParryReady(next, config);
    const canLungeParry = config.unlocks.lungeParryAndSonar && next.lunge.phase === 'windup';
    const canShockParry =
      canShock(config) &&
      next.move.activeKind === 'shock' &&
      next.move.phase === 'telegraph';

    if (canLungeParry) {
      next.lunge.phase = 'stunned';
      next.lunge.windupRemaining = 0;
      next.lunge.stunRemaining = 1.6;
      next.lunge.cooldownTimer = 5.0 + rng() * 2.0;
      next.parryCount += 1;
      next.parrySeq += 1;
      delete (next as InternalReelState).rollerSurgeRemaining;
      next.fatigue = clamp(next.fatigue + 0.14, 0, 1);
      next.drainFreezeRemaining = Math.max(next.drainFreezeRemaining, 1.2);
      const bonusProgress = canSteamParry ? 16 : 10;
      if (canSteamParry) {
        next.lineHeat = Math.max(0, next.lineHeat - 0.45);
        next.overheatRemaining = 0;
      }
      applyProgressGainOrStageAdvance(next, bonusProgress, config);
      return;
    }

    if (canSteamParry) {
      next.lineHeat = Math.max(0, next.lineHeat - 0.45);
      next.overheatRemaining = 0;
      next.parryCount += 1;
      next.parrySeq += 1;
      delete (next as InternalReelState).rollerSurgeRemaining;
      next.fatigue = clamp(next.fatigue + 0.1, 0, 1);
      next.drainFreezeRemaining = Math.max(next.drainFreezeRemaining, 1.0);
      applyProgressGainOrStageAdvance(next, 6, config);
      return;
    }

    if (canShockParry) {
      next.move.phase = 'idle';
      next.move.activeKind = null;
      next.move.phaseRemaining = 0;
      next.move.cooldownTimer = 5.8 + rng() * 2.0;
      next.parryCount += 1;
      next.parrySeq += 1;
      delete (next as InternalReelState).rollerSurgeRemaining;
      next.drainFreezeRemaining = Math.max(next.drainFreezeRemaining, 0.8);
      applyProgressGainOrStageAdvance(next, 6, config);
      return;
    }

    if (config.unlocks.lungeParryAndSonar || config.unlocks.riptideAndOverdrive) {
      next.lunge.parryWhiffRemaining = PARRY_WHIFF_LOCKOUT;
    }
  }

  if (!config.unlocks.lungeParryAndSonar) {
    next.lunge.phase = 'idle';
    return;
  }

  if (next.lunge.phase === 'stunned') {
    next.lunge.stunRemaining = Math.max(0, next.lunge.stunRemaining - step);
    if (next.lunge.stunRemaining === 0) {
      next.lunge.phase = 'idle';
    }
    return;
  }

  if (next.lunge.phase === 'windup') {
    next.lunge.windupRemaining = Math.max(0, next.lunge.windupRemaining - step);
    if (next.lunge.windupRemaining === 0) {
      // Unparried predator lunge strikes progress and surges away.
      const minFloor = next.skills.anchor.activeRemaining > 0 ? next.anchorFloorProgress : 0;
      next.progress = Math.max(minFloor, next.progress - 9);
      next.fishX = clamp(next.fishX + next.lunge.lungeDir * 0.12, MIN_X, MAX_X);
      next.lunge.phase = 'idle';
      next.lunge.cooldownTimer = 4.5 + rng() * 2.0;
      if (next.progress <= 0) {
        next.progress = 0;
        next.outcome = 'snapped';
      }
    }
    return;
  }

  if (next.pinRemaining <= 0) {
    next.lunge.cooldownTimer = Math.max(0, next.lunge.cooldownTimer - step);
    if (next.lunge.cooldownTimer === 0) {
      next.lunge.phase = 'windup';
      next.lunge.windupRemaining =
        next.skills.sonar.activeRemaining > 0 ? LUNGE_WINDUP_TIME_SONAR : LUNGE_WINDUP_TIME;
      next.lunge.lungeDir = next.fishDir;
    }
  }
}

/**
 * Ink Cloud ticks down over time; rapid A/D direction flips build `inkWipeBoost`,
 * which shaves a chunk per flip and speeds up the decay so wiggling visibly wipes it.
 */
function stepInkWipe(next: V2ReelState, step: number, playerPull: -1 | 0 | 1): void {
  const internal = next as InternalReelState;
  const lastDir = internal.lastPullDir ?? 0;
  const flipped = playerPull !== 0 && lastDir !== 0 && playerPull !== lastDir;
  let boost = Math.max(0, (internal.inkWipeBoost ?? 0) - INK_WIPE_DECAY * step);

  if (next.move.inkRemaining > 0) {
    if (flipped) {
      boost = Math.min(1, boost + INK_WIPE_FLIP_GAIN);
      next.move.inkRemaining = Math.max(0, next.move.inkRemaining - INK_WIPE_FLIP_SHAVE);
    }
    const rate = 1 + boost * INK_WIPE_RATE_MULT;
    next.move.inkRemaining = Math.max(0, next.move.inkRemaining - rate * step);
    if (next.move.inkRemaining === 0) boost = 0;
  } else {
    boost = 0;
  }

  internal.inkWipeBoost = boost;
  if (playerPull !== 0) internal.lastPullDir = playerPull;
}

function stepCreatureMoves(
  next: V2ReelState,
  step: number,
  playerPull: -1 | 0 | 1,
  config: V2ReelConfig,
  rng: () => number,
): void {
  if (next.move.shockStunRemaining > 0) {
    next.move.shockStunRemaining = Math.max(0, next.move.shockStunRemaining - step);
  }
  stepInkWipe(next, step, playerPull);
  if (next.skills.sonar.activeRemaining > 0) {
    next.move.inkRemaining = 0;
    next.move.mimicDecoyX = null;
  }

  const available = getAvailableMoves(config);
  if (available.length === 0) {
    next.move.phase = 'idle';
    next.move.activeKind = null;
    return;
  }

  if (next.move.phase === 'idle') {
    if (next.pinRemaining <= 0 && next.lunge.phase !== 'stunned') {
      next.move.cooldownTimer = Math.max(0, next.move.cooldownTimer - step);
      if (next.move.cooldownTimer === 0) {
        const idx = Math.min(available.length - 1, Math.floor(rng() * available.length));
        next.move.activeKind = available[idx];
        next.move.phase = 'telegraph';
        next.move.phaseRemaining = MOVE_WARNING_TIME;
      }
    }
    return;
  }

  if (next.move.phase === 'telegraph') {
    next.move.phaseRemaining = Math.max(0, next.move.phaseRemaining - step);
    if (next.move.phaseRemaining === 0) {
      if (next.move.activeKind === 'ink') {
        const inkDur = config.unlocks.inkAndHarpoon ? 3.0 : 2.2;
        next.move.inkRemaining = next.skills.sonar.activeRemaining > 0 ? 0 : inkDur;
        next.inkSeq += 1;
        next.move.phase = 'idle';
        next.move.activeKind = null;
        next.move.cooldownTimer = 6.0 + rng() * 2.0;
      } else if (next.move.activeKind === 'mimic') {
        next.move.phase = 'active';
        next.move.phaseRemaining = 2.4;
        next.move.mimicDecoyX =
          next.skills.sonar.activeRemaining > 0 ? null : clamp(1 - next.fishX, MIN_X, MAX_X);
      } else {
        // shock
        next.move.phase = 'active';
        next.move.phaseRemaining = 0.5;
      }
    }
    return;
  }

  // active phase
  next.move.phaseRemaining = Math.max(0, next.move.phaseRemaining - step);
  if (next.move.activeKind === 'shock' && playerPull !== 0 && next.skills.anchor.activeRemaining <= 0) {
    next.move.shockStunRemaining = 0.85;
    next.shockSeq += 1;
    next.progress = Math.max(0, next.progress - 4);
    next.move.phase = 'idle';
    next.move.activeKind = null;
    next.move.phaseRemaining = 0;
    next.move.cooldownTimer = 5.5 + rng() * 2.0;
    if (next.progress <= 0) {
      next.progress = 0;
      next.outcome = 'snapped';
    }
    return;
  }

  if (next.move.activeKind === 'mimic' && next.skills.sonar.activeRemaining <= 0) {
    next.move.mimicDecoyX = clamp(1 - next.fishX, MIN_X, MAX_X);
  }

  if (next.move.phaseRemaining === 0) {
    next.move.phase = 'idle';
    next.move.activeKind = null;
    next.move.mimicDecoyX = null;
    next.move.cooldownTimer = 5.5 + rng() * 2.0;
  }
}

function stepCurrentsAndRiptide(
  next: V2ReelState,
  step: number,
  config: V2ReelConfig,
): void {
  if (!config.unlocks.currentsAndAnchor && !hasBossCurrent(config)) {
    next.currentVx = 0;
    next.currentVy = 0;
    next.riptideTelegraphRemaining = 0;
    return;
  }

  if (next.skills.anchor.activeRemaining > 0) {
    next.currentVx = 0;
    next.currentVy = 0;
    return;
  }

  if (config.bossRuleId === 'undertow') {
    next.currentVx = Math.cos((next.elapsed / UNDERTOW_WAKE_PERIOD_SEC) * Math.PI) * UNDERTOW_WAKE_AMP;
    next.currentVy = config.unlocks.currentsAndAnchor ? config.current.vy : 0;
    next.riptideTelegraphRemaining = 0;
    return;
  }

  // Ensure currents reflect config if Anchor just wore off.
  if (next.currentVx === 0 && next.currentVy === 0) {
    next.currentVx = config.current.vx;
    next.currentVy = config.current.vy;
  }

  if (config.bossRuleId === 'abyssal_angler') {
    if (Math.abs(next.currentVx) < ABYSSAL_DEEP_VX) {
      next.currentVx = (next.currentVx < 0 ? -1 : 1) * ABYSSAL_DEEP_VX;
    }
    next.currentVy = Math.max(next.currentVy, ABYSSAL_DEEP_VY);
  }

  if (config.unlocks.riptideAndOverdrive && config.current.riptideCycleSec && config.current.riptideCycleSec > 0) {
    if (next.riptideTelegraphRemaining > 0) {
      next.riptideTelegraphRemaining = Math.max(0, next.riptideTelegraphRemaining - step);
      if (next.riptideTelegraphRemaining === 0) {
        // Flip / surge current on riptide shift.
        const baseVx = Math.abs(next.currentVx) > 0.01 ? next.currentVx : 0.09;
        next.currentVx = -baseVx;
        next.currentVy = -next.currentVy;
        next.riptideTimer = config.current.riptideCycleSec;
      }
    } else {
      next.riptideTimer = Math.max(0, next.riptideTimer - step);
      if (next.riptideTimer === 0) {
        next.riptideTelegraphRemaining = RIPTIDE_WARNING_TIME;
      }
    }
  }
}

/** Advances the V2 reel simulation by `dt` seconds (capped at 0.1s). Never mutates `state`. */
export function stepV2Reel(
  state: V2ReelState,
  dt: number,
  input: V2ReelInput,
  config: V2ReelConfig,
  rng: () => number = Math.random,
): V2ReelState {
  if (state.outcome !== 'active' || !(dt > 0) || !Number.isFinite(dt)) return state;

  const step = Math.min(dt, MAX_STEP);
  let next: InternalReelState = cloneState(state);
  next.elapsed += step;
  next.totalTime += step;

  const activeBehavior = getActiveBehavior(next, config);
  const playerPull: -1 | 0 | 1 = next.move.shockStunRemaining > 0 ? 0 : input.pull;
  const brakeHeld = Boolean(input.brakeHeld);

  // Tick down skill timers and freezes.
  for (const key of ['anchor', 'sonar', 'harpoon'] as const) {
    next.skills[key].cooldownRemaining = Math.max(0, next.skills[key].cooldownRemaining - step);
    next.skills[key].activeRemaining = Math.max(0, next.skills[key].activeRemaining - step);
  }
  next.pinRemaining = Math.max(0, next.pinRemaining - step);
  next.drainFreezeRemaining = Math.max(0, next.drainFreezeRemaining - step);
  next.reversalGraceRemaining = Math.max(0, next.reversalGraceRemaining - step);
  if ((next.rollerSurgeRemaining ?? 0) > 0) {
    next.rollerSurgeRemaining = Math.max(0, next.rollerSurgeRemaining! - step);
    if (next.rollerSurgeRemaining === 0) delete next.rollerSurgeRemaining;
  }
  if (playerPull === -next.fishDir && next.snagLockRemaining <= 0) {
    next.reversalGraceRemaining = 0;
  }

  // Trigger requested skill before movement/drain.
  if (input.skillPressed) {
    const skillResult = triggerTackleSkill(next, input.skillPressed, config);
    if (skillResult.activated) {
      next = skillResult.nextState;
      if (next.outcome !== 'active') return next;
    }
  }

  // Boss snag lock (unless snagImmune).
  if (config.bossRuleId === 'snag' && !config.physicsMod.snagImmune) {
    if (next.snagLockRemaining > 0) {
      next.snagLockRemaining = Math.max(0, next.snagLockRemaining - step);
    } else if (!config.unlocks.depthAndSnags) {
      // Tide 1 fallback snag lock; Tide 2+ also runs 2D SnagBands.
      next.snagTimer -= step;
      if (next.snagTimer <= 0) {
        next.snagLockRemaining = SNAG_LOCK_TIME;
        next.snagTimer = rollSnagTimer(config, rng);
      }
    }
  }

  stepCurrentsAndRiptide(next, step, config);

  // 2D Depth steering & vertical fish motion.
  if (config.unlocks.depthAndSnags) {
    const depthIn = input.depthInput ?? 0;
    if (input.pointerDepthY !== undefined && input.pointerDepthY !== null) {
      const targetY = clamp(input.pointerDepthY, MIN_Y, MAX_Y);
      const diff = targetY - next.lineY;
      const maxMove = POINTER_SLEW_SPEED * step;
      next.lineY = Math.abs(diff) <= maxMove ? targetY : next.lineY + Math.sign(diff) * maxMove;
    } else if (depthIn !== 0) {
      next.lineY = clamp(next.lineY + depthIn * DEPTH_STEER_SPEED * step, MIN_Y, MAX_Y);
    }
    if ((config.unlocks.currentsAndAnchor || hasBossCurrent(config)) && next.skills.anchor.activeRemaining <= 0) {
      next.lineY = clamp(next.lineY + next.currentVy * step, MIN_Y, MAX_Y);
    }

    if (next.pinRemaining <= 0 && next.lunge.phase !== 'stunned') {
      const yDiff = next.fishTargetY - next.fishY;
      const vSpeed = 0.22 * V2_BEHAVIORS[activeBehavior].verticalFreq * (1 - next.fatigue * 0.4);
      if (Math.abs(yDiff) < 0.02) {
        next.fishTargetY = rollFishTargetY(activeBehavior, rng);
      } else {
        next.fishY = clamp(next.fishY + Math.sign(yDiff) * Math.min(Math.abs(yDiff), vSpeed * step), MIN_Y, MAX_Y);
      }
    }
  } else {
    next.fishY = next.lineY;
  }

  stepSnagBands(next, step, config, rng);

  // Resolve drain & fatigue against visible direction before any reversal.
  const drain = getDrainPerSecond(next, playerPull, brakeHeld, config);
  if (isCounterPulling(next, playerPull)) {
    next.counterPullTime += step;
    const baseGain =
      (0.15 + Math.max(0, config.sweetZoneBonus + config.physicsMod.sweetZoneAdd) * 0.25 + (config.turboActive ? 0.08 : 0)) /
      (0.85 + Math.max(1, config.difficulty) * 0.075);
    const gain =
      baseGain *
      Math.max(0.25, config.physicsMod.fatigueGainMult) *
      (next.skills.sonar.activeRemaining > 0 ? 1.25 : 1) *
      (isInHotDragZone(next, config) ? HOT_DRAG_FATIGUE_MULT : 1);
    next.fatigue = clamp(next.fatigue + gain * step, 0, 1);
  } else {
    next.fatigue = Math.max(0, next.fatigue - FATIGUE_DECAY * step);
  }

  stepHeat(next, step, playerPull, brakeHeld, config);

  // Lateral fish movement.
  if (next.pinRemaining <= 0 && next.lunge.phase !== 'stunned') {
    const curveMult = computeBehaviorSpeedMultiplier(next, activeBehavior, config);
    const rollerMult =
      config.bossRuleId === 'heavy_swell' && (next.rollerSurgeRemaining ?? 0) > 0
        ? ROGUE_ROLLER_SPEED_MULT
        : 1;
    const brakeMult = config.unlocks.heatAndSlack && brakeHeld && next.overheatRemaining <= 0 ? 0.68 : 1;
    const sonarMult = next.skills.sonar.activeRemaining > 0 ? 0.9 : 1;
    const speed =
      V2_BEHAVIORS[activeBehavior].speed *
      curveMult *
      rollerMult *
      brakeMult *
      sonarMult *
      Math.max(0.25, config.physicsMod.speedMult) *
      (1 + (Math.max(1, config.difficulty) - 1) * 0.04) *
      (1 - next.fatigue * 0.58);

    const drift =
      (config.unlocks.currentsAndAnchor || hasBossCurrent(config)) && next.skills.anchor.activeRemaining <= 0
        ? next.currentVx * 0.35
        : 0;

    next.fishX = clamp(next.fishX + (next.fishDir * speed + drift) * step, MIN_X, MAX_X);
  }

  if (next.fishX <= MIN_X + 0.0005 || next.fishX >= MAX_X - 0.0005) {
    next.railContactSec += step;
  }

  // Telegraph & reversal / Mimic feint.
  const telegraphDur = getEffectiveTelegraphTime(config);
  if (next.telegraphRemaining > 0) {
    next.telegraphRemaining = Math.max(0, next.telegraphRemaining - step);
    if (next.telegraphRemaining === 0) {
      if (next.telegraphKind === 'real') {
        next.fishDir = next.fishDir === 1 ? -1 : 1;
        next.reversalGraceRemaining = REVERSAL_GRACE_TIME;
        if (config.bossRuleId === 'heavy_swell') {
          next.rollerSurgeRemaining = ROGUE_ROLLER_DURATION;
        }
      } else if (playerPull === -next.fishDir) {
        next.feintReadCount += 1;
        next.fatigue = clamp(next.fatigue + 0.04, 0, 1);
      }
      next.telegraphKind = 'real';
      next.switchTimer = rollV2SwitchTimer(activeBehavior, config, next.fatigue, rng);
      if (config.unlocks.depthAndSnags && activeBehavior === 'phase_shift') {
        next.fishTargetY = rollFishTargetY(activeBehavior, rng);
      }
    }
  } else if (next.pinRemaining <= 0 && next.lunge.phase !== 'stunned') {
    const atWall = next.fishDir === 1 ? next.fishX >= MAX_X : next.fishX <= MIN_X;
    next.switchTimer = atWall ? 0 : Math.max(0, next.switchTimer - step);
    if (next.switchTimer === 0) {
      const canFeint =
        !atWall &&
        (config.unlocks.mimicMove || config.bossRuleId === 'abyssal_angler' || config.signatureMoves?.includes('mimic')) &&
        next.skills.sonar.activeRemaining <= 0;
      const feintProb =
        config.bossRuleId === 'abyssal_angler'
          ? 0.48
          : config.creatureMoves.includes('mimic')
            ? 0.35
            : 0.2;
      next.telegraphKind = canFeint && rng() < feintProb ? 'feint' : 'real';
      next.telegraphRemaining = telegraphDur;
    }
  }

  // Apply progress drain (respecting Anchor floor).
  const minFloor = next.skills.anchor.activeRemaining > 0 ? next.anchorFloorProgress : 0;
  next.progress = clamp(Math.max(minFloor, next.progress - drain * step), 0, 100);
  if (next.progress <= 0) {
    next.outcome = 'snapped';
    return next;
  }

  // Lunge & parry.
  stepLungeAndParry(next, step, Boolean(input.parryPressed), config, rng);
  if (next.outcome !== 'active') return next;

  // Creature moves (shock / ink / mimic).
  stepCreatureMoves(next, step, playerPull, config, rng);
  if (next.outcome !== 'active') return next;

  // Pump input buffer (0.10s) and pump execution.
  if (input.pumpPressed) {
    next.bufferedPumpRemaining = PUMP_BUFFER_TIME;
    next.bufferedHoldToPump = input.holdToPump;
  } else if (next.bufferedPumpRemaining > 0) {
    next.bufferedPumpRemaining = Math.max(0, next.bufferedPumpRemaining - step);
  }

  if (next.bufferedPumpRemaining > 0) {
    const pumpRes = applyV2Pump(next, playerPull, config, {
      holdToPump: next.bufferedHoldToPump ?? input.holdToPump,
      brakeHeld,
    });
    if (pumpRes.pumped) {
      next = pumpRes.nextState;
      next.bufferedPumpRemaining = 0;
    } else if (input.pumpPressed && pumpRes.reason === 'wrong_dir') {
      next = pumpRes.nextState;
      next.bufferedPumpRemaining = 0;
    }
  }

  if (next.bufferedPumpRemaining === 0) delete next.bufferedHoldToPump;
  const pumps = (s: V2ReelState) => s.validPumps + s.wrongPumps + s.snaggedPumps;
  if (next.outcome === 'active') stepReelHunter(next, step, pumps(next) > pumps(state), rng);
  return next;
}

/** Line durability lost from this reel encounter (non-negative integer). */
export function computeV2LineWear(state: V2ReelState, config: V2ReelConfig): number {
  const base =
    state.outcome === 'snapped'
      ? 12 + Math.floor(config.difficulty * 0.9)
      : state.outcome === 'bailed'
        ? 4 + Math.floor(config.difficulty * 0.35)
        : 1 +
          state.wrongPumps * 0.5 +
          state.snaggedPumps * 1.1 +
          state.railContactSec * 0.4 +
          (state.overheatRemaining > 0 ? 2 : 0) -
          Math.min(1.5, state.parryCount * 0.5);

  const heatScale = config.bossRuleId === 'rust_hook' ? 1.25 : 1;
  return Math.max(0, Math.round(base * heatScale));
}

/** Fight skill score on the 0..10 Sweet Streak scale used by V2 scoring. */
export function computeV2SweetStreak(state: V2ReelState): number {
  if (state.totalTime <= 0 && state.validPumps === 0) return 0;
  const pullRatio = state.counterPullTime / Math.max(0.1, state.totalTime);
  const pumpAccuracy = state.validPumps / Math.max(1, state.validPumps + state.wrongPumps);
  const skillBonus = Math.min(0.15, state.parryCount * 0.05 + state.feintReadCount * 0.04);
  const snagPenalty = state.snaggedPumps * 0.03;
  const normalized = clamp(pullRatio * 0.55 + pumpAccuracy * 0.45 + skillBonus - snagPenalty, 0, 1);
  return Math.round(normalized * MAX_SWEET_STREAK);
}

/** Projects internal physics state into the UI render contract `V2ReelLiveState`. */
export function toV2ReelLiveState(
  state: V2ReelState,
  playerPull: -1 | 0 | 1,
  config: V2ReelConfig,
  brakeHeld = false,
): V2ReelLiveState & V2ReelLiveExtras {
  const steamParryReady = isSteamParryReady(state, config);
  const feintExposed = isFeintExposed(state);
  const shockParryReady =
    canShock(config) &&
    state.move.activeKind === 'shock' &&
    state.move.phase === 'telegraph';

  return {
    fishDir: state.fishDir,
    playerPull,
    fishX: state.fishX,
    fishY: state.fishY,
    lineY: state.lineY,
    depthAlignment: computeDepthAlignment(state, config),
    progress: state.progress,
    fatigue: state.fatigue,
    lineHeat: state.lineHeat,
    overheated: state.overheatRemaining > 0,
    brakeActive: brakeHeld && config.unlocks.heatAndSlack && state.overheatRemaining <= 0,
    counterPulling: isCounterPulling(state, playerPull),
    pumpSeq: state.pumpSeq,
    parrySeq: state.parrySeq,
    inkSeq: state.inkSeq,
    shockSeq: state.shockSeq,
    snagged: state.snagLockRemaining > 0,
    inSnagZone: state.inSnagZone,
    snagBands: state.snagBands,
    telegraphing: state.telegraphRemaining > 0,
    // A Mimic feint reads like a real turn unless Sonar exposes it.
    telegraphKind: state.telegraphKind === 'feint' && !feintExposed ? 'real' : state.telegraphKind,
    feintExposed,
    steamParryReady,
    inkWipeBoost: getInkWipeBoost(state),
    currentVx: state.currentVx,
    currentVy: state.currentVy,
    riptideTelegraphing: state.riptideTelegraphRemaining > 0,
    warningProgress: Math.max(
      state.riptideTelegraphRemaining > 0 ? 1 - state.riptideTelegraphRemaining / RIPTIDE_WARNING_TIME : 0,
      shockParryReady ? 1 - state.move.phaseRemaining / MOVE_WARNING_TIME : 0,
    ),
    lunge: state.lunge,
    move: state.move,
    mimicDecoyX: state.move.mimicDecoyX,
    hunter: state.hunter,
    skills: state.skills,
    unlocks: config.unlocks,
    creatureMoves: config.creatureMoves,
    parryWindowOpen:
      (config.unlocks.lungeParryAndSonar && state.lunge.phase === 'windup') ||
      steamParryReady ||
      shockParryReady,
    stageIndex: state.stageIndex,
    totalStages: state.totalStages,
  };
}
