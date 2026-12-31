import { describe, expect, it } from 'vitest';
import type { HeatLevel, MiniBossId, V2BossRuleId } from '../../types/ids';
import type { V2ReelConfig, V2ReelState } from '../../types/state';
import { createDefaultPhysicsMod } from '../../core/modifiers';
import {
  PARRY_WHIFF_LOCKOUT,
  PUMP_HEAT,
  applyV2Pump,
  createV2ReelState,
  isFeintExposed,
  isSteamParryReady,
  stepV2Reel,
  toV2ReelLiveState,
  triggerTackleSkill,
} from '../../fishing/reelPhysics';
import { unlockedMechanicsForTide } from '../../fishing/unlocks';
import {
  HEAT_STEPS,
  MINI_BOSS_BY_ID,
  MINI_BOSS_LIST,
  V2_BOSS_BY_ID,
  V2_BOSS_LIST,
  applyBossFightEvent,
  applyHeatToPhysicsMod,
  checkWeakPointHit,
  createBossFightState,
  evaluateBossCatchHit,
  getActiveBossPhaseSpec,
  getAvailableBossesForTide,
  getBossTaunt,
  getEffectiveBossPhysicsMod,
  getHeatModifiers,
  scaleTargetScoreByHeat,
} from '../bosses';

const ALL_V2_BOSS_IDS: V2BossRuleId[] = [
  'snag',
  'murk',
  'undertow',
  'famine',
  'kraken_tax',
  'heavy_swell',
  'rust_hook',
  'leviathan',
  'ledger_audit',
  'last_light',
  'abyssal_angler',
];

const ALL_MINI_BOSS_IDS: MiniBossId[] = [
  'mb_gull_gang',
  'mb_tollbooth_crab',
  'mb_ledger_clerk',
  'mb_puddlemoss_eel',
  'mb_ghost_trawler',
  'mb_bottle_imp',
  'mb_diver_dan',
  'mb_siren_trio',
  'mb_iron_lamprey',
  'mb_mirror_carp',
];

const MID = () => 0.5;

describe('V2 boss and mini-boss catalogs', () => {
  it('defines all 11 V2BossRuleId bosses including Tide 9 Vane, Tide 10 Keeper, and Secret Angler', () => {
    expect(V2_BOSS_LIST).toHaveLength(11);
    expect(Object.keys(V2_BOSS_BY_ID).sort()).toEqual([...ALL_V2_BOSS_IDS].sort());

    for (const id of ALL_V2_BOSS_IDS) {
      const boss = V2_BOSS_BY_ID[id];
      expect(boss.id).toBe(id);
      expect(boss.phases.length).toBeGreaterThanOrEqual(3);
      expect(boss.phases[0].thresholdRatio).toBe(1.0);
      expect(boss.weakPoint.desc).toBeTruthy();
      expect(boss.taunts.intro.length).toBeGreaterThan(0);
      expect(boss.taunts.victory.length).toBeGreaterThan(0);
      expect(boss.taunts.defeat.length).toBeGreaterThan(0);
    }

    expect(V2_BOSS_BY_ID.ledger_audit).toMatchObject({ minTide: 9, isStoryFinal: true });
    expect(V2_BOSS_BY_ID.ledger_audit.phases).toHaveLength(4);
    expect(V2_BOSS_BY_ID.last_light).toMatchObject({ minTide: 10, isStoryFinal: true });
    expect(V2_BOSS_BY_ID.last_light.phases).toHaveLength(4);
    expect(V2_BOSS_BY_ID.abyssal_angler).toMatchObject({ minTide: 10, isSecret: true });
    expect(V2_BOSS_BY_ID.abyssal_angler.phases).toHaveLength(4);

    // Tide eligibility gating
    expect(getAvailableBossesForTide(9).map((b) => b.id)).toEqual(['ledger_audit']);
    expect(getAvailableBossesForTide(10).map((b) => b.id)).toEqual(['last_light']);
    expect(getAvailableBossesForTide(10, { includeSecret: true }).map((b) => b.id)).toEqual([
      'last_light',
      'abyssal_angler',
    ]);
  });

  it('defines all 10 Sea Chart Mini-Boss elites with distinct identities and rewards', () => {
    expect(MINI_BOSS_LIST).toHaveLength(10);
    expect(Object.keys(MINI_BOSS_BY_ID).sort()).toEqual([...ALL_MINI_BOSS_IDS].sort());

    for (const id of ALL_MINI_BOSS_IDS) {
      const mini = MINI_BOSS_BY_ID[id];
      expect(mini.id).toBe(id);
      expect(mini.targetScoreMult).toBeGreaterThan(1);
      expect(mini.armorPlates).toBeGreaterThanOrEqual(1);
      expect(mini.taunts.intro).toBeTruthy();
      expect(mini.taunts.weak_point).toBeTruthy();
    }
  });
});

