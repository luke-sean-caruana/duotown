import { ROD_BY_ID } from '../../data/catalog';
import { FISH_BY_ID, RARITY_ORDER } from '../../data/fish';
import { HAT_LIST, getPassiveGearEffects } from '../../expansion/bossUnlocks';
import { CHARM_BY_ID } from '../../game/gacha';
import { ACHIEVEMENT_LIST, evaluateAchievements } from '../../systems/achievements';
import { createRngState, stepMulberry32, type RngStreamKey } from '../core/rng';
import {
  createBossFightState,
  applyBossFightEvent,
  getHeatModifiers,
  V2_BOSS_BY_ID,
} from '../bosses/bosses';
import * as db from '../content/registry';
import { getNewlyUnlockedMechanicsForTide } from '../fishing/unlocks';
import { ENDINGS, getEndingBeat, getTideBeat, pickWhisper, resolveEnding } from '../narrative/campaign';
import { appendLogEntry, markLogRead, seedLog, type LogInput } from '../narrative/journal';
import { dreadTierFor } from '../narrative/npcs';
import * as story from '../narrative/events';
import type { V2FishId, AmendmentId } from '../types/ids';
import type {
  V2Command,
  V2GameState,
  V2SessionState,
  V2RunState,
  V2Event,
  V2Phase,
  V2MetaProfile,
  ChartNode,
} from '../types/state';
import type { V2TransitionResult } from './contracts';
import { generateSeaChart, pick, validateSeaChart } from './seaChart';
import { computeV2MetaCharmBonuses, getV2InterestCap, pullV2MetaGacha, tankBonuses } from './meta';
import { lureLimit, passive } from './rules';
import {
  IllegalCommand,
  requireAction,
  entity,
  lure,
  rollShop,
  crewPrice,
  cleanseCursePrice,
  repairLinePrice,
  canSocket,
  useBait,
  economy,
  dread,
  repair,
  applyEffect,
  syncSlots,
} from './economy';
import { validateDuel } from '../bosses/duels';
import { duelBoss, fishing, spawnPond, collect, buff } from './fishing';

