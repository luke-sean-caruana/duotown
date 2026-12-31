import { describe, expect, it } from 'vitest';
import type { V2ReelBehavior } from '../../types/ids';
import type { V2ReelConfig, V2ReelState } from '../../types/state';
import { createDefaultPhysicsMod } from '../../core/modifiers';
import {
  BRAKE_COOL_RATE,
  BRAKE_DRAIN_MULT,
  HOLD_PUMP_COOLDOWN,
  HOT_DRAG_FATIGUE_MULT,
  HOT_DRAG_MAX,
  HOT_DRAG_MIN,
  HOT_DRAG_PUMP_MULT,
  LUNGE_WINDUP_TIME,
  MAX_X,
  MAX_Y,
  MIN_X,
  MIN_Y,
  PARRY_WHIFF_LOCKOUT,
  PUMP_BUFFER_TIME,
  PUMP_COOLDOWN,
  PUMP_HEAT,
  REVERSAL_GRACE_TIME,
  START_PROGRESS,
  STEAM_PARRY_MIN_HEAT,
  TELEGRAPH_TIME,
  applyV2Pump,
  bailV2Reel,
  computeDepthAlignment,
  computeV2LineWear,
  computeV2SweetStreak,
  createV2ReelState,
  getInkWipeBoost,
  isFeintExposed,
  isInHotDragZone,
  isSteamParryReady,
  stepV2Reel,
  toV2ReelLiveState,
  triggerTackleSkill,
  type V2ReelInput,
} from '../reelPhysics';
import {
  MECHANIC_REVEAL_CAPTIONS,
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

  it('shows the Brake key and the actual Hot Drag range', () => {
    expect([HOT_DRAG_MIN, HOT_DRAG_MAX]).toEqual([0.6, 0.9]);
    expect(MECHANIC_REVEAL_CAPTIONS.heatAndSlack).toContain('Brake [Shift]');
    expect(MECHANIC_REVEAL_CAPTIONS.heatAndSlack).toContain('60–90%');
  });

  it('names the real Tackle Skill keys Q/E/R in reveal captions (never 1/2/3)', () => {
    expect(MECHANIC_REVEAL_CAPTIONS.currentsAndAnchor).toContain('Anchor [Q]');
    expect(MECHANIC_REVEAL_CAPTIONS.lungeParryAndSonar).toContain('Sonar [E]');
    expect(MECHANIC_REVEAL_CAPTIONS.inkAndHarpoon).toContain('Harpoon [R]');
    for (const caption of Object.values(MECHANIC_REVEAL_CAPTIONS)) {
      expect(caption).not.toMatch(/\[[123]\]/);
    }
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
  it('starts at START_PROGRESS=22, applies initialFatigueBonus, and never mutates input', () => {
    expect(START_PROGRESS).toBe(22);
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

  it('Tide 3+: Brake cools Line Heat, pumps heat gently, rewards Hot Drag, and overheats at 1.0', () => {
    const config = makeConfig({ tide: 3 });
    const s = makeState({ lineHeat: 0.5 }, config);

    // Brake cools the line (never heats it)
    const braked = stepV2Reel(s, 0.1, stepInput({ pull: -1, brakeHeld: true }), config, MID);
    expect(braked.lineHeat).toBeCloseTo(0.5 - BRAKE_COOL_RATE * 0.1, 5);
    // Counter-pull without brake warms the line
    const pulled = stepV2Reel(s, 0.1, stepInput({ pull: -1 }), config, MID);
    expect(pulled.lineHeat).toBeGreaterThan(0.5);

    // Hot Drag zone (0.60..0.90) boosts pump gain
    const normalState = makeState({ lineHeat: 0.2 }, config);
    const hotState = makeState({ lineHeat: 0.75 }, config);
    expect(isInHotDragZone(hotState, config)).toBe(true);
    expect(isInHotDragZone(makeState({ lineHeat: HOT_DRAG_MIN }, config), config)).toBe(true);
    expect(applyV2Pump(hotState, -1, config).nextState.progress).toBeGreaterThan(
      applyV2Pump(normalState, -1, config).nextState.progress,
    );

    // Overheat locks pumps until cooldown finishes
    const overheated = applyV2Pump(makeState({ lineHeat: 0.97 }, config), -1, config).nextState;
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

  it('Tide 5+: Predator Lunge Parries stun fish and Sonar clears ink/mimic & exposes feint', () => {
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

    // Sonar clears ink and mimic decoy, and exposes (never converts) the feint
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
    expect(sonared.telegraphKind).toBe('feint');
    expect(isFeintExposed(sonared)).toBe(true);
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

    // Steam Parry during an overheat surge vents heat, clears overheat, and boosts progress
    const surging = makeState({ lineHeat: 0.92, overheatRemaining: 1.0 }, config);
    expect(isSteamParryReady(surging, config)).toBe(true);
    const steamParried = stepV2Reel(surging, DT, stepInput({ parryPressed: true }), config, MID);
    expect(steamParried.lineHeat).toBeLessThan(surging.lineHeat - 0.3);
    expect(steamParried.overheatRemaining).toBe(0);
    expect(steamParried.parryCount).toBe(1);
    expect(steamParried.progress).toBeGreaterThan(surging.progress);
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
    expect(stage1Break.lineHeat).toBeCloseTo(0.8 + PUMP_HEAT - 0.3);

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

describe('Audit 2 fixes: heat & brake, parry, hold-to-pump, sonar, steam, ink, pacing', () => {
  it('Brake cools the line and slows passive drain; pumps add only PUMP_HEAT (brake adds none)', () => {
    const config = makeConfig({ tide: 3 });
    const s = makeState({ lineHeat: 0.7, progress: 50 }, config);

    const braked = stepV2Reel(s, 0.1, stepInput({ pull: -1, brakeHeld: true }), config, MID);
    const free = stepV2Reel(s, 0.1, stepInput({ pull: -1 }), config, MID);
    expect(braked.lineHeat).toBeCloseTo(0.7 - BRAKE_COOL_RATE * 0.1, 5);
    expect(braked.lineHeat).toBeLessThan(s.lineHeat);
    expect(free.lineHeat).toBeGreaterThan(s.lineHeat);
    const brakedLoss = s.progress - braked.progress;
    const freeLoss = s.progress - free.progress;
    expect(brakedLoss).toBeGreaterThan(0);
    expect(brakedLoss / freeLoss).toBeCloseTo(BRAKE_DRAIN_MULT, 5);

    // Brake also cools while slacking or pulling with the fish
    expect(stepV2Reel(s, 0.1, stepInput({ pull: 1, brakeHeld: true }), config, MID).lineHeat).toBeLessThan(0.7);

    const pumped = applyV2Pump(makeState({ lineHeat: 0.2 }, config), -1, config);
    const brakePumped = applyV2Pump(makeState({ lineHeat: 0.2 }, config), -1, config, { brakeHeld: true });
    expect(PUMP_HEAT).toBeCloseTo(0.045);
    expect(pumped.nextState.lineHeat).toBeCloseTo(0.2 + PUMP_HEAT, 5);
    expect(brakePumped.nextState.lineHeat).toBeCloseTo(0.2 + PUMP_HEAT, 5);
  });

  it('Hot Drag (0.60..0.90) grants +15% pump gain and +20% fatigue gain', () => {
    const config = makeConfig({ tide: 3 });
    const cold = makeState({ lineHeat: 0.3, progress: 40 }, config);
    const hot = makeState({ lineHeat: 0.7, progress: 40 }, config);
    expect(isInHotDragZone(makeState({ lineHeat: HOT_DRAG_MAX + 0.01 }, config), config)).toBe(false);

    const coldPump = applyV2Pump(cold, -1, config).nextState;
    const hotPump = applyV2Pump(hot, -1, config).nextState;
    expect((hotPump.progress - 40) / (coldPump.progress - 40)).toBeCloseTo(HOT_DRAG_PUMP_MULT, 5);
    expect(hotPump.fatigue / coldPump.fatigue).toBeCloseTo(HOT_DRAG_FATIGUE_MULT, 5);
    expect(HOT_DRAG_PUMP_MULT).toBeCloseTo(1.15);
    expect(HOT_DRAG_FATIGUE_MULT).toBeCloseTo(1.2);
  });

  it('lets a player hold Hot Drag for several seconds by feathering Brake while pumping', () => {
    const config = makeConfig({ tide: 3 });
    let s = makeState({ lineHeat: 0.72 }, config);
    let lastPump = -1;
    for (let i = 0; i < 4 * 60; i++) {
      const pumpPressed = s.elapsed - lastPump >= 0.2;
      if (pumpPressed) lastPump = s.elapsed;
      s = stepV2Reel(
        { ...s, progress: 50 },
        DT,
        stepInput({
          pull: (-s.fishDir) as -1 | 1,
          brakeHeld: s.lineHeat > 0.8,
          pumpPressed,
        }),
        config,
        MID,
      );
      expect(s.overheatRemaining).toBe(0);
      expect(isInHotDragZone(s, config)).toBe(true);
    }
    expect(s.validPumps).toBeGreaterThan(15);
  });

  it('Tide 5: a parry whiff locks out for only 0.20s so a slightly early press can still parry a 0.58s lunge', () => {
    expect(PARRY_WHIFF_LOCKOUT).toBeCloseTo(0.2);
    expect(PARRY_WHIFF_LOCKOUT).toBeLessThan(LUNGE_WINDUP_TIME / 2);

    const config = makeConfig({ tide: 5 });
    let s = makeState(
      {
        lunge: {
          phase: 'idle',
          cooldownTimer: 0.08,
          windupRemaining: 0,
          stunRemaining: 0,
          lungeDir: 1,
          parryWhiffRemaining: 0,
        },
      },
      config,
    );
    // Early press whiffs (nothing to parry yet)
    s = stepV2Reel(s, DT, stepInput({ parryPressed: true }), config, MID);
    expect(s.parryCount).toBe(0);
    expect(s.lunge.parryWhiffRemaining).toBeCloseTo(PARRY_WHIFF_LOCKOUT, 5);

    // Wait out the lockout; the lunge winds up meanwhile
    for (let i = 0; i < 13; i++) {
      s = stepV2Reel(s, DT, stepInput(), config, MID);
    }
    expect(s.lunge.parryWhiffRemaining).toBe(0);
    expect(s.lunge.phase).toBe('windup');
    expect(s.lunge.windupRemaining).toBeGreaterThan(0.2);

    // Second press still lands before the lunge strikes
    const parried = stepV2Reel(s, DT, stepInput({ parryPressed: true }), config, MID);
    expect(parried.lunge.phase).toBe('stunned');
    expect(parried.parryCount).toBe(1);
  });

  it('reports the charge of the most imminent warning to the canvas', () => {
    const config = makeConfig({ tide: 9, creatureMoves: ['shock'] });
    const state = makeState({ riptideTelegraphRemaining: 0.4 }, config);
    expect(toV2ReelLiveState(state, 0, config).warningProgress).toBeCloseTo(0.5);
    state.move = { ...state.move, phase: 'telegraph', activeKind: 'shock', phaseRemaining: 0.175 };
    expect(toV2ReelLiveState(state, 0, config).warningProgress).toBeCloseTo(0.75);
  });

  it('buffers the first held press until exactly 0.20s without charging for a wrong pull', () => {
    expect(HOLD_PUMP_COOLDOWN).toBe(0.2);
    const config = makeConfig({ tide: 3 });
    const start = makeState({ elapsed: 1.10, lastPumpElapsed: 1, progress: 40 }, config);
    const held = stepInput({ holdToPump: true });
    const queued = stepV2Reel(start, 0.05, { ...held, pumpPressed: true }, config, MID);
    expect(queued.bufferedPumpRemaining).toBe(PUMP_BUFFER_TIME);
    expect(queued.validPumps).toBe(0);
    // Subsequent frames may omit the option supplied on the original press.
    const early = stepV2Reel(queued, 0.04, stepInput(), config, MID);
    expect(early.validPumps).toBe(0);
    const fired = stepV2Reel(queued, 0.05, stepInput(), config, MID);
    expect(fired.validPumps).toBe(1);
    expect(fired.bufferedPumpRemaining).toBe(0);

    const wrong = stepV2Reel(queued, 0.05, { ...held, pull: 1 }, config, MID);
    const idle = stepV2Reel({ ...queued, bufferedPumpRemaining: 0 }, 0.05, { ...held, pull: 1 }, config, MID);
    expect(wrong.wrongPumps).toBe(0);
    expect(wrong.progress).toBe(idle.progress);
    expect(wrong.lineHeat).toBe(idle.lineHeat);
  });

  it('Hold-to-Pump on a wrong or neutral pull is skipped without slip, heat, or wrongPumps', () => {
    const config = makeConfig({ tide: 3 });
    const s = makeState({ lineHeat: 0.4, progress: 40, elapsed: 2 }, config);

    for (const pull of [1, 0] as const) {
      const held = applyV2Pump(s, pull, config, { holdToPump: true });
      expect(held).toMatchObject({ pumped: false, reason: 'wrong_dir' });
      expect(held.nextState).toBe(s);
      expect(held.nextState.progress).toBe(40);
      expect(held.nextState.lineHeat).toBe(0.4);
      expect(held.nextState.wrongPumps).toBe(0);
    }

    // Manual tap on the wrong direction still costs a slip
    const tapped = applyV2Pump(s, 1, config);
    expect(tapped.nextState.wrongPumps).toBe(1);
    expect(tapped.nextState.progress).toBeLessThan(40);

    // Through the full step loop as well
    const stepped = stepV2Reel(
      s,
      DT,
      stepInput({ pull: 1, pumpPressed: true, holdToPump: true }),
      config,
      MID,
    );
    expect(stepped.wrongPumps).toBe(0);
    expect(stepped.bufferedPumpRemaining).toBe(0);
  });

  it('Sonar exposes a Mimic feint (no forced reversal) and the live state only reveals feints under Sonar', () => {
    const config = makeConfig({ tide: 8, creatureMoves: ['mimic'] });
    const feinting = makeState(
      {
        telegraphRemaining: 0.1,
        telegraphKind: 'feint',
        move: {
          activeKind: 'mimic',
          cooldownTimer: 0,
          phase: 'active',
          phaseRemaining: 1.5,
          shockStunRemaining: 0,
          inkRemaining: 0,
          mimicDecoyX: 0.3,
        },
      },
      config,
    );

    // Hidden without Sonar: reads like a real turn
    const hiddenLive = toV2ReelLiveState(feinting, -1, config);
    expect(isFeintExposed(feinting)).toBe(false);
    expect(hiddenLive.feintExposed).toBe(false);
    expect(hiddenLive.telegraphKind).toBe('real');

    // Sonar pulse exposes it
    const sonared = triggerTackleSkill(feinting, 'sonar', config);
    expect(sonared.activated).toBe(true);
    expect(sonared.nextState.telegraphKind).toBe('feint');
    const exposedLive = toV2ReelLiveState(sonared.nextState, -1, config);
    expect(exposedLive.feintExposed).toBe(true);
    expect(exposedLive.telegraphKind).toBe('feint');
    expect(exposedLive.mimicDecoyX).toBeNull();

    // Holding counter-pull through the exposed feint: fish never turns, read is credited
    let s = sonared.nextState;
    for (let i = 0; i < 10 && s.telegraphRemaining > 0; i++) {
      s = stepV2Reel(s, DT, stepInput({ pull: -1 }), config, MID);
    }
    expect(s.telegraphRemaining).toBe(0);
    expect(s.fishDir).toBe(1);
    expect(s.feintReadCount).toBe(1);
    expect(s.reversalGraceRemaining).toBe(0);

    // Sonar pressed via the step input exposes it too
    const viaInput = stepV2Reel(feinting, DT, stepInput({ skillPressed: 'sonar' }), config, MID);
    expect(viaInput.telegraphKind).toBe('feint');
    expect(toV2ReelLiveState(viaInput, -1, config).feintExposed).toBe(true);
  });

  it('Steam Parry only signals at heat >= 0.65 during a lunge windup or overheat surge (Tide 9+)', () => {
    const config = makeConfig({ tide: 9 });
    const windup = {
      phase: 'windup' as const,
      cooldownTimer: 0,
      windupRemaining: 0.4,
      stunRemaining: 0,
      lungeDir: 1 as const,
      parryWhiffRemaining: 0,
    };

    // Plain Hot Drag: no Parry Now spam, and a press just whiffs
    const hotDrag = makeState({ lineHeat: 0.78 }, config);
    expect(isSteamParryReady(hotDrag, config)).toBe(false);
    const live = toV2ReelLiveState(hotDrag, -1, config);
    expect(live.steamParryReady).toBe(false);
    expect(live.parryWindowOpen).toBe(false);
    const whiff = stepV2Reel(hotDrag, DT, stepInput({ parryPressed: true }), config, MID);
    expect(whiff.parryCount).toBe(0);
    expect(whiff.lunge.parryWhiffRemaining).toBeCloseTo(PARRY_WHIFF_LOCKOUT, 5);

    // Hot + lunge windup: steam-boosted lunge parry
    const hotWindup = makeState({ lineHeat: 0.78, lunge: windup }, config);
    expect(toV2ReelLiveState(hotWindup, -1, config).steamParryReady).toBe(true);
    const coldWindup = makeState({ lineHeat: STEAM_PARRY_MIN_HEAT - 0.1, lunge: windup }, config);
    expect(isSteamParryReady(coldWindup, config)).toBe(false);
    const steamLunge = stepV2Reel(hotWindup, DT, stepInput({ parryPressed: true }), config, MID);
    const plainLunge = stepV2Reel(coldWindup, DT, stepInput({ parryPressed: true }), config, MID);
    expect(steamLunge.lunge.phase).toBe('stunned');
    expect(steamLunge.progress).toBeGreaterThan(plainLunge.progress + 4);
    expect(steamLunge.lineHeat).toBeLessThan(hotWindup.lineHeat - 0.3);

    // Overheat surge: ready
    expect(isSteamParryReady(makeState({ lineHeat: 0.9, overheatRemaining: 1 }, config), config)).toBe(true);

    // Below Tide 9: never steam ready
    const tide8 = makeConfig({ tide: 8 });
    expect(isSteamParryReady(makeState({ lineHeat: 0.9, overheatRemaining: 1 }, tide8), tide8)).toBe(false);
  });

  it('rapid A/D flips during Ink Cloud build inkWipeBoost and shave ink faster', () => {
    const config = makeConfig({ tide: 7 });
    const inked = makeState(
      {
        move: {
          activeKind: null,
          cooldownTimer: 99,
          phase: 'idle',
          phaseRemaining: 0,
          shockStunRemaining: 0,
          inkRemaining: 3,
          mimicDecoyX: null,
        },
      },
      config,
    );

    let held = inked;
    let wiggled = inked;
    let peakBoost = 0;
    for (let i = 0; i < 30; i++) {
      held = stepV2Reel(held, DT, stepInput({ pull: -1 }), config, MID);
      const pull: -1 | 1 = Math.floor(i / 3) % 2 === 0 ? -1 : 1;
      wiggled = stepV2Reel(wiggled, DT, stepInput({ pull }), config, MID);
      peakBoost = Math.max(peakBoost, getInkWipeBoost(wiggled));
    }
    expect(held.move.inkRemaining).toBeCloseTo(3 - 30 * DT, 3);
    expect(getInkWipeBoost(held)).toBe(0);
    expect(peakBoost).toBeGreaterThan(0.3);
    expect(wiggled.move.inkRemaining).toBeLessThan(held.move.inkRemaining - 0.4);
    expect(toV2ReelLiveState(wiggled, 1, config).inkWipeBoost).toBeGreaterThan(0);

    // No ink, no boost
    const clear = stepV2Reel(
      stepV2Reel(makeState({}, config), DT, stepInput({ pull: -1 }), config, MID),
      DT,
      stepInput({ pull: 1 }),
      config,
      MID,
    );
    expect(getInkWipeBoost(clear)).toBe(0);
  });

  it('calibrates Tide 1-10 fights to roughly 6-9s for a steady mid-skill player', () => {
    const behaviors: V2ReelBehavior[] = ['calm', 'darting', 'burst', 'surging', 'sinking'];
    let total = 0;
    let fights = 0;
    let caught = 0;
    for (let tide = 1; tide <= 10; tide++) {
      for (let k = 0; k < behaviors.length; k++) {
        let seed = tide * 97 + k * 13 + 1;
        const rng = () => {
          seed = (seed * 16807) % 2147483647;
          return seed / 2147483647;
        };
        const config = makeConfig({
          tide,
          difficulty: Math.max(1, tide * 0.9),
          behavior: behaviors[k],
          current: { vx: 0.03, vy: 0.02, riptideCycleSec: tide >= 9 ? 5 : null },
        });
        let s = createV2ReelState(config, rng);
        let seenDir = s.fishDir;
        let react = 0;
        let lastPump = -1;
        let braking = false;
        while (s.outcome === 'active' && s.totalTime < 60) {
          if (s.fishDir !== seenDir) {
            react += DT;
            if (react >= 0.18) {
              seenDir = s.fishDir;
              react = 0;
            }
          }
          const pumpPressed = s.elapsed - lastPump >= 0.24;
          if (pumpPressed) lastPump = s.elapsed;
          if (s.lineHeat > 0.84) braking = true;
          if (s.lineHeat < 0.7) braking = false;
          const dy = s.fishY - s.lineY;
          s = stepV2Reel(
            s,
            DT,
            {
              pull: (-seenDir) as -1 | 1,
              depthInput: Math.abs(dy) > 0.06 ? (dy > 0 ? 1 : -1) : 0,
              brakeHeld: config.unlocks.heatAndSlack && braking,
              pumpPressed,
              parryPressed: s.lunge.phase === 'windup' && s.lunge.windupRemaining < 0.35,
            },
            config,
            rng,
          );
        }
        total += s.totalTime;
        fights += 1;
        if (s.outcome === 'caught') caught += 1;
      }
    }
    const avg = total / fights;
    expect(avg).toBeGreaterThanOrEqual(6);
    expect(avg).toBeLessThanOrEqual(9);
    expect(caught / fights).toBeGreaterThan(0.9);
  });
});
