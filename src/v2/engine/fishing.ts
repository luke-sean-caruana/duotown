import { ROD_BY_ID } from '../../data/catalog';
import { FISH_BY_ID as V1_FISH, RARITY_ORDER } from '../../data/fish';
import { pickWeighted, rollEdition, computeStarRank } from '../../game/gacha';
import { getPassiveGearEffects } from '../../expansion/bossUnlocks';
import {
  applyBossFightEvent,
  getDuelSpeed,
  getHeatModifiers,
  getMiniBossPhysicsMod,
  MINI_BOSS_BY_ID,
} from '../bosses/bosses';
import { createDuel, DUEL_STEP_SEC, duelResult, stepDuel, type DuelState } from '../bosses/duels';
import { getFish, getLocation, V2_FISH_LIST, getBait, getLure } from '../content/registry';
import { collectPhysicsMods, createDefaultPhysicsMod, mergePhysicsMod } from '../core/modifiers';
import { unlockedMechanicsForTide } from '../fishing/unlocks';
import { waterDistance } from '../fishing/casting';
import {
  biteWindowMs,
  createTempt,
  FRENZY_RADIUS,
  PERFECT_HOOK_MS,
  pondAfterTempt,
  stepTempt,
  temptFatigueBonus,
  yankBait,
} from '../fishing/tempt';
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

/** Fish drawn in by a cast are a little rarer than the ones already milling about. */
const ARRIVAL_LUCK = 0.1;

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
type PondFish = V2RunState['pondFish'][number];
function pondFish(s: V2SessionState, p: V2MetaProfile, rng: () => number, luck = 0) {
  const f = speciesRoll(s.run, p, rng, luck),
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
  } as PondFish;
}
export function spawnPond(s: V2SessionState, p: V2MetaProfile, rng: () => number) {
  s.run.pondFish = Array.from({ length: 6 }, () => pondFish(s, p, rng));
  // Out past the easy water, so reaching it takes a proper pull.
  s.run.feedingSpot = { x: 0.18 + rng() * 0.64, y: 0.34 + rng() * 0.2 };
}
const baitRank = (r: V2RunState) => (r.hookBait ? RARITY_ORDER.indexOf(getFish(r.hookBait).rarity) : -1);
/** The bait is gone, so the next cast goes out on a bare hook. */
function loseBait(r: V2RunState) {
  r.hookBait = null;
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
      if (st.kind === 'duel') {
        // Never finishes the round for you.
        st.duel = { ...st.duel, done: Math.min(st.duel.goal - 1, st.duel.done + Math.ceil(st.duel.goal / 4)) };
        break;
      }
      requireAction(st.kind === 'reeling');
      st.reel.progress = Math.min(99, st.reel.progress + 25);
      st.reel.drainFreezeRemaining = 2;
      break;
    case 'deck_bram':
      repair(r, 20);
      break;
    case 'deck_kora':
      if (st.kind === 'duel') {
        requireAction(st.duel.mistakes > 0);
        st.duel = { ...st.duel, mistakes: st.duel.mistakes - 1 };
        buff(r, 'spark_krill');
        break;
      }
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
      } else if (st.kind === 'duel' && st.duel.bossId === 'murk') {
        st.duel = { ...st.duel, vars: { ...st.duel.vars, lamp: st.duel.vars.lamp + 0.08 } };
      }
      break;
  }
}
function expire(r: V2RunState) {
  r.activeEffects = r.activeEffects.filter((x) => x.expires !== 'cast');
}
/** Tide Bosses are fought as duels. Mini-bosses stay on the normal reel. */
export const duelBoss = (r: V2RunState) => (r.bossFight && !r.bossFight.miniBossId ? r.bossFight.bossId : null);