describe('Heat 0..10 cumulative modifiers', () => {
  it('stacks Heat 0..10 monotonically and caps Line Durability to 80 at Heat 2+', () => {
    expect(HEAT_STEPS).toHaveLength(10);

    const h0 = getHeatModifiers(0);
    expect(h0.targetScoreMult).toBe(1);
    expect(h0.maxLineDurability).toBe(100);
    expect(h0.bonusBossArmorPlates).toBe(0);
    expect(h0.startingCurses).toBe(0);

    expect(getHeatModifiers(1).maxLineDurability).toBe(100);
    expect(getHeatModifiers(2).maxLineDurability).toBe(80);
    expect(getHeatModifiers(5).bonusBossArmorPlates).toBe(1);
    expect(getHeatModifiers(8).extraBreakbar).toBe(true);
    expect(getHeatModifiers(10).startingCurses).toBe(1);

    // Target score strictly increases across Heat 0..10
    let prevTarget = 0;
    for (let h = 0; h <= 10; h++) {
      const scaled = scaleTargetScoreByHeat(1000, h as HeatLevel);
      expect(scaled).toBeGreaterThan(prevTarget);
      prevTarget = scaled;
    }

    const phys = applyHeatToPhysicsMod(createDefaultPhysicsMod(), 10);
    expect(phys.speedMult).toBeGreaterThan(1.2);
    expect(phys.snagIntervalMult).toBeLessThan(1);
    expect(phys.drainMult).toBeGreaterThan(1);

    const h10 = getHeatModifiers(10);
    expect(h10.shopPriceMult).toBeGreaterThan(1);
    expect(h10.debtMult).toBeGreaterThan(1);
    expect(h10.dreadGainMult).toBeGreaterThan(1);
    expect(h10.startingMoneyDelta).toBe(-2);
    expect(h10.championChanceBonus).toBe(0.15);
  });
});

