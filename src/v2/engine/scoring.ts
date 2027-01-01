import type { CatchPerformance, FishFamily, ScoringStep } from '../../types/game';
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
  V2ComboResult,
  V2FishSpecies,
  V2MetaProfile,
  V2RunState,
  V2ScoringBreakdown,
} from '../types/state';
import { computeV2MetaCharmBonuses, tankBonuses } from './meta';
import { activeLures, lureLimit, passive, sources, type Source } from './rules';

export interface CatchInput {
  run: V2RunState;
  profile: V2MetaProfile;
  species: V2FishSpecies;
  weightKg: number;
  edition: Edition;
  performance: CatchPerformance & { isChampion?: boolean };
  isChampion?: boolean;
  echoActive?: boolean;
  waterMatchedBait?: boolean;
  aberrant?: boolean;
  parryCount?: number;
  /** Bonus or penalty for how cleanly a boss duel round was won. */
  duel?: { label: string; factor: number };
  rng?: () => number;
}
export function catchContext(input: CatchInput): EvalContext {
  const { run: r, species: s, weightKg, performance: p } = input;
  const equipped = activeLures(r);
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
      cursedLureCount: equipped.filter((x) => x.corrupted || getLure(x.id).isCursed).length,
      modCount: equipped.reduce((a, x) => a + x.sockets.length, 0),
      crewCount: r.crew.length,
      totalFishCaught: r.totalFishCaught,
      rarityDistinctInBlind: new Set([...r.livewell.map((x) => x.rarity), s.rarity]).size,
      weightKg,
      lureEmptySlots: Math.max(0, lureLimit(r) - r.lures.length),
      fishDifficulty: s.reelDifficulty,
      scalingValue: 0,
      bondLevel: Math.max(1, ...r.crew.map((x) => x.bondLevel)),
      dread: r.narrative.dread,
      debtOwed: r.debt.principal,
    },
    luckyPower: countLuckyLures(r),
    rng: input.rng ?? makeLocalRng(0),
  };
}
function countLuckyLures(r: V2RunState) {
  const slots = r.lures.slice(0, lureLimit(r));
  function hasLuck(i: number, visited: number[]): boolean {
    const lure = slots[i];
    if (!lure || lure.rusted || visited.includes(i)) return false;
    return getLure(lure.id).rules.some(
      (rule) =>
        rule.tags?.includes('lucky_power') ||
        (rule.phase === 'score_lure' &&
          rule.when.kind === 'always' &&
          rule.ops.some(
            (op) => op.op === 'copy_slot' && hasLuck(i + (op.target === 'left' ? -1 : 1), [...visited, i]),
          )),
    );
  }
  return slots.filter((_, i) => hasLuck(i, [])).length;
}
function combos(r: V2RunState, s: V2FishSpecies, c: EvalContext): V2ComboResult[] {
  // The frozen v1 combo API only compares IDs and never indexes the v1 catalog.
  const result: V2ComboResult[] = detectCombos(
    r.livewell as Parameters<typeof detectCombos>[0],
    { speciesId: s.id, family: s.family, rarity: s.rarity, weightKg: c.weightKg } as Parameters<
      typeof detectCombos
    >[1],
  );
  function add(
    id: V2ComboResult['id'],
    name: string,
    scoreBonus: number,
    multBonus: number,
    multFactor: number,
    shortDesc: string,
  ) {
    result.push({ id, name, scoreBonus, multBonus, multFactor, shortDesc });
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
    limit = lureLimit(r),
    maxBond = m.bondLevel;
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
  const depthCap = Math.min(2, passive(r, 'retriggerDepth', 1));
  const retriggers = new Map<number, number>();
  function rollFraction(value: number) {
    const whole = Math.floor(value);
    return whole + Number(value > whole && c.rng() < value - whole);
  }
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
    m.bondLevel = src.bond ?? maxBond;
    const bond = 1 + 0.1 * ((src.bond ?? 1) - 1);
    if (src.type === 'curse') power *= curseScale;
    const fire = (sc = 0, mu = 0, x = 1, cash = 0, pr = 0) =>
      // The shared v1 step type predates the additional v2 source labels.
      emit(
        (src.type === 'mod' ? 'lure' : (src.type ?? 'lure')) as ScoringStep['sourceType'],
        src.id,
        src.name,
        sc * power,
        mu * power,
        1 + (x - 1) * power,
        src.type === 'curse' ? -rollFraction(-cash * power) : cash * power,
        pr * power,
      );
    let matched = false;
    for (const rule of filterPhaseRules(src.rules, phase)) {
      if (matched && rule.tags?.includes('exclusive_fallback')) continue;
      if (!evalCondition(rule.when, c)) continue;
      matched = true;
      for (const op of rule.ops) {
        switch (op.op) {
          case 'score_add':
            fire(bond * resolveScaledValue(op.value, m));
            break;
          case 'mult_add':
            fire(0, bond * resolveScaledValue(op.value, m));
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
            slot(i + (op.target === 'left' ? -1 : 1), path, depth, true);
            break;
          case 'retrigger_slot':
            if (depth < depthCap)
              for (let k = 0; k < op.count; k++) {
                const idx = {
                  first: 0,
                  left: i - 1,
                  right: i + 1,
                  self: i,
                  random: Math.floor(c.rng() * Math.min(limit, lures.length)),
                }[op.target];
                slot(idx, path, depth + 1);
              }
            break;
          case 'dread_add':
            effects.push({
              ...op,
              value: src.type === 'curse' ? rollFraction(op.value * curseScale) : op.value,
            });
            break;
          default:
            effects.push(op);
        }
        m.scalingValue = l?.scalingValue ?? 0;
        m.bondLevel = src.bond ?? maxBond;
      }
    }
  }
  function slot(i: number, path: number[], depth: number, copy = false) {
    const l = lures[i];
    if (!l || i >= limit || path.includes(i) || l.rusted) return;
    if (depth > 0 && !copy) {
      const count = retriggers.get(i) ?? 0;
      if (count >= 2) return;
      retriggers.set(i, count + 1);
    }
    const visited = [...path, i];
    apply(getLure(l.id), 'score_lure', i, visited, depth);
    if (copy || depth > 0) return;
    for (const id of l.sockets)
      apply({ ...getTackleMod(id), type: 'mod' }, 'score_lure', i, visited, depth, 1 + tank.socket_power);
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
  for (const [i, l] of lures.slice(0, limit).entries()) if (!l.rusted) apply(getLure(l.id), 'pre_score_mutate', i);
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
    rollFraction(a.cashPerCatch),
    rollFraction(a.pearlBonus),
  );
  emit('charm', 'charms', 'Charms', 0, 0, computeV2MetaCharmBonuses(profile).multX);
  lures.forEach((_, i) => slot(i, [], 0));
  for (const buff of r.activeEffects) {
    apply({ ...buff, type: 'bait' }, 'score_lure');
    if (buff.id.startsWith('hexe:')) slot(Number(buff.id.slice(5)), [], 1);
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
    money: r.equippedHatId === 'gilded_tricorne' ? Math.min(75, r.money) : r.money,
    sweetStreak: m.sweetStreak,
    totalFishCaught: r.totalFishCaught,
  });
  emit(
    'lure',
    'gear',
    'Hat and Rod',
    gear.scoreDelta,
    gear.multDelta,
    gear.multFactor,
    gear.moneyDelta,
    gear.pearlDelta,
  );
  for (const src of all) apply(src, 'score_finisher');
  if (input.isChampion ?? p.isChampion) emit('skill', 'champion_haul', 'Champion Bonus', 0, 0, 1.35, 0, 1);
  if (r.tide === 10 && r.bossFight && r.narrative.flags.includes('angler_clues_seen'))
    emit('skill', 'angler_clues_seen', 'Angler Clues', 0, 0, 1.2);
  if (input.duel) emit('skill', 'duel', input.duel.label, 0, 0, input.duel.factor);
  if (c.flags.waterMatched) emit('skill', 'water_match', 'Matched Bait', 0, 0, 1.25);
  if (p.castTier === 3) emit('skill', 'trophy', 'Trophy Cast', 0, 0, 1.25);
  if (c.edition === 'polychrome') emit('edition', 'polychrome', 'Polychrome', 0, 0, 1.35);
  for (const src of all) {
    apply(src, 'score_penalty');
    apply(src, 'post_catch');
  }
  mult = Math.max(1, mult);
  const totalPoints = Math.max(0, Math.round(score * mult));
  const hit = r.bossFight
    ? evaluateBossCatchHit(r.bossFight, {
        currentScore: r.roundScore,
        rawPoints: totalPoints,
        fish: { ...c, perfectHook: p.perfectHook, parryCount: input.parryCount },
        heat: r.heat,
        tide: r.tide,
        rng: c.rng,
      })
    : null;
  const node = r.chart.nodes.find((x) => x.id === r.activeNodeId);
  // Each checkpoint limits cumulative progress. A missed cast leaves room to catch up.
  const checkpoints =
    node?.kind === 'fishing_standard'
      ? [0.42, 0.8]
      : node?.kind === 'fishing_choppy' || node?.kind === 'fishing_trophy'
        ? [0.34, 0.65, 0.88]
        : [];
  const checkpoint = checkpoints[c.castIndex - 1];
  const quota =
    !hit && !c.isLastCast && checkpoint !== undefined
      ? Math.max(0, Math.ceil(r.targetScore * checkpoint - r.roundScore))
      : Infinity;
  if (totalPoints > quota)
    steps.push({
      sourceType: 'skill',
      sourceId: 'quota',
      label: `Cast ${c.castIndex} quota · +${quota} points`,
      runningScore: score,
      runningMult: mult,
    });
  const breakdown: V2ScoringBreakdown = {
    steps,
    finalScore: score,
    finalMult: mult,
    totalPoints,
    cappedPoints: hit?.cappedPoints ?? Math.min(quota, totalPoints),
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
