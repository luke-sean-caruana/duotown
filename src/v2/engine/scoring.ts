import type { CatchPerformance, ComboResult, FishFamily, ScoringStep } from '../../types/game';
import { detectCombos } from '../../game/scoring';
import { evaluateHatAndRodEffects, getForcedEdition, isMultBonusSuppressed } from '../../expansion/bossUnlocks';
import { getLocation, getLure, getTackleMod, getTideChart } from '../content/registry';
import { evaluateBossCatchHit } from '../bosses/bosses';
import { evalCondition, filterPhaseRules, resolveScaledValue, type EvalContext } from '../core/modifiers';
import { makeLocalRng } from '../core/rng';
import type { Edition } from '../types/ids';
import type {
  EffectOp,
  HookPhase,
  V2FishSpecies,
  V2MetaProfile,
  V2RunState,
  V2ScoringBreakdown,
} from '../types/state';
import { computeV2MetaCharmBonuses, tankBonuses } from './meta';
import { passive, sources, type Source } from './rules';

export interface CatchInput {
  run: V2RunState;
  profile: V2MetaProfile;
  species: V2FishSpecies;
  weightKg: number;
  edition: Edition;
  performance: CatchPerformance;
  echoActive?: boolean;
  waterMatchedBait?: boolean;
  aberrant?: boolean;
  parryCount?: number;
  rng?: () => number;
}
export function catchContext(input: CatchInput): EvalContext {
  const { run: r, species: s, weightKg, performance: p } = input;
  const sweetStreak = Math.max(0, Math.min(10, p.sweetStreak));
  return {
    family: s.family,
    traits: [...s.traits],
    rarity: s.rarity,
    edition: getForcedEdition(r.activeRelicRodId, r.totalFishCaught, input.edition) ?? input.edition,
    weightKg,
    castIndex: r.maxCasts - r.castsRemaining,
    isLastCast: r.castsRemaining === 0,
    castTier: p.castTier,
    waterType: getLocation(r.chart.selectedLocationId).waterType,
    combos: [],
    flags: {
      perfectHook: p.perfectHook,
      headSweetSpot: !!p.headSweetSpot,
      waterMatched: !!input.waterMatchedBait,
      echoActive: !!input.echoActive || r.activeEffects.some((x) => x.id === 'echo_sonar'),
      isNewRecord: weightKg > (r.runBestWeights[s.id] ?? 0),
      snappedSaved: false,
      aberrant: !!input.aberrant,
    },
    metrics: {
      money: r.money,
      pearls: r.pearls,
      chum: r.chumRemaining,
      baitsHeld: r.baits.length,
      sweetStreak,
      aquariumCount: r.shipboardTank.filter(Boolean).length,
      curseCount: r.curses.length,
      cursedLureCount: r.lures.filter((x) => x.corrupted || getLure(x.id).isCursed).length,
      modCount: r.lures.reduce((a, x) => a + x.sockets.length, 0),
      crewCount: r.crew.length,
      totalFishCaught: r.totalFishCaught,
      rarityDistinctInBlind: new Set([...r.livewell.map((x) => x.rarity), s.rarity]).size,
      weightKg,
      lureEmptySlots: Math.max(0, r.lureSlots - r.lures.length),
      fishDifficulty: s.reelDifficulty,
      scalingValue: 0,
      bondLevel: 1,
      dread: r.narrative.dread,
      debtOwed: r.debt.principal,
    },
    luckyPower: r.lures.filter((x) => x.id === 'lucky_clover').length,
    rng: input.rng ?? makeLocalRng(0),
  };
}
function combos(r: V2RunState, s: V2FishSpecies, c: EvalContext) {
  // The frozen v1 combo API only compares IDs and never indexes the v1 catalog.
  const result = detectCombos(
    r.livewell as Parameters<typeof detectCombos>[0],
    { speciesId: s.id, family: s.family, rarity: s.rarity, weightKg: c.weightKg } as Parameters<
      typeof detectCombos
    >[1],
  );
  function add(
    id: string,
    name: string,
    scoreBonus: number,
    multBonus: number,
    multFactor: number,
    shortDesc: string,
  ) {
    result.push({ id: id as ComboResult['id'], name, scoreBonus, multBonus, multFactor, shortDesc });
  }
  if (c.traits.some((t) => r.livewell.filter((x) => x.traits.includes(t)).length >= 2))
    add('trait_pack', 'Trait Pack', 35, 3, 1, 'Three fish share a trait');
  if (c.traits.includes('apex') && r.livewell.at(-1)?.traits.includes('apex'))
    add('apex_chain', 'Apex Chain', 50, 0, 1.3, 'Consecutive apex predators');
  if (
    c.traits.includes('spectral') &&
    (c.flags.echoActive || r.livewell.some((x) => x.traits.includes('spectral')))
  )
    add('spectral_echo', 'Spectral Echo', 25, 4, 1, 'Echo or repeat spectral catch');
  if (c.waterType === 'abyssal' && (s.family === 'deepwater' || c.flags.aberrant))
    add('abyssal_tithe', 'Abyssal Tithe', 40, 0, 1.2, 'Deepwater or aberrant catch in the abyss');
  return result;
}
export function scoreCatch(input: CatchInput) {
  const { run: r, profile, species: s, performance: p, weightKg } = input,
    c = catchContext(input),
    m = c.metrics;
  const all = sources(r),
    tank = tankBonuses(r, profile),
    a = tank.a;
  const lures = r.lures.map((l) => ({ ...l, sockets: [...l.sockets] })),
    limit = Math.max(0, r.lureSlots - r.debt.lockedLureSlots);
  const steps: ScoringStep[] = [],
    effects: EffectOp[] = [];
  const family = s.family as FishFamily,
    suppress = isMultBonusSuppressed(r.equippedHatId, family, s.rarity);
  let score = 0,
    mult = 0,
    money = 0,
    pearls = 0;
  function emit(
    sourceType: ScoringStep['sourceType'],
    sourceId: string,
    label: string,
    scoreDelta = 0,
    multDelta = 0,
    multFactor = 1,
    moneyDelta = 0,
    pearlDelta = 0,
  ) {
    if (suppress && sourceId !== s.id) {
      multDelta = Math.min(0, multDelta);
      multFactor = Math.min(1, multFactor);
    }
    if (!scoreDelta && !multDelta && multFactor === 1 && !moneyDelta && !pearlDelta) return;
    score += scoreDelta;
    mult = (mult + multDelta) * multFactor;
    money += moneyDelta;
    pearls += pearlDelta;
    steps.push({
      sourceType,
      sourceId,
      label,
      scoreDelta,
      multDelta,
      multFactor,
      moneyDelta,
      pearlDelta,
      runningScore: score,
      runningMult: mult,
    });
  }
  const depthCap = passive(r, 'retriggerDepth', 1);
  const curseScale = Math.max(0, 1 - passive(r, 'curseDampenPct') - tank.curse_dampen);
  const chart = getTideChart(s.family),
    level = Math.max(0, r.familyLevels[s.family] - 1);
  const rank = Math.min(3, Math.floor(((r.speciesRunMastery[s.id] ?? 0) + 1) / 2));
  const weight = Math.round(
    s.baseScore *
      0.5 *
      Math.max(0, Math.min(2, (weightKg - s.baseWeightMinKg) / (s.baseWeightMaxKg - s.baseWeightMinKg))),
  );
  const base = s.baseScore * (c.flags.echoActive ? 2 : 1);
  function apply(src: Source, phase: HookPhase, i = -1, path: number[] = [], depth = 0, power = 1) {
    const l = lures[i];
    m.scalingValue = l?.scalingValue ?? 0;
    m.bondLevel = src.bond ?? 1;
    if (src.bond) power *= 1 + 0.25 * (src.bond - 1);
    if (src.id.startsWith('cur_')) power *= curseScale;
    const fire = (sc = 0, mu = 0, x = 1, cash = 0, pr = 0) =>
      emit('lure', src.id, src.name, sc * power, mu * power, 1 + (x - 1) * power, cash * power, pr * power);
    let matched = false;
    for (const rule of filterPhaseRules(src.rules, phase)) {
      if (matched && rule.tags?.includes('exclusive_fallback')) continue;
      if (!evalCondition(rule.when, c)) continue;
      matched = true;
      for (const op of rule.ops) {
        switch (op.op) {
          case 'score_add':
            fire(resolveScaledValue(op.value, m));
            break;
          case 'mult_add':
            fire(0, resolveScaledValue(op.value, m));
            break;
          case 'mult_x':
            fire(0, 0, resolveScaledValue(op.value, m));
            break;
          case 'score_x':
            if (!rule.tags?.includes('echo_cast')) fire(score * (op.value - 1));
            break;
          case 'money_add':
            fire(0, 0, 1, resolveScaledValue(op.value, m));
            break;
          case 'pearl_add':
            fire(0, 0, 1, 0, resolveScaledValue(op.value, m));
            break;
          case 'scale_inc':
            if (l && (!op.perTideCap || l.tideGrowthCount < op.perTideCap)) {
              l.scalingValue = Math.min(op.cap ?? Infinity, l.scalingValue + op.delta);
              l.tideGrowthCount++;
            }
            break;
          case 'grant_trait':
            if (!c.traits.includes(op.trait)) c.traits.push(op.trait);
            break;
          case 'force_edition':
            if (!op.cycle && (c.edition === 'standard' || op.edition === 'polychrome')) c.edition = op.edition;
            break;
          case 'retrigger_fish':
            fire(
              (base +
                weight +
                level * chart.scoreBonus +
                (op.includeEditionFlat && c.edition === 'foil' ? 50 : 0)) *
                op.count,
              (s.baseMult + level * chart.multBonus + (op.includeEditionFlat && c.edition === 'holo' ? 10 : 0)) *
                op.count,
            );
            break;
          case 'copy_slot':
            slot(i + (op.target === 'left' ? -1 : 1), path, depth);
            break;
          case 'retrigger_slot':
            if (depth < depthCap)
              for (let k = 0; k < op.count; k++) {
                const idx = {
                  first: 0,
                  left: i - 1,
                  right: i + 1,
                  self: i,
                  random: Math.floor(c.rng() * lures.length),
                }[op.target];
                slot(idx, [], depth + 1);
              }
            break;
          default:
            effects.push(op);
        }
        m.scalingValue = l?.scalingValue ?? 0;
        m.bondLevel = src.bond ?? 1;
      }
    }
  }
  function slot(i: number, path: number[], depth: number) {
    const l = lures[i];
    if (!l || i >= limit || path.includes(i) || l.rusted) return;
    const visited = [...path, i];
    apply(getLure(l.id), 'score_lure', i, visited, depth);
    for (const id of l.sockets) apply(getTackleMod(id), 'score_lure', i, visited, depth, 1 + tank.socket_power);
    if (l.corrupted) emit('lure', l.instanceId, 'Corruption', 0, 0, 1.4);
    if (l.edition !== 'standard')
      emit(
        'edition',
        l.instanceId,
        l.edition,
        l.edition === 'foil' ? 50 : 0,
        l.edition === 'holo' ? 10 : 0,
        l.edition === 'polychrome' ? 1.35 : 1,
      );
  }
  for (const src of all) if (!lures.some((x) => x.id === src.id)) apply(src, 'pre_score_mutate');
  for (const [i, l] of lures.slice(0, limit).entries()) apply(getLure(l.id), 'pre_score_mutate', i);
  c.combos = combos(r, s, c);
  emit('fish', s.id, s.name, base, s.baseMult);
  emit('family', chart.id, chart.name, level * chart.scoreBonus, level * chart.multBonus);
  emit('star', 'mastery', 'Run Mastery', 12 * rank, rank);
  emit('fish', 'weight', weightKg + ' kg', weight);
  emit('edition', c.edition, c.edition, c.edition === 'foil' ? 50 : 0, c.edition === 'holo' ? 10 : 0);
  for (const src of all) apply(src, 'score_fish');
  if (p.perfectHook) emit('skill', 'perfect_hook', 'Perfect Hook', 15, 1);
  emit('skill', 'sweet_streak', 'Sweet Streak', 2 * m.sweetStreak);
  if (p.headSweetSpot) emit('skill', 'head_sweet_spot', 'Head Sweet-Spot', 20, 1);
  else if (p.spotBonus) emit('skill', 'spot_bonus', 'On Target', 10);
  if (p.castTier >= 2) emit('skill', 'cast_tier', 'Power Cast', 0, 2);
  for (const x of c.combos) emit('combo', x.id, x.name, x.scoreBonus, x.multBonus, x.multFactor);
  emit(
    'aquarium',
    'tank',
    'Shipboard Tank',
    a.scoreFlat + (a.familyScore[family] ?? 0),
    a.multFlat + (a.familyMult[family] ?? 0) + c.traits.reduce((sum, t) => sum + (tank.traits[t] ?? 0), 0),
    a.multX,
    a.cashPerCatch,
    a.pearlBonus,
  );
  emit('charm', 'charms', 'Charms', 0, 0, computeV2MetaCharmBonuses(profile).multX);
  lures.forEach((_, i) => slot(i, [], 0));
  for (const buff of r.activeEffects) {
    apply(buff, 'score_lure');
    if (buff.id.startsWith('hexe:')) slot(Number(buff.id.slice(5)), [], 0);
  }
  for (const src of all) apply(src, 'score_board');
  const gear = evaluateHatAndRodEffects({
    hatId: r.equippedHatId,
    relicRodId: r.activeRelicRodId,
    family,
    rarity: s.rarity,
    weightKg,
    edition: c.edition,
    castIndexInBlind: c.castIndex - 1,
    totalCastsThisBlind: r.maxCasts,
    money: r.money,
    sweetStreak: m.sweetStreak,
    totalFishCaught: r.totalFishCaught,
  });
  emit(
    'lure',
    'gear',
    'Hat and Rod',
    gear.scoreDelta,
    gear.multDelta,
    1 + gear.notes.reduce((sum, n) => sum + (n.multFactor ?? 1) - 1, 0),
    gear.moneyDelta,
    gear.pearlDelta,
  );
  for (const src of all) apply(src, 'score_finisher');
  if (c.flags.waterMatched) emit('skill', 'water_match', 'Matched Bait', 0, 0, 1.25);
  if (p.castTier === 3) emit('skill', 'trophy', 'Trophy Cast', 0, 0, 1.25);
  if (c.edition === 'polychrome') emit('edition', 'polychrome', 'Polychrome', 0, 0, 1.35);
  for (const src of all) {
    apply(src, 'score_penalty');
    apply(src, 'post_catch');
  }
  const totalPoints = Math.max(0, Math.round(score * mult));
  const hit = r.bossFight
    ? evaluateBossCatchHit(r.bossFight, {
        currentScore: r.roundScore,
        rawPoints: totalPoints,
        fish: { ...c, perfectHook: p.perfectHook, parryCount: input.parryCount },
        heat: r.heat,
        rng: c.rng,
      })
    : null;
  const breakdown: V2ScoringBreakdown = {
    steps,
    finalScore: score,
    finalMult: mult,
    totalPoints,
    cappedPoints: hit?.cappedPoints ?? totalPoints,
    moneyEarned: Math.max(-r.money, Math.round(money)),
    pearlsEarned: Math.round(pearls),
    combos: c.combos,
    updatedLures: lures,
    armorBlockedPct: hit?.armorBlockedPct ?? 0,
    weakPointHit: hit?.weakPointHit ?? false,
  };
  return { breakdown, hit, effects, traits: c.traits, edition: c.edition };
}
export function evaluateV2CatchScore(input: CatchInput): V2ScoringBreakdown {
  return scoreCatch(input).breakdown;
}
