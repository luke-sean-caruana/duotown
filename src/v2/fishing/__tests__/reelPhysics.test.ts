import { describe, expect, it } from 'vitest';
import type { V2ReelBehavior } from '../../types/ids';
import type { V2ReelConfig, V2ReelState } from '../../types/state';
import { createDefaultPhysicsMod } from '../../core/modifiers';
import {
  HOLD_PUMP_COOLDOWN,
  HOT_DRAG_MIN,
  MAX_X,
  MAX_Y,
  MIN_X,
  MIN_Y,
  PUMP_BUFFER_TIME,
  PUMP_COOLDOWN,
  REVERSAL_GRACE_TIME,
  START_PROGRESS,
  TELEGRAPH_TIME,
  applyV2Pump,
  bailV2Reel,
  computeDepthAlignment,
  computeV2LineWear,
  computeV2SweetStreak,
  createV2ReelState,
  isInHotDragZone,
  stepV2Reel,
  toV2ReelLiveState,
  triggerTackleSkill,
  type V2ReelInput,
} from '../reelPhysics';
import {
  getMechanicRevealCaption,
  getNewlyUnlockedMechanicsForTide,
  unlockedMechanicsForTide,
} from '../unlocks';
import {
  applyWaitJigTap,
  createWaitJigState,
  getWaitJigBonuses,
  isWaitBiteReady,
  stepWaitJig,
} from '../jigging';

const DT = 1 / 60;
const MID = () => 0.5; // fishDir starts +1, so pull=-1 counter-pulls

const makeConfig = (overrides: Partial<V2ReelConfig> = {}): V2ReelConfig => {
  const tide = overrides.tide ?? 1;
  return {
    difficulty: 1,
    behavior: 'calm',
    bossRuleId: null,
    sweetZoneBonus: 0,
    turboActive: false,
    tide,
    dread: 0,
    lineDurability: 100,
    unlocks: overrides.unlocks ?? unlockedMechanicsForTide(tide),
    initialFatigueBonus: 0,
    creatureMoves: [],
    current: { vx: 0, vy: 0, riptideCycleSec: null },
    physicsMod: createDefaultPhysicsMod(),
    ...overrides,
  };
};

const makeState = (
  overrides: Partial<V2ReelState> = {},
  config: V2ReelConfig = makeConfig(),
): V2ReelState => ({
  ...createV2ReelState(config, MID),
  ...overrides,
});

const stepInput = (overrides: Partial<V2ReelInput> = {}): V2ReelInput => ({
  pull: -1,
  ...overrides,
});

describe('progressive unlocks', () => {
  it('progressively unlocks mechanics from Tide 1 to Tide 9+', () => {
    expect(unlockedMechanicsForTide(0).jigging).toBe(false);
    expect(unlockedMechanicsForTide(1)).toEqual({
      jigging: true,
      depthAndSnags: false,
      heatAndSlack: false,
      currentsAndAnchor: false,
      lungeParryAndSonar: false,
      shockMove: false,
      inkAndHarpoon: false,
      mimicMove: false,
      riptideAndOverdrive: false,
    });
    expect(unlockedMechanicsForTide(2).depthAndSnags).toBe(true);
    expect(unlockedMechanicsForTide(2).heatAndSlack).toBe(false);
    expect(unlockedMechanicsForTide(5).lungeParryAndSonar).toBe(true);
    expect(unlockedMechanicsForTide(5).shockMove).toBe(false);
    expect(Object.values(unlockedMechanicsForTide(9)).every(Boolean)).toBe(true);
    expect(Object.values(unlockedMechanicsForTide(12)).every(Boolean)).toBe(true);

    expect(getNewlyUnlockedMechanicsForTide(4)).toEqual(['currentsAndAnchor']);
    expect(getNewlyUnlockedMechanicsForTide(10)).toEqual([]);
    expect(getMechanicRevealCaption('depthAndSnags')).toContain('Tide 2');
    expect(getMechanicRevealCaption(3)).toContain('Tide 3');
    expect(getMechanicRevealCaption(10)).toBeNull();
  });
});

