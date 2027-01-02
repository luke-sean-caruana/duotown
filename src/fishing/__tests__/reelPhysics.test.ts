import { describe, expect, it } from 'vitest';
import { rollFish } from '../game';
import {
  BRAKE_COOL_RATE, BRAKE_DRAIN_MULT, createReel, HOLD_PUMP_COOLDOWN, HOOK_SET_TIME, HOT_DRAG_PUMP_MULT,
  isCounterPulling, OVERHEAT_DURATION, PERFECT_HEAD_START, PUMP_COOLDOWN, PUMP_GAIN, PUMP_HEAT, pumpReel, REVERSAL_GRACE_TIME, START_PROGRESS, stepReel,
  TELEGRAPH_TIME, WRONG_PUMP_HEAT, WRONG_PUMP_SLIP, type Pull, type ReelBehavior, type ReelConfig, type ReelState,
} from '../reelPhysics';
import { WATERS } from '../waters';

const DT = 1 / 60;
const MID = () => 0.5;
const config = (changes: Partial<ReelConfig> = {}): ReelConfig => ({
  difficulty: 1, behavior: 'calm', depth: false, heat: false, startFatigue: 0, perfectHook: false, ...changes,
});
/** A fish swimming right, so the player should pull left. */
const reel = (c: ReelConfig, changes: Partial<ReelState> = {}): ReelState => ({
  ...createReel(c, MID), fishDir: 1, elapsed: HOOK_SET_TIME, ...changes,
});
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

describe('pulling and pumping', () => {
  it('starts part way in, further after a perfect hook, and tired if the fish teased first', () => {
    const state = createReel(config({ startFatigue: 0.2 }), MID);
    expect(state.progress).toBe(START_PROGRESS);
    expect(state.fatigue).toBe(0.2);
    expect(createReel(config({ perfectHook: true }), MID).progress).toBe(START_PROGRESS + PERFECT_HEAD_START);
  });

  it('loses nothing while the hook goes in', () => {
    const c = config();
    const fresh = reel(c, { elapsed: 0 });
    expect(stepReel(fresh, 0.1, { pull: 1 }, c, MID).progress).toBe(START_PROGRESS);
    expect(stepReel(reel(c), 0.1, { pull: 1 }, c, MID).progress).toBeLessThan(START_PROGRESS);
  });

  it('gains line only when pumping against the fish', () => {
    const c = config();
    const good = pumpReel(reel(c), -1, c);
    expect(good.result).toBe('ok');
    expect(good.nextState.progress).toBeCloseTo(START_PROGRESS + PUMP_GAIN);
    const bad = pumpReel(reel(c), 1, c);
    expect(bad.result).toBe('wrong_dir');
    expect(bad.nextState.progress).toBeCloseTo(START_PROGRESS - WRONG_PUMP_SLIP);
    expect(bad.nextState.wrongPumps).toBe(1);
  });

  it('loses line slowest while pulling away from the fish', () => {
    const c = config();
    const after = (pull: Pull) => stepReel(reel(c), 0.1, { pull }, c, MID).progress;
    expect(after(-1)).toBeGreaterThan(after(0));
    expect(after(0)).toBeGreaterThan(after(1));
  });

  it('ends at either end of the line', () => {
    const c = config();
    expect(pumpReel(reel(c, { progress: 99 }), -1, c).nextState.outcome).toBe('caught');
    expect(stepReel(reel(c, { progress: 0.1 }), 0.1, { pull: 1 }, c, MID).outcome).toBe('snapped');
  });

  it('limits how fast taps and held pumps repeat, and keeps one pressed slightly early', () => {
    const c = config();
    const pumped = reel(c, { lastPumpElapsed: 1 });
    const at = (elapsed: number, hold: boolean) => pumpReel({ ...pumped, elapsed }, -1, c, hold).result;
    expect(at(1 + PUMP_COOLDOWN - 0.01, false)).toBe('cooldown');
    expect(at(1 + PUMP_COOLDOWN, false)).toBe('ok');
    expect(at(1 + HOLD_PUMP_COOLDOWN - 0.01, true)).toBe('cooldown');
    expect(at(1 + HOLD_PUMP_COOLDOWN, true)).toBe('ok');

    let state = stepReel({ ...pumped, elapsed: 1.05 }, 0.02, { pull: -1, pumpPressed: true }, c, MID);
    expect(state.pumpSeq).toBe(0);
    for (let i = 0; i < 4; i++) state = stepReel(state, 0.02, { pull: -1 }, c, MID);
    expect(state.pumpSeq).toBe(1);
  });

  it('never punishes a held pump for being on the wrong side', () => {
    const c = config({ heat: true });
    for (const pull of [0, 1] as const) {
      const { result, nextState } = pumpReel(reel(c), pull, c, true);
      expect(result).toBe('wrong_dir');
      expect(nextState).toEqual(reel(c));
    }
  });
});

