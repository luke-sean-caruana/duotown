import { describe, expect, it } from 'vitest';
import type { ReelBehavior } from '../../types/game';
import { normalizeSweetStreak } from '../engine';
import {
  applySpacePump, computeReelRawStreak, createReelPhysicsState, stepReelPhysics, toReelLiveState,
  type ReelPhysicsConfig, type ReelPhysicsState,
} from '../reelPhysics';

const DT = 1 / 60;
const mid = () => 0.5; // fishDir starts at +1, so -1 is the counter-pull

const cfg = (over: Partial<ReelPhysicsConfig> = {}): ReelPhysicsConfig => ({
  difficulty: 1, behavior: 'calm', bossRuleId: null, sweetZoneBonus: 0, turboActive: false, ...over,
});
const make = (over: Partial<ReelPhysicsState> = {}, config = cfg()): ReelPhysicsState => ({
  ...createReelPhysicsState(config, mid), ...over,
});

describe('reel physics', () => {
  it('starts centred, active and at 34 progress', () => {
    const state = createReelPhysicsState(cfg(), mid);
    expect(state).toMatchObject({
      progress: 34, outcome: 'active', fishX: 0.5, fishDir: 1, fatigue: 0, lastPumpElapsed: -1, pumpSeq: 0,
    });
    expect(createReelPhysicsState(cfg(), () => 0.49).fishDir).toBe(-1);
  });

  it('ignores empty steps, caps long ones and never mutates its input', () => {
    const state = Object.freeze(make());
    expect(stepReelPhysics(state, 0, 0, cfg(), mid)).toBe(state);
    expect(stepReelPhysics(state, -1, 0, cfg(), mid)).toBe(state);
    expect(stepReelPhysics(state, NaN, 0, cfg(), mid)).toBe(state);
    expect(stepReelPhysics(state, 5, 0, cfg(), mid).elapsed).toBeCloseTo(0.1);
  });

  it('only pumps while counter-pulling', () => {
    const state = make();
    const ok = applySpacePump(state, -1, cfg());
    expect(ok).toMatchObject({ pumped: true, reason: 'ok' });
    expect(ok.nextState.progress).toBeCloseTo(41.2);
    expect(ok.nextState).toMatchObject({ validPumps: 1, wrongPumps: 0, pumpSeq: 1, fatigue: 0.025 });

    const neutral = applySpacePump(state, 0, cfg());
    expect(neutral).toMatchObject({ pumped: false, reason: 'wrong_dir' });
    expect(neutral.nextState).toMatchObject({ progress: 34, wrongPumps: 1, pumpSeq: 0 });

    const same = applySpacePump(state, 1, cfg());
    expect(same).toMatchObject({ pumped: false, reason: 'wrong_dir' });
    expect(same.nextState.progress).toBeCloseTo(33.4);
    expect(applySpacePump(make({ progress: 0.5 }), 1, cfg()).nextState).toMatchObject({ progress: 0, outcome: 'snapped' });
  });

  it('nudges the fish toward the centre on a valid pump', () => {
    expect(applySpacePump(make({ fishX: 0.9 }), -1, cfg()).nextState.fishX).toBeCloseTo(0.844);
  });

  it('enforces the 55ms pump cooldown', () => {
    const { nextState } = applySpacePump(make({ elapsed: 1 }), -1, cfg());
    const early = applySpacePump({ ...nextState, elapsed: 1.05 }, -1, cfg());
    expect(early).toMatchObject({ pumped: false, reason: 'cooldown' });
    expect(applySpacePump({ ...nextState, elapsed: 1.06 }, -1, cfg()).pumped).toBe(true);
  });

  it('snags the line on the snag boss, blocks pumps, then lets go', () => {
    const config = cfg({ bossRuleId: 'snag' });
    let state = stepReelPhysics(make({ snagTimer: 0.01 }), DT, -1, config, mid);
    expect(state.snagLockRemaining).toBeCloseTo(0.36);
    expect(state.snagTimer).toBeCloseTo(2.85);
    expect(state.counterPullTime).toBe(0);
    const pump = applySpacePump(state, -1, config);
    expect(pump).toMatchObject({ pumped: false, reason: 'snagged' });
    expect(pump.nextState).toBe(state);
    // The pull does not matter while snagged.
    const drops = ([-1, 0, 1] as const).map((pull) => stepReelPhysics(state, DT, pull, config, mid).progress);
    expect(new Set(drops).size).toBe(1);

    for (let t = 0; t < 0.4; t += DT) state = stepReelPhysics(state, DT, -1, config, mid);
    expect(state.snagLockRemaining).toBe(0);
    expect(applySpacePump(state, -1, config).pumped).toBe(true);
    expect(stepReelPhysics(make({ snagTimer: 0.01 }), DT, -1, cfg(), mid).snagLockRemaining).toBe(0);
  });

  it('drains fastest when pulling with the fish and snaps at zero', () => {
    const drop = (pull: -1 | 0 | 1) => 34 - stepReelPhysics(make(), 0.1, pull, cfg(), mid).progress;
    expect(drop(-1)).toBeCloseTo(0.52);
    expect(drop(0)).toBeCloseTo(1.45);
    expect(drop(1)).toBeCloseTo(1.95);

    let state = make();
    for (let i = 0; i < 600 && state.outcome === 'active'; i++) state = stepReelPhysics(state, DT, 0, cfg(), mid);
    expect(state).toMatchObject({ outcome: 'snapped', progress: 0 });
    expect(stepReelPhysics(state, DT, -1, cfg(), mid)).toBe(state);
    expect(applySpacePump(state, -1, cfg())).toEqual({ nextState: state, pumped: false, reason: 'cooldown' });
  });

  it('is caught at 100 by pumping while counter-pulling', () => {
    let state = make();
    for (let i = 0; i < 1200 && state.outcome === 'active'; i++) {
      const pull = state.fishDir === 1 ? -1 : 1;
      state = stepReelPhysics(state, DT, pull, cfg(), mid);
      if (i % 10 === 0) state = applySpacePump(state, state.fishDir === 1 ? -1 : 1, cfg()).nextState;
    }
    expect(state).toMatchObject({ outcome: 'caught', progress: 100, wrongPumps: 0 });
  });

  it('builds fatigue while counter-pulling and decays it gently otherwise', () => {
    const tired = make({ fatigue: 0.5 });
    expect(stepReelPhysics(tired, 0.1, -1, cfg(), mid).fatigue).toBeCloseTo(0.5 + 0.015 / 0.925);
    expect(stepReelPhysics(tired, 0.1, 0, cfg(), mid).fatigue).toBeCloseTo(0.498);
    expect(stepReelPhysics(make({ fatigue: 1 }), 0.1, -1, cfg(), mid).fatigue).toBe(1);
    expect(stepReelPhysics(make(), 0.1, 0, cfg(), mid).fatigue).toBe(0);
    expect(applySpacePump(make({ fatigue: 0.99 }), -1, cfg()).nextState.fatigue).toBe(1);
  });

  it('slows a tired fish and spaces out its reversals', () => {
    const moved = (fatigue: number) => stepReelPhysics(make({ fatigue }), 0.1, -1, cfg(), mid).fishX - 0.5;
    expect(moved(1) / moved(0)).toBeCloseTo(0.42, 1);
    const nextInterval = (fatigue: number) =>
      stepReelPhysics(make({ fatigue, switchTimer: 0, telegraphRemaining: 0.01 }), DT, -1, cfg(), mid).switchTimer;
    expect(nextInterval(0)).toBeCloseTo(2, 1);
    expect(nextInterval(1)).toBeCloseTo(3.7);
  });

  it('telegraphs for about 0.18s before every reversal, inside the lane', () => {
    for (const behavior of ['calm', 'heavy', 'darting', 'thrashing', 'erratic'] as ReelBehavior[]) {
      const config = cfg({ behavior, difficulty: 10 });
      let state = make({}, config);
      let cue = 0;
      let flips = 0;
      for (let i = 0; i < 1800; i++) {
        // Hold progress steady so the fight runs long enough to see many reversals.
        const next = stepReelPhysics({ ...state, progress: 50 }, DT, 0, config, () => 0.99);
        expect(next.fishX).toBeGreaterThanOrEqual(0.08);
        expect(next.fishX).toBeLessThanOrEqual(0.92);
        if (next.fishDir !== state.fishDir) {
          expect(cue).toBeGreaterThan(0.16);
          expect(cue).toBeLessThan(0.21);
          flips++;
        }
        cue = next.telegraphRemaining > 0 ? cue + DT : 0;
        state = next;
      }
      expect(flips).toBeGreaterThan(5);
    }
  });

  it('warns, then turns the fish around at a wall', () => {
    let state = stepReelPhysics(make({ fishX: 0.92, switchTimer: 2 }), DT, 0, cfg(), mid);
    expect(state).toMatchObject({ fishX: 0.92, fishDir: 1 });
    expect(state.telegraphRemaining).toBeCloseTo(0.18);
    for (let i = 0; i < 12; i++) state = stepReelPhysics(state, DT, 0, cfg(), mid);
    expect(state.fishDir).toBe(-1);
    expect(state.fishX).toBeLessThan(0.92);
    expect(state.switchTimer).toBeGreaterThan(1.5);
  });

  it('applies undertow, turbo and sweet zone modifiers', () => {
    const progress = (config: ReelPhysicsConfig) => stepReelPhysics(make(), 0.1, -1, config, mid).progress;
    expect(progress(cfg()) - progress(cfg({ bossRuleId: 'undertow' }))).toBeCloseTo(0.32);

    const pump = (config: ReelPhysicsConfig) => applySpacePump(make(), -1, config).nextState.progress - 34;
    expect(pump(cfg({ turboActive: true }))).toBeCloseTo(9.6);
    expect(pump(cfg({ sweetZoneBonus: 0.1 }))).toBeCloseTo(8.6);
    expect(pump(cfg({ sweetZoneBonus: -0.5 }))).toBeCloseTo(7.2);
    expect(pump(cfg({ difficulty: 10 }))).toBeCloseTo(7.2 * 0.64);

    const fatigue = (config: ReelPhysicsConfig) => stepReelPhysics(make(), 0.1, -1, config, mid).fatigue;
    expect(fatigue(cfg({ turboActive: true }))).toBeCloseTo(0.023 / 0.925);
    expect(fatigue(cfg({ sweetZoneBonus: 0.2 }))).toBeGreaterThan(fatigue(cfg()));
  });

  it('scores fight skill from 0 to 40', () => {
    const streak = (counterPullTime: number, validPumps: number, wrongPumps: number) =>
      computeReelRawStreak(make({ totalTime: 10, counterPullTime, validPumps, wrongPumps }));
    expect(computeReelRawStreak(make())).toBe(0);
    expect(streak(0, 0, 10)).toBe(0);
    expect(streak(10, 20, 0)).toBe(40);
    expect(normalizeSweetStreak(streak(10, 20, 0))).toBe(8);
    expect(streak(8, 20, 0)).toBeGreaterThan(streak(4, 20, 0));
    expect(streak(8, 20, 0)).toBeGreaterThan(streak(8, 20, 20));
    expect(Number.isInteger(streak(7.3, 11, 3))).toBe(true);
  });

  it('exposes the live state contract', () => {
    const state = make({ fishX: 0.3, progress: 60, fatigue: 0.4, pumpSeq: 7, telegraphRemaining: 0.1 });
    expect(toReelLiveState(state, -1)).toEqual({
      fishDir: 1, playerPull: -1, fishX: 0.3, progress: 60, fatigue: 0.4, counterPulling: true, pumpSeq: 7,
      snagged: false, telegraphing: true,
    });
    expect(toReelLiveState(state, 0).counterPulling).toBe(false);
    expect(toReelLiveState(state, 1).counterPulling).toBe(false);
    expect(toReelLiveState({ ...state, snagLockRemaining: 0.2, telegraphRemaining: 0 }, -1)).toMatchObject({
      counterPulling: false, snagged: true, telegraphing: false,
    });
  });
});