type Action = V2Command['type'];
type Start = Extract<V2Command, { type: 'run.start' }>;
function random(rng: V2SessionState['rng'], key: RngStreamKey) {
  return () => {
    const [x, next] = stepMulberry32(rng.cursors[key]);
    rng.cursors[key] = next;
    return x;
  };
}
function log(r: V2RunState, events: V2Event[], trigger: LogInput['trigger'], args: Partial<LogInput> = {}) {
  const { narrative, entry } = appendLogEntry(r.narrative, {
    trigger,
    tide: r.tide,
    dread: r.narrative.dread,
    originId: r.rodId,
    ...args,
  });
  r.narrative = narrative;
  events.push({ type: 'log_added', entryId: entry.id });
}
function start(c: Start, p: V2MetaProfile, events: V2Event[]): V2SessionState {
  const {
    rodId,
    heat = 0,
    dailyTargetMult = 1,
    startingMoneyBonus = 0,
    startingPearlsBonus = 0,
    startingLureId,
  } = c;
  requireAction(
    Object.hasOwn(ROD_BY_ID, rodId) &&
      Number.isSafeInteger(c.seed) &&
      Number.isInteger(heat) &&
      heat >= 0 &&
      heat <= 10 &&
      dailyTargetMult > 0 &&
      startingMoneyBonus >= 0 &&
      startingPearlsBonus >= 0,
  );
  const rng = createRngState(c.seed),
    rod = ROD_BY_ID[rodId],
    origin = db.getOrigin(rodId),
    mods = getHeatModifiers(heat);
  const runId = rng.seed + '-' + ++p.runsPlayed;
  const startingLures = rod.startingLureIds.map((id, i) => lure(runId + '-start-' + i, id));
  if (
    startingLureId &&
    Object.hasOwn(db.V2_LURE_BY_ID, startingLureId) &&
    db.getLure(startingLureId) &&
    startingLures.length < rod.lureSlots
  ) {
    startingLures.push(lure(runId + '-daily', startingLureId));
  }
  const run: V2RunState = {
    runId,
    heat,
    rodId,
    tide: 1,
    endless: false,
    dailyTargetMult,
    chart: generateSeaChart(1, random(rng, 'chart')),
    activeNodeId: null,
    roundScore: 0,
    targetScore: 0,
    castsRemaining: rod.startingCasts,
    maxCasts: rod.startingCasts,
    chumRemaining: rod.startingChum,
    maxChum: rod.startingChum,
    money: Math.max(
      0,
      rod.startingMoney +
        mods.startingMoneyDelta +
        computeV2MetaCharmBonuses(p).startingMoney +
        Math.floor(startingMoneyBonus),
    ),
    pearls: Math.floor(startingPearlsBonus),
    lureSlots: rod.lureSlots,
    baitSlots: 3,
    crewSlots: 2,
    iceHoldSlots: 4,
    shipboardTankSlots: 3,
    lures: startingLures,
    baits: [],
    looseMods: [],
    crew: [],
    relics: [],
    curses: mods.startingCurses ? [pick(db.V2_CURSE_LIST, random(rng, 'shop')).id] : [],
    familyLevels: Object.fromEntries(db.V2_FAMILY_ORDER.map((f) => [f, 1])) as V2RunState['familyLevels'],
    speciesRunMastery: {},
    livewell: [],
    iceHold: [],
    shipboardTank: [null, null, null],
    pendingTags: [],
    activeEffects: [],
    equippedHatId: HAT_LIST.find((h) => p.seenMechanics.includes('startHat:' + h.id))?.id ?? null,
    activeRelicRodId: null,
    pondFish: [],
    feedingSpot: null,
    hookBait: null,
    caughtPondSpecies: [],
    lastCaughtSpeciesId: null,
    debt: {
      principal: origin.startingDebt,
      currentTideDue: Math.min(origin.startingDebt, Math.ceil(db.getV2TideDebtDue(1) * mods.debtMult)),
      paidThisTide: 0,
      bloodLienActive: false,
      lockedLureSlots: 0,
      loanTakenThisTide: false,
    },
    line: {
      durability: mods.maxLineDurability,
      maxDurability: mods.maxLineDurability,
      temperedBuffer: 0,
      hasSpareSpool: false,
    },
    narrative: seedLog(
      {
        originId: rodId,
        dread: origin.startingDread,
        dreadTier: dreadTierFor(origin.startingDread),
        saltMarks: 0,
        markOfKrakenCount: 0,
        amendments: [],
        flags: [origin.originFlag],
        factionStanding: { syndicate: 0, smugglers: 0, choir: 0 },
        seenEventIds: [],
        queuedFollowupEventIds: [],
        log: [],
        unreadLogCount: 0,
        pendingBeat: null,
        chosenEndingId: null,
      },
      p.lastRunSummary,
    ),
    bossFight: null,
    bossDurabilityLostMap: {},
    totalFishCaught: 0,
    bestCatchScore: 0,
    bestCatchSpeciesId: null,
    totalMoneyEarned: 0,
    snapCount: 0,
    runBestWeights: {},
    catchesByRarity: Object.fromEntries(RARITY_ORDER.map((k) => [k, 0])) as V2RunState['catchesByRarity'],
    estimatedPlaySeconds: 0,
  };
  run.narrative.pendingBeat = getTideBeat(1, 'open', run.narrative);
  log(run, events, 'run_start');
  return { run, phase: { kind: 'chart' }, rng, nextEntityId: 1, tickCount: 0 };
}
function shopBait(r: V2RunState, id: V2RunState['baits'][number]) {
  const target = db.getBait(id)?.targetable;
  return (
    target === 'market' ||
    target === 'instant' ||
    (target === 'lure' && (id === 'clone_jar' || r.lures.slice(0, lureLimit(r)).some((l) => !l.rusted)))
  );
}
export function legalV2Actions(state: V2GameState): Action[] {
  const s = state.session,
    a: Action[] = ['meta.set_aquarium'];
  if (Object.values(state.profile.charms).some((rank) => (rank ?? 0) > 0)) a.push('meta.equip_charm');
  if (state.profile.pearls >= 3 || state.profile.goldenTickets > 0) a.push('meta.pull_gacha');
  if (!s) return [...a, 'run.start'];
  const { run: r, phase: p } = s;
  if (r.narrative.pendingBeat) a.push('story.advance_beat', 'story.skip_beat');
  a.push('narrative.mark_log_read');
  if (p.kind === 'victory') return [...a, 'run.enter_endless', 'run.start', 'run.abandon'];
  if (p.kind === 'gameover' || p.kind === 'title') return [...a, 'run.start', 'run.abandon'];
  a.push('run.abandon');
  switch (p.kind) {
    case 'chart':
      if (r.chart.nodes.some((n) => n.state === 'reachable' && n.locationId)) a.push('chart.select_location');
      if (r.chart.nodes.some((n) => n.state === 'reachable' && n.skipTagId)) a.push('chart.skip_node');
      a.push('chart.enter_node');
      break;
    case 'fishing': {
      const st = p.stage;
      if (st.kind === 'reveal') return [...a, 'catch.collect'];
      if (r.crew.some((x) => !x.activeUsedThisBlind)) a.push('fishing.use_crew');
      if (st.kind === 'idle') {
        if (r.chumRemaining) a.push('fishing.use_chum');
        if (r.baits.length) a.push('fishing.use_bait');
        a.push(duelBoss(r) ? 'fishing.start_duel' : 'fishing.start_cast');
      } else {
        a.push('fishing.bail_cast');
        if (st.kind === 'reeling') a.push('fishing.tick_reel');
        else if (st.kind === 'duel') a.push('fishing.tick_duel');
        else {
          a.push('fishing.tick_wait');
          if (st.kind === 'waiting') a.push('fishing.yank');
          if (st.kind === 'bite') a.push('fishing.hook_bite');
        }
      }
      break;
    }
    case 'encounter_clear':
      if (p.summary.livewellChoicesRemaining) {
        a.push('clear.gut_fish', 'clear.release_fish');
        if (r.iceHold.length < r.iceHoldSlots) a.push('clear.pack_fish');
      }
      a.push('clear.continue');
      break;
    case 'event':
      a.push(p.event.outcomeSummary === null ? 'event.choose' : 'event.continue');
      break;
    case 'tank_draft':
      a.push('tank.draft_pick');
      break;
    case 'debt_audit':
      if (r.money >= p.dueAmount) a.push('audit.pay_debt');
      if (p.offersAmendment) a.push('audit.sign_amendment');
      a.push('audit.forfeit');
      break;
    case 'limp_home':
      a.push('limp_home.accept', 'limp_home.decline');
      break;
    case 'shop': {
      const shop = p.shop,
        equipped = r.lures.slice(0, lureLimit(r));
      a.push('shop.leave');
      if (r.baits.some((id) => shopBait(r, id))) a.push('fishing.use_bait');
      if (
        shop.offers.some(
          (o) =>
            !o.sold &&
            o.price <= r.money &&
            (o.kind !== 'lure' || r.lures.length < lureLimit(r)) &&
            (o.kind !== 'relic' || r.relics.length < 6) &&
            (o.kind !== 'bait' || r.baits.length < r.baitSlots) &&
            (o.kind !== 'chart' || r.familyLevels[db.V2_TIDE_CHART_BY_ID[o.refId].family] < 6),
        )
      )
        a.push('shop.buy');
      if (shop.freeRerolls || r.money >= shop.rerollCost) a.push('shop.reroll');
      if (r.crew.length < r.crewSlots && shop.crewOffers.some((x) => crewPrice(r, x) <= r.money))
        a.push('shop.recruit_crew');
      if (equipped.length) a.push('shop.sell_lure');
      if (equipped.length > 1) a.push('shop.reorder_lures');
      if (equipped.some((l) => r.looseMods.some((id) => canSocket(l, id)))) a.push('shop.socket_mod');
      if (equipped.some((x) => x.sockets.length)) a.push('shop.unsocket_mod');
      if (
        equipped.some((x) =>
          equipped.some((y) => (db.findMergeRecipe(x.id, y.id)?.mergePearlCost ?? Infinity) <= r.pearls),
        )
      )
        a.push('shop.merge_lures');
      if (r.curses.length && r.money >= cleanseCursePrice(r)) a.push('shop.cleanse_curse');
      if (r.iceHold.length) a.push('shop.sell_hold_fish', 'shop.sell_all_hold', 'shop.release_hold_fish');
      if (r.line.durability < r.line.maxDurability && r.money >= repairLinePrice(r, 1)) a.push('shop.repair_line');
      if (r.money && r.debt.principal && !shop.prepaidDebtThisVisit) a.push('shop.prepay_debt');
      if (!r.debt.loanTakenThisTide) a.push('shop.take_loan');
      break;
    }
    case 'drydock':
      if (!p.repaired) a.push('drydock.respool');
      if (!p.rested && r.money >= 3) a.push('drydock.shore_leave');
      if (!p.expandedHold && r.iceHoldSlots < 6 && r.money >= 8) a.push('drydock.expand_hold');
      if (r.narrative.saltMarks > 0 && r.money >= 6) a.push('drydock.cleanse_salt_mark');
      a.push('drydock.leave');
      break;
  }
  return a;
}
function advance(s: V2SessionState, skipped = false) {
  const r = s.run,
    node = r.chart.nodes.find((n) => n.id === r.activeNodeId)!;
  for (const n of r.chart.nodes) {
    if (n.col === node.col) n.state = n === node && !skipped ? 'cleared' : 'skipped';
    else if (node.nextIds.includes(n.id)) n.state = 'reachable';
  }
  r.activeNodeId = null;
  r.chart.currentNodeId = null;
  r.bossFight = null;
  r.livewell = [];
  r.pondFish = [];
  s.phase = { kind: 'chart' };
}
function ending(r: V2RunState) {
  return resolveEnding({
    ...r.narrative,
    debtPrincipal: r.debt.principal,
    bloodLienActive: r.debt.bloodLienActive,
  });
}
function syncTide10SecretBoss(r: V2RunState) {
  if (r.tide !== 10 || !ending(r).secret) return;
  const bossNode = r.chart.nodes.find((n) => n.kind === 'tide_boss');
  if (bossNode && bossNode.bossId !== 'abyssal_angler') {
    const def = V2_BOSS_BY_ID.abyssal_angler;
    bossNode.bossId = 'abyssal_angler';
    bossNode.title = def.name;
    bossNode.subtitle = def.title;
  }
}
function enter(s: V2SessionState, p: V2MetaProfile, node: ChartNode, skip: boolean, events: V2Event[]) {
  const r = s.run,
    narr = random(s.rng, 'narrative');
  r.chart.currentNodeId = r.activeNodeId = node.id;
  if (node.locationId) r.chart.selectedLocationId = node.locationId;
  if (skip) {
    requireAction(node.skipTagId);
    switch (node.skipTagId) {
      case 'cash_stash':
        r.money += 6;
        break;
      case 'pearl_rain':
        r.pearls += 4;
        break;
      case 'chart_surge': {
        const eligible = db.V2_FAMILY_ORDER.filter((x) => r.familyLevels[x] < 6);
        if (eligible.length) {
          const first = pick(eligible, narr);
          r.familyLevels[first] = Math.min(6, r.familyLevels[first] + 1);
          const rest = eligible.filter((x) => x !== first);
          if (rest.length) {
            const second = pick(rest, narr);
            r.familyLevels[second] = Math.min(6, r.familyLevels[second] + 1);
          }
        }
        break;
      }
      case 'mythic_capsule':
        p.goldenTickets++;
        r.pearls += 3;
        break;
      case 'poly_next':
        r.pendingTags.push('poly_next');
        break;
      case 'free_rerolls':
        r.pendingTags.push('free_rerolls', 'free_rerolls', 'free_rerolls');
        break;
    }
    advance(s, true);
    return;
  }
  switch (node.kind) {
    case 'harbor_outpost':
      s.phase = { kind: 'shop', shop: rollShop(s, random(s.rng, 'shop')) };
      r.pendingTags = r.pendingTags.filter((tag) => tag !== 'free_rerolls');
      {
        const polyIndex = r.pendingTags.indexOf('poly_next');
        if (polyIndex >= 0) r.pendingTags.splice(polyIndex, 1);
      }
      return;
    case 'drydock':
      s.phase = { kind: 'drydock', repaired: false, rested: false, expandedHold: false };
      return;
    case 'event_shrine': {
      const ctx = story.eventContextFromRun(r),
        def = story.pickV2Event(ctx, narr);
      node.eventId = def.id;
      s.phase = { kind: 'event', event: story.buildActiveEventState(def, ctx) };
      return;
    }
  }
  r.targetScore = Math.max(
    1,
    Math.round(node.targetScore! * r.dailyTargetMult * getHeatModifiers(r.heat).targetScoreMult),
  );
  r.roundScore = 0;
  r.caughtPondSpecies = [];
  syncTide10SecretBoss(r);
  if (node.bossId) {
    const fight = createBossFightState({
      bossId: node.bossId,
      miniBossId: node.miniBossId,
      heat: r.heat,
      tide: r.tide,
      maxResolve: r.targetScore,
      rng: narr,
    });
    r.bossFight = fight;
    if (fight.lastTaunt) events.push({ type: 'boss_taunt', text: fight.lastTaunt });
  }
  const rod = ROD_BY_ID[r.rodId];
  const casts = Math.max(
    2,
    passive(r, 'maxCasts', rod.startingCasts) +
      getPassiveGearEffects(r.equippedHatId, r.activeRelicRodId).maxCastDelta,
  );
  // Dampen a one-cast penalty by restoring that cast on a fraction of encounters.
  const fraction = casts - Math.floor(casts);
  r.maxCasts = r.castsRemaining = Math.floor(casts) + Number(fraction > 0 && narr() < fraction);
  r.maxChum = passive(r, 'startingChum', rod.startingChum);
  r.chumRemaining = r.maxChum + r.activeEffects.filter((x) => x.id === 'field_chum').length;
  r.activeEffects = r.activeEffects.filter((x) => x.id !== 'field_chum');
  for (const x of r.crew) x.activeUsedThisBlind = false;
  const loc = db.getLocation(r.chart.selectedLocationId);
  const isDeepOrBoss =
    !!node.bossId ||
    node.kind === 'tide_boss' ||
    node.kind === 'fishing_elite' ||
    node.kind === 'fishing_trophy' ||
    loc.waterType === 'abyssal' ||
    loc.waterType === 'astral';
  if (isDeepOrBoss && narr() < 0.35) {
    events.push(pickWhisper(r.narrative.dread, narr));
  }
  spawnPond(s, p, random(s.rng, 'fishing'));
  s.phase = { kind: 'fishing', stage: { kind: 'idle' } };
}
const ENDLESS_MILESTONE_TIDES = [15, 20, 25, 30];
const TANK_DRAFT_TIDES = [2, 5, 8, 12, 16, 20, 24];