describe('turns', () => {
  const behaviors: ReelBehavior[] = [
    'calm', 'heavy', 'darting', 'thrashing', 'erratic', 'burst', 'pendulum', 'phase_shift', 'surging', 'sinking',
  ];

  it.each(behaviors)('always gives the full warning before a %s fish turns', (behavior) => {
    const c = config({ behavior, difficulty: 12, depth: true, heat: true });
    const rng = seeded(7);
    let state = createReel(c, rng);
    let warned = 0;
    let turns = 0;
    while (turns < 6) {
      const next = stepReel({ ...state, progress: 50, outcome: 'active' }, DT, { pull: 0 }, c, rng);
      if (next.fishDir !== state.fishDir) {
        expect(warned).toBeGreaterThanOrEqual(TELEGRAPH_TIME - DT);
        turns++;
        warned = 0;
      } else if (next.telegraphRemaining > 0) {
        warned += DT;
      }
      state = next;
    }
  });

  it('forgives pulling the old way just after one', () => {
    const c = config();
    const turned = reel(c, { reversalGraceRemaining: REVERSAL_GRACE_TIME });
    expect(pumpReel(turned, 1, c).result).toBe('grace');
    const forgiven = stepReel(turned, 0.1, { pull: 1 }, c, MID).progress;
    expect(forgiven).toBeGreaterThan(stepReel(reel(c), 0.1, { pull: 1 }, c, MID).progress);
  });
});

describe('depth and snags', () => {
  const c = config({ depth: true });

  it('follows the keys or the pointer, and reels best when level', () => {
    const state = reel(c, { lineY: 0.5 });
    expect(stepReel(state, 0.1, { pull: -1, depthInput: -1 }, c, MID).lineY).toBeLessThan(0.5);
    expect(stepReel(state, 0.1, { pull: -1, pointerDepthY: 0.8 }, c, MID).lineY).toBeGreaterThan(0.5);
    const gain = (lineY: number) => pumpReel(reel(c, { lineY, fishY: 0.5 }), -1, c).nextState.progress;
    expect(gain(0.5)).toBeGreaterThan(gain(0.85));
  });

  it('only snags the line inside a formed snag', () => {
    const band = { id: 1, x: 0.5, y: 0.5, rx: 0.16, ry: 0.11, vx: 0, vy: 0, timer: 1 };
    const step = (phase: 'telegraph' | 'active', lineY: number) =>
      stepReel(reel(c, { lineY, snagBands: [{ ...band, phase }] }), DT, { pull: -1 }, c, MID);
    expect(step('telegraph', 0.5).inSnagZone).toBe(false);
    expect(step('active', 0.5).inSnagZone).toBe(true);
    expect(step('active', 0.8).inSnagZone).toBe(false);
    expect(step('active', 0.5).progress).toBeLessThan(step('telegraph', 0.5).progress);
  });
});