describe('wait-phase ripple jigging', () => {
  it('lets idle players wait without misses or penalties', () => {
    let jig = createWaitJigState({ baseWaitMs: 1500, pulseIntervalMs: 500, pulseWindowMs: 200 });
    for (let i = 0; i < 6; i++) {
      jig = stepWaitJig(jig, 250);
    }
    expect(isWaitBiteReady(jig)).toBe(true);
    expect(jig.jigHits).toBe(0);
    expect(jig.jigMisses).toBe(0);
    expect(getWaitJigBonuses(jig)).toEqual({
      initialFatigueBonus: 0,
      rarityLuckBonus: 0,
      biteSpeedMultiplier: 1,
    });
  });

  it('speeds up bite and grants initial fatigue + luck on rhythmic taps without lengthening wait on off-beat', () => {
    let jig = createWaitJigState({ baseWaitMs: 2400, pulseIntervalMs: 600, pulseWindowMs: 200 });
    // Off-beat tap does not lengthen remainingWaitMs
    const beforeOff = jig.remainingWaitMs;
    const offRes = applyWaitJigTap(jig, MID);
    expect(offRes).toMatchObject({ hit: false, reason: 'off_beat' });
    expect(offRes.nextState.remainingWaitMs).toBe(beforeOff);
    expect(offRes.nextState.jigMisses).toBe(1);

    // Advance onto pulse 1 (600ms) and hit twice in a row
    jig = stepWaitJig(offRes.nextState, 200);
    jig = stepWaitJig(jig, 200);
    jig = stepWaitJig(jig, 200);
    const hit1 = applyWaitJigTap(jig, MID);
    expect(hit1.hit).toBe(true);
    expect(hit1.nextState.jigHits).toBe(1);
    expect(hit1.nextState.jigStreak).toBe(1);
    expect(hit1.nextState.remainingWaitMs).toBeLessThan(2400 - 600);

    // Double-tap on same pulse is safely ignored
    expect(applyWaitJigTap(hit1.nextState, MID)).toMatchObject({
      hit: false,
      reason: 'already_scored',
    });

    // Advance to pulse 2 (1200ms)
    jig = stepWaitJig(stepWaitJig(stepWaitJig(hit1.nextState, 200), 200), 200);
    const hit2 = applyWaitJigTap(jig, MID);
    expect(hit2.hit).toBe(true);
    expect(hit2.nextState.jigStreak).toBe(2);

    const bonuses = getWaitJigBonuses(hit2.nextState);
    expect(bonuses.initialFatigueBonus).toBeGreaterThan(0);
    expect(bonuses.rarityLuckBonus).toBeGreaterThan(0);
    expect(bonuses.biteSpeedMultiplier).toBeGreaterThan(1);
  });
});

