import { ROD_BY_ID } from '../../data/catalog';
import { FISH_BY_ID as V1_FISH, RARITY_ORDER } from '../../data/fish';
import { pickWeighted, rollEdition, computeStarRank } from '../../game/gacha';
import { getPassiveGearEffects } from '../../expansion/bossUnlocks';
import {
  getHeatModifiers,
  getEffectiveBossPhysicsMod,
  getEffectiveBossCreatureMoves,
  V2_BOSS_BY_ID,
  applyBossFightEvent,
} from '../bosses/bosses';
import { getFish, getLocation, V2_FISH_LIST, getBait, getLure } from '../content/registry';
import { collectPhysicsMods, mergePhysicsMod } from '../core/modifiers';
import { unlockedMechanicsForTide } from '../fishing/unlocks';
import {
  createWaitJigState,
  stepWaitJig,
  getWaitJigBonuses,
  isWaitBiteReady,
  applyWaitJigTap,
} from '../fishing/jigging';
import {
  createV2ReelState,
  stepV2Reel,
  bailV2Reel,
  computeV2LineWear,
  computeV2SweetStreak,
  MAX_STEP,
} from '../fishing/reelPhysics';
import type { V2FishId, V2BaitId } from '../types/ids';
import type {
  ActiveCastTransaction,
  V2RunState,
  V2SessionState,
  V2Command,
  V2MetaProfile,
  V2Event,
  V2ReelConfig,
  FishingStage,
  V2CaughtFish,
} from '../types/state';
import { getV2CastTierCost } from './contracts';
import { applyEffect, dread, entity, repair, requireAction, useBait } from './economy';
import { computeV2MetaCharmBonuses, tankBonuses } from './meta';
import { lureLimit, passive, sources } from './rules';
import { pick } from './seaChart';
import { catchContext, scoreCatch } from './scoring';