type CastFish = NonNullable<ActiveCastTransaction['castFish']>;
function rollCastFish(r: V2RunState, p: V2MetaProfile, species: CastFish['species'], isChampion: boolean, rng: () => number): CastFish {
  const tank = tankBonuses(r, p),
    roll = rng();
  return {
    species,
    weightKg:
      Math.round(
        (species.baseWeightMinKg + (species.baseWeightMaxKg - species.baseWeightMinKg) * roll ** 1.8) *
          (1 + tank.a.weightBonus) *
          (active(r, 'lead_sinker') ? 1.6 : 1) *
          100,
      ) / 100,
    edition: rollEdition(
      rng,
      passive(r, 'editionChance') + computeV2MetaCharmBonuses(p).editionChance + tank.edition_chance,
    ),
    percentile: Math.round(roll * 999) / 10,
    aberrant: rng() < r.narrative.dreadTier * 0.08,
    isChampion,
  };
}
interface LandedCast {
  sweetStreak: number;
  perfectHook: boolean;
  parryCount: number;
  duel?: { label: string; factor: number };
}
function land(
  s: V2SessionState,
  p: V2MetaProfile,
  tx: ActiveCastTransaction,
  cast: LandedCast,
  events: V2Event[],
  rng: () => number,
) {
  const r = s.run,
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
      perfectHook: cast.perfectHook,
      sweetStreak: cast.sweetStreak,
    },
    waterMatchedBait: tx.waterMatchedBait,
    parryCount: cast.parryCount,
    duel: cast.duel,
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
  for (const op of result.effects) applyEffect(r, op, rng);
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
  r.hookBait = id;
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
/** Everything the player carries that changes reel physics, for the fish on this cast. */
function gearPhysics(r: V2RunState, p: V2MetaProfile, tx: ActiveCastTransaction, perfectHook: boolean, rng: () => number) {
  const ctx = catchContext({
    ...tx.castFish!,
    run: r,
    profile: p,
    performance: {
      castTier: tx.tier,
      spotBonus: tx.spotBonus,
      headSweetSpot: tx.headSweetSpot,
      sweetStreak: 0,
      perfectHook,
    },
    rng,
  });
  const scale = Math.max(0, 1 - passive(r, 'curseDampenPct') - tankBonuses(r, p).curse_dampen);
  return collectPhysicsMods(
    sources(r).flatMap((x) =>
      x.type !== 'curse'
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
          })),
    ),
    ctx,
  );
}
const sweetZoneBonus = (r: V2RunState, p: V2MetaProfile) =>
  (ROD_BY_ID[r.rodId]?.sweetZoneBonus ?? 0) +
  computeV2MetaCharmBonuses(p).sweetZoneBonus +
  tankBonuses(r, p).a.sweetZoneBonus;
