import type { BossRuleId, ReelBehavior } from '../types/game';
import type { ReelLiveState } from '../types/components';

export interface ReelPhysicsConfig {
  difficulty: number; // 1..10
  behavior: ReelBehavior;
  bossRuleId: BossRuleId | null;
  sweetZoneBonus: number; // from rod + relic rod + aquarium + heavy swell
  turboActive: boolean;
}

export interface ReelPhysicsState {
  fishDir: -1 | 1;
  fishX: number; // 0.08..0.92, starts 0.5
  progress: number; // 0..100, starts 34
  fatigue: number; // 0..1, starts 0
  switchTimer: number; // seconds until the next reversal is telegraphed
  telegraphRemaining: number;
  snagTimer: number;
  snagLockRemaining: number;
  elapsed: number;
  totalTime: number;
  counterPullTime: number;
  validPumps: number;
  wrongPumps: number;
  pumpSeq: number;
  lastPumpElapsed: number;
  outcome: 'active' | 'caught' | 'snapped';
}

const START_PROGRESS = 34;
const MAX_STEP = 0.1;
const MIN_X = 0.08;
const MAX_X = 0.92;
const TELEGRAPH_TIME = 0.18;
const SNAG_LOCK_TIME = 0.36;
const PUMP_COOLDOWN = 0.055;
const PUMP_FATIGUE = 0.025;
const WRONG_PUMP_SLIP = 0.6;
const FATIGUE_DECAY = 0.02;
const UNDERTOW_DRAIN = 3.2;
const MAX_RAW_STREAK = 40;