describe('multi-phase Breakbars, Armor Plates, Weak Points, and dynamic taunts', () => {
  it('mitigates non-weakpoint hits via Armor Plates and breaks plates + bypasses armor on Weak Point hits', () => {
    const fight = createBossFightState({
      bossId: 'ledger_audit',
      maxResolve: 1000,
      decreeFamily: 'pelagic',
      rng: MID,
    });
    expect(fight.armorPlatesRemaining).toBe(2);
    expect(fight.currentDecreeFamily).toBe('pelagic');
    expect(fight.breakbarThresholds).toEqual([280, 580, 820]);

    // Non-weakpoint catch gets mitigated by 2 * 16% = 32%
    const normalHit = evaluateBossCatchHit(fight, {
      currentScore: 0,
      rawPoints: 100,
      fish: {
        family: 'shoreline',
        traits: [],
        rarity: 'common',
        weightKg: 2,
        edition: 'standard',
      },
      rng: MID,
    });
    expect(normalHit.weakPointHit).toBe(false);
    expect(normalHit.armorBlockedPct).toBeCloseTo(0.32);
    expect(normalHit.cappedPoints).toBe(68);
    expect(normalHit.nextFight.armorPlatesRemaining).toBe(2);

    // Weak point hit (matches Decree 'pelagic') bypasses armor and shatters 1 plate
    const weakHit = evaluateBossCatchHit(normalHit.nextFight, {
      currentScore: 68,
      rawPoints: 100,
      fish: {
        family: 'pelagic',
        traits: ['schooling'],
        rarity: 'uncommon',
        weightKg: 3,
        edition: 'standard',
      },
      rng: MID,
    });
    expect(weakHit.weakPointHit).toBe(true);
    expect(weakHit.brokeArmorPlate).toBe(true);
    expect(weakHit.armorBlockedPct).toBe(0);
    expect(weakHit.cappedPoints).toBe(100);
    expect(weakHit.nextFight.armorPlatesRemaining).toBe(1);
    expect(weakHit.nextFight.weakPointTriggeredCount).toBe(1);
    expect(weakHit.tauntTrigger).toBe('weak_point');
  });

  it('caps overflow at Breakbar, shifts phases, refreshes phase Armor, and rotates Vane decree', () => {
    let fight = createBossFightState({
      bossId: 'ledger_audit',
      maxResolve: 1000,
      decreeFamily: 'shoreline',
      heat: 5, // +1 bonus armor plate
      rng: MID,
    });
    // Phase 1 has 2 base + 1 Heat 5 = 3 plates; breakbar 1 is at 280
    expect(fight.armorPlatesRemaining).toBe(3);

    const overflowHit = evaluateBossCatchHit(fight, {
      currentScore: 100,
      rawPoints: 500,
      fish: {
        family: 'shoreline', // matches decree -> 0% armor block
        traits: [],
        rarity: 'rare',
        weightKg: 4,
        edition: 'standard',
      },
      heat: 5,
      rng: () => 0.7, // rotates decree away from shoreline
    });

    expect(overflowHit.hitBreakbar).toBe(true);
    expect(overflowHit.phaseChanged).toBe(true);
    expect(overflowHit.cappedPoints).toBe(180); // capped at 280 - 100
    expect(overflowHit.tauntTrigger).toBe('phase_shift');

    fight = overflowHit.nextFight;
    expect(fight.currentPhaseIndex).toBe(1);
    expect(fight.activeBreakbarIndex).toBe(1);
    expect(fight.armorPlatesRemaining).toBe(4); // Phase 2 (3 plates) + Heat 5 (+1)
    expect(getActiveBossPhaseSpec(fight).name).toBe('Margin Call');
    expect(getEffectiveBossPhysicsMod(fight, 5).speedMult).toBeGreaterThan(1.2);
  });

  it('supports mini-boss encounters, Heat 8 extra breakbars, weak points, and dynamic taunt events', () => {
    const miniFight = createBossFightState({
      bossId: 'snag',
      miniBossId: 'mb_tollbooth_crab',
      maxResolve: 1000,
      heat: 8,
      rng: MID,
    });
    expect(miniFight.breakbarThresholds.length).toBe(3); // Heat 8 prepended an extra breakbar
    expect(
      checkWeakPointHit(MINI_BOSS_BY_ID.mb_tollbooth_crab.weakPoint, {
        family: 'crustacean',
        traits: ['armored'],
        rarity: 'uncommon',
        weightKg: 4,
        edition: 'standard',
      }),
    ).toBe(true);

    const snapped = applyBossFightEvent(miniFight, 'line_snap', {
      durabilityLost: 15,
      taxPaid: 1,
      rng: MID,
    });
    expect(snapped.grudgeActive).toBe(true);
    expect(snapped.durabilityLostThisFight).toBe(15);
    expect(snapped.taxPaidThisBlind).toBe(1);
    expect(snapped.lastTaunt).toBe(getBossTaunt('snag', 'line_snap', MID));
  });
});