function active(r: V2RunState, id: string) {
  return r.activeEffects.some((x) => x.id === id);
}
function mark(r: V2RunState, id: string, blind = false) {
  r.activeEffects.push({ id, name: id, expires: blind ? 'blind' : 'cast', rules: [] });
}
export function buff(r: V2RunState, id: V2BaitId) {
  const b = getBait(id);
  r.activeEffects.push({ id, name: b.name, rules: b.rules, expires: 'cast' });
}
function speciesRoll(r: V2RunState, p: V2MetaProfile, rng: () => number, luck = 0, target?: V2FishId) {
  const loc = getLocation(r.chart.selectedLocationId);
  const leviathanSwarm = sources(r).some((src) =>
    src.rules.some((rule) => rule.tags?.includes('leviathan_swarm')),
  );
  luck +=
    passive(r, 'rarityLuck') +
    computeV2MetaCharmBonuses(p).rarityLuck +
    tankBonuses(r, p).a.rarityLuck +
    (ROD_BY_ID[r.rodId]?.rarityLuckBonus ?? 0);
  const pool = V2_FISH_LIST.filter(
    (f) =>
      (f.minTide <= r.tide || (leviathanSwarm && f.family === 'leviathan' && f.minTide <= r.tide + 2)) &&
      (!active(r, 'bloodworm') || RARITY_ORDER.indexOf(f.rarity) >= 2),
  );
  return pickWeighted(
    pool,
    (f) => {
      const rank = RARITY_ORDER.indexOf(f.rarity);
      const favored =
        loc.favoredFamilies.includes(f.family) ||
        (active(r, 'wind_shrimp') && f.family === 'pelagic') ||
        (active(r, 'wisp_nectar') && f.family === 'phantom');
      const swarmMult = leviathanSwarm && f.family === 'leviathan' ? 4 : 1;
      return (
        f.dropWeight *
        (target === f.id ? 3 : 1) *
        (favored ? 2 : 1) *
        swarmMult *
        (rank >= 2 ? Math.max(0.1, 1 + luck) : 1) *
        Math.pow(Math.min(0.82, 0.35 + r.tide * 0.048), rank)
      );
    },
    rng,
  );
}
export function spawnPond(s: V2SessionState, p: V2MetaProfile, rng: () => number) {
  const r = s.run;
  r.pondFish = Array.from({ length: 6 }, () => {
    const f = speciesRoll(r, p, rng),
      dir = rng() < 0.5 ? 1 : -1;
    return {
      id: entity(s),
      speciesId: f.id,
      rarity: f.rarity,
      family: f.family,
      x: 0.1 + rng() * 0.8,
      y: 0.25 + rng() * 0.6,
      vx: dir * (0.02 + rng() * 0.05),
      vy: 0,
      dir,
      size: 1 + RARITY_ORDER.indexOf(f.rarity) * 0.08,
      glint: RARITY_ORDER.indexOf(f.rarity) >= 2,
      phase: rng() * Math.PI * 2,
    };
  }) as V2RunState['pondFish'];
}
function crew(s: V2SessionState, i: number, st: FishingStage, rng: () => number) {
  const r = s.run,
    x = r.crew[i];
  requireAction(x && !x.activeUsedThisBlind);
  x.activeUsedThisBlind = true;
  switch (x.id) {
    case 'deck_mira':
    case 'deck_sable':
      requireAction(st.kind === 'idle');
      mark(r, x.id);
      break;
    case 'deck_tomas':
      requireAction(st.kind === 'reeling');
      st.reel.progress = Math.min(99, st.reel.progress + 25);
      st.reel.drainFreezeRemaining = 2;
      break;
    case 'deck_bram':
      repair(r, 20);
      break;
    case 'deck_kora':
      requireAction(st.kind === 'reeling');
      st.reel.pinRemaining = 2.5;
      buff(r, 'spark_krill');
      break;
    case 'deck_pip':
      r.chumRemaining += 2;
      buff(r, 'bloodworm');
      break;
    case 'deck_olga':
      mark(r, x.id, true);
      r.money += 3;
      break;
    case 'deck_gideon':
      requireAction(r.chumRemaining > 0);
      r.chumRemaining--;
      r.money += 4;
      repair(r, 10);
      break;
    case 'deck_vesper':
      dread(r, -10);
      buff(r, 'echo_sonar');
      break;
    case 'deck_hexe': {
      const ids = r.lures
        .slice(0, lureLimit(r))
        .flatMap((l, k) => (!l.rusted && (l.corrupted || getLure(l.id).isCursed) ? [k] : []));
      requireAction(ids.length);
      mark(r, 'hexe:' + pick(ids, rng));
      dread(r, 5);
      break;
    }
    case 'deck_barnabas':
      r.castsRemaining++;
      r.maxCasts++;
      break;
    case 'deck_nix':
      mark(r, x.id, true);
      buff(r, 'glow_paste');
      if (st.kind === 'reeling') {
        st.reel.move.inkRemaining = 0;
        st.config.physicsMod.ghostFlickerAmp = 0;
      }
      break;
  }
}
function expire(r: V2RunState) {
  r.activeEffects = r.activeEffects.filter((x) => x.expires !== 'cast');
}
function applyFamineBailPenalty(r: V2RunState) {
  if (r.bossFight && !r.bossFight.miniBossId && r.bossFight.bossId === 'famine') {
    r.activeEffects.push({ id: 'famine_hunger', name: 'Famine Hunger', expires: 'blind', rules: [] });
  }
}
function land(
  s: V2SessionState,
  p: V2MetaProfile,
  st: Extract<FishingStage, { kind: 'reeling' }>,
  events: V2Event[],
  rng: () => number,
) {
  const r = s.run,
    { tx, reel } = st,
    fish = tx.castFish!,
    { species: f } = fish;
  const isChampion = Boolean(fish.isChampion);
  const weightKg = isChampion ? Math.round(fish.weightKg * 1.35 * 100) / 100 : fish.weightKg;
  const baseEdition = isChampion && fish.edition === 'standard' ? 'foil' : fish.edition;
  const result = scoreCatch({
    ...fish,
    weightKg,
    edition: baseEdition,
    run: r,
    profile: p,
    performance: {
      castTier: tx.tier,
      spotBonus: tx.spotBonus,
      headSweetSpot: tx.headSweetSpot,
      perfectHook: active(r, 'perfect'),
      sweetStreak: computeV2SweetStreak(reel),
    },
    waterMatchedBait: tx.waterMatchedBait,
    parryCount: reel.parryCount,
    rng,
  });
  const { breakdown: b, hit, traits, edition } = result;
  if (isChampion) {
    b.pearlsEarned += 1;
    b.steps.push({
      sourceType: 'skill',
      sourceId: 'champion',
      label: 'Champion Bonus',
      pearlDelta: 1,
      runningScore: b.finalScore,
      runningMult: b.finalMult,
    });
  }
  if (hit) {
    r.bossFight = hit.nextFight;
    if (hit.taunt) events.push({ type: 'boss_taunt', text: hit.taunt });
    const taxPaid = b.steps.reduce(
      (sum, step) =>
        sum + (step.sourceType === 'boss' && (step.moneyDelta ?? 0) < 0 ? Math.abs(step.moneyDelta!) : 0),
      0,
    );
    if (taxPaid > 0) {
      const prevTaunt = r.bossFight.lastTaunt;
      const taxed = applyBossFightEvent(r.bossFight, 'tax_collected', { taxPaid, rng });
      r.bossFight = hit.taunt ? { ...taxed, lastTaunt: prevTaunt } : taxed;
      if (taxed.lastTaunt) events.push({ type: 'boss_taunt', text: taxed.lastTaunt });
    }
  }
  const prev = p.v2Collection[f.id],
    count = (prev?.caughtCount ?? 0) + 1;
  const caught: V2CaughtFish = {
    uid: entity(s),
    speciesId: f.id,
    name: f.name,
    family: f.family,
    traits,
    rarity: f.rarity,
    edition,
    weightKg,
    percentile: fish.percentile,
    starRank: computeStarRank(count, f.rarity),
    aberrant: fish.aberrant,
    isNewSpecies: !prev,
    isNewWeightRecord: weightKg > (prev?.bestWeightKg ?? 0),
    isNewScoreRecord: b.totalPoints > (prev?.bestScore ?? 0),
    scoreValue: b.cappedPoints,
    moneyEarned: b.moneyEarned,
    pearlsEarned: b.pearlsEarned,
    caughtAtTide: r.tide,
    ...(isChampion ? { isChampion: true } : {}),
  };
  r.lures = b.updatedLures;
  if (fish.aberrant) dread(r, 3);
  // Isolate mini-bosses from Tide 9-10 story-boss post-catch Dread escalation (e.g. last_light +4 Dread).
  const effects = [...result.effects];
  if (r.bossFight?.miniBossId && V2_BOSS_BY_ID[r.bossFight.bossId].isStoryFinal) {
    for (const rule of V2_BOSS_BY_ID[r.bossFight.bossId].rules) {
      if (rule.phase !== 'post_catch') continue;
      for (const bossOp of rule.ops) {
        if (bossOp.op !== 'dread_add') continue;
        for (let i = effects.length - 1; i >= 0; i--) {
          const eff = effects[i];
          if (eff.op === 'dread_add' && eff.value === bossOp.value) {
            effects.splice(i, 1);
            break;
          }
        }
      }
    }
  }
  for (const op of effects) applyEffect(r, op, rng);
  expire(r);
  s.phase = { kind: 'fishing', stage: { kind: 'reveal', caught, breakdown: b } };
  events.push({ type: 'sfx', cue: 'catch' });
}
export function collect(r: V2RunState, p: V2MetaProfile, stage: Extract<FishingStage, { kind: 'reveal' }>) {
  const { caught: f, breakdown: b } = stage,
    id = f.speciesId,
    prev = p.v2Collection[id];
  const entry = {
    speciesId: id,
    caughtCount: (prev?.caughtCount ?? 0) + 1,
    starRank: f.starRank,
    bestWeightKg: Math.max(f.weightKg, prev?.bestWeightKg ?? 0),
    bestScore: Math.max(b.totalPoints, prev?.bestScore ?? 0),
    firstCaughtAt: prev?.firstCaughtAt ?? Math.floor(p.totalSimTimeSec * 1000),
  };
  p.v2Collection[id] = entry;
  if (Object.hasOwn(V1_FISH, id)) {
    const v1Id = id as keyof typeof p.collection;
    p.collection[v1Id] = { ...entry, speciesId: v1Id };
  }
  p.totalCatches++;
  p.bestSingleCatchScore = Math.max(p.bestSingleCatchScore, b.totalPoints);
  r.totalFishCaught++;
  r.catchesByRarity[f.rarity]++;
  r.livewell.push(f);
  r.caughtPondSpecies.push(id);
  r.lastCaughtSpeciesId = id;
  r.speciesRunMastery[id] = (r.speciesRunMastery[id] ?? 0) + 1;
  r.runBestWeights[id] = Math.max(f.weightKg, r.runBestWeights[id] ?? 0);
  if (b.totalPoints > r.bestCatchScore) {
    r.bestCatchScore = b.totalPoints;
    r.bestCatchSpeciesId = id;
  }
  r.roundScore += b.cappedPoints;
  r.money += b.moneyEarned;
  r.totalMoneyEarned += Math.max(0, b.moneyEarned);
  r.pearls += b.pearlsEarned;
  if (
    r.bossFight &&
    !r.bossFight.miniBossId &&
    r.bossFight.bossId === 'abyssal_angler' &&
    r.roundScore >= r.targetScore &&
    !r.narrative.log.some((entry) => entry.id === 'secret_angler_slain')
  ) {
    r.pearls += 10;
    if (!p.seenMechanics.includes('secret_angler_slain')) {
      p.seenMechanics.push('secret_angler_slain');
    }
    r.narrative.log.push({
      id: 'secret_angler_slain',
      tide: r.tide,
      trigger: 'secret_angler_slain',
      clearText: `Tide ${r.tide}. Shattered the False Sun of the Angler Below and claimed 10 abyssal pearls.`,
      dreadText: `Tide ${r.tide}. The False Sun went dark in my hands. Ten pearls still hum with its lantern-heat.`,
      marginalia: 'You pulled up what kept the trench asleep.',
      recordedAtDread: r.narrative.dread,
    });
    r.narrative.unreadLogCount++;
  }
  const i = r.pondFish.findIndex((x) => x.speciesId === id);
  if (i >= 0) r.pondFish.splice(i, 1);
}
export function fishing(
  s: V2SessionState,
  p: V2MetaProfile,
  c: V2Command,
  events: V2Event[],
  rng: () => number,
  scoreRng: () => number,
) {
  const { run: r, phase } = s;
  requireAction(phase.kind === 'fishing');
  const st = phase.stage;
  function idle() {
    s.phase = { kind: 'fishing', stage: { kind: 'idle' } };
  }
  function time(dt: number) {
    r.estimatedPlaySeconds += dt;
    p.totalSimTimeSec += dt;
    s.tickCount++;
  }
  if (c.type === 'fishing.use_crew') {
    crew(s, c.crewIdx, st, rng);
    return;
  }
  if (c.type === 'fishing.use_chum') {
    requireAction(r.chumRemaining > 0);
    r.chumRemaining--;
    spawnPond(s, p, rng);
    return;
  }
  if (c.type === 'fishing.use_bait') {
    useBait(s, c.slotIdx, rng);
    return;
  }
  if (c.type === 'fishing.start_cast') {
    requireAction(
      st.kind === 'idle' &&
        r.castsRemaining > 0 &&
        [1, 2, 3].includes(c.tier) &&
        [c.bobberX, c.bobberY].every((x) => x >= 0 && x <= 1),
    );
    const free = active(r, 'deck_sable'),
      tier = free ? 3 : c.tier,
      cost = getV2CastTierCost(free ? 1 : tier, r.rodId);
    requireAction(r.money >= cost.money && r.line.durability > cost.lineWear);
    let target = c.targetedSpeciesId;
    if (active(r, 'deck_mira'))
      target = [...r.pondFish].sort((a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity))[0]
        ?.speciesId;
    requireAction(!target || r.pondFish.some((x) => x.speciesId === target));
    r.money -= cost.money;
    repair(r, -cost.lineWear);
    const tx: ActiveCastTransaction = {
      tier,
      costMoney: cost.money,
      costLineWear: cost.lineWear,
      bobberX: c.bobberX,
      bobberY: c.bobberY,
      spotBonus: c.spotBonus,
      headSweetSpot: c.headSweetSpot || active(r, 'deck_mira'),
      targetedSpeciesId: target,
      waterMatchedBait: r.activeEffects.some((x) =>
        getLocation(r.chart.selectedLocationId).matchedBaits.includes(x.id as V2BaitId),
      ),
    };
    phase.stage = {
      kind: 'waiting',
      tx,
      jig: createWaitJigState({ baseWaitMs: 2200 + Math.floor(rng() * 900) }),
    };
    return;
  }
  requireAction('tx' in st);
  const tx = st.tx;
  if (c.type === 'fishing.jig_tap' && st.kind === 'waiting') {
    st.jig = applyWaitJigTap(st.jig, rng).nextState;
    if (!isWaitBiteReady(st.jig)) return;
    c = { type: 'fishing.tick_wait', dtMs: 1 };
  }
  if (c.type === 'fishing.tick_wait') {
    requireAction(c.dtMs > 0 && c.dtMs <= 60000);
    time(c.dtMs / 1000);
    if (st.kind === 'waiting') {
      for (let ms = c.dtMs; ms > 0 && !isWaitBiteReady(st.jig); ms -= 250) st.jig = stepWaitJig(st.jig, ms);
      if (isWaitBiteReady(st.jig)) {
        const bonus = getWaitJigBonuses(st.jig),
          tank = tankBonuses(r, p);
        const id = tx.targetedSpeciesId;
        const f =
          id && active(r, 'deck_mira')
            ? getFish(id)
            : speciesRoll(r, p, rng, bonus.rarityLuckBonus + 0.15 * (tx.tier - 1), id);
        const roll = rng(),
          weightKg =
            Math.round(
              (f.baseWeightMinKg + (f.baseWeightMaxKg - f.baseWeightMinKg) * roll ** 1.8) *
                (1 + tank.a.weightBonus) *
                (active(r, 'lead_sinker') ? 1.6 : 1) *
                100,
            ) / 100;
        const isChampion =
          !!r.bossFight &&
          !r.bossFight.championSpawnedInPhase &&
          rng() < 0.03 * r.tide + getHeatModifiers(r.heat).championChanceBonus;
        tx.castFish = {
          species: f,
          weightKg,
          edition: rollEdition(
            rng,
            passive(r, 'editionChance') + computeV2MetaCharmBonuses(p).editionChance + tank.edition_chance,
          ),
          percentile: Math.round(roll * 999) / 10,
          aberrant: rng() < r.narrative.dreadTier * 0.08,
          isChampion,
        };
        mark(r, 'fatigue:' + bonus.initialFatigueBonus);
        phase.stage = { kind: 'bite', tx, biteTimerMs: 1200, jigStreak: st.jig.jigStreak };
        events.push({ type: 'sfx', cue: 'bite' });
      }
    } else if (st.kind === 'bite') {
      st.biteTimerMs -= c.dtMs;
      if (st.biteTimerMs <= 0) {
        r.money += tx.costMoney;
        repair(r, tx.costLineWear);
        expire(r);
        idle();
      }
    } else requireAction(false);
    return;
  }
  if (st.kind === 'bite' && c.type === 'fishing.hook_bite') {
    const fish = tx.castFish!,
      f = fish.species,
      b = r.bossFight,
      perfect = st.biteTimerMs >= 900;
    r.castsRemaining--;
    if (perfect) mark(r, 'perfect');
    if (b && fish.isChampion) b.championSpawnedInPhase = true;
    const ctx = catchContext({
      ...fish,
      run: r,
      profile: p,
      performance: {
        castTier: tx.tier,
        spotBonus: tx.spotBonus,
        headSweetSpot: tx.headSweetSpot,
        sweetStreak: 0,
        perfectHook: perfect,
      },
      rng,
    });
    const scale = Math.max(0, 1 - passive(r, 'curseDampenPct') - tankBonuses(r, p).curse_dampen);
    const mods = collectPhysicsMods(
      sources(r).flatMap((x) => {
        if (b?.miniBossId && x.type === 'boss' && x.id === b.bossId && V2_BOSS_BY_ID[b.bossId].isStoryFinal) {
          return [];
        }
        return x.type !== 'curse'
          ? x.rules
          : x.rules.map((rule) => ({
              ...rule,
              ops: rule.ops.map((op) => {
                if (op.op !== 'physics_mod') return op;
                const patch = Object.fromEntries(
                  Object.entries(op.patch).map(([key, v]) => {
                    const neutral = key.endsWith('Mult') ? 1 : 0;
                    return [key, neutral + (Number(v) - neutral) * scale];
                  }),
                );
                return { ...op, patch };
              }),
            }));
      }),
      ctx,
    );
    const physicsMod = mergePhysicsMod(
      b ? getEffectiveBossPhysicsMod(b, r.heat, r.tide) : getHeatModifiers(r.heat).physicsPatch,
      mods,
    );
    const hungerStacks = r.activeEffects.filter((x) => x.id === 'famine_hunger').length;
    if (hungerStacks > 0) {
      physicsMod.undertowDrainAdd += hungerStacks * 2;
      r.activeEffects = r.activeEffects.filter((x) => x.id !== 'famine_hunger');
    }
    const activeBossRuleId = b && !b.miniBossId ? b.bossId : null;
    const biolumPiercesMurk = activeBossRuleId === 'murk' && f.traits.includes('biolum');
    if (active(r, 'deck_nix') || biolumPiercesMurk) physicsMod.ghostFlickerAmp = 0;
    const rawMoves = b ? getEffectiveBossCreatureMoves(b, r.tide) : [];
    const moves = biolumPiercesMurk ? rawMoves.filter((m) => m !== 'ink') : rawMoves;
    const config: V2ReelConfig = {
      difficulty:
        f.reelDifficulty * getLocation(r.chart.selectedLocationId).difficultyMod + (fish.aberrant ? 1 : 0),
      behavior: f.reelBehavior,
      bossRuleId: activeBossRuleId,
      sweetZoneBonus:
        (ROD_BY_ID[r.rodId]?.sweetZoneBonus ?? 0) +
        computeV2MetaCharmBonuses(p).sweetZoneBonus +
        tankBonuses(r, p).a.sweetZoneBonus,
      turboActive: active(r, 'turbo_reel'),
      tide: r.tide,
      dread: r.narrative.dread,
      lineDurability: r.line.durability,
      unlocks: unlockedMechanicsForTide(r.tide),
      initialFatigueBonus: Number(r.activeEffects.find((x) => x.id.startsWith('fatigue:'))?.id.slice(8) ?? 0),
      creatureMoves: [...new Set([...f.creatureMoves, ...moves])],
      current:
        activeBossRuleId === 'abyssal_angler'
          ? { vx: (rng() < 0.5 ? -1 : 1) * 0.16, vy: 0.09, riptideCycleSec: 4 }
          : { vx: (rng() - 0.5) * 0.1, vy: (rng() - 0.5) * 0.08, riptideCycleSec: r.tide >= 9 ? 5 : null },
      physicsMod,
      isChampion: fish.isChampion,
      championStages: [f.reelBehavior, 'surging'],
    };
    phase.stage = { kind: 'reeling', tx, config, reel: createV2ReelState(config, rng) };
    return;
  }
  if (c.type === 'fishing.bail_cast' && st.kind !== 'reeling') {
    r.castsRemaining--;
    repair(r, -5);
    expire(r);
    applyFamineBailPenalty(r);
    idle();
    return;
  }
  requireAction(st.kind === 'reeling');
  if (c.type === 'fishing.bail_cast') st.reel = bailV2Reel(st.reel);
  else {
    requireAction(
      c.type === 'fishing.tick_reel' &&
        c.dtSec > 0 &&
        c.dtSec <= 5 &&
        [-1, 0, 1].includes(c.pull) &&
        [-1, 0, 1].includes(c.depthInput),
    );
    for (let left = c.dtSec; left > 1e-8 && st.reel.outcome === 'active'; left -= MAX_STEP) {
      const dt = Math.min(left, MAX_STEP);
      time(dt);
      const firstSubstep = left === c.dtSec;
      st.reel = stepV2Reel(
        st.reel,
        dt,
        {
          pull: c.pull,
          depthInput: c.depthInput,
          pointerDepthY: c.pointerDepthY,
          brakeHeld: c.brakeHeld,
          holdToPump: c.holdToPump,
          pumpPressed: firstSubstep ? c.pumpPressed : Boolean(c.holdToPump && c.pumpPressed),
          parryPressed: firstSubstep ? c.parryPressed : false,
          skillPressed: firstSubstep ? c.skillPressed : null,
        },
        st.config,
        rng,
      );
    }
  }
  if (st.reel.outcome === 'active') return;
  if (
    st.reel.outcome === 'snapped' &&
    !active(r, 'insurance_used') &&
    sources(r).some((x) => x.rules.some((rule) => rule.tags?.includes('snap_save')))
  ) {
    mark(r, 'insurance_used', true);
    st.reel = { ...st.reel, outcome: 'active', progress: 24, drainFreezeRemaining: 1.5 };
    repair(r, 15);
    events.push({ type: 'whisper', tone: 'gold', text: 'Snap Insurance saved the line.' });
    return;
  }
  const wear = Math.round(computeV2LineWear(st.reel, st.config) * passive(r, 'lineWearMult', 1));
  const shield = Math.min(wear, r.line.temperedBuffer);
  r.line.temperedBuffer -= shield;
  repair(r, shield - wear);
  if (r.bossFight) r.bossFight.durabilityLostThisFight += wear - shield + tx.costLineWear;
  if (st.reel.outcome === 'caught') {
    land(s, p, st, events, scoreRng);
    return;
  }
  if (st.reel.outcome === 'snapped') {
    r.snapCount++;
    dread(r, 4);
    if (r.bossFight) {
      r.bossFight = applyBossFightEvent(r.bossFight, 'line_snap', { rng });
      events.push({ type: 'boss_taunt', text: r.bossFight.lastTaunt! });
    }
    if (getPassiveGearEffects(r.equippedHatId, r.activeRelicRodId).snapEndsBlind) r.castsRemaining = 0;
  }
  expire(r);
  if (st.reel.outcome === 'bailed') applyFamineBailPenalty(r);
  idle();
}
