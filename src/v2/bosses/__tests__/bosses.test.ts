import { describe, expect, it } from 'vitest';
import type { HeatLevel, MiniBossId, V2BossRuleId } from '../../types/ids';
import type { V2ReelConfig, V2ReelState } from '../../types/state';
import { createDefaultPhysicsMod } from '../../core/modifiers';
import {
  getFish,
  getV2TideDebtDue,
  getV2TideTargets,
  V2_LOCATION_LIST,
  V2_TIDE_TARGETS,
} from '../../content/registry';
import {
  createV2Game,
  dispatchV2,
  generateSeaChart,
  getV2InterestCap,
  validateSeaChart,
  validateV2State,
} from '../../engine';
import { buff, spawnPond } from '../../engine/fishing';
import { passive } from '../../engine/rules';
import { makeLocalRng } from '../../core/rng';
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
  getEffectiveBossCreatureMoves,
  getEffectiveBossPhysicsMod,
  getEndlessBossScaling,
  getHeatModifiers,
  getMiniBossPhaseSpecs,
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
      expect(['rival', 'beast']).toContain(boss.archetype);
      expect(boss.mechanicTitle).toBeTruthy();
      expect(boss.mechanicSummary).toBeTruthy();
      expect(boss.shortDesc).not.toMatch(/\b(mult|blind)\b/i);
      expect(boss.phases.length).toBeGreaterThanOrEqual(3);
      expect(boss.phases[0].thresholdRatio).toBe(1.0);
      for (const phase of boss.phases) {
        expect(phase.name).not.toMatch(/\b(mult|blind)\b/i);
        expect(phase.desc).not.toMatch(/\b(mult|blind)\b/i);
      }
      expect(boss.weakPoint.desc).toBeTruthy();
      expect(boss.taunts.intro.length).toBeGreaterThan(0);
      expect(boss.taunts.victory.length).toBeGreaterThan(0);
      expect(boss.taunts.defeat.length).toBeGreaterThan(0);
    }

    expect(V2_BOSS_LIST.filter((b) => b.archetype === 'rival').map((b) => b.id).sort()).toEqual([
      'famine',
      'heavy_swell',
      'ledger_audit',
      'murk',
      'rust_hook',
      'snag',
      'undertow',
    ]);
    expect(V2_BOSS_LIST.filter((b) => b.archetype === 'beast').map((b) => b.id).sort()).toEqual([
      'abyssal_angler',
      'kraken_tax',
      'last_light',
      'leviathan',
    ]);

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
      expect(['rival', 'beast']).toContain(mini.archetype);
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
    expect(weakHit.cappedPoints).toBe(115); // 100 + 15% Contraband Decree surge bonus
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
    const heat8Boss = createBossFightState({
      bossId: 'snag',
      maxResolve: 1000,
      heat: 8,
      rng: MID,
    });
    expect(heat8Boss.breakbarThresholds).toEqual([180, 350, 700]); // Heat 8 prepended an extra breakbar

    const miniFight = createBossFightState({
      bossId: 'snag',
      miniBossId: 'mb_tollbooth_crab',
      maxResolve: 1000,
      heat: 8,
      rng: MID,
    });
    expect(miniFight.breakbarThresholds).toEqual([500]); // Mini-boss stays isolated to its own 2-phase breakbar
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

