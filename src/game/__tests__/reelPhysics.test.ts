import { describe, expect, it } from 'vitest';
import type { ReelBehavior } from '../../types/game';
import { normalizeSweetStreak } from '../engine';
import {
  applySpacePump,
  computeReelRawStreak,
  createReelPhysicsState,
  stepReelPhysics,
  toReelLiveState,
  type ReelPhysicsConfig,
  type ReelPhysicsState,
} from '../reelPhysics';

const DT = 1 / 60;
const MID = () => 0.5; // fishDir starts at +1, so -1 is counter-pulling

const makeConfig = (overrides: Partial<ReelPhysicsConfig> = {}): ReelPhysicsConfig => ({
  difficulty: 1,
  behavior: 'calm',
  bossRuleId: null,
  sweetZoneBonus: 0,
  turboActive: false,
  ...overrides,
});

const makeState = (overrides: Partial<ReelPhysicsState> = {}, config = makeConfig()): ReelPhysicsState => ({
  ...createReelPhysicsState(config, MID),
  ...overrides,
});

describe('reel physics', () => {
  it('starts centered, active, and at 34 progress', () => {
    expect(createReelPhysicsState(makeConfig(), MID)).toMatchObject({
      progress: 34,
      outcome: 'active',
      fishX: 0.5,
      fishDir: 1,
      fatigue: 0,
      lastPumpElapsed: -1,
      pumpSeq: 0,
    });
    expect(createReelPhysicsState(makeConfig(), () => 0.49).fishDir).toBe(-1);
  });

  it('ignores non-positive dt, caps long steps, and never mutates input state', () => {
    const frozen = Object.freeze(makeState());
    expect(stepReelPhysics(frozen, 0, 0, makeConfig(), MID)).toBe(frozen);
    expect(stepReelPhysics(frozen, -1, 0, makeConfig(), MID)).toBe(frozen);
    expect(stepReelPhysics(frozen, Number.NaN, 0, makeConfig(), MID)).toBe(frozen);
    expect(stepReelPhysics(frozen, 5, 0, makeConfig(), MID).elapsed).toBeCloseTo(0.1);
  });

  it('pumps progress and pulls fish inward only when counter-pulling', () => {
    const state = makeState();

    const counter = applySpacePump(state, -1, makeConfig());
    expect(counter).toMatchObject({ pumped: true, reason: 'ok' });
    expect(counter.nextState.progress).toBeCloseTo(41.2);
    expect(counter.nextState).toMatchObject({ validPumps: 1, wrongPumps: 0, pumpSeq: 1, fatigue: 0.025 });

    const neutral = applySpacePump(state, 0, makeConfig());
    expect(neutral).toMatchObject({ pumped: false, reason: 'wrong_dir' });
    expect(neutral.nextState).toMatchObject({ progress: 34, wrongPumps: 1, pumpSeq: 0 });

    const sameDir = applySpacePump(state, 1, makeConfig());
    expect(sameDir).toMatchObject({ pumped: false, reason: 'wrong_dir' });
    expect(sameDir.nextState.progress).toBeCloseTo(33.4);

    expect(applySpacePump(makeState({ progress: 0.5 }), 1, makeConfig()).nextState).toMatchObject({
      progress: 0,
      outcome: 'snapped',
    });
    expect(applySpacePump(makeState({ fishX: 0.9 }), -1, makeConfig()).nextState.fishX).toBeCloseTo(0.844);
  });

  it('enforces the 55ms pump cooldown', () => {
    const { nextState } = applySpacePump(makeState({ elapsed: 1 }), -1, makeConfig());
    expect(applySpacePump({ ...nextState, elapsed: 1.05 }, -1, makeConfig())).toMatchObject({
      pumped: false,
      reason: 'cooldown',
    });
    expect(applySpacePump({ ...nextState, elapsed: 1.06 }, -1, makeConfig()).pumped).toBe(true);
  });

  it('snags the line on the snag boss, blocking pumps until it releases', () => {
    const config = makeConfig({ bossRuleId: 'snag' });
    let state = stepReelPhysics(makeState({ snagTimer: 0.01 }), DT, -1, config, MID);

    expect(state.snagLockRemaining).toBeCloseTo(0.36);
    expect(state.counterPullTime).toBe(0);
    expect(applySpacePump(state, -1, config)).toMatchObject({ pumped: false, reason: 'snagged', nextState: state });

    // Pull direction has no effect while snagged
    const drops = ([-1, 0, 1] as const).map((pull) => stepReelPhysics(state, DT, pull, config, MID).progress);
    expect(new Set(drops).size).toBe(1);

    for (let t = 0; t < 0.4; t += DT) {
      state = stepReelPhysics(state, DT, -1, config, MID);
    }
    expect(state.snagLockRemaining).toBe(0);
    expect(applySpacePump(state, -1, config).pumped).toBe(true);
    expect(stepReelPhysics(makeState({ snagTimer: 0.01 }), DT, -1, makeConfig(), MID).snagLockRemaining).toBe(0);
  });

  it('drains fastest when pulling with the fish, snaps at 0, and catches at 100', () => {
    const dropFor = (pull: -1 | 0 | 1) => 34 - stepReelPhysics(makeState(), 0.1, pull, makeConfig(), MID).progress;
    expect(dropFor(-1)).toBeCloseTo(0.52);
    expect(dropFor(0)).toBeCloseTo(1.45);
    expect(dropFor(1)).toBeCloseTo(1.95);

    let snapping = makeState();
    for (let i = 0; i < 600 && snapping.outcome === 'active'; i++) {
      snapping = stepReelPhysics(snapping, DT, 0, makeConfig(), MID);
    }
    expect(snapping).toMatchObject({ outcome: 'snapped', progress: 0 });
    expect(stepReelPhysics(snapping, DT, -1, makeConfig(), MID)).toBe(snapping);

    let catching = makeState();
    for (let i = 0; i < 1200 && catching.outcome === 'active'; i++) {
      const pull = catching.fishDir === 1 ? -1 : 1;
      catching = stepReelPhysics(catching, DT, pull, makeConfig(), MID);
      if (i % 10 === 0) {
        catching = applySpacePump(catching, catching.fishDir === 1 ? -1 : 1, makeConfig()).nextState;
      }
    }
    expect(catching).toMatchObject({ outcome: 'caught', progress: 100, wrongPumps: 0 });
  });

  it('builds fatigue while counter-pulling, slowing the fish and spacing reversals', () => {
    const halfTired = makeState({ fatigue: 0.5 });
    expect(stepReelPhysics(halfTired, 0.1, -1, makeConfig(), MID).fatigue).toBeCloseTo(0.5 + 0.015 / 0.925);
    expect(stepReelPhysics(halfTired, 0.1, 0, makeConfig(), MID).fatigue).toBeCloseTo(0.498);
    expect(stepReelPhysics(makeState({ fatigue: 1 }), 0.1, -1, makeConfig(), MID).fatigue).toBe(1);
    expect(stepReelPhysics(makeState(), 0.1, 0, makeConfig(), MID).fatigue).toBe(0);

    const moved = (fatigue: number) => stepReelPhysics(makeState({ fatigue }), 0.1, -1, makeConfig(), MID).fishX - 0.5;
    expect(moved(1) / moved(0)).toBeCloseTo(0.42, 1);

    const nextInterval = (fatigue: number) =>
      stepReelPhysics(makeState({ fatigue, switchTimer: 0, telegraphRemaining: 0.01 }), DT, -1, makeConfig(), MID)
        .switchTimer;
    expect(nextInterval(0)).toBeCloseTo(2, 1);
    expect(nextInterval(1)).toBeCloseTo(3.7);
  });

  it('telegraphs ~0.18s before every reversal and turns around at lane walls', () => {
    const behaviors: ReelBehavior[] = ['calm', 'heavy', 'darting', 'thrashing', 'erratic'];
    for (const behavior of behaviors) {
      const config = makeConfig({ behavior, difficulty: 10 });
      let state = makeState({}, config);
      let telegraphDuration = 0;
      let reversals = 0;

      for (let i = 0; i < 900; i++) {
        const next = stepReelPhysics({ ...state, progress: 50 }, DT, 0, config, () => 0.99);
        expect(next.fishX).toBeGreaterThanOrEqual(0.08);
        expect(next.fishX).toBeLessThanOrEqual(0.92);
        if (next.fishDir !== state.fishDir) {
          expect(telegraphDuration).toBeGreaterThan(0.16);
          expect(telegraphDuration).toBeLessThan(0.21);
          reversals += 1;
        }
        telegraphDuration = next.telegraphRemaining > 0 ? telegraphDuration + DT : 0;
        state = next;
      }
      expect(reversals).toBeGreaterThan(2);
    }

    let wallState = stepReelPhysics(makeState({ fishX: 0.92, switchTimer: 2 }), DT, 0, makeConfig(), MID);
    expect(wallState.telegraphRemaining).toBeCloseTo(0.18);
    for (let i = 0; i < 12; i++) wallState = stepReelPhysics(wallState, DT, 0, makeConfig(), MID);
    expect(wallState.fishDir).toBe(-1);
    expect(wallState.fishX).toBeLessThan(0.92);
  });

  it('applies undertow, turbo, sweet-zone, and difficulty modifiers', () => {
    const baseProgress = stepReelPhysics(makeState(), 0.1, -1, makeConfig(), MID).progress;
    const undertowProgress = stepReelPhysics(makeState(), 0.1, -1, makeConfig({ bossRuleId: 'undertow' }), MID).progress;
    expect(baseProgress - undertowProgress).toBeCloseTo(0.32);

    const pumpGain = (overrides: Partial<ReelPhysicsConfig>) =>
      applySpacePump(makeState(), -1, makeConfig(overrides)).nextState.progress - 34;
    expect(pumpGain({ turboActive: true })).toBeCloseTo(9.6);
    expect(pumpGain({ sweetZoneBonus: 0.1 })).toBeCloseTo(8.6);
    expect(pumpGain({ sweetZoneBonus: -0.5 })).toBeCloseTo(7.2);
    expect(pumpGain({ difficulty: 10 })).toBeCloseTo(7.2 * 0.64);

    const baseFatigue = stepReelPhysics(makeState(), 0.1, -1, makeConfig(), MID).fatigue;
    const bonusFatigue = stepReelPhysics(makeState(), 0.1, -1, makeConfig({ sweetZoneBonus: 0.2 }), MID).fatigue;
    expect(bonusFatigue).toBeGreaterThan(baseFatigue);
  });

  it('computes fight skill streak (0..40) and live UI snapshot', () => {
    const streak = (counterPullTime: number, validPumps: number, wrongPumps: number) =>
      computeReelRawStreak(makeState({ totalTime: 10, counterPullTime, validPumps, wrongPumps }));

    expect(computeReelRawStreak(makeState())).toBe(0);
    expect(streak(0, 0, 10)).toBe(0);
    expect(streak(10, 20, 0)).toBe(40);
    expect(normalizeSweetStreak(streak(10, 20, 0))).toBe(8);
    expect(streak(8, 20, 0)).toBeGreaterThan(streak(4, 20, 0));
    expect(streak(8, 20, 0)).toBeGreaterThan(streak(8, 20, 20));

    const live = makeState({ fishX: 0.3, progress: 60, fatigue: 0.4, pumpSeq: 7, telegraphRemaining: 0.1 });
    expect(toReelLiveState(live, -1)).toEqual({
      fishDir: 1,
      playerPull: -1,
      fishX: 0.3,
      progress: 60,
      fatigue: 0.4,
      counterPulling: true,
      pumpSeq: 7,
      snagged: false,
      telegraphing: true,
    });
    expect(toReelLiveState({ ...live, snagLockRemaining: 0.2, telegraphRemaining: 0 }, -1)).toMatchObject({
      counterPulling: false,
      snagged: true,
      telegraphing: false,
    });
  });
});