describe('line heat', () => {
  const c = config({ heat: true });

  it('rises with pumps, more for bad ones, and falls under the brake', () => {
    expect(pumpReel(reel(c), -1, c).nextState.lineHeat).toBeCloseTo(PUMP_HEAT);
    expect(pumpReel(reel(c), 1, c).nextState.lineHeat).toBeCloseTo(WRONG_PUMP_HEAT);
    const state = reel(c, { lineHeat: 0.5, progress: 50 });
    const braked = stepReel(state, 0.1, { pull: -1, brakeHeld: true }, c, MID);
    const free = stepReel(state, 0.1, { pull: -1 }, c, MID);
    expect(braked.lineHeat).toBeCloseTo(0.5 - BRAKE_COOL_RATE * 0.1);
    expect(free.lineHeat).toBeGreaterThan(0.5);
    expect((50 - braked.progress) / (50 - free.progress)).toBeCloseTo(BRAKE_DRAIN_MULT);
  });

  it('reels better when hot, and not at all for a while once overheated', () => {
    const gain = (lineHeat: number) => pumpReel(reel(c, { lineHeat }), -1, c).nextState.progress - START_PROGRESS;
    expect(gain(0.7) / gain(0.3)).toBeCloseTo(HOT_DRAG_PUMP_MULT);

    const burnt = pumpReel(reel(c, { lineHeat: 0.99 }), -1, c).nextState;
    expect(burnt.overheatRemaining).toBe(OVERHEAT_DURATION);
    expect(pumpReel({ ...burnt, elapsed: 2 }, -1, c).result).toBe('overheated');
    let cooled = { ...burnt, progress: 90 };
    for (let t = 0; t < OVERHEAT_DURATION + 0.05; t += DT) cooled = stepReel(cooled, DT, { pull: -1 }, c, MID);
    expect(cooled.overheatRemaining).toBe(0);
    expect(cooled.lineHeat).toBeLessThan(0.7);
  });
});

describe('fight length', () => {
  /** Plays like someone who has the hang of it but takes a moment to see each turn. */
  function fight(c: ReelConfig, seed: number) {
    const rng = seeded(seed);
    let state = createReel(c, rng);
    let seenDir = state.fishDir;
    let reacting = 0;
    let lastPump = -1;
    let braking = false;
    while (state.outcome === 'active' && state.elapsed < 60) {
      if (state.fishDir !== seenDir && (reacting += DT) >= 0.18) {
        seenDir = state.fishDir;
        reacting = 0;
      }
      const pumpPressed = state.elapsed - lastPump >= 0.24;
      if (pumpPressed) lastPump = state.elapsed;
      if (state.lineHeat > 0.84) braking = true;
      if (state.lineHeat < 0.7) braking = false;
      const away = state.fishY - state.lineY;
      const depthInput = Math.abs(away) > 0.06 ? (Math.sign(away) as Pull) : 0;
      state = stepReel(state, DT, { pull: -seenDir as Pull, depthInput, brakeHeld: c.heat && braking, pumpPressed }, c, rng);
    }
    return state;
  }

  it('suits every water: short at the creek, longer and harder further out, never hopeless', () => {
    const results = WATERS.map((water) => {
      const rng = seeded(31);
      const fights = Array.from({ length: 150 }, (_, i) => {
        const { difficulty, behavior } = rollFish(water.id, rng);
        return fight({ difficulty, behavior, depth: water.depth, heat: water.heat, startFatigue: 0, perfectHook: false }, i * 101 + 1);
      });
      return {
        water: water.id,
        seconds: fights.reduce((sum, f) => sum + f.elapsed, 0) / fights.length,
        landed: fights.filter((f) => f.outcome === 'caught').length / fights.length,
      };
    });
    console.log(results);
    for (const { water, seconds, landed } of results) {
      expect(seconds, water).toBeGreaterThan(4);
      expect(seconds, water).toBeLessThan(11);
      expect(landed, water).toBeGreaterThan(0.8);
    }
    expect(results[0].seconds).toBeLessThan(results[4].seconds);
  });

  it('is lost by someone who does nothing', () => {
    const c = config();
    let state = createReel(c, MID);
    while (state.outcome === 'active') state = stepReel(state, DT, { pull: 0 }, c, MID);
    expect(state.outcome).toBe('snapped');
    expect(isCounterPulling(state, 0)).toBe(false);
  });
});