describe('v2 reel physics core & fairness', () => {
  it('starts at START_PROGRESS=24, applies initialFatigueBonus, and never mutates input', () => {
    const config = makeConfig({ initialFatigueBonus: 0.2 });
    const state = createV2ReelState(config, MID);
    expect(state.progress).toBe(START_PROGRESS);
    expect(state.fatigue).toBeCloseTo(0.2);

    const frozen = Object.freeze(state);
    expect(stepV2Reel(frozen, 0, stepInput(), config, MID)).toBe(frozen);
    expect(stepV2Reel(frozen, -1, stepInput(), config, MID)).toBe(frozen);
    expect(stepV2Reel(frozen, Number.NaN, stepInput(), config, MID)).toBe(frozen);
    expect(stepV2Reel(frozen, 5, stepInput(), config, MID).elapsed).toBeCloseTo(0.1);
  });

  it('enforces 0.12s pump cooldown and 0.20s cooldown when holdToPump is enabled', () => {
    const config = makeConfig();
    const s0 = makeState({ elapsed: 1 }, config);
    const p1 = applyV2Pump(s0, -1, config);
    expect(p1.pumped).toBe(true);

    // At +0.11s -> blocked by 0.12s cooldown
    expect(
      applyV2Pump({ ...p1.nextState, elapsed: 1 + PUMP_COOLDOWN - 0.01 }, -1, config),
    ).toMatchObject({ pumped: false, reason: 'cooldown' });

    // At +0.13s -> succeeds normally, but blocked under holdToPump (0.20s)
    expect(
      applyV2Pump({ ...p1.nextState, elapsed: 1 + PUMP_COOLDOWN + 0.01 }, -1, config),
    ).toMatchObject({ pumped: true, reason: 'ok' });
    expect(
      applyV2Pump(
        { ...p1.nextState, elapsed: 1 + HOLD_PUMP_COOLDOWN - 0.02 },
        -1,
        config,
        { holdToPump: true },
      ),
    ).toMatchObject({ pumped: false, reason: 'cooldown' });
    expect(
      applyV2Pump(
        { ...p1.nextState, elapsed: 1 + HOLD_PUMP_COOLDOWN + 0.01 },
        -1,
        config,
        { holdToPump: true },
      ),
    ).toMatchObject({ pumped: true, reason: 'ok' });
  });

  it('grants 0.14s reversal grace and 0.10s pump input buffer', () => {
    const config = makeConfig();
    // Reversal completes -> sets reversalGraceRemaining = 0.14
    const flipped = stepV2Reel(
      makeState({ fishDir: 1, telegraphRemaining: 0.01, switchTimer: 0 }, config),
      DT,
      stepInput({ pull: 1 }),
      config,
      MID,
    );
    expect(flipped.fishDir).toBe(-1);
    expect(flipped.reversalGraceRemaining).toBeCloseTo(REVERSAL_GRACE_TIME, 2);

    // Pressing pump while still holding old pull (-1, now same dir as fish) during grace causes 0 slip
    const gracePump = applyV2Pump(flipped, -1, config);
    expect(gracePump).toMatchObject({ pumped: false, reason: 'grace' });
    expect(gracePump.nextState.wrongPumps).toBe(0);
    expect(gracePump.nextState.progress).toBe(flipped.progress);

    // Pump input buffer: press pump during cooldown (0.05s before ready), then tick forward
    let bufState = makeState({ elapsed: 1.0, lastPumpElapsed: 0.94 }, config);
    bufState = stepV2Reel(bufState, DT, stepInput({ pull: -1, pumpPressed: true }), config, MID);
    expect(bufState.bufferedPumpRemaining).toBeCloseTo(PUMP_BUFFER_TIME - DT, 1);
    expect(bufState.validPumps).toBe(0);

    // Step across cooldown threshold without re-pressing pump -> buffer auto-fires!
    for (let i = 0; i < 4; i++) {
      bufState = stepV2Reel(bufState, DT, stepInput({ pull: -1, pumpPressed: false }), config, MID);
    }
    expect(bufState.validPumps).toBe(1);
    expect(bufState.bufferedPumpRemaining).toBe(0);
  });

  it('never shortens the 0.18s turn warning across all 10 behaviors', () => {
    const behaviors: V2ReelBehavior[] = [
      'calm',
      'heavy',
      'darting',
      'thrashing',
      'erratic',
      'burst',
      'pendulum',
      'phase_shift',
      'surging',
      'sinking',
    ];

    for (const behavior of behaviors) {
      const config = makeConfig({
        tide: 9,
        difficulty: 10,
        behavior,
        physicsMod: { ...createDefaultPhysicsMod(), telegraphAddSec: -0.1 }, // hostile patch cannot shorten 0.18s!
      });
      let state = createV2ReelState(config, MID);
      let telegraphDuration = 0;
      let reversals = 0;

      for (let i = 0; i < 900; i++) {
        const next = stepV2Reel(
          { ...state, progress: 50 },
          DT,
          stepInput({ pull: 0 }),
          config,
          () => 0.99, // suppress feints (rng >= 0.35)
        );
        expect(next.fishX).toBeGreaterThanOrEqual(MIN_X);
        expect(next.fishX).toBeLessThanOrEqual(MAX_X);
        expect(next.fishY).toBeGreaterThanOrEqual(MIN_Y);
        expect(next.fishY).toBeLessThanOrEqual(MAX_Y);
        if (next.fishDir !== state.fishDir) {
          expect(telegraphDuration).toBeGreaterThanOrEqual(TELEGRAPH_TIME - DT);
          reversals += 1;
        }
        telegraphDuration = next.telegraphRemaining > 0 ? telegraphDuration + DT : 0;
        state = next;
      }
      expect(reversals).toBeGreaterThan(2);
    }
  });
});

