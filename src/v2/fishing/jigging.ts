// Rhythmic wait-phase ripple jigging for BAITRO v2.
// Rewards active rhythmic taps with faster bites, initial reel fatigue, and luck,
// while never punishing idle players who simply wait for a bite.

import type { WaitJigState } from '../types/state';

export const DEFAULT_WAIT_MS = 2600;
export const DEFAULT_PULSE_INTERVAL_MS = 650;
export const DEFAULT_PULSE_WINDOW_MS = 240;
const JIG_HIT_WAIT_REDUCTION_MS = 260;
const JIG_STREAK_WAIT_STEP_MS = 45;
const MAX_JIG_STREAK_BONUS_STEPS = 4;
const MAX_INITIAL_FATIGUE_BONUS = 0.24;
const MAX_RARITY_LUCK_BONUS = 0.25;

export interface WaitJigOptions {
  baseWaitMs?: number;
  pulseIntervalMs?: number;
  pulseWindowMs?: number;
  sonarRevealed?: boolean;
}

export interface WaitJigTapResult {
  nextState: WaitJigState;
  hit: boolean;
  reason: 'hit' | 'off_beat' | 'already_scored';
}

export interface WaitJigBonuses {
  initialFatigueBonus: number;
  rarityLuckBonus: number;
  biteSpeedMultiplier: number;
}

/** Creates an initial wait-phase jigging state. */
export function createWaitJigState(options: WaitJigOptions = {}): WaitJigState {
  const pulseIntervalMs = Math.max(250, options.pulseIntervalMs ?? DEFAULT_PULSE_INTERVAL_MS);
  const pulseWindowMs = Math.max(80, Math.min(pulseIntervalMs - 40, options.pulseWindowMs ?? DEFAULT_PULSE_WINDOW_MS));
  const baseWaitMs = Math.max(300, options.baseWaitMs ?? DEFAULT_WAIT_MS);

  return {
    elapsedMs: 0,
    remainingWaitMs: baseWaitMs,
    pulseIntervalMs,
    nextPulseAtMs: pulseIntervalMs,
    pulseWindowMs,
    lastPulseIdScored: 0,
    jigHits: 0,
    jigStreak: 0,
    jigMisses: 0,
    bobberOffset: { dx: 0, dy: 0 },
    sonarRevealed: options.sonarRevealed ?? false,
  };
}

/** Advances the wait timer and ripple pulse cadence without mutating `state`. */
export function stepWaitJig(state: WaitJigState, dtMs: number): WaitJigState {
  if (!(dtMs > 0) || !Number.isFinite(dtMs)) return state;
  const stepMs = Math.min(dtMs, 250);
  const elapsedMs = state.elapsedMs + stepMs;
  const remainingWaitMs = Math.max(0, state.remainingWaitMs - stepMs);

  const halfWindow = state.pulseWindowMs / 2;
  let nextPulseAtMs = state.nextPulseAtMs;
  while (elapsedMs > nextPulseAtMs + halfWindow) {
    nextPulseAtMs += state.pulseIntervalMs;
  }

  // Gently decay bobber offset back toward center between taps.
  const decay = Math.max(0, 1 - stepMs / 320);
  const bobberOffset = {
    dx: Math.round(state.bobberOffset.dx * decay * 1000) / 1000,
    dy: Math.round(state.bobberOffset.dy * decay * 1000) / 1000,
  };

  return {
    ...state,
    elapsedMs,
    remainingWaitMs,
    nextPulseAtMs,
    bobberOffset,
  };
}

/**
 * Processes a player jig tap during the wait phase.
 * On-beat taps reduce remaining wait time and build streak/hits.
 * Off-beat taps reset streak without slowing down or penalizing remainingWaitMs.
 */
export function applyWaitJigTap(
  state: WaitJigState,
  rng: () => number = Math.random,
): WaitJigTapResult {
  const halfWindow = state.pulseWindowMs / 2;
  const pulseId = Math.max(1, Math.round(state.nextPulseAtMs / state.pulseIntervalMs));
  const deltaFromPulse = Math.abs(state.elapsedMs - state.nextPulseAtMs);

  if (deltaFromPulse > halfWindow) {
    return {
      nextState: {
        ...state,
        jigStreak: 0,
        jigMisses: state.jigMisses + 1,
      },
      hit: false,
      reason: 'off_beat',
    };
  }

  if (pulseId <= state.lastPulseIdScored) {
    return {
      nextState: state,
      hit: false,
      reason: 'already_scored',
    };
  }

  const nextStreak = state.jigStreak + 1;
  const speedReduction =
    JIG_HIT_WAIT_REDUCTION_MS +
    Math.min(MAX_JIG_STREAK_BONUS_STEPS, nextStreak - 1) * JIG_STREAK_WAIT_STEP_MS;
  const angle = rng() * Math.PI * 2;

  return {
    nextState: {
      ...state,
      remainingWaitMs: Math.max(0, state.remainingWaitMs - speedReduction),
      lastPulseIdScored: pulseId,
      jigHits: state.jigHits + 1,
      jigStreak: nextStreak,
      bobberOffset: {
        dx: Math.round(Math.cos(angle) * 6 * 100) / 100,
        dy: Math.round((Math.sin(angle) * 4 - 3) * 100) / 100,
      },
    },
    hit: true,
    reason: 'hit',
  };
}

/** True once the wait countdown has finished and the bite window begins. */
export function isWaitBiteReady(state: WaitJigState): boolean {
  return state.remainingWaitMs <= 0;
}

/** Computes initial reel fatigue, luck bonus, and bite-speed multiplier earned from jigging. */
export function getWaitJigBonuses(state: WaitJigState): WaitJigBonuses {
  const streakBonus = Math.min(state.jigStreak, MAX_JIG_STREAK_BONUS_STEPS);
  const initialFatigueBonus = Math.min(
    MAX_INITIAL_FATIGUE_BONUS,
    state.jigHits * 0.04 + streakBonus * 0.015,
  );
  const rarityLuckBonus = Math.min(
    MAX_RARITY_LUCK_BONUS,
    state.jigHits * 0.03 + streakBonus * 0.02,
  );
  const biteSpeedMultiplier = 1 + state.jigHits * 0.12;

  return {
    initialFatigueBonus: Math.round(initialFatigueBonus * 10_000) / 10_000,
    rarityLuckBonus: Math.round(rarityLuckBonus * 10_000) / 10_000,
    biteSpeedMultiplier: Math.round(biteSpeedMultiplier * 1000) / 1000,
  };
}