describe('High-Heat breakbars, phase alignment, mini-boss isolation, and fishing wiring', () => {
  it('preserves phase alignment when Heat 8/9 adds an extra breakbar', () => {
    let fight = createBossFightState({
      bossId: 'ledger_audit',
      maxResolve: 1000,
      heat: 9, // phaseThresholdShift = 0.05 -> phase starts at 230, 530, 770; extra bar at 180
      decreeFamily: 'pelagic',
      rng: MID,
    });
    expect(fight.breakbarThresholds).toEqual([180, 230, 530, 770]);

    // Moderate hit reaches only the Heat 8 bonus breakbar (180 < Phase 2 start 230): must stay in Phase 1
    const hit1 = evaluateBossCatchHit(fight, {
      currentScore: 0,
      rawPoints: 250,
      fish: { family: 'pelagic', traits: [], rarity: 'rare', weightKg: 4, edition: 'standard' },
      heat: 9,
      rng: MID,
    });
    expect(hit1.hitBreakbar).toBe(true);
    expect(hit1.phaseChanged).toBe(false);
    expect(hit1.cappedPoints).toBe(180);
    expect(hit1.tauntTrigger).toBe('breakbar_hit');
    expect(hit1.nextFight.currentPhaseIndex).toBe(0);
    expect(getActiveBossPhaseSpec(hit1.nextFight).name).toBe('Opening Docket');

    // Second moderate hit crosses 230 -> cleanly enters Phase 2 (Margin Call)
    const hit2 = evaluateBossCatchHit(hit1.nextFight, {
      currentScore: 180,
      rawPoints: 250,
      fish: { family: 'pelagic', traits: [], rarity: 'rare', weightKg: 4, edition: 'standard' },
      heat: 9,
      rng: MID,
    });
    expect(hit2.hitBreakbar).toBe(true);
    expect(hit2.phaseChanged).toBe(true);
    expect(hit2.cappedPoints).toBe(50);
    expect(hit2.nextFight.currentPhaseIndex).toBe(1);
    expect(getActiveBossPhaseSpec(hit2.nextFight).name).toBe('Margin Call');
  });

  it('keeps Heat 8/9 boss fights winnable on 4-cast High Roller and 3-cast Famine via 2-bar spillover', () => {
    // 4-cast High Roller vs Heat 9 ledger_audit (4 breakbars: [180, 230, 530, 770])
    let vaneFight = createBossFightState({
      bossId: 'ledger_audit',
      maxResolve: 1000,
      heat: 9,
      decreeFamily: 'pelagic',
      rng: MID,
    });
    let score = 0;
    const weakFish = {
      family: 'pelagic' as const,
      traits: [] as [],
      rarity: 'legendary' as const,
      weightKg: 20,
      edition: 'polychrome' as const,
    };

    // Cast 1: massive hit crosses at most 2 breakbars (180 & 230), never skipping bar 3 (530)
    const c1 = evaluateBossCatchHit(vaneFight, {
      currentScore: score,
      rawPoints: 5000,
      fish: weakFish,
      heat: 9,
      rng: MID,
    });
    expect(c1.cappedPoints).toBe(230);
    expect(c1.nextFight.activeBreakbarIndex).toBe(2);
    expect(c1.nextFight.currentPhaseIndex).toBe(1);
    score += c1.cappedPoints;
    vaneFight = c1.nextFight;

    // Cast 2: crosses 530 and 770
    const c2 = evaluateBossCatchHit(vaneFight, {
      currentScore: score,
      rawPoints: 2000,
      fish: weakFish,
      heat: 9,
      rng: MID,
    });
    expect(c2.cappedPoints).toBe(540);
    expect(c2.nextFight.activeBreakbarIndex).toBe(4);
    expect(c2.nextFight.currentPhaseIndex).toBe(3);
    score += c2.cappedPoints;
    vaneFight = c2.nextFight;

    // Cast 3: finishes resolve (within 4 casts!)
    const c3 = evaluateBossCatchHit(vaneFight, {
      currentScore: score,
      rawPoints: 400,
      fish: weakFish,
      heat: 9,
      rng: MID,
    });
    score += c3.cappedPoints;
    expect(score).toBeGreaterThanOrEqual(1000);

    // 3-cast High Roller vs Heat 8 Famine (-1 cast -> 3 casts total, 3 breakbars: [180, 350, 700])
    let famineFight = createBossFightState({
      bossId: 'famine',
      maxResolve: 1000,
      heat: 8,
      rng: MID,
    });
    expect(famineFight.breakbarThresholds).toEqual([180, 350, 700]);
    let fScore = 0;
    const heavyFish = {
      family: 'pelagic' as const,
      traits: ['schooling' as const],
      rarity: 'rare' as const,
      weightKg: 15,
      edition: 'standard' as const,
    };
    for (let cast = 0; cast < 3; cast++) {
      const hit = evaluateBossCatchHit(famineFight, {
        currentScore: fScore,
        rawPoints: 700,
        fish: heavyFish,
        heat: 8,
        rng: MID,
      });
      fScore += hit.cappedPoints;
      famineFight = hit.nextFight;
    }
    expect(fScore).toBeGreaterThanOrEqual(1000);
  });

  it('defines rust_hook lineWearMult with mode: mult and stacks multiplicatively', () => {
    const wearRule = V2_BOSS_BY_ID.rust_hook.rules.find((r) => r.id === 'boss_rust_hook_wear');
    expect(wearRule).toBeDefined();
    expect(wearRule!.ops).toEqual([{ op: 'passive_mod', key: 'lineWearMult', delta: 1.25, mode: 'mult' }]);

    const started = dispatchV2(createV2Game(), { type: 'run.start', seed: 12, rodId: 'bamboo' });
    const run = started.state.session!.run;
    run.bossFight = createBossFightState({ bossId: 'rust_hook', maxResolve: 1000, rng: MID });
    expect(passive(run, 'lineWearMult', 1)).toBeCloseTo(1.25, 5);
    // Combined with a 0.75x line wear relic -> 0.75 * 1.25 = 0.9375 (not 0.75 + 0.25 = 1.0)
    run.relics.push('rel_salted_hull');
    expect(passive(run, 'lineWearMult', 1)).toBeCloseTo(0.9375, 5);
  });

  it('isolates mini-bosses from Tide 9-10 rival phase-2 physics and Dread escalation', () => {
    const clerk = createBossFightState({
      bossId: 'ledger_audit',
      miniBossId: 'mb_ledger_clerk',
      maxResolve: 1000,
      heat: 0,
      rng: MID,
    });
    const clerkPhases = getMiniBossPhaseSpecs(MINI_BOSS_BY_ID.mb_ledger_clerk);
    expect(getActiveBossPhaseSpec(clerk).name).toBe(clerkPhases[0].name);
    expect(getActiveBossPhaseSpec(clerk).name).not.toBe('Opening Docket');

    const clerkP2 = evaluateBossCatchHit(clerk, {
      currentScore: 0,
      rawPoints: 600,
      fish: { family: 'pelagic', traits: [], rarity: 'rare', weightKg: 4, edition: 'foil' },
      heat: 0,
      rng: MID,
    }).nextFight;
    expect(clerkP2.currentPhaseIndex).toBe(1);
    expect(getActiveBossPhaseSpec(clerkP2).name).toBe('Ledger Clerk Surge');
    expect(getActiveBossPhaseSpec(clerkP2).name).not.toBe('Margin Call');
    // Uses its own crisp Act-2 escalation rather than Vane's Margin Call speed/drain/slip
    expect(getEffectiveBossPhysicsMod(clerkP2, 0).speedMult).toBeCloseTo(1.06, 5);
    expect(getEffectiveBossPhysicsMod(clerkP2, 0).wrongPumpSlipMult).toBeCloseTo(1.2, 5);

    // Siren Trio (Act 3 mini-boss paired with last_light) must NOT inherit First Wick/Wax & Salt physics or +4 Dread/catch
    const siren = createBossFightState({
      bossId: 'last_light',
      miniBossId: 'mb_siren_trio',
      maxResolve: 1000,
      heat: 0,
      rng: MID,
    });
    const sirenP1Mod = getEffectiveBossPhysicsMod(siren, 0);
    expect(sirenP1Mod.undertowDrainAdd).toBe(0);
    expect(sirenP1Mod.speedMult).toBeCloseTo(1.15, 5);

    const sirenP2 = evaluateBossCatchHit(siren, {
      currentScore: 0,
      rawPoints: 600,
      fish: { family: 'pelagic', traits: ['tidal'], rarity: 'rare', weightKg: 4, edition: 'standard' },
      heat: 0,
      rng: MID,
    }).nextFight;
    const sirenP2Mod = getEffectiveBossPhysicsMod(sirenP2, 0);
    expect(getActiveBossPhaseSpec(sirenP2).name).toBe('Siren Trio Surge');
    expect(sirenP2Mod.ghostFlickerAmp).toBe(0);
    expect(sirenP2Mod.speedMult).toBeCloseTo(1.15 * 1.08, 5);

    // Live catch against Siren Trio via fishing engine must NOT add +4 Dread from last_light
    const g = dispatchV2(createV2Game(), { type: 'run.start', seed: 77, rodId: 'bamboo' }).state;
    const node = g.session!.run.chart.nodes[0];
    const entered = dispatchV2(g, { type: 'chart.enter_node', nodeId: node.id }).state;
    entered.session!.run.bossFight = siren;
    entered.session!.run.narrative.dread = 10;
    const cast = dispatchV2(entered, {
      type: 'fishing.start_cast',
      tier: 1,
      bobberX: 0.5,
      bobberY: 0.5,
      spotBonus: false,
      headSweetSpot: false,
    }).state;
    const bite = dispatchV2(cast, { type: 'fishing.tick_wait', dtMs: 4000 }).state;
    if (bite.session!.phase.kind === 'fishing' && bite.session!.phase.stage.kind === 'bite') {
      bite.session!.phase.stage.tx.castFish!.aberrant = false;
    }
    const reeling = dispatchV2(bite, { type: 'fishing.hook_bite' }).state;
    if (reeling.session!.phase.kind === 'fishing' && reeling.session!.phase.stage.kind === 'reeling') {
      reeling.session!.phase.stage.reel.progress = 99.5;
      reeling.session!.phase.stage.reel.fishDir = 1;
      reeling.session!.phase.stage.reel.elapsed = 2;
    }
    const caught = dispatchV2(reeling, {
      type: 'fishing.tick_reel',
      dtSec: 0.05,
      pull: -1,
      depthInput: 0,
      brakeHeld: false,
      parryPressed: false,
      pumpPressed: true,
    });
    expect(caught.ok).toBe(true);
    expect(caught.state.session!.phase).toMatchObject({ kind: 'fishing', stage: { kind: 'reveal' } });
    expect(caught.state.session!.run.narrative.dread).toBe(10);
  });

  it('tracks Baron Tentacle toll (taxPaidThisBlind), grudgeActive taunts, Champions, rod stats, leviathan_swarm, holdToPump, and abyssal_angler reward', () => {
    // 1. Grudge taunt fires on subsequent catches after grudgeActive is set
    const grudged = applyBossFightEvent(
      createBossFightState({ bossId: 'snag', maxResolve: 1000, rng: MID }),
      'line_snap',
      { rng: MID },
    );
    expect(grudged.grudgeActive).toBe(true);
    const afterGrudgeHit = evaluateBossCatchHit(grudged, {
      currentScore: 0,
      rawPoints: 50,
      fish: { family: 'deepwater', traits: [], rarity: 'common', weightKg: 2, edition: 'standard' },
      rng: MID,
    });
    expect(afterGrudgeHit.tauntTrigger).toBe('player_ahead');
    expect(afterGrudgeHit.taunt).toBe(getBossTaunt('snag', 'player_ahead', MID));

    // 2. Baron Tentacle toll tracking + Champion boost + holdToPump forwarding + rod sweetZoneBonus
    const g = dispatchV2(createV2Game(), { type: 'run.start', seed: 91, rodId: 'bamboo' }).state;
    const node = g.session!.run.chart.nodes[0];
    const entered = dispatchV2(g, { type: 'chart.enter_node', nodeId: node.id }).state;
    entered.session!.run.money = 10;
    entered.session!.run.bossFight = createBossFightState({ bossId: 'kraken_tax', maxResolve: 5000, rng: MID });
    const cast = dispatchV2(entered, {
      type: 'fishing.start_cast',
      tier: 1,
      bobberX: 0.5,
      bobberY: 0.5,
      spotBonus: false,
      headSweetSpot: false,
    }).state;
    const bite = dispatchV2(cast, { type: 'fishing.tick_wait', dtMs: 4000 }).state;
    let rawWeight = 0;
    if (bite.session!.phase.kind === 'fishing' && bite.session!.phase.stage.kind === 'bite') {
      const cf = bite.session!.phase.stage.tx.castFish!;
      cf.isChampion = true;
      cf.edition = 'standard';
      cf.weightKg = 10;
      rawWeight = cf.weightKg;
    }
    const reeling = dispatchV2(bite, { type: 'fishing.hook_bite' }).state;
    expect(reeling.session!.phase.kind).toBe('fishing');
    if (reeling.session!.phase.kind === 'fishing' && reeling.session!.phase.stage.kind === 'reeling') {
      // Bamboo rod sweetZoneBonus (+0.02) is honored
      expect(reeling.session!.phase.stage.config.sweetZoneBonus).toBeCloseTo(0.02, 5);
      // Forward holdToPump: true on wrong pull -> 0 wrongPumps
      reeling.session!.phase.stage.reel.elapsed = 2;
      reeling.session!.phase.stage.reel.progress = 50;
      const wrongDir = reeling.session!.phase.stage.reel.fishDir;
      const heldTick = dispatchV2(reeling, {
        type: 'fishing.tick_reel',
        dtSec: 0.05,
        pull: wrongDir,
        depthInput: 0,
        brakeHeld: false,
        parryPressed: false,
        pumpPressed: true,
        holdToPump: true,
      });
      expect(heldTick.ok).toBe(true);
      if (heldTick.state.session!.phase.kind === 'fishing' && heldTick.state.session!.phase.stage.kind === 'reeling') {
        expect(heldTick.state.session!.phase.stage.reel.wrongPumps).toBe(0);
      }

      // Finish champion catch (stage 2 of 2)
      reeling.session!.phase.stage.reel.stageIndex = reeling.session!.phase.stage.reel.totalStages - 1;
      reeling.session!.phase.stage.reel.progress = 99.5;
      reeling.session!.phase.stage.reel.fishDir = 1;
    }
    const landed = dispatchV2(reeling, {
      type: 'fishing.tick_reel',
      dtSec: 0.05,
      pull: -1,
      depthInput: 0,
      brakeHeld: false,
      parryPressed: false,
      pumpPressed: true,
    });
    expect(landed.ok).toBe(true);
    expect(landed.state.session!.run.bossFight!.taxPaidThisBlind).toBe(1);
    expect(
      landed.events.some(
        (e) => e.type === 'boss_taunt' && e.text === getBossTaunt('kraken_tax', 'tax_collected', MID),
      ),
    ).toBe(true);
    if (landed.state.session!.phase.kind === 'fishing' && landed.state.session!.phase.stage.kind === 'reveal') {
      const { caught, breakdown } = landed.state.session!.phase.stage;
      expect(caught.isChampion).toBe(true);
      expect(caught.weightKg).toBeCloseTo(rawWeight * 1.35, 2);
      expect(caught.edition).toBe('foil');
      expect(caught.pearlsEarned).toBeGreaterThanOrEqual(1);
      expect(breakdown.pearlsEarned).toBe(caught.pearlsEarned);
    }

    // 3. leviathan_scent ('leviathan_swarm' tag) boosts Leviathan family spawn odds
    const swarmGame = dispatchV2(createV2Game(), { type: 'run.start', seed: 5, rodId: 'high_roller' }).state;
    swarmGame.session!.run.tide = 5;
    let baseLeviathans = 0;
    let swarmLeviathans = 0;
    const rBase = makeLocalRng(101);
    for (let i = 0; i < 40; i++) {
      spawnPond(swarmGame.session!, swarmGame.profile, rBase);
      baseLeviathans += swarmGame.session!.run.pondFish.filter((f) => f.family === 'leviathan').length;
    }
    buff(swarmGame.session!.run, 'leviathan_scent');
    const rSwarm = makeLocalRng(101);
    for (let i = 0; i < 40; i++) {
      spawnPond(swarmGame.session!, swarmGame.profile, rSwarm);
      swarmLeviathans += swarmGame.session!.run.pondFish.filter((f) => f.family === 'leviathan').length;
    }
    expect(swarmLeviathans).toBeGreaterThan(baseLeviathans);

    // 4. Defeating abyssal_angler grants +10 Pearls, 'secret_angler_slain' flag, and journal bonus
    const anglerGame = dispatchV2(createV2Game(), { type: 'run.start', seed: 33, rodId: 'bamboo' }).state;
    const startNode = anglerGame.session!.run.chart.nodes[0];
    const inEncounter = dispatchV2(anglerGame, { type: 'chart.enter_node', nodeId: startNode.id }).state;
    const arun = inEncounter.session!.run;
    arun.tide = 10;
    arun.targetScore = 500;
    arun.roundScore = 450;
    arun.pearls = 2;
    arun.bossFight = createBossFightState({ bossId: 'abyssal_angler', maxResolve: 500, rng: MID });
    const species = getFish('bass');
    inEncounter.session!.phase = {
      kind: 'fishing',
      stage: {
        kind: 'reveal',
        caught: {
          uid: 'angler-finisher',
          speciesId: species.id,
          name: species.name,
          family: species.family,
          traits: [...species.traits],
          rarity: species.rarity,
          edition: 'standard',
          weightKg: 3,
          percentile: 50,
          starRank: 1,
          aberrant: false,
          isNewSpecies: true,
          isNewWeightRecord: true,
          isNewScoreRecord: true,
          scoreValue: 100,
          moneyEarned: 0,
          pearlsEarned: 0,
          caughtAtTide: 10,
        },
        breakdown: {
          steps: [],
          finalScore: 100,
          finalMult: 1,
          totalPoints: 100,
          cappedPoints: 100,
          moneyEarned: 0,
          pearlsEarned: 0,
          combos: [],
          updatedLures: arun.lures,
          armorBlockedPct: 0,
          weakPointHit: false,
        },
      },
    };
    const collected = dispatchV2(inEncounter, { type: 'catch.collect' });
    expect(collected.ok).toBe(true);
    expect(collected.state.profile.seenMechanics).toContain('secret_angler_slain');
    expect(collected.state.session!.run.narrative.log.some((e) => e.id === 'secret_angler_slain')).toBe(true);
    // 2 starting pearls + 10 secret angler bonus + node pearlReward (1)
    expect(collected.state.session!.run.pearls).toBe(2 + 10 + (startNode.pearlReward ?? 0));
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

  it('wires distinct boss fight mechanics across snag, undertow, heavy_swell, rust_hook, famine, and last_light', () => {
    // Barnacle Pete: armor shatter gives +15% resolve spike
    const snagFight = createBossFightState({ bossId: 'snag', maxResolve: 1000, rng: MID });
    const snagHit = evaluateBossCatchHit(snagFight, {
      currentScore: 0,
      rawPoints: 100,
      fish: { family: 'shoreline', traits: [], rarity: 'common', weightKg: 2, edition: 'standard' },
      rng: MID,
    });
    expect(snagHit.brokeArmorPlate).toBe(true);
    expect(snagHit.cappedPoints).toBe(115);

    // Riptide Rita: currentVx sweeps and reverses across 3.5s
    const ritaConfig = bossReelConfig('undertow', 2);
    let rita = createV2ReelState(ritaConfig, MID);
    const startVx = rita.currentVx;
    expect(startVx).toBeGreaterThan(0);
    for (let i = 0; i < 35; i++) rita = stepV2Reel({ ...rita, progress: 60 }, 0.1, { pull: -1 }, ritaConfig, MID);
    expect(rita.currentVx).toBeLessThan(0);

    // Captain Swellbeard: Rogue Roller boosts speed right after reversal
    const swellConfig = bossReelConfig('heavy_swell', 3);
    const baseConfig = { ...swellConfig, bossRuleId: null };
    const preFlip = bossState(swellConfig, { fishX: 0.5, fishDir: 1, telegraphRemaining: 0.01, switchTimer: 0 });
    const swellPost = stepV2Reel(stepV2Reel(preFlip, 0.05, { pull: 0 }, swellConfig, MID), 0.1, { pull: 0 }, swellConfig, MID);
    const basePost = stepV2Reel(stepV2Reel(preFlip, 0.05, { pull: 0 }, baseConfig, MID), 0.1, { pull: 0 }, baseConfig, MID);
    expect(Math.abs(swellPost.fishX - 0.5)).toBeGreaterThan(Math.abs(basePost.fishX - 0.5));

    // Tetanus Ned: +15% pump heat past 70% unless feathered with Brake
    const nedConfig = bossReelConfig('rust_hook', 3);
    const hotNed = bossState(nedConfig, { lineHeat: 0.75 });
    expect(applyV2Pump(hotNed, -1, nedConfig).nextState.lineHeat).toBeCloseTo(0.75 + PUMP_HEAT * 1.15, 5);
    expect(applyV2Pump(hotNed, -1, nedConfig, { brakeHeld: true }).nextState.lineHeat).toBeCloseTo(0.75 + PUMP_HEAT, 5);

    // The Drowned Ledger: Three Ledger Seals cycle ink -> shock -> mimic -> all
    const ll = createBossFightState({ bossId: 'last_light', maxResolve: 1000, rng: MID });
    expect(getEffectiveBossCreatureMoves({ ...ll, currentPhaseIndex: 0 }, 10)).toEqual(['ink']);
    expect(getEffectiveBossCreatureMoves({ ...ll, currentPhaseIndex: 1 }, 10)).toEqual(['shock']);
    expect(getEffectiveBossCreatureMoves({ ...ll, currentPhaseIndex: 2 }, 10)).toEqual(['mimic']);
    expect(getEffectiveBossCreatureMoves({ ...ll, currentPhaseIndex: 3 }, 10)).toEqual(['ink', 'shock', 'mimic']);

    // Famine Jack: bailing a cast adds +2 hunger drain on next reel
    const g = dispatchV2(createV2Game(), { type: 'run.start', seed: 44, rodId: 'bamboo' }).state;
    const entered = dispatchV2(g, { type: 'chart.enter_node', nodeId: g.session!.run.chart.nodes[0].id }).state;
    entered.session!.run.bossFight = createBossFightState({ bossId: 'famine', maxResolve: 1000, rng: MID });
    const c1 = dispatchV2(entered, { type: 'fishing.start_cast', tier: 1, bobberX: 0.5, bobberY: 0.5, spotBonus: false, headSweetSpot: false }).state;
    const bailed = dispatchV2(c1, { type: 'fishing.bail_cast' }).state;
    const c2 = dispatchV2(bailed, { type: 'fishing.start_cast', tier: 1, bobberX: 0.5, bobberY: 0.5, spotBonus: false, headSweetSpot: false }).state;
    const bite2 = dispatchV2(c2, { type: 'fishing.tick_wait', dtMs: 4000 }).state;
    const reel2 = dispatchV2(bite2, { type: 'fishing.hook_bite' }).state;
    if (reel2.session!.phase.kind === 'fishing' && reel2.session!.phase.stage.kind === 'reeling') {
      expect(reel2.session!.phase.stage.config.physicsMod.undertowDrainAdd).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Wave 2A: Elite vs Boss math, Endless Mode overhaul, and zero-dollar audits', () => {
  it('calibrates Tides 1–10 targets and keeps Col 2 Elite below Col 4 Tide Boss across all tides', () => {
    expect(V2_TIDE_TARGETS.map((r) => r.boss)).toEqual([
      1100, 2600, 5400, 12500, 27000, 62000, 128000, 310000, 540000, 840000,
    ]);
    for (const row of V2_TIDE_TARGETS) {
      expect(row.standard).toBe(Math.round(row.boss * 0.48));
      expect(row.choppy).toBe(Math.round(row.boss * 0.68));
      expect(row.elite).toBe(Math.round(row.boss * 0.75));
      expect(row.standard).toBeLessThan(row.choppy);
      expect(row.choppy).toBeLessThan(row.elite);
      expect(row.elite).toBeLessThan(row.boss);
    }

    const rng = makeLocalRng(4242);
    for (let tide = 1; tide <= 20; tide++) {
      const targets = getV2TideTargets(tide);
      for (let i = 0; i < 15; i++) {
        const chart = generateSeaChart(tide, rng);
        const eliteNode = chart.nodes.find((n) => n.kind === 'fishing_elite')!;
        const mini = MINI_BOSS_BY_ID[eliteNode.miniBossId!];
        expect(eliteNode.targetScore).toBeGreaterThan(targets.choppy);
        expect(eliteNode.targetScore).toBeLessThan(targets.boss);
        expect(eliteNode.targetScore! / targets.boss).toBeCloseTo(0.6 * mini.targetScoreMult, 1);
      }
    }
  });

  it('uses tiered Endless target growth (1.45 / 1.60 / 1.80) and linear Endless debt (65 + 8 * (tide - 10))', () => {
    const t10 = getV2TideTargets(10);
    const t11 = getV2TideTargets(11);
    const t15 = getV2TideTargets(15);
    const t22 = getV2TideTargets(22);
    const t26 = getV2TideTargets(26);

    expect(t11.boss / t10.boss).toBeGreaterThan(1.4);
    expect(t11.boss / t10.boss).toBeLessThan(1.52);
    expect(Math.pow(t15.boss / t10.boss, 1 / 5)).toBeCloseTo(1.45, 1);
    expect(Math.pow(t22.boss / t15.boss, 1 / 7)).toBeCloseTo(1.6, 1);
    expect(Math.pow(t26.boss / t22.boss, 1 / 4)).toBeCloseTo(1.8, 1);

    for (let tide = 11; tide <= 30; tide++) {
      const row = getV2TideTargets(tide);
      expect(row.standard).toBeLessThan(row.choppy);
      expect(row.choppy).toBeLessThan(row.elite);
      expect(row.elite).toBeLessThan(row.boss);
      expect(getV2TideDebtDue(tide)).toBe(65 + 8 * (tide - 10));
    }
    expect(getV2TideDebtDue(11)).toBe(73);
    expect(getV2TideDebtDue(15)).toBe(105);
    expect(getV2TideDebtDue(20)).toBe(145);
    expect(getV2TideDebtDue(30)).toBe(225);
  });

  it('unlocks all 10 non-secret bosses in Endless, pins 15/20/25/30 rematches, scales Endless bosses, and isolates mini-bosses', () => {
    expect(getAvailableBossesForTide(11)).toHaveLength(10);
    expect(getAvailableBossesForTide(11).some((b) => b.isSecret)).toBe(false);
    expect(getAvailableBossesForTide(11, { includeSecret: true })).toHaveLength(11);

    expect(getAvailableBossesForTide(15).map((b) => b.id)).toEqual(['leviathan']);
    expect(getAvailableBossesForTide(20).map((b) => b.id)).toEqual(['ledger_audit']);
    expect(getAvailableBossesForTide(25).map((b) => b.id)).toEqual(['last_light']);
    expect(getAvailableBossesForTide(30).map((b) => b.id)).toEqual(['abyssal_angler']);

    const baseSnag = createBossFightState({ bossId: 'snag', maxResolve: 1000, tide: 5, rng: MID });
    const t15Snag = createBossFightState({ bossId: 'snag', maxResolve: 1000, tide: 15, rng: MID });
    const t25Snag = createBossFightState({ bossId: 'snag', maxResolve: 1000, tide: 25, rng: MID });
    expect(t15Snag.armorPlatesRemaining).toBe(baseSnag.armorPlatesRemaining + 1);
    expect(t25Snag.armorPlatesRemaining).toBe(baseSnag.armorPlatesRemaining + 2);
    expect(getEffectiveBossPhysicsMod(t25Snag, 0, 25).speedMult).toBeGreaterThan(
      getEffectiveBossPhysicsMod(baseSnag, 0, 5).speedMult,
    );
    expect(getEffectiveBossCreatureMoves(baseSnag, 5)).toEqual([]);
    expect(getEffectiveBossCreatureMoves(t15Snag, 15)).toEqual(['ink']);
    expect(getEffectiveBossCreatureMoves(t25Snag, 25)).toEqual(['ink', 'shock', 'mimic']);
    expect(getEndlessBossScaling(30).tier).toBe(5);

    // Phase shifts preserve Endless armor bonus
    const shifted = evaluateBossCatchHit(t15Snag, {
      currentScore: 0,
      rawPoints: 600,
      fish: { family: 'shoreline', traits: [], rarity: 'rare', weightKg: 4, edition: 'standard' },
      tide: 15,
      rng: MID,
    });
    expect(shifted.phaseChanged).toBe(true);
    expect(shifted.nextFight.armorPlatesRemaining).toBe(V2_BOSS_BY_ID.snag.phases[1].armorPlates + 1);

    // Mini-bosses stay isolated from Endless boss scaling
    const baseMini = createBossFightState({
      bossId: 'snag',
      miniBossId: 'mb_gull_gang',
      maxResolve: 1000,
      tide: 2,
      rng: MID,
    });
    const endlessMini = createBossFightState({
      bossId: 'snag',
      miniBossId: 'mb_gull_gang',
      maxResolve: 1000,
      tide: 30,
      rng: MID,
    });
    expect(endlessMini.armorPlatesRemaining).toBe(baseMini.armorPlatesRemaining);
    expect(getEffectiveBossPhysicsMod(endlessMini, 0, 30)).toEqual(getEffectiveBossPhysicsMod(baseMini, 0, 2));
    expect(getEffectiveBossCreatureMoves(endlessMini, 30)).toEqual(MINI_BOSS_BY_ID.mb_gull_gang.creatureMoves);
  });

  it('rotates all 8 locations & 10 mini-bosses in Endless charts, scales cash & boss pearls, and lifts interest cap', () => {
    const rng = makeLocalRng(888);
    const seenLocations = new Set<string>();
    const seenMinis = new Set<string>();
    for (let i = 0; i < 120; i++) {
      const tide = 11 + (i % 20);
      const chart = generateSeaChart(tide, rng);
      expect(validateSeaChart(chart)).toEqual([]);
      const col0 = chart.nodes.filter((n) => n.col === 0);
      for (const n of col0) {
        seenLocations.add(n.locationId!);
        expect(n.moneyReward).toBe(5 + (tide - 10));
      }
      const elite = chart.nodes.find((n) => n.kind === 'fishing_elite')!;
      seenMinis.add(elite.miniBossId!);
      expect(elite.moneyReward).toBe(9 + MINI_BOSS_BY_ID[elite.miniBossId!].moneyRewardBonus + (tide - 10));
      const bossNode = chart.nodes.find((n) => n.kind === 'tide_boss')!;
      expect(bossNode.pearlReward).toBe(4 + Math.floor((tide - 10) / 2));
    }
    expect(seenLocations.size).toBe(V2_LOCATION_LIST.length);
    expect(seenMinis.size).toBe(MINI_BOSS_LIST.length);

    // Endless interest cap: base 12, +2 every 5 Endless tides, max 16
    const g = dispatchV2(createV2Game(), { type: 'run.start', seed: 19, rodId: 'bamboo' }).state;
    const r = g.session!.run;
    r.activeEffects.push({
      id: 'big-interest-test',
      name: 'Big Interest',
      expires: 'run',
      rules: [
        {
          id: 'big-interest-rule',
          phase: 'run_passive',
          when: { kind: 'always' },
          ops: [{ op: 'passive_mod', key: 'interestCap', delta: 20 }],
        },
      ],
    });
    r.tide = 10;
    expect(getV2InterestCap(r, g.profile)).toBe(12);
    r.endless = true;
    r.tide = 14;
    expect(getV2InterestCap(r, g.profile)).toBe(12);
    r.tide = 15;
    expect(getV2InterestCap(r, g.profile)).toBe(14);
    r.tide = 20;
    expect(getV2InterestCap(r, g.profile)).toBe(16);
    r.tide = 30;
    expect(getV2InterestCap(r, g.profile)).toBe(16);
  });

  it('skips zero-dollar DebtAudit modals, preserves Tide 10 pearls/victory across Endless, drafts tank & milestone bonuses, and allows run.start after terminal phases', () => {
    // 1. Zero-dollar audit skips modal mid-campaign (Tide 3 -> Tide 4)
    const g = dispatchV2(createV2Game(), { type: 'run.start', seed: 55, rodId: 'bamboo' }).state;
    const r = g.session!.run;
    r.tide = 3;
    r.chart = generateSeaChart(3, makeLocalRng(3));
    const t3Boss = r.chart.nodes.find((n) => n.kind === 'tide_boss')!;
    r.activeNodeId = t3Boss.id;
    r.debt.principal = 0;
    r.debt.currentTideDue = 0;
    r.debt.paidThisTide = 0;
    g.session!.phase = {
      kind: 'encounter_clear',
      summary: {
        nodeTitle: t3Boss.title,
        nodeKind: 'tide_boss',
        targetScore: 5400,
        achievedScore: 6000,
        baseReward: 13,
        unusedCastBonus: 1,
        pearlsEarned: 4,
        dreadDelta: 0,
        lineDurability: 90,
        livewellChoicesRemaining: false,
        fieldActionUsed: false,
      },
    };
    const afterT3 = dispatchV2(g, { type: 'clear.continue' });
    expect(afterT3.ok).toBe(true);
    expect(afterT3.state.session!.phase.kind).toBe('chart');
    expect(afterT3.state.session!.run.tide).toBe(4);
    expect(afterT3.state.session!.run.narrative.log.some((e) => e.trigger === 'debt_paid')).toBe(true);
    expect(validateV2State(afterT3.state)).toEqual([]);

    // 2. Zero-dollar audit on Tide 10 transitions directly to victory, credits profile pearls WITHOUT wiping run pearls
    const g10 = dispatchV2(createV2Game(), { type: 'run.start', seed: 66, rodId: 'bamboo' }).state;
    g10.profile.pearls = 5;
    const r10 = g10.session!.run;
    r10.tide = 10;
    r10.pearls = 12;
    r10.chart = generateSeaChart(10, makeLocalRng(10));
    const t10Boss = r10.chart.nodes.find((n) => n.kind === 'tide_boss')!;
    r10.activeNodeId = t10Boss.id;
    r10.debt.principal = 0;
    r10.debt.currentTideDue = 0;
    r10.debt.paidThisTide = 0;
    g10.session!.phase = {
      kind: 'encounter_clear',
      summary: {
        nodeTitle: t10Boss.title,
        nodeKind: 'tide_boss',
        targetScore: 610000,
        achievedScore: 650000,
        baseReward: 20,
        unusedCastBonus: 1,
        pearlsEarned: 4,
        dreadDelta: 0,
        lineDurability: 90,
        livewellChoicesRemaining: false,
        fieldActionUsed: false,
      },
    };
    const wonRes = dispatchV2(g10, { type: 'clear.continue' });
    const won = wonRes.state;
    const achPearls = wonRes.events.reduce((sum, e) => sum + (e.type === 'achievement' ? e.pearls : 0), 0);
    const expectedAfterWin = 5 + 12 + achPearls;
    expect(won.session!.phase).toEqual({ kind: 'victory', endingId: 'paid_in_full', secretUnlocked: false });
    expect(won.profile.pearls).toBe(expectedAfterWin); // 5 + 12 banked immediately (+ achievement pearls)
    expect(won.session!.run.pearls).toBe(12); // kept usable for Endless!

    // Enter Endless: pearls stay 12; earning +6 -> 18 and abandoning banks ONLY the +6 new pearls and preserves won:true
    const endless = dispatchV2(won, { type: 'run.enter_endless' }).state;
    expect(endless.session!.run.tide).toBe(11);
    expect(endless.session!.run.pearls).toBe(12);
    endless.session!.run.pearls += 6; // now 18
    const abandoned = dispatchV2(endless, { type: 'run.abandon' }).state;
    expect(abandoned.profile.pearls).toBe(expectedAfterWin + 6); // no double-banking!
    expect(abandoned.profile.lastRunSummary).toMatchObject({
      endedAtTide: 11,
      won: true,
      endingId: 'paid_in_full',
      reason: 'abandoned',
    });

    // Dying in Endless also preserves won:true & endingId in lastRunSummary and avoids double-banking pearls
    const endless2 = dispatchV2(won, { type: 'run.enter_endless' }).state;
    endless2.session!.run.tide = 15;
    endless2.session!.run.chart = generateSeaChart(15, makeLocalRng(15));
    const t15Boss = endless2.session!.run.chart.nodes.find((n) => n.kind === 'tide_boss')!;
    for (const n of endless2.session!.run.chart.nodes) n.state = n === t15Boss ? 'reachable' : 'cleared';
    const inT15Boss = dispatchV2(endless2, { type: 'chart.enter_node', nodeId: t15Boss.id }).state;
    expect(inT15Boss.session!.run.bossFight?.bossId).toBe('leviathan');
    expect(inT15Boss.session!.run.bossFight?.armorPlatesRemaining).toBe(V2_BOSS_BY_ID.leviathan.phases[0].armorPlates + 1);
    // Milestone clear bonus at Endless Tide 15: -10 Dread & +2 Pearls
    const winT15 = structuredClone(inT15Boss);
    winT15.session!.run.narrative.dread = 35;
    winT15.session!.run.roundScore = winT15.session!.run.targetScore;
    winT15.session!.run.castsRemaining = 1;
    const beforePearls = winT15.session!.run.pearls;
    const clearedT15 = dispatchV2(
      dispatchV2(winT15, {
        type: 'fishing.start_cast',
        tier: 1,
        bobberX: 0.5,
        bobberY: 0.5,
        spotBonus: false,
        headSweetSpot: false,
      }).state,
      { type: 'fishing.bail_cast' },
    );
    expect(clearedT15.ok).toBe(true);
    expect(clearedT15.state.session!.phase.kind).toBe('encounter_clear');
    expect(clearedT15.state.session!.run.pearls).toBe(beforePearls + (t15Boss.pearlReward ?? 0) + 2);
    expect(clearedT15.state.session!.run.narrative.dread).toBeLessThan(35);

    // Tank Draft fires at Endless Tide 12 (when shipboardTank has open slot & options exist)
    const pre12 = dispatchV2(won, { type: 'run.enter_endless' }).state;
    pre12.session!.run.speciesRunMastery = { bass: 1 };
    pre12.session!.run.debt.principal = 0;
    pre12.session!.run.debt.currentTideDue = 0;
    const t11Boss = pre12.session!.run.chart.nodes.find((n) => n.kind === 'tide_boss')!;
    pre12.session!.run.activeNodeId = t11Boss.id;
    pre12.session!.phase = {
      kind: 'encounter_clear',
      summary: {
        nodeTitle: t11Boss.title,
        nodeKind: 'tide_boss',
        targetScore: 1000,
        achievedScore: 1000,
        baseReward: 21,
        unusedCastBonus: 0,
        pearlsEarned: 4,
        dreadDelta: 0,
        lineDurability: 90,
        livewellChoicesRemaining: false,
        fieldActionUsed: false,
      },
    };
    const atTide12 = dispatchV2(pre12, { type: 'clear.continue' }).state;
    expect(atTide12.session!.run.tide).toBe(12);
    expect(atTide12.session!.phase.kind).toBe('tank_draft');

    // Losing in Endless preserves won:true & endingId, and run.start cleanly replaces gameover/victory/title
    const loseT15 = structuredClone(inT15Boss);
    loseT15.session!.run.castsRemaining = 1;
    loseT15.session!.run.roundScore = 0;
    const castFail = dispatchV2(loseT15, {
      type: 'fishing.start_cast',
      tier: 1,
      bobberX: 0.5,
      bobberY: 0.5,
      spotBonus: false,
      headSweetSpot: false,
    }).state;
    const lostEndless = dispatchV2(castFail, { type: 'fishing.bail_cast' }).state;
    expect(lostEndless.session!.phase).toEqual({ kind: 'gameover', reason: 'quota_shortfall' });
    expect(lostEndless.profile.pearls).toBe(expectedAfterWin); // no double-bank
    expect(lostEndless.profile.lastRunSummary).toMatchObject({
      endedAtTide: 15,
      won: true,
      endingId: 'paid_in_full',
      reason: 'quota_shortfall',
      killerBossId: 'leviathan',
    });

    // run.start cleanly replaces gameover, victory, and title sessions
    const restartedFromGameover = dispatchV2(lostEndless, { type: 'run.start', seed: 999, rodId: 'bamboo' });
    expect(restartedFromGameover.ok).toBe(true);
    expect(restartedFromGameover.state.session!.phase.kind).toBe('chart');
    expect(restartedFromGameover.state.session!.run.tide).toBe(1);

    const restartedFromVictory = dispatchV2(won, { type: 'run.start', seed: 1000, rodId: 'deep_carbon' });
    expect(restartedFromVictory.ok).toBe(true);
    expect(restartedFromVictory.state.session!.phase.kind).toBe('chart');

    const titleSession = structuredClone(restartedFromVictory.state);
    titleSession.session!.phase = { kind: 'title' };
    const restartedFromTitle = dispatchV2(titleSession, { type: 'run.start', seed: 1001, rodId: 'high_roller' });
    expect(restartedFromTitle.ok).toBe(true);
    expect(restartedFromTitle.state.session!.phase.kind).toBe('chart');
  });
});