describe('progressive Tide 2..9+ layers & skills', () => {
  it('Tide 2+: supports W/S and pointer 2D depth steering and SnagBand avoidance', () => {
    const config = makeConfig({ tide: 2 });
    let s = makeState({ lineY: 0.5, fishY: 0.5 }, config);
    s = stepV2Reel(s, 0.1, stepInput({ depthInput: 1 }), config, MID);
    expect(s.lineY).toBeGreaterThan(0.5);

    s = stepV2Reel(s, 0.1, stepInput({ pointerDepthY: 0.2 }), config, MID);
    expect(s.lineY).toBeLessThan(0.56);

    // SnagBand overlap reduces pump gain and increments snaggedPumps
    const snaggedState = makeState(
      {
        fishX: 0.5,
        lineY: 0.5,
        fishY: 0.5,
        snagBands: [
          { id: 1, x: 0.5, y: 0.5, rx: 0.15, ry: 0.12, vx: 0, vy: 0, phase: 'active', timer: 2 },
        ],
        inSnagZone: true,
      },
      config,
    );
    const snaggedPump = applyV2Pump(snaggedState, -1, config);
    expect(snaggedPump.pumped).toBe(true);
    expect(snaggedPump.nextState.snaggedPumps).toBe(1);
    const cleanPump = applyV2Pump(makeState({ fishY: 0.5, lineY: 0.5 }, config), -1, config);
    expect(snaggedPump.nextState.progress).toBeLessThan(cleanPump.nextState.progress);
    expect(computeDepthAlignment(makeState({ fishY: 0.2, lineY: 0.8 }, config), config)).toBeLessThan(0.2);
  });

  it('Tide 3+: builds Line Heat, cools on slack, rewards Hot Drag sweet-spot, and overheats at 1.0', () => {
    const config = makeConfig({ tide: 3 });
    let s = makeState({ lineHeat: 0.2 }, config);

    // Brake builds heat faster than slack cools
    const braked = stepV2Reel(s, 0.1, stepInput({ pull: -1, brakeHeld: true }), config, MID);
    expect(braked.lineHeat).toBeGreaterThan(0.2);
    const slacked = stepV2Reel(braked, 0.1, stepInput({ pull: 0, brakeHeld: false }), config, MID);
    expect(slacked.lineHeat).toBeLessThan(braked.lineHeat);

    // Hot Drag zone (0.65..0.90) boosts pump gain
    const normalState = makeState({ lineHeat: 0.2 }, config);
    const hotState = makeState({ lineHeat: 0.75 }, config);
    expect(isInHotDragZone(hotState, config)).toBe(true);
    expect(applyV2Pump(hotState, -1, config).nextState.progress).toBeGreaterThan(
      applyV2Pump(normalState, -1, config).nextState.progress,
    );

    // Overheat locks pumps until cooldown finishes
    const overheated = applyV2Pump(makeState({ lineHeat: 0.96 }, config), -1, config).nextState;
    expect(overheated.overheatRemaining).toBeGreaterThan(0);
    expect(
      applyV2Pump({ ...overheated, elapsed: overheated.elapsed + 0.3 }, -1, config),
    ).toMatchObject({ pumped: false, reason: 'overheated' });
  });

  it('Tide 4+: applies Weather Currents and Anchor skill locks progress floor', () => {
    const config = makeConfig({
      tide: 4,
      current: { vx: 0.15, vy: 0.12, riptideCycleSec: null },
    });
    const base = makeState({ lineY: 0.5, progress: 40 }, config);
    const drifted = stepV2Reel(base, 0.1, stepInput({ pull: 0 }), config, MID);
    expect(drifted.lineY).toBeGreaterThan(0.5);
    expect(drifted.progress).toBeLessThan(40);

    // Anchor skill freezes current & protects anchorFloorProgress
    const anchored = triggerTackleSkill(base, 'anchor', config);
    expect(anchored.activated).toBe(true);
    expect(anchored.nextState.anchorFloorProgress).toBe(40);
    const held = stepV2Reel(anchored.nextState, 0.1, stepInput({ pull: 1 }), config, MID);
    expect(held.progress).toBeGreaterThanOrEqual(40);
    expect(held.currentVx).toBe(0);
  });

  it('Tide 5+: Predator Lunge Parries stun fish and Sonar clears ink/mimic & reveals feint', () => {
    const config = makeConfig({ tide: 5, creatureMoves: ['ink', 'mimic'] });
    const windupState = makeState(
      {
        lunge: {
          phase: 'windup',
          cooldownTimer: 0,
          windupRemaining: 0.4,
          stunRemaining: 0,
          lungeDir: 1,
          parryWhiffRemaining: 0,
        },
      },
      config,
    );
    const parried = stepV2Reel(windupState, DT, stepInput({ parryPressed: true }), config, MID);
    expect(parried.lunge.phase).toBe('stunned');
    expect(parried.parryCount).toBe(1);
    expect(parried.parrySeq).toBe(1);
    expect(parried.progress).toBeGreaterThan(START_PROGRESS + 5);

    // Unparried lunge damages progress
    const unparried = stepV2Reel(
      { ...windupState, lunge: { ...windupState.lunge, windupRemaining: 0.01 } },
      DT,
      stepInput({ pull: -1, parryPressed: false }),
      config,
      MID,
    );
    expect(unparried.lunge.phase).toBe('idle');
    expect(unparried.progress).toBeLessThan(START_PROGRESS);

    // Sonar clears ink, mimic decoy, and reveals feints
    const murkyState = makeState(
      {
        telegraphRemaining: 0.15,
        telegraphKind: 'feint',
        move: {
          activeKind: 'mimic',
          cooldownTimer: 0,
          phase: 'active',
          phaseRemaining: 1,
          shockStunRemaining: 0,
          inkRemaining: 2,
          mimicDecoyX: 0.8,
        },
      },
      config,
    );
    const sonared = triggerTackleSkill(murkyState, 'sonar', config).nextState;
    expect(sonared.move.inkRemaining).toBe(0);
    expect(sonared.move.mimicDecoyX).toBeNull();
    expect(sonared.telegraphKind).toBe('real');
  });

  it('Tide 6+: Electric Shock stuns active pulls, spares neutral pull, and can be parried in telegraph', () => {
    const config = makeConfig({ tide: 6, creatureMoves: ['shock'] });
    const shockActive = makeState(
      {
        move: {
          activeKind: 'shock',
          cooldownTimer: 0,
          phase: 'active',
          phaseRemaining: 0.4,
          shockStunRemaining: 0,
          inkRemaining: 0,
          mimicDecoyX: null,
        },
      },
      config,
    );

    const shocked = stepV2Reel(shockActive, DT, stepInput({ pull: -1 }), config, MID);
    expect(shocked.move.shockStunRemaining).toBeGreaterThan(0);
    expect(shocked.shockSeq).toBe(1);
    expect(applyV2Pump({ ...shocked, elapsed: shocked.elapsed + 0.2 }, -1, config)).toMatchObject({
      pumped: false,
      reason: 'shocked',
    });

    // Neutral pull avoids stun
    const dodged = stepV2Reel(shockActive, DT, stepInput({ pull: 0 }), config, MID);
    expect(dodged.move.shockStunRemaining).toBe(0);

    // Parry during shock telegraph cancels it
    const telegraphShock = makeState(
      {
        move: { ...shockActive.move, phase: 'telegraph', phaseRemaining: 0.5 },
      },
      config,
    );
    const grounded = stepV2Reel(telegraphShock, DT, stepInput({ parryPressed: true }), config, MID);
    expect(grounded.move.phase).toBe('idle');
    expect(grounded.parryCount).toBe(1);
  });

  it('Tide 7+: Ink Cloud triggers inkSeq and Harpoon pins fish with progress burst', () => {
    const config = makeConfig({ tide: 7, creatureMoves: ['ink'] });
    const inkTele = makeState(
      {
        move: {
          activeKind: 'ink',
          cooldownTimer: 0,
          phase: 'telegraph',
          phaseRemaining: 0.01,
          shockStunRemaining: 0,
          inkRemaining: 0,
          mimicDecoyX: null,
        },
      },
      config,
    );
    const inked = stepV2Reel(inkTele, DT, stepInput({ pull: -1 }), config, MID);
    expect(inked.move.inkRemaining).toBeGreaterThan(0);
    expect(inked.inkSeq).toBe(1);

    const harpooned = triggerTackleSkill(inked, 'harpoon', config);
    expect(harpooned.activated).toBe(true);
    expect(harpooned.nextState.pinRemaining).toBe(2);
    expect(harpooned.nextState.progress).toBeGreaterThan(inked.progress + 10);
  });

  it('Tide 8+: Mimic Feint holds fishDir and increments feintReadCount when player keeps counter-pull', () => {
    const config = makeConfig({ tide: 8, creatureMoves: ['mimic'] });
    // Roll feint telegraph (rng < 0.35 -> 0.1)
    const feintStart = stepV2Reel(
      makeState({ switchTimer: 0.01, telegraphRemaining: 0 }, config),
      DT,
      stepInput({ pull: -1 }),
      config,
      () => 0.1,
    );
    expect(feintStart.telegraphKind).toBe('feint');

    // Finish feint while holding counter-pull (-1) -> direction stays +1 & feintReadCount increments
    const feintEnd = stepV2Reel(
      { ...feintStart, telegraphRemaining: 0.01 },
      DT,
      stepInput({ pull: -1 }),
      config,
      MID,
    );
    expect(feintEnd.fishDir).toBe(1);
    expect(feintEnd.feintReadCount).toBe(1);
  });

  it('Tide 9+: Riptide cycles currents and Steam Parry vents high Heat into Overdrive', () => {
    const config = makeConfig({
      tide: 9,
      current: { vx: 0.1, vy: 0.05, riptideCycleSec: 5 },
    });
    const preRiptide = makeState({ riptideTimer: 0.01 }, config);
    const tele = stepV2Reel(preRiptide, DT, stepInput({ pull: -1 }), config, MID);
    expect(tele.riptideTelegraphRemaining).toBeGreaterThan(0);

    const flippedCurrent = stepV2Reel(
      { ...tele, riptideTelegraphRemaining: 0.01 },
      DT,
      stepInput({ pull: -1 }),
      config,
      MID,
    );
    expect(flippedCurrent.currentVx).toBeLessThan(0);

    // Steam Parry at Hot Drag vents heat and boosts progress
    const hot = makeState({ lineHeat: HOT_DRAG_MIN + 0.1, overheatRemaining: 0 }, config);
    const steamParried = stepV2Reel(hot, DT, stepInput({ parryPressed: true }), config, MID);
    expect(steamParried.lineHeat).toBeLessThan(hot.lineHeat);
    expect(steamParried.parryCount).toBe(1);
    expect(steamParried.progress).toBeGreaterThan(hot.progress);
  });
});

