// Pure data-driven ModifierRule evaluator and PhysicsMod aggregator.

import { RARITY_ORDER } from '../../data/fish';
import type { CastTier, Edition, Rarity } from '../../types/game';
import type { FishTrait, V2FishFamily, WaterType } from '../types/ids';
import type {
  ConditionExpr,
  EffectOp,
  HookPhase,
  MetricKey,
  ModifierRule,
  PhysicsMod,
  ScaledValue,
  V2ComboResult,
} from '../types/state';

export interface EvalContext {
  family: V2FishFamily;
  traits: FishTrait[];
  rarity: Rarity;
  edition: Edition;
  weightKg: number;
  castIndex: number;
  isLastCast: boolean;
  castTier: CastTier;
  waterType: WaterType;
  combos: V2ComboResult[];
  flags: {
    echoActive: boolean;
    perfectHook: boolean;
    headSweetSpot: boolean;
    waterMatched: boolean;
    isNewRecord: boolean;
    snappedSaved: boolean;
    aberrant: boolean;
  };
  metrics: Record<MetricKey, number>;
  luckyPower: number;
  rng: () => number;
}

export function createDefaultPhysicsMod(): PhysicsMod {
  return {
    speedMult: 1,
    switchIntervalMult: 1,
    drainMult: 1,
    fatigueGainMult: 1,
    pumpGainMult: 1,
    sweetZoneAdd: 0,
    snagIntervalMult: 1,
    undertowDrainAdd: 0,
    ghostFlickerAmp: 0,
    surgeSpikeMult: 1,
    startProgressAdd: 0,
    wrongPumpSlipMult: 1,
    telegraphAddSec: 0,
    snagImmune: false,
  };
}

export function mergePhysicsMod(base: PhysicsMod, patch: Partial<PhysicsMod>): PhysicsMod {
  return {
    speedMult: base.speedMult * (patch.speedMult ?? 1),
    switchIntervalMult: base.switchIntervalMult * (patch.switchIntervalMult ?? 1),
    drainMult: base.drainMult * (patch.drainMult ?? 1),
    fatigueGainMult: base.fatigueGainMult * (patch.fatigueGainMult ?? 1),
    pumpGainMult: base.pumpGainMult * (patch.pumpGainMult ?? 1),
    sweetZoneAdd: base.sweetZoneAdd + (patch.sweetZoneAdd ?? 0),
    snagIntervalMult: base.snagIntervalMult * (patch.snagIntervalMult ?? 1),
    undertowDrainAdd: base.undertowDrainAdd + (patch.undertowDrainAdd ?? 0),
    ghostFlickerAmp: base.ghostFlickerAmp + (patch.ghostFlickerAmp ?? 0),
    surgeSpikeMult: base.surgeSpikeMult * (patch.surgeSpikeMult ?? 1),
    startProgressAdd: base.startProgressAdd + (patch.startProgressAdd ?? 0),
    wrongPumpSlipMult: base.wrongPumpSlipMult * (patch.wrongPumpSlipMult ?? 1),
    telegraphAddSec: base.telegraphAddSec + (patch.telegraphAddSec ?? 0),
    snagImmune: base.snagImmune || Boolean(patch.snagImmune),
  };
}

export function evaluateLuckyProb(baseProb: number, luckyPower: number): number {
  return Math.min(1, Math.max(0, baseProb * 2 ** Math.max(0, luckyPower)));
}

export function evalCondition(expr: ConditionExpr, ctx: EvalContext): boolean {
  switch (expr.kind) {
    case 'always':
      return true;
    case 'family':
      return expr.in.includes(ctx.family);
    case 'trait':
      return expr.anyOf.some((t) => ctx.traits.includes(t));
    case 'rarity_at_least':
      return RARITY_ORDER.indexOf(ctx.rarity) >= RARITY_ORDER.indexOf(expr.min);
    case 'rarity_at_most':
      return RARITY_ORDER.indexOf(ctx.rarity) <= RARITY_ORDER.indexOf(expr.max);
    case 'edition':
      return expr.in.includes(ctx.edition);
    case 'weight':
      return (
        (expr.gte === undefined || ctx.weightKg >= expr.gte) &&
        (expr.lte === undefined || ctx.weightKg <= expr.lte)
      );
    case 'cast_index':
      if (expr.isLast !== undefined && ctx.isLastCast !== expr.isLast) return false;
      if (expr.eq !== undefined && ctx.castIndex !== expr.eq) return false;
      if (expr.gte !== undefined && ctx.castIndex < expr.gte) return false;
      if (expr.lte !== undefined && ctx.castIndex > expr.lte) return false;
      return true;
    case 'cast_tier':
      return expr.in.includes(ctx.castTier);
    case 'water':
      return expr.in.includes(ctx.waterType);
    case 'combo_count':
      if (ctx.combos.length < expr.gte) return false;
      return expr.hasId ? ctx.combos.some((c) => c.id === expr.hasId) : true;
    case 'flag':
      return ctx.flags[expr.key];
    case 'stat_cmp': {
      const m = ctx.metrics[expr.metric] ?? 0;
      if (expr.op === '>=') return m >= expr.value;
      if (expr.op === '<=') return m <= expr.value;
      if (expr.op === '==') return m === expr.value;
      return expr.value !== 0 && m % expr.value === 0;
    }
    case 'chance': {
      const p = expr.luckyScaled ? evaluateLuckyProb(expr.baseProb, ctx.luckyPower) : expr.baseProb;
      return ctx.rng() < p;
    }
    case 'all':
      return expr.rules.every((r) => evalCondition(r, ctx));
    case 'any':
      return expr.rules.some((r) => evalCondition(r, ctx));
    case 'not':
      return !evalCondition(expr.rule, ctx);
  }
}

export function resolveScaledValue(val: number | ScaledValue, metrics: Record<MetricKey, number>): number {
  if (typeof val === 'number') return val;
  const rawMetric = metrics[val.per] ?? 0;
  const stepped = val.step && val.step > 0 ? Math.floor(rawMetric / val.step) : rawMetric;
  let result = val.base + stepped * val.factor;
  if (val.cap !== undefined) result = Math.min(val.cap, result);
  if (val.floor !== undefined) result = Math.max(val.floor, result);
  return result;
}

export function collectPhysicsMods(rules: readonly ModifierRule[], ctx?: EvalContext): PhysicsMod {
  let acc = createDefaultPhysicsMod();
  for (const rule of rules) {
    if (rule.phase !== 'reel_physics') continue;
    if (ctx && !evalCondition(rule.when, ctx)) continue;
    if (!ctx && rule.when.kind !== 'always') continue;
    for (const op of rule.ops) {
      if (op.op === 'physics_mod') {
        acc = mergePhysicsMod(acc, op.patch);
      }
    }
  }
  return acc;
}

export function filterPhaseRules(rules: readonly ModifierRule[], phase: HookPhase): ModifierRule[] {
  return rules
    .filter((r) => r.phase === phase)
    .slice()
    .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
}

export function hasOp(rule: ModifierRule, opName: EffectOp['op']): boolean {
  return rule.ops.some((o) => o.op === opName);
}