/** Lateral speed (lane widths per second) and the range of seconds between reversals. */
const BEHAVIORS: Record<ReelBehavior, { speed: number; switchMin: number; switchMax: number }> = {
  calm: { speed: 0.16, switchMin: 1.65, switchMax: 2.35 },
  heavy: { speed: 0.14, switchMin: 1.4, switchMax: 2.1 },
  darting: { speed: 0.27, switchMin: 0.9, switchMax: 1.5 },
  thrashing: { speed: 0.3, switchMin: 0.72, switchMax: 1.28 },
  erratic: { speed: 0.32, switchMin: 0.65, switchMax: 1.8 },
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const rollSnagTimer = (rng: () => number): number => 2.3 + rng() * 1.1;

function rollSwitchTimer(config: ReelPhysicsConfig, fatigue: number, rng: () => number): number {
  const { switchMin, switchMax } = BEHAVIORS[config.behavior];
  const interval = switchMin + rng() * (switchMax - switchMin);
  return (interval / (1 + (config.difficulty - 1) * 0.045)) * (1 + fatigue * 0.85);
}

const isCounterPulling = (state: ReelPhysicsState, playerPull: -1 | 0 | 1): boolean =>
  state.snagLockRemaining <= 0 && playerPull !== 0 && playerPull === -state.fishDir;

function getDrainPerSecond(
  state: ReelPhysicsState,
  playerPull: -1 | 0 | 1,
  config: ReelPhysicsConfig,
): number {
  const level = config.difficulty - 1;
  const undertow = config.bossRuleId === 'undertow' ? UNDERTOW_DRAIN : 0;
  if (isCounterPulling(state, playerPull)) {
    return (5.2 + level * 0.8) * (1 - state.fatigue * 0.35) + undertow;
  }
  // A snagged line ignores the player's pull, so it drains as if neutral.
  const pullingWithFish = state.snagLockRemaining <= 0 && playerPull === state.fishDir;
  const base = pullingWithFish ? 19.5 + level * 1.6 : 14.5 + level * 1.35;
  return base * (1 - state.fatigue * 0.2) + undertow;
}

export function createReelPhysicsState(
  config: ReelPhysicsConfig,
  rng: () => number = Math.random,
): ReelPhysicsState {
  return {
    fishDir: rng() < 0.5 ? -1 : 1,
    fishX: 0.5,
    progress: START_PROGRESS,
    fatigue: 0,
    switchTimer: rollSwitchTimer(config, 0, rng),
    telegraphRemaining: 0,
    snagTimer: rollSnagTimer(rng),
    snagLockRemaining: 0,
    elapsed: 0,
    totalTime: 0,
    counterPullTime: 0,
    validPumps: 0,
    wrongPumps: 0,
    pumpSeq: 0,
    lastPumpElapsed: -1,
    outcome: 'active',
  };
}

/** Advances the fight by `dt` seconds (at most 0.1 per call). Never mutates `state`. */
export function stepReelPhysics(
  state: ReelPhysicsState,
  dt: number,
  playerPull: -1 | 0 | 1,
  config: ReelPhysicsConfig,
  rng: () => number = Math.random,
): ReelPhysicsState {
  if (state.outcome !== 'active' || !(dt > 0)) return state;
  const step = Math.min(dt, MAX_STEP);
  const next: ReelPhysicsState = { ...state, elapsed: state.elapsed + step, totalTime: state.totalTime + step };

  if (config.bossRuleId === 'snag') {
    if (next.snagLockRemaining > 0) {
      next.snagLockRemaining = Math.max(0, next.snagLockRemaining - step);
    } else {
      next.snagTimer -= step;
      if (next.snagTimer <= 0) {
        next.snagLockRemaining = SNAG_LOCK_TIME;
        next.snagTimer = rollSnagTimer(rng);
      }
    }
  }

  // Resolve the pull against the direction the player could see, before any reversal below.
  const drain = getDrainPerSecond(next, playerPull, config);
  if (isCounterPulling(next, playerPull)) {
    next.counterPullTime += step;
    const gain = (0.15 + Math.max(0, config.sweetZoneBonus) * 0.25 + (config.turboActive ? 0.08 : 0))
      / (0.85 + config.difficulty * 0.075);
    next.fatigue = Math.min(1, next.fatigue + gain * step);
  } else {
    next.fatigue = Math.max(0, next.fatigue - FATIGUE_DECAY * step);
  }

  const speed = BEHAVIORS[config.behavior].speed * (1 + (config.difficulty - 1) * 0.04) * (1 - next.fatigue * 0.58);
  next.fishX = clamp(next.fishX + next.fishDir * speed * step, MIN_X, MAX_X);

  if (next.telegraphRemaining > 0) {
    next.telegraphRemaining = Math.max(0, next.telegraphRemaining - step);
    if (next.telegraphRemaining === 0) {
      next.fishDir = next.fishDir === 1 ? -1 : 1;
      next.switchTimer = rollSwitchTimer(config, next.fatigue, rng);
    }
  } else {
    // Reaching a wall ends the run early, but still gives the player the same warning.
    const atWall = next.fishDir === 1 ? next.fishX >= MAX_X : next.fishX <= MIN_X;
    next.switchTimer = atWall ? 0 : Math.max(0, next.switchTimer - step);
    if (next.switchTimer === 0) next.telegraphRemaining = TELEGRAPH_TIME;
  }

  next.progress = clamp(next.progress - drain * step, 0, 100);
  if (next.progress <= 0) next.outcome = 'snapped';
  return next;
}

/** One Space press. It only gains progress while pulling against the fish. */
export function applySpacePump(
  state: ReelPhysicsState,
  playerPull: -1 | 0 | 1,
  config: ReelPhysicsConfig,
): { nextState: ReelPhysicsState; pumped: boolean; reason: 'ok' | 'wrong_dir' | 'snagged' | 'cooldown' } {
  if (state.outcome !== 'active' || state.elapsed - state.lastPumpElapsed < PUMP_COOLDOWN) {
    return { nextState: state, pumped: false, reason: 'cooldown' };
  }
  if (state.snagLockRemaining > 0) return { nextState: state, pumped: false, reason: 'snagged' };

  if (!isCounterPulling(state, playerPull)) {
    const slip = playerPull === state.fishDir ? WRONG_PUMP_SLIP : 0;
    const progress = Math.max(0, state.progress - slip);
    return {
      nextState: {
        ...state,
        progress,
        wrongPumps: state.wrongPumps + 1,
        lastPumpElapsed: state.elapsed,
        outcome: progress <= 0 ? 'snapped' : 'active',
      },
      pumped: false,
      reason: 'wrong_dir',
    };
  }

  const gain = (7.2 + Math.max(0, config.sweetZoneBonus) * 14 + (config.turboActive ? 2.4 : 0))
    * (1 - (config.difficulty - 1) * 0.04)
    * (1 + state.fatigue * 0.22);
  const progress = Math.min(100, state.progress + gain);
  return {
    nextState: {
      ...state,
      progress,
      fishX: state.fishX + (0.5 - state.fishX) * 0.14,
      fatigue: Math.min(1, state.fatigue + PUMP_FATIGUE),
      validPumps: state.validPumps + 1,
      pumpSeq: state.pumpSeq + 1,
      lastPumpElapsed: state.elapsed,
      outcome: progress >= 100 ? 'caught' : 'active',
    },
    pumped: true,
    reason: 'ok',
  };
}

/** Fight skill on the 0..40 raw scale that `normalizeSweetStreak` expects. */
export function computeReelRawStreak(state: ReelPhysicsState): number {
  const pullRatio = state.counterPullTime / Math.max(0.1, state.totalTime);
  const pumpAccuracy = state.validPumps / Math.max(1, state.validPumps + state.wrongPumps);
  return Math.round(clamp(pullRatio * 0.6 + pumpAccuracy * 0.4, 0, 1) * MAX_RAW_STREAK);
}

export function toReelLiveState(state: ReelPhysicsState, playerPull: -1 | 0 | 1): ReelLiveState {
  return {
    fishDir: state.fishDir,
    playerPull,
    fishX: state.fishX,
    progress: state.progress,
    fatigue: state.fatigue,
    counterPulling: isCounterPulling(state, playerPull),
    pumpSeq: state.pumpSeq,
    snagged: state.snagLockRemaining > 0,
    telegraphing: state.telegraphRemaining > 0,
  };
}