describe('boss fights run on the Audit 2 reel physics fixes', () => {
  const DT = 1 / 60;
  const bossReelConfig = (bossId: V2BossRuleId, tide: number, miniBossId?: MiniBossId): V2ReelConfig => {
    const fight = createBossFightState({ bossId, miniBossId, maxResolve: 1000, heat: 5, rng: MID });
    const def = miniBossId ? MINI_BOSS_BY_ID[miniBossId] : V2_BOSS_BY_ID[bossId];
    return {
      difficulty: 6,
      behavior: 'darting',
      bossRuleId: bossId,
      sweetZoneBonus: 0,
      turboActive: false,
      tide,
      dread: 0,
      lineDurability: 80,
      unlocks: unlockedMechanicsForTide(tide),
      initialFatigueBonus: 0,
      creatureMoves: [...def.creatureMoves],
      current: { vx: 0, vy: 0, riptideCycleSec: null },
      physicsMod: getEffectiveBossPhysicsMod(fight, 5),
    };
  };
  const bossState = (config: V2ReelConfig, overrides: Partial<V2ReelState> = {}): V2ReelState => ({
    ...createV2ReelState(config, MID),
    ...overrides,
  });

  it('Brake cools the line and eases drain during a Tide 9 Vane fight', () => {
    const config = bossReelConfig('ledger_audit', 9);
    const s = bossState(config, { lineHeat: 0.8, progress: 60 });
    const braked = stepV2Reel(s, 0.1, { pull: -1, brakeHeld: true }, config, MID);
    const free = stepV2Reel(s, 0.1, { pull: -1 }, config, MID);
    expect(braked.lineHeat).toBeLessThan(s.lineHeat);
    expect(free.lineHeat).toBeGreaterThan(s.lineHeat);
    expect(s.progress - braked.progress).toBeLessThan(s.progress - free.progress);
    expect(applyV2Pump(s, -1, config, { brakeHeld: true }).nextState.lineHeat).toBeCloseTo(0.8 + PUMP_HEAT, 5);
  });

  it('keeps the 0.20s parry whiff short enough to parry a boss lunge after an early press', () => {
    const config = bossReelConfig('ledger_audit', 9);
    let s = bossState(config, {
      lineHeat: 0,
      lunge: {
        phase: 'idle',
        cooldownTimer: 0.05,
        windupRemaining: 0,
        stunRemaining: 0,
        lungeDir: 1,
        parryWhiffRemaining: 0,
      },
    });
    s = stepV2Reel(s, DT, { pull: -1, parryPressed: true }, config, MID);
    expect(s.lunge.parryWhiffRemaining).toBeCloseTo(PARRY_WHIFF_LOCKOUT, 5);
    for (let i = 0; i < 13; i++) s = stepV2Reel(s, DT, { pull: -1 }, config, MID);
    expect(s.lunge.phase).toBe('windup');
    const parried = stepV2Reel(s, DT, { pull: -1, parryPressed: true }, config, MID);
    expect(parried.lunge.phase).toBe('stunned');
    expect(parried.parryCount).toBe(1);
  });

  it('never penalizes Hold-to-Pump on a wrong direction, even with boss slip multipliers', () => {
    const config = bossReelConfig('heavy_swell', 6);
    const s = bossState(config, { progress: 45, lineHeat: 0.3, elapsed: 3 });
    const held = applyV2Pump(s, s.fishDir, config, { holdToPump: true });
    expect(held).toMatchObject({ pumped: false, reason: 'wrong_dir' });
    expect(held.nextState).toBe(s);
    expect(held.nextState.wrongPumps).toBe(0);
    expect(applyV2Pump(s, s.fishDir, config).nextState.wrongPumps).toBe(1);
  });

  it('Sonar exposes Mirror Carp feints without forcing a real reversal', () => {
    const config = bossReelConfig('leviathan', 8, 'mb_mirror_carp');
    expect(config.creatureMoves).toContain('mimic');
    const feinting = bossState(config, { telegraphRemaining: 0.12, telegraphKind: 'feint' });
    expect(toV2ReelLiveState(feinting, -1, config).telegraphKind).toBe('real');

    const sonared = triggerTackleSkill(feinting, 'sonar', config).nextState;
    expect(sonared.telegraphKind).toBe('feint');
    expect(isFeintExposed(sonared)).toBe(true);
    expect(toV2ReelLiveState(sonared, -1, config)).toMatchObject({ telegraphKind: 'feint', feintExposed: true });

    let s = sonared;
    for (let i = 0; i < 12 && s.telegraphRemaining > 0; i++) {
      s = stepV2Reel(s, DT, { pull: -1 }, config, MID);
    }
    expect(s.fishDir).toBe(sonared.fishDir);
    expect(s.feintReadCount).toBe(1);
  });

  it('only opens the Steam Parry window in a Tide 10 Keeper fight on a hot lunge or overheat surge', () => {
    const config = bossReelConfig('last_light', 10);
    const hotDrag = bossState(config, { lineHeat: 0.8 });
    expect(isSteamParryReady(hotDrag, config)).toBe(false);
    expect(toV2ReelLiveState(hotDrag, -1, config).parryWindowOpen).toBe(false);
    expect(isSteamParryReady({ ...hotDrag, overheatRemaining: 1 }, config)).toBe(true);
    expect(
      isSteamParryReady({ ...hotDrag, lunge: { ...hotDrag.lunge, phase: 'windup', windupRemaining: 0.4 } }, config),
    ).toBe(true);
  });
});