describe('multi-stage Champions, line wear, sweet streak & UI snapshot', () => {
  it('resets across Champion stages before marking caught on final stage', () => {
    const config = makeConfig({
      tide: 7,
      isChampion: true,
      championStages: ['calm', 'surging', 'thrashing'],
    });
    const s0 = makeState({ progress: 96, lineHeat: 0.8 }, config);
    expect(s0.totalStages).toBe(3);

    const stage1Break = applyV2Pump(s0, -1, config).nextState;
    expect(stage1Break.outcome).toBe('active');
    expect(stage1Break.stageIndex).toBe(1);
    expect(stage1Break.stageBreakSeq).toBe(1);
    expect(stage1Break.progress).toBe(38);
    expect(stage1Break.lineHeat).toBeCloseTo(0.58);

    const stage2Break = applyV2Pump(
      { ...stage1Break, progress: 96, elapsed: stage1Break.elapsed + 0.5 },
      -1,
      config,
    ).nextState;
    expect(stage2Break.outcome).toBe('active');
    expect(stage2Break.stageIndex).toBe(2);
    expect(stage2Break.stageBreakSeq).toBe(2);

    const caught = applyV2Pump(
      { ...stage2Break, progress: 96, elapsed: stage2Break.elapsed + 0.5 },
      -1,
      config,
    ).nextState;
    expect(caught.outcome).toBe('caught');
    expect(caught.progress).toBe(100);
  });

  it('computes line wear, sweet streak (0..10), bailout, and V2ReelLiveState', () => {
    const config = makeConfig({ tide: 5, difficulty: 4, creatureMoves: ['shock'] });
    const cleanCaught = makeState(
      { outcome: 'caught', totalTime: 10, counterPullTime: 10, validPumps: 12, parryCount: 2 },
      config,
    );
    const messySnapped = makeState(
      { outcome: 'snapped', wrongPumps: 5, snaggedPumps: 3, railContactSec: 4 },
      config,
    );

    expect(computeV2LineWear(cleanCaught, config)).toBeLessThan(computeV2LineWear(messySnapped, config));
    expect(computeV2SweetStreak(cleanCaught)).toBe(10);
    expect(computeV2SweetStreak(makeState({}, config))).toBe(0);

    const bailed = bailV2Reel(makeState({}, config));
    expect(bailed.outcome).toBe('bailed');
    expect(computeV2LineWear(bailed, config)).toBeGreaterThan(0);

    const live = toV2ReelLiveState(
      makeState({ telegraphRemaining: 0.1, lineHeat: 0.7 }, makeConfig({ tide: 3 })),
      -1,
      makeConfig({ tide: 3 }),
      true,
    );
    expect(live).toMatchObject({
      fishDir: 1,
      playerPull: -1,
      brakeActive: true,
      counterPulling: true,
      telegraphing: true,
      overheated: false,
    });
  });
});