/** Gear that widens the sweet zone or lengthens warnings makes duels more forgiving. */
function duelEase(r: V2RunState, p: V2MetaProfile, tx: ActiveCastTransaction, rng: () => number) {
  const mods = mergePhysicsMod(createDefaultPhysicsMod(), gearPhysics(r, p, tx, false, rng));
  return sweetZoneBonus(r, p) + mods.sweetZoneAdd + mods.telegraphAddSec * 0.4;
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
  if (c.type === 'fishing.start_cast' || c.type === 'fishing.start_duel') {
    const bossId = duelBoss(r),
      at = c.type === 'fishing.start_cast' ? c : { bobberX: 0.5, bobberY: 0.5, spotBonus: false, headSweetSpot: false };
    requireAction(
      st.kind === 'idle' &&
        (c.type === 'fishing.start_duel') === (bossId !== null) &&
        r.castsRemaining > 0 &&
        [1, 2, 3].includes(c.tier) &&
        [at.bobberX, at.bobberY].every((x) => x >= 0 && x <= 1),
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
      bobberX: at.bobberX,
      bobberY: at.bobberY,
      spotBonus: at.spotBonus,
      headSweetSpot: at.headSweetSpot || active(r, 'deck_mira'),
      targetedSpeciesId: target,
      waterMatchedBait: r.activeEffects.some((x) =>
        getLocation(r.chart.selectedLocationId).matchedBaits.includes(x.id as V2BaitId),
      ),
    };
    if (bossId) {
      const species = target && active(r, 'deck_mira') ? getFish(target) : speciesRoll(r, p, rng, 0.15 * (tier - 1), target);
      tx.castFish = rollCastFish(r, p, species, false, rng);
      r.castsRemaining--;
      phase.stage = {
        kind: 'duel',
        tx,
        duel: createDuel(
          {
            bossId,
            phase: r.bossFight!.currentPhaseIndex,
            speed: getDuelSpeed(r.tide, r.heat),
            ease: duelEase(r, p, tx, rng),
            wideLamp: active(r, 'deck_nix'),
          },
          rng,
        ),
      };
      return;
    }
    const spot = r.feedingSpot;
    tx.frenzy = !!spot && waterDistance(tx.bobberX, tx.bobberY, spot.x, spot.y) < FRENZY_RADIUS;
    phase.stage = {
      kind: 'waiting',
      tx,
      tempt: createTempt(
        {
          x: tx.bobberX,
          y: tx.bobberY,
          pond: r.pondFish,
          baitRank: baitRank(r),
          frenzy: tx.frenzy,
          onSnout: tx.headSweetSpot,
          onlyFishId: active(r, 'deck_mira') ? r.pondFish.find((x) => x.speciesId === target)?.id : undefined,
          minRank: active(r, 'bloodworm') ? 2 : 0,
          hunters: r.tide >= 2,
        },
        rng,
      ),
    };
    if (tx.frenzy) r.feedingSpot = null;
    return;
  }
  requireAction('tx' in st);
  const tx = st.tx;
  /** The fish got away with the bait before the hook was set, so the cast itself is refunded. */
  function missedBite() {
    r.money += tx.costMoney;
    repair(r, tx.costLineWear);
    loseBait(r);
    expire(r);
    idle();
  }
  if (c.type === 'fishing.yank') {
    requireAction(st.kind === 'waiting');
    st.tempt = yankBait(st.tempt);
    return;
  }
  if (c.type === 'fishing.tick_wait') {
    requireAction(c.dtMs > 0 && c.dtMs <= 60000);
    time(c.dtMs / 1000);
    if (st.kind === 'waiting') {
      // Better bait and bigger casts draw better fish in from deeper water.
      const luck = ARRIVAL_LUCK + 0.08 * (st.tempt.baitRank + 1) + 0.15 * (tx.tier - 1);
      const { state: tempt, outcome } = stepTempt(st.tempt, c.dtMs, c, rng, () => pondFish(s, p, rng, luck));
      st.tempt = tempt;
      if (outcome) r.pondFish = pondAfterTempt(tempt);
      if (outcome?.kind === 'stolen') {
        events.push({ type: 'sfx', cue: 'snag' });
        events.push({
          type: 'whisper',
          tone: 'red',
          text: r.hookBait ? 'A hunter stole your live bait.' : 'A hunter stripped your hook.',
        });
        missedBite();
      } else if (outcome) {
        const f = getFish(outcome.fish.speciesId as V2FishId);
        tx.pondFishId = outcome.fish.id;
        const isChampion =
          !!r.bossFight &&
          !r.bossFight.championSpawnedInPhase &&
          rng() < 0.03 * r.tide + getHeatModifiers(r.heat).championChanceBonus;
        tx.castFish = rollCastFish(r, p, f, isChampion, rng);
        mark(r, 'fatigue:' + temptFatigueBonus(tempt));
        const biteMs = biteWindowMs(f.rarity);
        phase.stage = { kind: 'bite', tx, tempt, biteTimerMs: biteMs, biteWindowMs: biteMs };
        events.push({ type: 'sfx', cue: 'bite' });
      }
    } else if (st.kind === 'bite') {
      st.biteTimerMs -= c.dtMs;
      if (st.biteTimerMs <= 0) missedBite();
    } else requireAction(false);
    return;
  }
  if (st.kind === 'bite' && c.type === 'fishing.hook_bite') {
    const fish = tx.castFish!,
      f = fish.species,
      b = r.bossFight,
      perfect = st.biteTimerMs >= st.biteWindowMs - PERFECT_HOOK_MS;
    r.castsRemaining--;
    if (perfect) mark(r, 'perfect');
    if (b && fish.isChampion) b.championSpawnedInPhase = true;
    const mods = gearPhysics(r, p, tx, perfect, rng);
    const physicsMod = mergePhysicsMod(
      b?.miniBossId ? getMiniBossPhysicsMod(b, r.heat) : getHeatModifiers(r.heat).physicsPatch,
      mods,
    );
    if (active(r, 'deck_nix')) physicsMod.ghostFlickerAmp = 0;
    const signatureMoves = b?.miniBossId ? MINI_BOSS_BY_ID[b.miniBossId].creatureMoves : [];
    const config: V2ReelConfig = {
      difficulty:
        f.reelDifficulty * getLocation(r.chart.selectedLocationId).difficultyMod + (fish.aberrant ? 1 : 0),
      behavior: f.reelBehavior,
      bossRuleId: null,
      sweetZoneBonus: sweetZoneBonus(r, p),
      turboActive: active(r, 'turbo_reel'),
      tide: r.tide,
      dread: r.narrative.dread,
      lineDurability: r.line.durability,
      unlocks: unlockedMechanicsForTide(r.tide),
      initialFatigueBonus: Number(r.activeEffects.find((x) => x.id.startsWith('fatigue:'))?.id.slice(8) ?? 0),
      creatureMoves: [...new Set([...f.creatureMoves, ...signatureMoves])],
      signatureMoves: [...signatureMoves],
      current: { vx: (rng() - 0.5) * 0.1, vy: (rng() - 0.5) * 0.08, riptideCycleSec: r.tide >= 9 ? 5 : null },
      physicsMod,
      isChampion: fish.isChampion,
      championStages: [f.reelBehavior, 'surging'],
      hunters: r.tide >= 2,
    };
    phase.stage = { kind: 'reeling', tx, config, reel: createV2ReelState(config, rng) };
    return;
  }
  if (st.kind === 'duel' && c.type === 'fishing.tick_duel') {
    requireAction(c.dtSec > 0 && c.dtSec <= 5);
    const slams = st.duel.vars.slams ?? 0;
    for (let left = c.dtSec; left > 1e-8 && st.duel.outcome === 'active'; left -= DUEL_STEP_SEC) {
      const dt = Math.min(left, DUEL_STEP_SEC);
      time(dt);
      // A press or tap lasts for one step, however long the frame was.
      const input = left === c.dtSec ? c.input : { ...c.input, press: false, tap: null };
      st.duel = stepDuel(st.duel, dt, input, rng);
    }
    const toll = Math.min(r.money, (st.duel.vars.slams ?? 0) - slams);
    if (toll > 0) {
      r.money -= toll;
      r.bossFight = applyBossFightEvent(r.bossFight!, 'tax_collected', { taxPaid: toll, rng });
      events.push({ type: 'boss_taunt', text: r.bossFight.lastTaunt! });
    }
    if (st.duel.outcome !== 'active') finishDuel(st, st.duel);
    return;
  }
  if (c.type === 'fishing.bail_cast' && st.kind !== 'reeling') {
    // A duel already spent its cast when the round began.
    if (st.kind !== 'duel') r.castsRemaining--;
    repair(r, -5);
    expire(r);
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
  if (st.reel.outcome === 'snapped' && useInsurance()) {
    st.reel = { ...st.reel, outcome: 'active', progress: 24, drainFreezeRemaining: 1.5 };
    repair(r, 15);
    events.push({ type: 'whisper', tone: 'gold', text: 'Snap Insurance saved the line.' });
    return;
  }
  wearLine(computeV2LineWear(st.reel, st.config), tx);
  if (st.reel.outcome === 'caught') {
    land(
      s,
      p,
      tx,
      {
        sweetStreak: computeV2SweetStreak(st.reel),
        perfectHook: active(r, 'perfect'),
        parryCount: st.reel.parryCount,
      },
      events,
      scoreRng,
    );
    return;
  }
  if (st.reel.outcome === 'snapped') snapLine();
  else loseBait(r);
  expire(r);
  idle();

  function useInsurance() {
    if (
      active(r, 'insurance_used') ||
      !sources(r).some((x) => x.rules.some((rule) => rule.tags?.includes('snap_save')))
    )
      return false;
    mark(r, 'insurance_used', true);
    return true;
  }
  function wearLine(amount: number, cast: ActiveCastTransaction) {
    const wear = Math.round(amount * passive(r, 'lineWearMult', 1));
    const shield = Math.min(wear, r.line.temperedBuffer);
    r.line.temperedBuffer -= shield;
    repair(r, shield - wear);
    if (r.bossFight) r.bossFight.durabilityLostThisFight += wear - shield + cast.costLineWear;
  }
  function snapLine() {
    r.snapCount++;
    loseBait(r);
    dread(r, 4);
    if (r.bossFight) {
      r.bossFight = applyBossFightEvent(r.bossFight, 'line_snap', { rng });
      events.push({ type: 'boss_taunt', text: r.bossFight.lastTaunt! });
    }
    if (getPassiveGearEffects(r.equippedHatId, r.activeRelicRodId).snapEndsBlind) r.castsRemaining = 0;
  }
  function finishDuel(stage: Extract<FishingStage, { kind: 'duel' }>, duel: DuelState) {
    if (duel.outcome === 'lost' && duel.timeLeft > 0 && useInsurance()) {
      stage.duel = { ...duel, outcome: 'active', mistakes: duel.maxMistakes - 1 };
      repair(r, 15);
      events.push({ type: 'whisper', tone: 'gold', text: 'Snap Insurance saved the round.' });
      return;
    }
    const won = duel.outcome === 'won';
    wearLine(won ? 2 + duel.mistakes * 2 : 12, stage.tx);
    if (won) {
      land(
        s,
        p,
        stage.tx,
        {
          sweetStreak: Math.min(10, duel.bestStreak),
          perfectHook: duel.mistakes === 0,
          parryCount: 0,
          duel: duelResult(duel.mistakes),
        },
        events,
        scoreRng,
      );
      return;
    }
    snapLine();
    expire(r);
    idle();
  }
}