function bankedPearlsCount(r: V2RunState): number {
  const marker = r.activeEffects.find((x) => x.id.startsWith('banked_pearls:'));
  return marker ? Math.max(0, Math.floor(Number(marker.id.slice('banked_pearls:'.length)) || 0)) : 0;
}

function bankRunPearls(r: V2RunState, p: V2MetaProfile, clearRunPearls: boolean) {
  const alreadyBanked = bankedPearlsCount(r);
  const newlyEarned = Math.max(0, r.pearls - alreadyBanked);
  if (newlyEarned > 0) p.pearls += newlyEarned;
  r.activeEffects = r.activeEffects.filter((x) => !x.id.startsWith('banked_pearls:'));
  if (clearRunPearls) {
    r.pearls = 0;
  } else {
    const totalBanked = Math.max(alreadyBanked, r.pearls);
    if (totalBanked > 0) {
      r.activeEffects.push({
        id: 'banked_pearls:' + totalBanked,
        name: 'Banked Pearls',
        expires: 'run',
        rules: [],
      });
    }
  }
}

function finish(
  s: V2SessionState,
  p: V2MetaProfile,
  events: V2Event[],
  reason?: Extract<V2Phase, { kind: 'gameover' }>['reason'],
) {
  const r = s.run,
    resolved = ending(r);
  let { endingId, secret } = resolved;
  if (!reason && r.narrative.markOfKrakenCount >= 3) reason = 'abyssal_collapse';
  if (!reason && !endingId && r.debt.principal === 0 && !r.debt.bloodLienActive) endingId = 'paid_in_full';
  if (!reason && !endingId) reason = 'debt_impoundment';
  if (r.endless && reason) {
    p.lastRunSummary = {
      endedAtTide: r.tide,
      won: true,
      rodId: r.rodId,
      reason,
      killerBossId: r.bossFight?.bossId,
      endingId: r.narrative.chosenEndingId ?? p.lastRunSummary?.endingId ?? undefined,
    };
  } else {
    p.lastRunSummary = {
      endedAtTide: r.tide,
      won: !reason,
      rodId: r.rodId,
      reason,
      killerBossId: reason ? r.bossFight?.bossId : undefined,
      endingId: reason ? undefined : (endingId ?? undefined),
    };
  }
  bankRunPearls(r, p, Boolean(reason));
  if (reason) {
    s.phase = { kind: 'gameover', reason };
    return;
  }
  requireAction(endingId);
  p.runsWon++;
  if (!p.unlockedEndings.includes(endingId)) p.unlockedEndings.push(endingId);
  if (r.heat > p.highestHeatCleared) p.highestHeatCleared = r.heat;
  r.narrative.chosenEndingId = endingId;
  const beat = getEndingBeat(endingId, r.narrative);
  if (r.narrative.pendingBeat?.id === 'tide-10-clear') beat.lines.unshift(...r.narrative.pendingBeat.lines);
  r.narrative.pendingBeat = beat;
  log(r, events, 'ending', { endingId });
  s.phase = { kind: 'victory', endingId, secretUnlocked: secret };
}
function nextTide(s: V2SessionState, p: V2MetaProfile, events: V2Event[]) {
  const r = s.run,
    d = r.debt;
  if (r.narrative.markOfKrakenCount >= 3) {
    finish(s, p, events, 'abyssal_collapse');
    return;
  }
  if (r.tide === 10 && !r.endless) {
    finish(s, p, events);
    return;
  }
  const carryCredit = Math.max(0, d.paidThisTide - d.currentTideDue);
  r.tide++;
  r.chart = generateSeaChart(r.tide, random(s.rng, 'chart'));
  syncTide10SecretBoss(r);
  r.activeNodeId = null;
  r.bossFight = null;
  r.livewell = [];
  r.pondFish = [];
  for (const l of r.lures) l.tideGrowthCount = 0;
  const principalInstallment = Math.min(
    d.principal,
    Math.ceil(db.getV2TideDebtDue(r.tide) * getHeatModifiers(r.heat).debtMult),
  );
  const upkeep = 2 * r.shipboardTank.filter(Boolean).length;
  const grossDue = principalInstallment + upkeep;
  const appliedCredit = Math.min(grossDue, carryCredit);
  d.currentTideDue = grossDue - appliedCredit;
  d.paidThisTide = carryCredit - appliedCredit;
  d.loanTakenThisTide = false;
  r.narrative.pendingBeat ??= getTideBeat(r.tide, 'open', r.narrative);
  let options = [
    ...new Set(p.v2AquariumSlots.filter((x): x is V2FishId => !!x && !r.shipboardTank.includes(x))),
  ];
  if (!options.length) {
    const fallbackPool = [
      ...new Set([
        ...(Object.keys(r.speciesRunMastery) as V2FishId[]),
        ...(Object.keys(p.v2Collection) as V2FishId[]),
      ]),
    ].filter((id) => Object.hasOwn(db.V2_FISH_BY_ID, id) && !r.shipboardTank.includes(id));
    if (fallbackPool.length <= 3) {
      options = fallbackPool;
    } else {
      const tankRng = random(s.rng, 'meta');
      const pool = [...fallbackPool];
      while (options.length < 3 && pool.length) {
        const idx = Math.floor(tankRng() * pool.length);
        options.push(pool.splice(idx, 1)[0]);
      }
    }
  }
  s.phase =
    TANK_DRAFT_TIDES.includes(r.tide) && options.length && r.shipboardTank.includes(null)
      ? { kind: 'tank_draft', options }
      : { kind: 'chart' };
}
function audit(s: V2SessionState, p: V2MetaProfile, events: V2Event[]) {
  const r = s.run,
    d = r.debt;
  r.narrative.pendingBeat = getTideBeat(r.tide, 'clear', r.narrative);
  log(r, events, 'tide_clear');
  const upkeep = 2 * r.shipboardTank.filter(Boolean).length;
  const dueAmount = Math.min(d.principal + upkeep, Math.max(0, d.currentTideDue - d.paidThisTide));
  if (dueAmount === 0) {
    d.bloodLienActive = false;
    d.lockedLureSlots = 0;
    log(r, events, 'debt_paid', { amount: 0 });
    nextTide(s, p, events);
    return;
  }
  s.phase = {
    kind: 'debt_audit',
    dueAmount,
    paid: false,
    defaulted: false,
    offersAmendment: dueAmount > 0 && r.narrative.amendments.length < db.V2_AMENDMENT_LIST.length,
  };
}
function sign(r: V2RunState, id: AmendmentId, events: V2Event[]) {
  const a = db.getAmendment(id);
  requireAction(a && !r.narrative.amendments.includes(id));
  r.debt.principal = Math.max(0, r.debt.principal - a.debtRelief);
  r.money += a.cashGain;
  dread(r, a.dreadCost);
  r.narrative.amendments.push(id);
  syncSlots(r);
  log(r, events, 'amendment_signed', { amendmentId: id });
}
function choose(s: V2SessionState, p: V2MetaProfile, choice: string, events: V2Event[]) {
  const { run: r, phase } = s;
  requireAction(phase.kind === 'event');
  const rng = random(s.rng, 'narrative'),
    id = phase.event.eventId;
  const o = story.resolveV2EventChoice(id, choice, story.eventContextFromRun(r), rng);
  requireAction(o);
  phase.event.outcomeSummary = o.summary;
  dread(r, o.dreadDelta ?? 0);
  r.money = Math.max(0, r.money + (o.moneyDelta ?? 0));
  r.pearls = Math.max(0, r.pearls + (o.pearlDelta ?? 0));
  for (let i = 0; i < (o.chumDelta ?? 0); i++)
    r.activeEffects.push({ id: 'field_chum', name: 'Field Chum', expires: 'run', rules: [] });
  repair(r, o.lineDelta ?? 0);
  r.debt.principal = Math.max(0, r.debt.principal + (o.debtDelta ?? 0));
  if (o.grantAmendment && !r.narrative.amendments.includes(o.grantAmendment)) sign(r, o.grantAmendment, events);
  r.narrative = story.applyOutcomeToNarrative(r.narrative, id, { ...o, dreadDelta: 0 });
  if (o.grantRelic && r.relics.length < 6 && !r.relics.includes(o.grantRelic)) r.relics.push(o.grantRelic);
  if (o.sellLeftmostLureDouble && lureLimit(r) && r.lures.length) {
    const l = r.lures.shift()!;
    r.money += 2 * db.getLure(l.id).sellValue;
    r.looseMods.push(...l.sockets);
  }
  if (r.lures.length < lureLimit(r) && (o.grantRandomLure || o.grantPolychromeLure || o.grantCursedLure))
    r.lures.push(
      lure(
        entity(s),
        pick(o.grantCursedLure ? db.V2_CURSED_LURES : db.V2_STANDARD_LURES, rng).id,
        o.grantPolychromeLure ? 'polychrome' : 'standard',
      ),
    );
  if (o.grantRandomBait && r.baits.length < r.baitSlots) r.baits.push(pick(db.V2_BAIT_LIST, rng).id);
  if (o.grantNextCastPoly) {
    buff(r, 'prism_scale');
    r.activeEffects.at(-1)!.id = story.NEXT_CAST_POLY_EFFECT_ID;
  }
  if (o.applyCurse) applyEffect(r, { op: 'apply_curse', curseId: o.applyCurse }, rng);
  if (o.cleanseCurses) applyEffect(r, { op: 'cleanse_curse', count: o.cleanseCurses }, rng);
  for (let i = 0; i < (o.upgradeRandomFamilies ?? 0); i++) {
    const eligible = db.V2_FAMILY_ORDER.filter((x) => r.familyLevels[x] < 6);
    if (eligible.length) {
      const fam = pick(eligible, rng);
      r.familyLevels[fam] = Math.min(6, r.familyLevels[fam] + 1);
    }
  }
  for (let i = 0; i < (o.freeGachaPulls ?? 0); i++) {
    const pull = pullV2MetaGacha({ ...p, pearls: p.pearls + 3, goldenTickets: 0 }, 1, random(s.rng, 'meta'))!;
    Object.assign(p, pull.nextProfile, { goldenTickets: p.goldenTickets });
  }
  syncSlots(r);
  syncTide10SecretBoss(r);
  log(r, events, 'event', { eventId: id, eventSummary: o.summary });
  for (const pageNumber of [1, 2, 3] as const)
    if (o.addFlags?.includes(`page_${pageNumber}`)) log(r, events, 'page_found', { pageNumber });
}
function checkEncounter(s: V2SessionState, p: V2MetaProfile, events: V2Event[]) {
  const r = s.run,
    node = r.chart.nodes.find((n) => n.id === r.activeNodeId)!;
  const rng = random(s.rng, 'narrative');
  if (r.line.durability === 0 && r.line.hasSpareSpool) {
    r.line.hasSpareSpool = false;
    repair(r, 50);
  }
  if (r.line.durability === 0) {
    finish(s, p, events, 'line_rupture');
    return;
  }
  if (r.roundScore >= r.targetScore) {
    const isEndlessMilestone =
      r.endless && node.kind === 'tide_boss' && ENDLESS_MILESTONE_TIDES.includes(r.tide);
    const baseReward = node.moneyReward ?? 0,
      unusedCastBonus = r.castsRemaining,
      pearlsEarned = (node.pearlReward ?? 0) + (isEndlessMilestone ? 2 : 0),
      dreadDelta =
        (node.dreadDelta ?? db.getLocation(r.chart.selectedLocationId).dreadPerNode) +
        (isEndlessMilestone ? -10 : 0);
    const interest = node.kind === 'tide_boss' ? Math.min(getV2InterestCap(r, p), Math.floor(r.money / 5)) : 0;
    const reward = Math.floor((baseReward + unusedCastBonus + interest) * (r.narrative.saltMarks >= 3 ? 0.85 : 1));
    r.money += reward;
    r.totalMoneyEarned += reward;
    r.pearls += pearlsEarned;
    dread(r, dreadDelta);
    if (isEndlessMilestone) {
      events.push({
        type: 'whisper',
        tone: 'gold',
        text: `Endless Tide ${r.tide} cleared · -10 Dread, +2 Pearls`,
      });
    }
    const xp = tankBonuses(r, p).crew_charge;
    for (const x of r.crew) {
      x.blindsSurvived += 1 + xp;
      x.bondLevel = x.blindsSurvived >= 8 ? 3 : x.blindsSurvived >= 4 ? 2 : 1;
    }
    if (r.bossFight) {
      const b = (r.bossFight = applyBossFightEvent(r.bossFight, 'victory', { rng }));
      if (b.lastTaunt) events.push({ type: 'boss_taunt', text: b.lastTaunt });
      if (!b.miniBossId) {
        r.bossDurabilityLostMap[b.bossId] = b.durabilityLostThisFight;
        const key = 'boss:' + b.bossId;
        if (!p.seenMechanics.includes(key)) p.seenMechanics.push(key);
        log(r, events, 'boss_defeated', { bossId: b.bossId });
        const pool = db.V2_RELIC_LIST.filter((x) => x.source === 'boss' && !r.relics.includes(x.id));
        if (pool.length && r.relics.length < 6) {
          r.relics.push(pick(pool, rng).id);
          syncSlots(r);
        }
      }
    }
    s.phase = {
      kind: 'encounter_clear',
      summary: {
        nodeTitle: node.title,
        nodeKind: node.kind,
        targetScore: r.targetScore,
        achievedScore: r.roundScore,
        baseReward: reward - unusedCastBonus,
        unusedCastBonus,
        pearlsEarned,
        dreadDelta,
        lineDurability: r.line.durability,
        livewellChoicesRemaining: !!r.livewell.length,
        fieldActionUsed: false,
      },
    };
  } else if (r.castsRemaining === 0) {
    if (
      node.kind === 'tide_boss' &&
      r.tide < 10 &&
      r.roundScore >= 0.8 * r.targetScore &&
      r.line.durability > 10 &&
      !r.narrative.flags.includes('limp_home_used')
    )
      s.phase = { kind: 'limp_home', bossName: node.title, durabilityCost: 10, dreadCost: 15, debtCost: 12 };
    else finish(s, p, events, 'quota_shortfall');
  } else if (r.bossFight && r.castsRemaining === 1) {
    r.bossFight = applyBossFightEvent(r.bossFight, 'low_casts', { rng });
    events.push({ type: 'boss_taunt', text: r.bossFight.lastTaunt! });
  }
}
function handle(s: V2SessionState, p: V2MetaProfile, c: V2Command, events: V2Event[]) {
  const { run: r, phase } = s,
    d = r.debt;
  switch (c.type) {
    case 'story.advance_beat':
    case 'story.skip_beat': {
      const beat = r.narrative.pendingBeat!;
      if (c.type === 'story.skip_beat' || beat.lines.length <= 1)
        r.narrative.pendingBeat =
          beat.id === `tide-${r.tide - 1}-clear` ? getTideBeat(r.tide, 'open', r.narrative) : null;
      else beat.lines.shift();
      break;
    }
    case 'narrative.mark_log_read':
      r.narrative = markLogRead(r.narrative);
      break;
    case 'run.enter_endless':
      r.endless = true;
      r.narrative.pendingBeat = null;
      nextTide(s, p, events);
      break;
    case 'chart.select_location':
      requireAction(r.chart.nodes.some((n) => n.state === 'reachable' && n.locationId === c.locationId));
      r.chart.selectedLocationId = c.locationId;
      break;
    case 'chart.enter_node':
    case 'chart.skip_node': {
      const node = r.chart.nodes.find((n) => n.id === c.nodeId && n.state === 'reachable');
      requireAction(node);
      enter(s, p, node, c.type === 'chart.skip_node', events);
      break;
    }
    case 'catch.collect':
      requireAction(phase.kind === 'fishing' && phase.stage.kind === 'reveal');
      collect(r, p, phase.stage);
      s.phase = { kind: 'fishing', stage: { kind: 'idle' } };
      checkEncounter(s, p, events);
      break;
    case 'clear.continue': {
      requireAction(phase.kind === 'encounter_clear');
      r.activeEffects = r.activeEffects.filter((x) => x.expires !== 'blind');
      if (phase.summary.nodeKind === 'tide_boss') {
        r.chart.nodes.find((n) => n.id === r.activeNodeId)!.state = 'cleared';
        audit(s, p, events);
      } else advance(s);
      break;
    }
    case 'tank.draft_pick':
      requireAction(phase.kind === 'tank_draft');
      if (c.speciesId !== null) {
        requireAction(phase.options.includes(c.speciesId) && r.shipboardTank.includes(null));
        r.shipboardTank[r.shipboardTank.indexOf(null)] = c.speciesId;
        d.currentTideDue += 2;
      }
      s.phase = { kind: 'chart' };
      break;
    case 'event.choose':
      choose(s, p, c.choiceId, events);
      break;
    case 'event.continue':
    case 'shop.leave':
    case 'drydock.leave':
      if (c.type === 'shop.leave') {
        r.activeEffects = r.activeEffects.filter((x) => x.expires !== 'shop');
        syncSlots(r);
      }
      advance(s);
      break;
    case 'audit.pay_debt':
    case 'audit.sign_amendment':
    case 'audit.forfeit': {
      requireAction(phase.kind === 'debt_audit');
      if (c.type === 'audit.sign_amendment') sign(r, c.amendmentId, events);
      if (r.narrative.markOfKrakenCount >= 3) {
        finish(s, p, events, 'abyssal_collapse');
        break;
      }
      const upkeep = 2 * r.shipboardTank.filter(Boolean).length;
      const effectiveDue =
        c.type === 'audit.sign_amendment'
          ? Math.min(phase.dueAmount, d.principal + upkeep)
          : phase.dueAmount;
      if (c.type !== 'audit.forfeit' && r.money >= effectiveDue) {
        const upkeepPaid = Math.min(effectiveDue, upkeep);
        const principalPaid = Math.max(0, effectiveDue - upkeepPaid);
        r.money -= effectiveDue;
        d.principal = Math.max(0, d.principal - principalPaid);
        d.paidThisTide += effectiveDue;
        d.bloodLienActive = false;
        d.lockedLureSlots = 0;
        log(r, events, 'debt_paid', { amount: effectiveDue });
      } else {
        log(r, events, 'debt_defaulted', { amount: effectiveDue });
        if (
          (r.tide === 10 && !r.endless) ||
          r.narrative.log.filter((x) => x.trigger === 'debt_defaulted').length >= 2
        ) {
          finish(s, p, events, 'debt_impoundment');
          break;
        }
        d.bloodLienActive = true;
        d.lockedLureSlots = 1;
        d.principal += effectiveDue;
        r.narrative.saltMarks = Math.min(3, r.narrative.saltMarks + 1);
        dread(r, 15);
      }
      nextTide(s, p, events);
      break;
    }
    case 'limp_home.decline':
      finish(s, p, events, 'quota_shortfall');
      break;
    case 'limp_home.accept':
      requireAction(phase.kind === 'limp_home');
      r.activeEffects = r.activeEffects.filter((x) => x.expires !== 'blind');
      repair(r, -phase.durabilityCost);
      dread(r, phase.dreadCost);
      d.principal += phase.debtCost;
      r.narrative.flags.push('limp_home_used');
      log(r, events, 'limp_home', { bossId: r.bossFight?.bossId });
      audit(s, p, events);
      break;
    default:
      if (c.type === 'fishing.use_bait') {
        if (phase.kind === 'shop') {
          requireAction(shopBait(r, r.baits[c.slotIdx]));
          useBait(s, c.slotIdx, random(s.rng, 'shop'), c.targetInstanceId);
        } else {
          requireAction(phase.kind === 'fishing' && phase.stage.kind === 'idle');
          useBait(s, c.slotIdx, random(s.rng, 'fishing'), c.targetInstanceId);
        }
      } else if (c.type.startsWith('fishing.')) {
        fishing(s, p, c, events, random(s.rng, 'fishing'), random(s.rng, 'scoring'));
        if (
          s.phase.kind === 'fishing' &&
          s.phase.stage.kind === 'idle' &&
          (c.type === 'fishing.tick_reel' || c.type === 'fishing.tick_duel' || c.type === 'fishing.bail_cast')
        )
          checkEncounter(s, p, events);
      } else economy(s, c, random(s.rng, 'shop'));
  }
}
function achievements(
  p: V2MetaProfile,
  s: V2SessionState | null,
  events: V2Event[],
  old: V2Phase | undefined,
  mythic: boolean,
) {
  const r = s?.run,
    stage = old?.kind === 'fishing' && old.stage.kind === 'reveal' ? old.stage : null;
  const current = {
    unlockedIds: ACHIEVEMENT_LIST.filter((x) => p.seenMechanics.includes('achievement:' + x.id)).map((x) => x.id),
    unlockedAt: {},
  };
  const result = evaluateAchievements(current, {
    totalCatches: p.totalCatches,
    caughtSpeciesIds: Object.keys(p.v2Collection),
    biggestWeightKg: Math.max(0, ...Object.values(p.v2Collection).map((x) => x?.bestWeightKg ?? 0)),
    bestSingleCatchScore: p.bestSingleCatchScore,
    totalMoneyEarned: r?.totalMoneyEarned ?? 0,
    defeatedBossCount: p.seenMechanics.filter((x) => x.startsWith('boss:')).length,
    aquariumFilledCount: p.v2AquariumSlots.filter(Boolean).length,
    pulledMythicGacha: mythic,
    highestTide: p.bestRunTide,
    wonRun: p.runsWon > 0,
    triggeredRainbowOrFullCooler: !!stage?.breakdown.combos.some(
      (x) => x.id === 'rainbow_haul' || x.id === 'full_cooler',
    ),
    caughtPolychrome: stage?.caught.edition === 'polychrome',
  });
  for (const x of result.newlyUnlocked) {
    p.seenMechanics.push('achievement:' + x.id);
    events.push({ type: 'achievement', id: x.id, name: x.name, pearls: x.rewardPearls });
    p.pearls += x.rewardPearls;
  }
}
export function dispatchV2(state: V2GameState, c: V2Command): V2TransitionResult {
  const fail = (reason: string) => ({ ok: false, state, events: [], reason });
  if (
    !legalV2Actions(state).includes(c.type) ||
    Object.values(c).some((x) => typeof x === 'number' && !Number.isFinite(x))
  )
    return fail('Invalid command or phase');
  const events: V2Event[] = [],
    old = state.session?.phase;
  try {
    const tick = ['fishing.tick_reel', 'fishing.tick_wait', 'fishing.tick_duel'].includes(c.type);
    // Ticks replace the physics state. Copy only the touched branches on the frame path.
    const before = state.session;
    const fast =
      before &&
      old?.kind === 'fishing' &&
      (((old.stage.kind === 'waiting' || old.stage.kind === 'bite') && c.type === 'fishing.tick_wait') ||
        (old.stage.kind === 'reeling' && c.type === 'fishing.tick_reel') ||
        (old.stage.kind === 'duel' && c.type === 'fishing.tick_duel'));
    let s = fast
      ? {
          ...before,
          rng: structuredClone(before.rng),
          run: {
            ...before.run,
            activeEffects: [...before.run.activeEffects],
            line: { ...before.run.line },
            bossFight: before.run.bossFight && { ...before.run.bossFight },
            narrative: { ...before.run.narrative },
            curses: [...before.run.curses],
            baits: [...before.run.baits],
          },
          phase: {
            ...old,
            stage: 'tx' in old.stage ? { ...old.stage, tx: { ...old.stage.tx } } : { ...old.stage },
          },
        }
      : structuredClone(before);
    const p = fast ? { ...state.profile } : structuredClone(state.profile);
    let mythic = false;
    switch (c.type) {
      case 'run.start':
        if (s && old?.kind !== 'victory' && old?.kind !== 'gameover' && old?.kind !== 'title') {
          requireAction(false);
        }
        s = start(c, p, events);
        break;
      case 'run.abandon':
        if (s && old?.kind !== 'victory' && old?.kind !== 'gameover') {
          if (s.run.endless) {
            bankRunPearls(s.run, p, true);
            p.lastRunSummary = {
              endedAtTide: s.run.tide,
              won: true,
              rodId: s.run.rodId,
              reason: 'abandoned',
              endingId: s.run.narrative.chosenEndingId ?? p.lastRunSummary?.endingId ?? undefined,
            };
          } else {
            p.lastRunSummary = { endedAtTide: s.run.tide, won: false, rodId: s.run.rodId, reason: 'abandoned' };
          }
        }
        s = null;
        break;
      case 'meta.set_aquarium': {
        const { slotIdx: i, speciesId: id } = c;
        requireAction(
          Number.isInteger(i) && i >= 0 && i < 6 && (id === null || Object.hasOwn(p.v2Collection, id)),
        );
        if (id) {
          const prev = p.v2AquariumSlots.indexOf(id);
          if (prev >= 0) p.v2AquariumSlots[prev] = null;
        }
        p.v2AquariumSlots[i] = id;
        p.aquariumSlots = p.v2AquariumSlots.map((x) =>
          x && Object.hasOwn(FISH_BY_ID, x) ? (x as keyof typeof FISH_BY_ID) : null,
        );
        break;
      }
      case 'meta.equip_charm': {
        const { charmId, slotIdx } = c;
        requireAction(
          Number.isInteger(slotIdx) &&
            slotIdx >= 0 &&
            slotIdx < 3 &&
            Object.hasOwn(CHARM_BY_ID, charmId) &&
            (p.charms[charmId] ?? 0) >= 1,
        );
        const equipped = [...p.equippedCharms];
        const prevIdx = equipped.indexOf(charmId);
        if (prevIdx >= 0) {
          if (prevIdx !== slotIdx) {
            if (slotIdx < equipped.length) {
              [equipped[prevIdx], equipped[slotIdx]] = [equipped[slotIdx], equipped[prevIdx]];
            } else {
              equipped.splice(prevIdx, 1);
              equipped.push(charmId);
            }
          }
        } else if (slotIdx < equipped.length) {
          equipped[slotIdx] = charmId;
        } else {
          equipped.push(charmId);
        }
        p.equippedCharms = equipped.slice(0, 3);
        break;
      }
      case 'meta.pull_gacha': {
        requireAction(c.count === 1 || c.count === 3);
        const out = pullV2MetaGacha(p, c.count, random(s?.rng ?? createRngState(state.revision), 'meta'));
        requireAction(out);
        Object.assign(p, out.nextProfile);
        mythic = out.results.some((x) => x.rarity === 'mythic');
        break;
      }
      default:
        requireAction(s);
        handle(s, p, c, events);
    }
    if (s) {
      const r = s.run;
      if (c.type !== 'run.start') {
        if (r.narrative.dreadTier > (before?.run.narrative.dreadTier ?? 0)) {
          log(r, events, 'dread_tier_up');
          events.push(pickWhisper(r.narrative.dread, random(s.rng, 'narrative')));
        }
        if (before && before.run.narrative.markOfKrakenCount < r.narrative.markOfKrakenCount)
          events.push({ type: 'whisper', tone: 'red', text: 'The Kraken has marked you.' });
        if (r.narrative.markOfKrakenCount >= 3 && s.phase.kind !== 'gameover')
          finish(s, p, events, 'abyssal_collapse');
      }
      if (!tick) {
        syncTide10SecretBoss(r);
        p.bestRunTide = Math.max(p.bestRunTide, r.tide);
        for (const key of getNewlyUnlockedMechanicsForTide(r.tide))
          if (!p.seenMechanics.includes(key)) p.seenMechanics.push(key);
      }
    }
    if (!tick) achievements(p, s, events, old, mythic);
    if (old?.kind !== s?.phase.kind) events.push({ type: 'phase_change', phaseKind: s?.phase.kind ?? 'title' });
    return { ok: true, state: { ...state, revision: state.revision + 1, session: s, profile: p }, events };
  } catch (e) {
    if (e instanceof IllegalCommand) return fail(e.message);
    throw e;
  }
}
export function validateV2State(state: V2GameState): string[] {
  const errors: string[] = [];
  try {
    const { profile: p, session: s } = state;
    if (
      state.schemaVersion !== 2 ||
      state.rulesVersion !== '2.0.0' ||
      !Number.isSafeInteger(state.revision) ||
      state.revision < 0
    )
      errors.push('version');
    if (
      !p.collection ||
      !p.charms ||
      !Array.isArray(p.unlockedEndings) ||
      p.aquariumSlots.length !== 6 ||
      [
        p.totalCatches,
        p.totalSimTimeSec,
        p.bestRunTide,
        p.bestSingleCatchScore,
        p.runsWon,
        p.runsPlayed,
        p.goldenTickets,
        p.epicPity,
        p.goldPity,
      ].some((x) => !Number.isFinite(x) || x < 0)
    )
      errors.push('profile fields');
    if (
      !p.v2Collection ||
      p.v2AquariumSlots.length !== 6 ||
      p.v2AquariumSlots.some((id) => id !== null && !p.v2Collection[id]) ||
      p.equippedCharms.length > 3 ||
      !Array.isArray(p.seenMechanics) ||
      !Number.isFinite(p.pearls) ||
      p.pearls < 0
    )
      errors.push('profile');
    if (s === null) return errors;
    const r = s.run,
      n = r.narrative;
    if (
      !Number.isInteger(r.tide) ||
      r.tide < 1 ||
      r.tide !== r.chart.tide ||
      !db.getOrigin(r.rodId) ||
      !db.getLocation(r.chart.selectedLocationId)
    )
      errors.push('run');
    if (
      [
        r.money,
        r.pearls,
        r.chumRemaining,
        r.castsRemaining,
        r.roundScore,
        r.targetScore,
        r.line.durability,
        r.debt.principal,
        n.dread,
        s.tickCount,
        s.nextEntityId,
      ].some((x) => !Number.isFinite(x) || x < 0) ||
      r.line.durability > r.line.maxDurability ||
      n.dread > 100 ||
      n.dreadTier !== dreadTierFor(n.dread)
    )
      errors.push('bounds');
    if (
      r.lures.some(
        (x) => !db.getLure(x.id) || x.sockets.length > x.maxSockets || x.sockets.some((y) => !db.getTackleMod(y)),
      ) ||
      new Set(r.lures.map((x) => x.instanceId)).size !== r.lures.length ||
      r.baits.some((x) => !db.getBait(x)) ||
      r.crew.length > r.crewSlots ||
      r.shipboardTank.length !== r.shipboardTankSlots
    )
      errors.push('inventory');
    if (
      r.crew.some((x) => !db.getCrew(x.id) || ![1, 2, 3].includes(x.bondLevel)) ||
      r.relics.some((x) => !db.getRelic(x)) ||
      r.curses.some((x) => !db.getCurse(x)) ||
      r.shipboardTank.some((x) => x !== null && !db.getFish(x)) ||
      (r.hookBait !== null && !db.getFish(r.hookBait)) ||
      r.looseMods.some((x) => !db.getTackleMod(x)) ||
      !Array.isArray(n.log) ||
      !Array.isArray(r.activeEffects) ||
      !r.familyLevels ||
      !r.speciesRunMastery ||
      !Array.isArray(r.livewell) ||
      !Array.isArray(r.iceHold)
    )
      errors.push('contents');
    if (Object.keys(createRngState(0).cursors).some((k) => !Number.isInteger(s.rng.cursors[k as RngStreamKey])))
      errors.push('rng');
    if (
      ![
        'title',
        'chart',
        'fishing',
        'encounter_clear',
        'tank_draft',
        'event',
        'debt_audit',
        'shop',
        'drydock',
        'limp_home',
        'victory',
        'gameover',
      ].includes(s.phase.kind)
    )
      errors.push('phase');
    if (
      s.phase.kind === 'shop' &&
      (!s.phase.shop ||
        typeof s.phase.shop !== 'object' ||
        !Array.isArray(s.phase.shop.offers) ||
        s.phase.shop.offers.some(
          (o) =>
            !o ||
            typeof o !== 'object' ||
            typeof o.offerId !== 'string' ||
            typeof o.kind !== 'string' ||
            typeof o.refId !== 'string' ||
            typeof o.price !== 'number' ||
            !Number.isFinite(o.price) ||
            typeof o.sold !== 'boolean',
        ) ||
        !Array.isArray(s.phase.shop.crewOffers) ||
        s.phase.shop.crewOffers.some((cid) => typeof cid !== 'string' || !db.getCrew(cid)) ||
        !Number.isFinite(s.phase.shop.rerollCost) ||
        s.phase.shop.rerollCost < 0 ||
        !Number.isInteger(s.phase.shop.rerollsUsed) ||
        s.phase.shop.rerollsUsed < 0 ||
        !Number.isInteger(s.phase.shop.freeRerolls) ||
        s.phase.shop.freeRerolls < 0 ||
        typeof s.phase.shop.prepaidDebtThisVisit !== 'boolean')
    )
      errors.push('shop');
    if (
      s.phase.kind === 'event' &&
      (!s.phase.event ||
        typeof s.phase.event !== 'object' ||
        !story.V2_EVENT_BY_ID[s.phase.event.eventId] ||
        typeof s.phase.event.title !== 'string' ||
        typeof s.phase.event.prompt !== 'string' ||
        !Array.isArray(s.phase.event.choices) ||
        (s.phase.event.outcomeSummary !== null && typeof s.phase.event.outcomeSummary !== 'string'))
    )
      errors.push('event');
    if (s.phase.kind === 'encounter_clear') {
      const sum = s.phase.summary;
      if (
        !sum ||
        typeof sum !== 'object' ||
        typeof sum.nodeTitle !== 'string' ||
        typeof sum.nodeKind !== 'string' ||
        ![
          sum.targetScore,
          sum.achievedScore,
          sum.baseReward,
          sum.unusedCastBonus,
          sum.pearlsEarned,
          sum.dreadDelta,
          sum.lineDurability,
        ].every((x) => typeof x === 'number' && Number.isFinite(x)) ||
        typeof sum.livewellChoicesRemaining !== 'boolean' ||
        typeof sum.fieldActionUsed !== 'boolean'
      )
        errors.push('encounter_clear');
    }
    if (
      s.phase.kind === 'tank_draft' &&
      (!Array.isArray(s.phase.options) ||
        s.phase.options.some((id) => typeof id !== 'string' || !Object.hasOwn(db.V2_FISH_BY_ID, id)))
    )
      errors.push('tank_draft');
    if (
      s.phase.kind === 'debt_audit' &&
      (typeof s.phase.dueAmount !== 'number' ||
        !Number.isFinite(s.phase.dueAmount) ||
        s.phase.dueAmount < 0 ||
        typeof s.phase.paid !== 'boolean' ||
        typeof s.phase.defaulted !== 'boolean' ||
        typeof s.phase.offersAmendment !== 'boolean')
    )
      errors.push('debt_audit');
    if (
      s.phase.kind === 'drydock' &&
      (typeof s.phase.repaired !== 'boolean' ||
        typeof s.phase.rested !== 'boolean' ||
        typeof s.phase.expandedHold !== 'boolean')
    )
      errors.push('drydock');
    if (
      s.phase.kind === 'limp_home' &&
      (typeof s.phase.bossName !== 'string' ||
        !s.phase.bossName.length ||
        ![s.phase.durabilityCost, s.phase.dreadCost, s.phase.debtCost].every(
          (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0,
        ))
    )
      errors.push('limp_home');
    if (
      s.phase.kind === 'victory' &&
      (typeof s.phase.endingId !== 'string' ||
        !Object.hasOwn(ENDINGS, s.phase.endingId) ||
        typeof s.phase.secretUnlocked !== 'boolean')
    )
      errors.push('victory');
    if (
      s.phase.kind === 'gameover' &&
      !['quota_shortfall', 'line_rupture', 'debt_impoundment', 'abyssal_collapse'].includes(s.phase.reason)
    )
      errors.push('gameover');
    if (s.phase.kind === 'chart' && !r.chart.nodes.some((n) => n.state === 'reachable')) errors.push('stranded');
    if (s.phase.kind === 'fishing') {
      const st = s.phase.stage;
      if (
        !st ||
        typeof st !== 'object' ||
        !r.activeNodeId ||
        !r.chart.nodes.some((n) => n.id === r.activeNodeId) ||
        r.targetScore <= 0 ||
        !['idle', 'waiting', 'bite', 'reeling', 'duel', 'reveal'].includes(st.kind)
      )
        errors.push('encounter');
      if (
        st &&
        typeof st === 'object' &&
        ((st.kind === 'waiting' && (!Array.isArray(st.tempt?.fish) || ![st.tempt.x, st.tempt.y].every(Number.isFinite))) ||
          (st.kind === 'bite' && (!st.tx?.castFish || !st.tempt || !Number.isFinite(st.biteTimerMs) || !Number.isFinite(st.biteWindowMs))) ||
          (st.kind === 'reveal' &&
            (!st.caught ||
              typeof st.caught.speciesId !== 'string' ||
              !Object.hasOwn(db.V2_FISH_BY_ID, st.caught.speciesId) ||
              !st.breakdown ||
              !Number.isFinite(st.breakdown.cappedPoints))))
      )
        errors.push('fishing stage');
      if (
        st &&
        typeof st === 'object' &&
        st.kind === 'reeling' &&
        (!st.tx?.castFish || !st.reel || !Number.isFinite(st.reel.progress) || !st.config?.physicsMod)
      )
        errors.push('reel');
      if (
        st?.kind === 'duel' &&
        (!st.tx?.castFish || !validateDuel(st.duel) || st.duel.bossId !== duelBoss(r))
      )
        errors.push('duel');
    }
    errors.push(...validateSeaChart(r.chart));
  } catch {
    errors.push('malformed state');
  }
  return errors;
}
