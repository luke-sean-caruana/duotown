import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createV2Game,
  dispatchV2,
  evaluateV2CatchScore,
  generateSeaChart,
  getV2InterestCap,
  legalV2Actions,
  pullV2MetaGacha,
  validateSeaChart,
  validateV2State,
} from '..';
import { lure, rerollPrice, rollShop } from '../economy';
import { tankBonuses } from '../meta';
import { getFish, V2_FAMILY_ORDER, V2_FISH_LIST } from '../../content/registry';
import { FISH_BY_ID, RARITY_ORDER } from '../../../data/fish';
import { createBossFightState } from '../../bosses/bosses';
import { createRngState, makeLocalRng } from '../../core/rng';
import { loadV2GameState, saveV2GameState } from '../../persistence/saveManager';
import type { V2Command, V2GameState, V2Phase } from '../../types/state';
import type { CatchInput } from '../scoring';
import { runSimulation } from '../../simulation/runner';
import { summarize } from '../../simulation/monteCarlo';

function step(state: V2GameState, c: V2Command) {
  const result = dispatchV2(state, c);
  expect(result.ok, result.reason).toBe(true);
  expect(validateV2State(result.state)).toEqual([]);
  return result.state;
}
function start() {
  return step(createV2Game(), { type: 'run.start', seed: 491, rodId: 'bamboo' });
}
function water() {
  const g = start(),
    node = g.session!.run.chart.nodes[0];
  return step(g, { type: 'chart.enter_node', nodeId: node.id });
}
function sample(): CatchInput {
  const g = start(),
    run = g.session!.run,
    species = getFish('bass');
  run.lures = [];
  return {
    run,
    profile: g.profile,
    species,
    weightKg: species.baseWeightMinKg,
    edition: 'standard',
    performance: { castTier: 1, perfectHook: false, sweetStreak: 0, spotBonus: false },
  };
}
describe('sea chart', () => {
  it('keeps 10,000 generated campaign and endless graphs connected', () => {
    const rng = makeLocalRng(972);
    for (let i = 0; i < 10000; i++) {
      const chart = generateSeaChart((i % 15) + 1, rng);
      const errors = validateSeaChart(chart);
      if (errors.length) throw Error(i + ' ' + errors.join(','));
    }
  });
  it('rejects invalid edges and unreachable nodes', () => {
    const g = start(),
      r = g.session!.run;
    r.chart.nodes[0].nextIds = ['missing'];
    expect(validateV2State(g).length).toBeGreaterThan(0);
  });
});
describe('transactions', () => {
  it('does not mutate previous states or advance streams on rejection', () => {
    const g = water(),
      snapshot = structuredClone(g);
    const bad = dispatchV2(g, { type: 'fishing.use_bait', slotIdx: -1 });
    expect(bad.state).toBe(g);
    expect(bad.ok).toBe(false);
    const c = {
      type: 'fishing.start_cast',
      tier: 2,
      bobberX: 0.5,
      bobberY: 0.5,
      headSweetSpot: true,
      spotBonus: true,
    } as const;
    const cast = step(g, c);
    expect(step(g, c)).toEqual(cast);
    expect(g).toEqual(snapshot);
    expect(cast.session!.run.money).toBe(g.session!.run.money - 3);
    g.session!.run.hookBait = cast.session!.run.hookBait = 'bass';
    const bite = step(cast, { type: 'fishing.tick_wait', dtMs: 20000 });
    expect(bite.session!.phase).toMatchObject({ stage: { kind: 'bite' } });
    const miss = step(bite, { type: 'fishing.tick_wait', dtMs: 1300 });
    expect(miss.session!.run.hookBait).toBeNull();
    expect(miss.session!.run.money).toBe(g.session!.run.money);
    expect(miss.session!.run.line).toEqual(g.session!.run.line);
    expect(miss.session!.run.castsRemaining).toBe(g.session!.run.castsRemaining);
  });
  it('catches the very fish that took the bait, then baits the hook with it', () => {
    const g = water();
    const cast = step(g, {
      type: 'fishing.start_cast', tier: 1, bobberX: 0.5, bobberY: 0.5, headSweetSpot: false, spotBonus: false,
    });
    const before = structuredClone(cast);
    const bite = step(cast, { type: 'fishing.tick_wait', dtMs: 20000 });
    expect(cast).toEqual(before);
    const stage = (x: typeof g) => (x.session!.phase as Extract<V2Phase, { kind: 'fishing' }>).stage;
    const biting = stage(bite);
    if (biting.kind !== 'bite') throw Error('No bite');
    const taker = biting.tempt.fish.find((f) => f.id === biting.tx.pondFishId)!;
    expect(biting.tx.castFish!.species.id).toBe(taker.speciesId);
    expect(bite.session!.run.pondFish.some((f) => f.id === taker.id)).toBe(true);
    const reeling = step(bite, { type: 'fishing.hook_bite' });
    const fight = stage(reeling);
    if (fight.kind !== 'reeling') throw Error('Not hooked');
    fight.reel.progress = 99.9;
    const landed = step(reeling, {
      type: 'fishing.tick_reel', dtSec: 0.05, pull: fight.reel.fishDir === 1 ? -1 : 1, depthInput: 0,
      brakeHeld: false, parryPressed: false, pumpPressed: true,
    });
    expect(step(landed, { type: 'catch.collect' }).session!.run.hookBait).toBe(taker.speciesId);
  });
  it('brings only Rare or better fish to a Bloodworm, and the chosen fish to Mira', () => {
    for (const id of ['bloodworm', 'deck_mira']) {
      for (let i = 0; i < 12; i++) {
        const g = water();
        g.session!.rng = createRngState(i);
        g.session!.run.activeEffects.push({ id, name: id, rules: [], expires: 'cast' });
        const cast = step(g, {
          type: 'fishing.start_cast', tier: 1, bobberX: 0.5, bobberY: 0.5, headSweetSpot: false, spotBonus: false,
        });
        const { stage } = step(cast, { type: 'fishing.tick_wait', dtMs: 60000 }).session!
          .phase as Extract<V2Phase, { kind: 'fishing' }>;
        if (stage.kind !== 'bite') throw Error('No bite');
        if (id === 'bloodworm') expect(RARITY_ORDER.indexOf(stage.tx.castFish!.species.rarity)).toBeGreaterThan(1);
        else expect(stage.tx.castFish!.species.id).toBe(stage.tx.targetedSpeciesId);
      }
    }
  });
  it('supports seeded runs through real combat, shops and audits', () => {
    const result = runSimulation(0, 'skilled');
    expect(result.invalid).toBe('');
    expect(result.catches).toBeGreaterThan(0);
    expect(runSimulation(0, 'skilled')).toEqual(result);
  });
  it('charges triangular rerolls and merges only valid recipes', () => {
    expect([0, 1, 2, 3, 4].map(rerollPrice)).toEqual([4, 5, 7, 10, 14]);
    const g = start(),
      s = g.session!,
      r = s.run;
    s.phase = { kind: 'shop', shop: rollShop(s, makeLocalRng(1)) };
    r.pearls = 4;
    r.lures = [lure('a', 'heavy_lead'), lure('b', 'carapace_anvil')];
    Object.assign(r.lures[0], { scalingValue: 2.5, edition: 'polychrome', corrupted: true });
    r.looseMods = ['hook_barbed'];
    const mod = step(g, { type: 'shop.socket_mod', lureInstanceId: 'b', modId: 'hook_barbed' });
    const merged = step(mod, { type: 'shop.merge_lures', leftInstanceId: 'b', rightInstanceId: 'a' }).session!.run;
    expect(merged.lures.map((x) => x.id)).toEqual(['evo_monolith_lead']);
    expect(merged.pearls).toBe(0);
    expect(merged.lures[0]).toMatchObject({ scalingValue: 2.5, edition: 'polychrome', corrupted: true });
    expect(merged.looseMods).toEqual(['hook_barbed']);
  });
  it('impounds the ship after two defaults', () => {
    const g = start(),
      audit = {
        kind: 'debt_audit',
        dueAmount: 6,
        paid: false,
        defaulted: false,
        offersAmendment: true,
      } as const;
    g.session!.phase = audit;
    const next = step(g, { type: 'audit.forfeit' });
    expect(next.session!.run.debt.bloodLienActive).toBe(true);
    next.session!.phase = audit;
    expect(step(next, { type: 'audit.forfeit' }).session!.phase).toEqual({
      kind: 'gameover',
      reason: 'debt_impoundment',
    });
  });
  it('handles each ending, stores memory, and starts endless', () => {
    for (const id of ['paid_in_full', 'choog_choir', 'new_harbormaster', 'burn_the_ledger'] as const) {
      const g = start(),
        s = g.session!,
        r = s.run;
      r.tide = 10;
      r.chart = generateSeaChart(10, makeLocalRng(10));
      r.debt.principal = 0;
      if (id === 'choog_choir') {
        r.narrative.flags.push('choir_blessed');
        r.narrative.factionStanding.choir = 4;
      }
      if (id === 'new_harbormaster') {
        r.narrative.flags.push('syndicate_voucher');
        r.narrative.factionStanding.syndicate = 5;
      }
      if (id === 'burn_the_ledger') r.narrative.flags.push('page_1', 'page_2', 'page_3', 'tagged_fish_burned');
      s.phase = { kind: 'debt_audit', dueAmount: 0, paid: false, defaulted: false, offersAmendment: false };
      const won = step(g, { type: 'audit.pay_debt' });
      expect(won.profile.lastRunSummary?.endingId).toBe(id);
      expect(legalV2Actions(won)).toContain('run.enter_endless');
      expect(step(won, { type: 'run.enter_endless' }).session!.run.tide).toBe(11);
    }
  });
});
describe('score cascade', () => {
  it('adds mastery at the second catch, caps streak, and applies finishers last', () => {
    const x = sample();
    x.run.speciesRunMastery.bass = 1;
    x.performance.sweetStreak = 20;
    x.performance.castTier = 3;
    x.waterMatchedBait = true;
    x.edition = 'polychrome';
    const b = evaluateV2CatchScore(x);
    expect(b.finalScore).toBe(x.species.baseScore + 12 + 20);
    expect(b.finalMult).toBeCloseTo((x.species.baseMult + 3) * 1.25 * 1.25 * 1.35);
  });
  it('guards copy cycles and copies only base rules through chains', () => {
    const x = sample();
    x.run.lures = [lure('a', 'blueprint_jig'), lure('b', 'mirror_spoon')];
    expect(evaluateV2CatchScore(x).totalPoints).toBeGreaterThan(0);
    x.run.lures = [lure('a', 'blueprint_jig'), lure('b', 'blueprint_jig'), lure('c', 'rusty_spoon')];
    x.run.lures[2].sockets = ['hook_barbed'];
    expect(evaluateV2CatchScore(x).finalScore).toBe(x.species.baseScore + 3 * 30 + 25);
  });
  it('caps scaler growth and overflow against a breakbar without changing the run', () => {
    const x = sample();
    x.species = getFish('world_eater_eel');
    x.weightKg = 300;
    x.run.lures = [
      { ...lure('a', 'prism_feather'), scalingValue: 2.74 },
      { ...lure('b', 'trophy_scale'), scalingValue: 2.59 },
    ];
    x.run.bossFight = createBossFightState({ bossId: 'last_light', maxResolve: 1000, rng: makeLocalRng(3) });
    const before = structuredClone(x.run),
      b = evaluateV2CatchScore(x);
    expect(b.updatedLures.map((l) => l.scalingValue)).toEqual([2.75, 2.6]);
    expect(b.cappedPoints).toBe(x.run.bossFight.breakbarThresholds[1]); // never past a second bar
    expect(x.run).toEqual(before);
  });
});

describe('campaign integration', () => {
  it('applies an event once and returns only to connected choices', () => {
    const g = start(),
      r = g.session!.run;
    const n = r.chart.nodes.find((x) => x.col === 1 && x.kind === 'event_shrine')!;
    const first = r.chart.nodes.find((x) => x.nextIds.includes(n.id))!;
    const afterSkip = step(g, { type: 'chart.skip_node', nodeId: first.id });
    const visit = step(afterSkip, { type: 'chart.enter_node', nodeId: n.id });
    const phase = visit.session!.phase;
    if (phase.kind !== 'event') throw Error('Expected a shrine');
    const choice = phase.event.choices.find((x) => x.canAfford)!;
    const command = { type: 'event.choose', choiceId: choice.id } as const;
    const resolved = step(visit, command);
    expect(dispatchV2(resolved, command).ok).toBe(false);
    const next = step(resolved, { type: 'event.continue' });
    expect(
      next
        .session!.run.chart.nodes.filter((x) => x.state === 'reachable')
        .map((x) => x.id)
        .sort(),
    ).toEqual([...n.nextIds].sort());
  });
  it('requisitions only aquarium specimens and adds upkeep once', () => {
    const g = start();
    g.profile.v2Collection.bass = {
      speciesId: 'bass',
      caughtCount: 1,
      starRank: 1,
      bestWeightKg: 1,
      bestScore: 0,
      firstCaughtAt: 0,
    };
    g.profile.v2AquariumSlots[0] = 'bass';
    g.session!.phase = {
      kind: 'debt_audit',
      dueAmount: 6,
      defaulted: false,
      paid: false,
      offersAmendment: true,
    };
    const draft = step(g, { type: 'audit.pay_debt' });
    expect(dispatchV2(draft, { type: 'tank.draft_pick', speciesId: 'sunfish' }).ok).toBe(false);
    const chosen = step(draft, { type: 'tank.draft_pick', speciesId: 'bass' });
    expect(chosen.session!.run.shipboardTank[0]).toBe('bass');
    expect(chosen.session!.run.debt.currentTideDue).toBe(draft.session!.run.debt.currentTideDue + 2);
  });
  it('unlocks the Angler Below for the completed truth route', () => {
    const g = start(),
      r = g.session!.run;
    r.tide = 10;
    r.chart = generateSeaChart(10, makeLocalRng(64));
    r.narrative.flags.push('page_1', 'page_2', 'page_3', 'tagged_fish_burned');
    for (const node of r.chart.nodes) node.state = node.col === 4 ? 'reachable' : 'cleared';
    const b = step(g, { type: 'chart.enter_node', nodeId: r.chart.nodes.at(-1)!.id });
    expect(b.session!.run.bossFight?.bossId).toBe('abyssal_angler');
  });
  it('keeps echo and dice branches mutually consistent', () => {
    const x = sample();
    x.run.lures = [lure('a', 'gamblers_dice')];
    x.rng = () => 0;
    x.echoActive = true;
    const hit = evaluateV2CatchScore(x);
    expect(hit.finalScore).toBe(x.species.baseScore * 2);
    expect(hit.finalMult).toBe(x.species.baseMult * 3);
    x.rng = () => 0.99;
    expect(evaluateV2CatchScore(x).finalScore).toBe(hit.finalScore + 20);
  });
});

describe('balance regressions', () => {
  it('checks unrounded winning P10 separately for skilled and exploiter runs', () => {
    const skilled = { ...runSimulation(0, 'skilled'), won: true, minutes: 30 };
    const exploiter = { ...skilled, policy: 'exploiter' as const };
    expect(summarize([skilled, exploiter]).checks.winningMinutesP10).toBe(true);
    expect(summarize([skilled, { ...exploiter, minutes: 29.99 }]).checks.winningMinutesP10).toBe(false);
    const report = summarize([skilled, { ...exploiter, invalid: 'timeout' }]);
    expect(report.invalidCount).toBe(1);
    expect(report.checks.winningMinutesP10).toBe(false);
  });
  it('preserves raw catch scores and releases the full quota by the last available cast', () => {
    const x = sample();
    x.run.activeNodeId = x.run.chart.nodes[0].id;
    x.run.targetScore = 12;
    x.run.maxCasts = 2;
    x.run.castsRemaining = 1;
    const first = evaluateV2CatchScore(x);
    expect(first.totalPoints).toBeGreaterThan(x.run.targetScore);
    expect(first.cappedPoints).toBe(6);
    x.run.castsRemaining = 0;
    expect(evaluateV2CatchScore(x).cappedPoints).toBe(first.totalPoints);
  });
  it.each([
    ['fishing_standard', [5, 8]],
    ['fishing_choppy', [4, 7, 9]],
    ['fishing_trophy', [4, 7, 9]],
  ] as const)('releases cumulative quota then allows a full sweep in %s', (kind, checkpoints) => {
    const x = sample();
    const r = x.run;
    r.activeNodeId = r.chart.nodes.find((n) => n.kind === kind)!.id;
    r.targetScore = 10;
    r.maxCasts = 5;
    for (const [i, limit] of checkpoints.entries()) {
      r.castsRemaining = r.maxCasts - i - 1;
      const hit = evaluateV2CatchScore(x);
      expect(r.roundScore + hit.cappedPoints).toBe(limit);
      // Leave the first catch short to exercise catch-up on the second.
      r.roundScore = i === 0 ? 1 : limit;
    }
    r.castsRemaining--;
    const sweep = evaluateV2CatchScore(x);
    expect(sweep.cappedPoints).toBe(sweep.totalPoints);
  });
  it.each(['fishing_standard', 'tide_boss'] as const)('pays interest only at the tide boss (%s)', (kind) => {
    const g = start(),
      r = g.session!.run;
    const node = r.chart.nodes.find((x) => x.kind === kind)!;
    for (const n of r.chart.nodes) n.state = n === node ? 'reachable' : 'locked';
    const entered = step(g, { type: 'chart.enter_node', nodeId: node.id });
    const cast = step(
      entered,
      kind === 'tide_boss'
        ? { type: 'fishing.start_duel', tier: 1 }
        : { type: 'fishing.start_cast', tier: 1, bobberX: 0.5, bobberY: 0.5, headSweetSpot: false, spotBonus: false },
    );
    const run = cast.session!.run;
    run.roundScore = run.targetScore;
    run.money = 20;
    const cleared = step(cast, { type: 'fishing.bail_cast' }).session!.run;
    expect(cleared.money).toBe(20 + node.moneyReward! + cleared.castsRemaining + (kind === 'tide_boss' ? 4 : 0));
  });
  it('keeps the tide-clear beat until dismissed and then plays the opener', () => {
    const g = start(),
      s = g.session!;
    s.phase = { kind: 'limp_home', bossName: 'Pete', durabilityCost: 10, dreadCost: 15, debtCost: 12 };
    s.run.money = 30;
    s.run.activeEffects.push({ id: 'blind-test', name: 'Test', expires: 'blind', rules: [] });
    const audit = step(g, { type: 'limp_home.accept' });
    expect(audit.session!.run.activeEffects).toHaveLength(0);
    const next = step(audit, { type: 'audit.pay_debt' });
    expect(next.session!.run.narrative.pendingBeat?.id).toBe('tide-1-clear');
    expect(step(next, { type: 'story.skip_beat' }).session!.run.narrative.pendingBeat?.id).toBe('tide-2-open');
  });
  it('always offers one harbor and requires fishing before it', () => {
    const rng = makeLocalRng(3);
    const eliteRules = new Map<string, string>();
    for (let i = 0; i < 200; i++) {
      const chart = generateSeaChart(1 + (i % 10), rng);
      const shops = chart.nodes.filter((x) => x.kind === 'harbor_outpost');
      expect(shops).toHaveLength(1);
      expect(shops[0].col).toBe(3);
      for (const node of chart.nodes.filter((x) => x.col === 2)) {
        expect(node.nextIds).toContain(shops[0].id);
        expect(node.skipTagId).toBeUndefined();
        if (!node.targetScore)
          expect(
            chart.nodes.filter((x) => x.nextIds.includes(node.id)).every((x) => x.targetScore && !x.skipTagId),
          ).toBe(true);
        if (node.miniBossId) eliteRules.set(node.miniBossId, node.bossId!);
      }
      if (chart.tide >= 7)
        expect(
          chart.nodes.filter((x) =>
            ['midnight_trench', 'storm_shoals', 'drowned_wharf'].includes(x.locationId ?? ''),
          ),
        ).toHaveLength(2);
    }
    expect(new Set(eliteRules.values()).size).toBe(10);
  });
  it('limits shop rolls and keeps the first paid reroll at $4', () => {
    const g = start(),
      s = g.session!,
      r = s.run;
    r.pendingTags.push('free_rerolls', 'poly_next');
    const shop = rollShop(s, () => 0);
    expect(shop.offers[0].edition).toBe('polychrome');
    expect(shop.offers.some((o) => o.kind === 'lure' && r.lures.some((l) => l.id === o.refId))).toBe(false);
    expect(shop.offers.some((o) => o.kind === 'hat' || o.kind === 'relic_rod')).toBe(false);
    expect(shop.offers.find((o) => o.kind === 'relic')!.price).toBeGreaterThanOrEqual(12);
    s.phase = { kind: 'shop', shop };
    const after = step(g, { type: 'shop.reroll' }).session!;
    expect(after.run.money).toBe(r.money);
    expect(after.phase).toMatchObject({
      kind: 'shop',
      shop: { rerollsUsed: 0, freeRerolls: 0, rerollCost: 4 },
    });
    if (after.phase.kind === 'shop') expect(after.phase.shop.offers.some((o) => o.kind === 'relic')).toBe(false);
  });
  it('uses a Golden Ticket at zero pearls', () => {
    const g = createV2Game();
    g.profile.goldenTickets = 1;
    const after = step(g, { type: 'meta.pull_gacha', count: 1 });
    expect(after.profile.goldenTickets).toBe(0);
    expect(after.profile.pearls).toBeGreaterThanOrEqual(0);
  });
  it('rejects duplicate mod kinds and strips upgrades from Clone Jar copies', () => {
    const g = start(),
      s = g.session!,
      r = s.run;
    r.lures[0].sockets = ['hook_barbed'];
    r.lures[0].corrupted = true;
    r.lures[0].edition = 'polychrome';
    r.lures[0].scalingValue = 3;
    r.looseMods = ['hook_cursed_claw'];
    r.baits = ['clone_jar'];
    s.phase = { kind: 'shop', shop: rollShop(s, makeLocalRng(14)) };
    expect(
      dispatchV2(g, {
        type: 'shop.socket_mod',
        modId: 'hook_cursed_claw',
        lureInstanceId: r.lures[0].instanceId,
      }).ok,
    ).toBe(false);
    const clone = step(g, { type: 'fishing.use_bait', slotIdx: 0 }).session!.run.lures[1];
    expect(clone).toMatchObject({ edition: 'standard', scalingValue: 1, corrupted: false, sockets: [] });
    r.lures = [];
    expect(step(g, { type: 'fishing.use_bait', slotIdx: 0 }).session!.run.money).toBe(r.money + 8);
  });
  it('blocks self echoes and excludes rusted and locked gear', () => {
    const x = sample();
    x.run.lures = [
      lure('a', 'echo_lure', 'foil'),
      { ...lure('b', 'rusty_spoon'), rusted: true },
      lure('c', 'heavy_lead'),
    ];
    x.run.lureSlots = 3;
    x.run.debt.lockedLureSlots = 1;
    expect(evaluateV2CatchScore(x).finalScore).toBe(x.species.baseScore + 50);
  });
  it('keeps bond rewards additive and uses maximum crew bond for the whistle', () => {
    const x = sample();
    x.run.lures = [lure('a', 'crew_whistle')];
    x.run.crew = [{ id: 'deck_pip', bondLevel: 3, blindsSurvived: 9, activeUsedThisBlind: false }];
    const b = evaluateV2CatchScore(x);
    expect(b.finalScore).toBe(x.species.baseScore + 35);
    expect(b.steps.find((y) => y.sourceId === 'deck_pip')).toMatchObject({
      sourceType: 'crew',
      moneyDelta: 1,
    });
  });
  it('collects the audit after an amendment and defaults if the payment is still short', () => {
    const g = start(),
      s = g.session!;
    s.run.money = 0;
    s.phase = { kind: 'debt_audit', dueAmount: 6, paid: false, defaulted: false, offersAmendment: true };
    const command = { type: 'audit.sign_amendment', amendmentId: 'ink_in_veins' } as const;
    const paid = step(g, command).session!.run;
    expect(paid.money).toBe(4);
    expect(paid.debt.principal).toBe(30);
    s.phase.dueAmount = 12;
    expect(step(g, command).session!.run.debt.bloodLienActive).toBe(true);
    s.run.tide = 10;
    s.run.chart = generateSeaChart(10, makeLocalRng(3));
    expect(step(g, { type: 'audit.forfeit' }).session!.phase).toMatchObject({
      kind: 'gameover',
      reason: 'debt_impoundment',
    });
  });
});

describe('worktree 1 engine, debt, save, gacha & daily regressions', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stacks free rerolls from pending tags, consumes all tags on harbor entry, and adds +1 from tackle_kit', () => {
    const g = start(),
      s = g.session!,
      r = s.run;
    const harbor = r.chart.nodes.find((n) => n.kind === 'harbor_outpost')!;
    for (const n of r.chart.nodes) n.state = n === harbor ? 'reachable' : 'locked';
    r.pendingTags.push('free_rerolls', 'free_rerolls', 'free_rerolls');
    r.baits = ['tackle_kit'];
    r.line.durability = 50;
    r.money = 10;

    let cur = step(g, { type: 'chart.enter_node', nodeId: harbor.id });
    expect(cur.session!.run.pendingTags.filter((t) => t === 'free_rerolls')).toEqual([]);
    expect(cur.session!.phase).toMatchObject({ kind: 'shop', shop: { freeRerolls: 3, rerollsUsed: 0 } });

    // Using tackle_kit in shop immediately grants +1 free reroll (total 4) and repairs line.
    cur = step(cur, { type: 'fishing.use_bait', slotIdx: 0 });
    expect(cur.session!.run.line.durability).toBe(85);
    expect(cur.session!.phase).toMatchObject({ kind: 'shop', shop: { freeRerolls: 4 } });

    for (const expectedLeft of [3, 2, 1, 0]) {
      cur = step(cur, { type: 'shop.reroll' });
      expect(cur.session!.run.money).toBe(10);
      expect(cur.session!.phase).toMatchObject({
        kind: 'shop',
        shop: { freeRerolls: expectedLeft, rerollsUsed: 0, rerollCost: 4 },
      });
    }
    // 5th reroll is paid ($4).
    cur = step(cur, { type: 'shop.reroll' });
    expect(cur.session!.run.money).toBe(6);
    expect(cur.session!.phase).toMatchObject({ kind: 'shop', shop: { freeRerolls: 0, rerollsUsed: 1, rerollCost: 5 } });
  });

  it('cleanses saltMarks in drydock and preserves debt-free Tide 10 victory even with saltMarks', () => {
    const g = start(),
      s = g.session!,
      r = s.run;
    r.money = 10;
    r.narrative.saltMarks = 2;
    s.phase = { kind: 'drydock', repaired: false, rested: false, expandedHold: false };
    expect(legalV2Actions(g)).toContain('drydock.cleanse_salt_mark');
    const cleansed = step(g, { type: 'drydock.cleanse_salt_mark' });
    expect(cleansed.session!.run.money).toBe(4);
    expect(cleansed.session!.run.narrative.saltMarks).toBe(1);
    expect(legalV2Actions(cleansed)).not.toContain('drydock.cleanse_salt_mark');

    // Debt-free Tide 10 with remaining saltMarks must still win paid_in_full, not impound.
    const winSetup = structuredClone(cleansed);
    winSetup.session!.run.tide = 10;
    winSetup.session!.run.chart = generateSeaChart(10, makeLocalRng(10));
    winSetup.session!.run.debt.principal = 0;
    winSetup.session!.run.debt.bloodLienActive = false;
    winSetup.session!.phase = {
      kind: 'debt_audit',
      dueAmount: 0,
      paid: false,
      defaulted: false,
      offersAmendment: false,
    };
    const won = step(winSetup, { type: 'audit.pay_debt' });
    expect(won.session!.phase).toEqual({ kind: 'victory', endingId: 'paid_in_full', secretUnlocked: false });
    expect(won.profile.runsWon).toBe(1);
    expect(won.session!.run.narrative.pendingBeat?.id).toBe('ending-paid_in_full');

    // Entering endless clears pendingBeat so ending beat does not replay on Tide 11.
    const endless = step(won, { type: 'run.enter_endless' });
    expect(endless.session!.run.tide).toBe(11);
    expect(endless.session!.run.narrative.pendingBeat).toBeNull();
  });

  it('resolves simultaneous Tide 10 victory + Kraken collapse as abyssal_collapse without crediting a win', () => {
    const g = start(),
      s = g.session!,
      r = s.run;
    r.tide = 10;
    r.chart = generateSeaChart(10, makeLocalRng(21));
    r.debt.principal = 20;
    r.money = 10;
    r.narrative.markOfKrakenCount = 2;
    r.narrative.dread = 90;
    r.narrative.dreadTier = 3;
    s.phase = { kind: 'debt_audit', dueAmount: 6, paid: false, defaulted: false, offersAmendment: true };

    // Signing ink_in_veins adds +15 dread -> triggers 3rd Kraken mark on Tide 10 audit.
    const collapsed = step(g, { type: 'audit.sign_amendment', amendmentId: 'ink_in_veins' });
    expect(collapsed.session!.phase).toEqual({ kind: 'gameover', reason: 'abyssal_collapse' });
    expect(collapsed.profile.runsWon).toBe(0);
    expect(collapsed.profile.unlockedEndings).toEqual([]);
    expect(collapsed.profile.lastRunSummary?.won).toBe(false);
    expect(collapsed.profile.lastRunSummary?.reason).toBe('abyssal_collapse');
  });

  it('validates malformed phase payloads including encounter_clear, debt_audit, drydock, tank_draft, victory, and gameover', () => {
    const base = start();

    const badClear = structuredClone(base);
    badClear.session!.phase = { kind: 'encounter_clear', summary: null as never };
    expect(validateV2State(badClear)).toContain('encounter_clear');

    const badClearField = structuredClone(base);
    badClearField.session!.phase = {
      kind: 'encounter_clear',
      summary: {
        nodeTitle: 'Pier',
        nodeKind: 'fishing_standard',
        targetScore: Number.NaN,
        achievedScore: 100,
        baseReward: 5,
        unusedCastBonus: 1,
        pearlsEarned: 1,
        dreadDelta: 2,
        lineDurability: 90,
        livewellChoicesRemaining: false,
        fieldActionUsed: false,
      },
    };
    expect(validateV2State(badClearField)).toContain('encounter_clear');

    const badAudit = structuredClone(base);
    badAudit.session!.phase = {
      kind: 'debt_audit',
      dueAmount: -5,
      paid: false,
      defaulted: false,
      offersAmendment: false,
    };
    expect(validateV2State(badAudit)).toContain('debt_audit');

    const badDrydock = structuredClone(base);
    badDrydock.session!.phase = { kind: 'drydock', repaired: 'yes' as never, rested: false, expandedHold: false };
    expect(validateV2State(badDrydock)).toContain('drydock');

    const badTank = structuredClone(base);
    badTank.session!.phase = { kind: 'tank_draft', options: ['not_a_fish' as never] };
    expect(validateV2State(badTank)).toContain('tank_draft');

    const badLimp = structuredClone(base);
    badLimp.session!.phase = { kind: 'limp_home', bossName: '', durabilityCost: 10, dreadCost: 10, debtCost: 10 };
    expect(validateV2State(badLimp)).toContain('limp_home');

    const badVictory = structuredClone(base);
    badVictory.session!.phase = { kind: 'victory', endingId: 'fake' as never, secretUnlocked: false };
    expect(validateV2State(badVictory)).toContain('victory');

    const badGameover = structuredClone(base);
    badGameover.session!.phase = { kind: 'gameover', reason: 'mutiny' as never };
    expect(validateV2State(badGameover)).toContain('gameover');
  });

  it('applies Daily bonuses (money, pearls, starting lure) on run.start', () => {
    const base = step(createV2Game(), { type: 'run.start', seed: 101, rodId: 'bamboo' });
    const daily = step(createV2Game(), {
      type: 'run.start',
      seed: 101,
      rodId: 'bamboo',
      dailyTargetMult: 1.25,
      startingMoneyBonus: 10,
      startingPearlsBonus: 6,
      startingLureId: 'choog_idol',
    });
    expect(daily.session!.run.money).toBe(base.session!.run.money + 10);
    expect(daily.session!.run.pearls).toBe(6);
    expect(daily.session!.run.lures.map((l) => l.id)).toEqual([...base.session!.run.lures.map((l) => l.id), 'choog_idol']);
  });

  it('samples all 64 V2 fish in pullV2MetaGacha, auto-slots higher-rarity charms, and supports meta.equip_charm', () => {
    const g = createV2Game();
    g.profile.pearls = 600;
    const rng = makeLocalRng(777);
    let profile = g.profile;
    const seenV2Only = new Set<string>();
    const seenV1 = new Set<string>();

    for (let i = 0; i < 65; i++) {
      const out = pullV2MetaGacha(profile, 3, rng);
      expect(out).not.toBeNull();
      profile = out!.nextProfile;
      for (const res of out!.results) {
        if (res.kind !== 'specimen') continue;
        expect(profile.v2Collection[res.itemId as keyof typeof profile.v2Collection]).toBeDefined();
        if (Object.hasOwn(FISH_BY_ID, res.itemId)) {
          seenV1.add(res.itemId);
          expect(profile.collection[res.itemId as keyof typeof profile.collection]).toBeDefined();
        } else {
          seenV2Only.add(res.itemId);
        }
      }
    }
    expect(V2_FISH_LIST).toHaveLength(64);
    expect(seenV2Only.size).toBeGreaterThan(5);
    expect(seenV1.size).toBeGreaterThan(5);

    // Auto-slotting higher-rarity charm replaces lowest-rarity equipped charm on pull.
    const charmProfile = createV2Game().profile;
    charmProfile.pearls = 30;
    charmProfile.charms = { dock_ledger: 1, brass_swivel: 1, lucky_charm: 1 };
    charmProfile.equippedCharms = ['dock_ledger', 'brass_swivel', 'lucky_charm'];
    // Force a mythic charm pull via goldenTicket + rigged RNG (mythic rarity, then charm roll > 0.7).
    charmProfile.goldenTickets = 1;
    const rigged = [0.99, 0.99];
    let idx = 0;
    const pulled = pullV2MetaGacha(charmProfile, 1, () => rigged[idx++] ?? 0.99)!;
    expect(pulled.results[0]).toMatchObject({ kind: 'charm', itemId: 'astral_compass' });
    expect(pulled.nextProfile.equippedCharms).toContain('astral_compass');
    expect(pulled.nextProfile.equippedCharms).not.toContain('dock_ledger');

    // Manual equip_charm swaps/replaces cleanly through dispatchV2.
    const withCharms = { ...createV2Game(), profile: pulled.nextProfile };
    expect(legalV2Actions(withCharms)).toContain('meta.equip_charm');
    const swapped = step(withCharms, { type: 'meta.equip_charm', charmId: 'dock_ledger', slotIdx: 0 });
    expect(swapped.profile.equippedCharms[0]).toBe('dock_ledger');
    expect(new Set(swapped.profile.equippedCharms).size).toBe(swapped.profile.equippedCharms.length);
  });

  it('caps Ice Hold pricing, applies priceMultiplier to cleanse/repair, clamps repair, and caps Tide Charts at level 6', () => {
    const g = start(),
      s = g.session!,
      r = s.run;
    const leviathan = getFish('world_eater_eel');
    r.livewell = [
      {
        uid: 'big-1',
        speciesId: leviathan.id,
        name: leviathan.name,
        family: leviathan.family,
        traits: leviathan.traits,
        rarity: leviathan.rarity,
        edition: 'standard',
        weightKg: 4000,
        percentile: 99,
        starRank: 1,
        aberrant: false,
        isNewSpecies: true,
        isNewWeightRecord: true,
        isNewScoreRecord: true,
        scoreValue: 500,
        moneyEarned: 0,
        pearlsEarned: 0,
        caughtAtTide: 1,
      },
    ];
    s.phase = {
      kind: 'encounter_clear',
      summary: {
        nodeTitle: 'Abyss',
        nodeKind: 'fishing_standard',
        targetScore: 100,
        achievedScore: 500,
        baseReward: 5,
        unusedCastBonus: 1,
        pearlsEarned: 1,
        dreadDelta: 2,
        lineDurability: 90,
        livewellChoicesRemaining: true,
        fieldActionUsed: false,
      },
    };
    const packed = step(g, { type: 'clear.pack_fish', uid: 'big-1' });
    // rank 5 (mythic): 3 + 5*2 + min(12, ...) = 25 (capped, not 3+10+63=76+)
    expect(packed.session!.run.iceHold[0].baseSellPrice).toBe(25);

    // Shop cleanse_curse & repair_line respect priceMultiplier and repair clamps to missing durability.
    const shopState = start();
    const sr = shopState.session!.run;
    sr.money = 30;
    sr.curses = ['cur_rust_lungs'];
    sr.narrative.saltMarks = 2; // priceMultiplier = 1 + 0.30 = 1.30
    sr.line.durability = 95; // only 5 missing -> 1 unit -> ceil(1 * 1.3) = $2 (not 100% = $13)
    shopState.session!.phase = { kind: 'shop', shop: rollShop(shopState.session!, makeLocalRng(5)) };

    const afterRepair = step(shopState, { type: 'shop.repair_line', amountPct: 100 });
    expect(afterRepair.session!.run.line.durability).toBe(100);
    expect(afterRepair.session!.run.money).toBe(28); // spent $2

    const afterCleanse = step(afterRepair, { type: 'shop.cleanse_curse', curseId: 'cur_rust_lungs' });
    expect(afterCleanse.session!.run.curses).toEqual([]);
    expect(afterCleanse.session!.run.money).toBe(20); // ceil(6 * 1.3) = $8

    // Tide Chart level cap: families at level >= 6 are never rolled in shop.
    const chartCapState = start();
    for (const fam of V2_FAMILY_ORDER) chartCapState.session!.run.familyLevels[fam] = 6;
    const cappedShop = rollShop(chartCapState.session!, makeLocalRng(9));
    expect(cappedShop.offers.some((o) => o.kind === 'chart')).toBe(false);
  });

  it('carries excess debt prepayment across tides and avoids phantom impoundment at zero principal', () => {
    const g = start(),
      s = g.session!,
      r = s.run;
    // Tide 1: principal 60, currentTideDue 6. Prepay $20 in shop -> $14 surplus carries to Tide 2 (due 9 -> 0, carry 5 to Tide 3).
    r.money = 30;
    s.phase = { kind: 'shop', shop: rollShop(s, makeLocalRng(3)) };
    const prepaid = step(g, { type: 'shop.prepay_debt', amount: 20 });
    expect(prepaid.session!.run.debt.principal).toBe(40);
    expect(prepaid.session!.run.debt.paidThisTide).toBe(20);

    prepaid.session!.phase = {
      kind: 'debt_audit',
      dueAmount: 0,
      paid: false,
      defaulted: false,
      offersAmendment: false,
    };
    const tide2 = step(prepaid, { type: 'audit.pay_debt' });
    expect(tide2.session!.run.tide).toBe(2);
    expect(tide2.session!.run.debt.currentTideDue).toBe(0);
    expect(tide2.session!.run.debt.paidThisTide).toBe(5);

    // Zero principal + zero tank upkeep -> Tide 3 due is 0 even though schedule is 12.
    tide2.session!.run.debt.principal = 0;
    tide2.session!.run.debt.paidThisTide = 0;
    tide2.session!.phase = {
      kind: 'debt_audit',
      dueAmount: 0,
      paid: false,
      defaulted: false,
      offersAmendment: false,
    };
    const tide3 = step(tide2, { type: 'audit.pay_debt' });
    expect(tide3.session!.run.debt.currentTideDue).toBe(0);
  });

  it('supports targetInstanceId on lure baits, narrative.mark_log_read, secret boss chart sync, whispers, Tank Draft fallback, and lifted caps', () => {
    const g = start(),
      s = g.session!,
      r = s.run;
    r.lures = [lure('l-max', 'rusty_spoon', 'polychrome'), lure('l-two', 'heavy_lead', 'standard')];
    r.baits = ['polishing_cloth', 'corrupt_ichor'];
    s.phase = { kind: 'shop', shop: rollShop(s, makeLocalRng(1)) };

    // Omitting targetInstanceId skips already-polychrome l-max and targets l-two.
    const polished = step(g, { type: 'fishing.use_bait', slotIdx: 0 });
    expect(polished.session!.run.lures[1].edition).toBe('foil');

    // Explicit targetInstanceId targets l-max directly.
    const corrupted = step(polished, {
      type: 'fishing.use_bait',
      slotIdx: 0,
      targetInstanceId: 'l-max',
    });
    expect(corrupted.session!.run.lures[0].corrupted).toBe(true);
    expect(corrupted.session!.run.lures[1].corrupted).toBe(false);

    // narrative.mark_log_read clears unreadLogCount.
    expect(corrupted.session!.run.narrative.unreadLogCount).toBeGreaterThan(0);
    const read = step(corrupted, { type: 'narrative.mark_log_read' });
    expect(read.session!.run.narrative.unreadLogCount).toBe(0);

    // Tide 10 Sea Chart immediately displays abyssal_angler when secret requirements are met.
    const t9 = start();
    t9.session!.run.tide = 9;
    t9.session!.run.chart = generateSeaChart(9, makeLocalRng(9));
    t9.session!.run.narrative.flags.push('page_1', 'page_2', 'page_3', 'tagged_fish_burned');
    t9.session!.phase = {
      kind: 'debt_audit',
      dueAmount: 0,
      paid: false,
      defaulted: false,
      offersAmendment: false,
    };
    const t10 = step(t9, { type: 'audit.pay_debt' });
    const bossNode = t10.session!.run.chart.nodes.find((n) => n.kind === 'tide_boss')!;
    expect(bossNode.bossId).toBe('abyssal_angler');
    expect(bossNode.title).toBe('The Angler Below');

    // Tier 0 ambient whisper fires on some boss node entries.
    let sawTier0Whisper = false;
    for (let seed = 1; seed <= 30 && !sawTier0Whisper; seed++) {
      const wg = step(createV2Game(), { type: 'run.start', seed, rodId: 'bamboo' });
      const bNode = wg.session!.run.chart.nodes.find((n) => n.kind === 'tide_boss')!;
      for (const n of wg.session!.run.chart.nodes) n.state = n === bNode ? 'reachable' : 'locked';
      const res = dispatchV2(wg, { type: 'chart.enter_node', nodeId: bNode.id });
      if (res.events.some((e) => e.type === 'whisper')) sawTier0Whisper = true;
    }
    expect(sawTier0Whisper).toBe(true);

    // Tank Draft fallback on Tide 2 when v2AquariumSlots is empty uses run/collection species.
    const fresh = start();
    fresh.session!.run.speciesRunMastery = { bass: 1, sunfish: 1 };
    fresh.session!.phase = {
      kind: 'debt_audit',
      dueAmount: 0,
      paid: false,
      defaulted: false,
      offersAmendment: false,
    };
    const drafted = step(fresh, { type: 'audit.pay_debt' });
    expect(drafted.session!.phase).toMatchObject({ kind: 'tank_draft' });
    if (drafted.session!.phase.kind === 'tank_draft') {
      expect(drafted.session!.phase.options).toEqual(expect.arrayContaining(['bass', 'sunfish']));
    }

    // Lifted caps: interest cap -> 12, tank multX -> 1.60, iceHoldSlots -> 6.
    const capState = start();
    const cr = capState.session!.run;
    cr.activeEffects.push({
      id: 'big-interest',
      name: 'Big Interest',
      expires: 'run',
      rules: [
        {
          id: 'r1',
          phase: 'run_passive',
          when: { kind: 'always' },
          ops: [{ op: 'passive_mod', key: 'interestCap', delta: 20 }],
        },
      ],
    });
    expect(getV2InterestCap(cr, capState.profile)).toBe(12);

    const multFish = V2_FISH_LIST.filter((f) => f.aquariumBuff.kind === 'mult_x');
    if (multFish.length >= 3) {
      cr.shipboardTank = [multFish[0].id, multFish[1].id, multFish[2].id];
      cr.activeEffects.push({
        id: 'aura-boost',
        name: 'Aura Boost',
        expires: 'run',
        rules: [
          {
            id: 'r2',
            phase: 'run_passive',
            when: { kind: 'always' },
            ops: [{ op: 'passive_mod', key: 'aquariumAuraMult', delta: 2 }],
          },
        ],
      });
      expect(tankBonuses(cr, capState.profile).a.multX).toBeGreaterThan(1.25);
      expect(tankBonuses(cr, capState.profile).a.multX).toBeLessThanOrEqual(1.6);
    }

    cr.money = 30;
    capState.session!.phase = { kind: 'drydock', repaired: false, rested: false, expandedHold: false };
    const hold5 = step(capState, { type: 'drydock.expand_hold' });
    expect(hold5.session!.run.iceHoldSlots).toBe(5);
    hold5.session!.phase = { kind: 'drydock', repaired: false, rested: false, expandedHold: false };
    const hold6 = step(hold5, { type: 'drydock.expand_hold' });
    expect(hold6.session!.run.iceHoldSlots).toBe(6);
  });

  it('prevents a stale tab with higher revision from overwriting a newer divergent run unless force is set', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
      removeItem: (k: string) => data.delete(k),
    });

    const base = createV2Game();
    expect(saveV2GameState(base)).toBe(true);

    const tabA = step(base, { type: 'run.start', seed: 111, rodId: 'bamboo' });
    expect(saveV2GameState(tabA)).toBe(true);

    // Tab B abandons run 1 and starts run 2 (runsPlayed = 2, rev = 3).
    const tabB = step(step(tabA, { type: 'run.abandon' }), { type: 'run.start', seed: 222, rodId: 'deep_carbon' });
    expect(saveV2GameState(tabB)).toBe(true);

    // Stale Tab A keeps ticking run 1 to revision 50 -> must be rejected without force.
    const staleTabA = { ...tabA, revision: 50 };
    expect(saveV2GameState(staleTabA)).toBe(false);
    expect(loadV2GameState().session?.run.runId).toBe(tabB.session!.run.runId);

    // Explicit force overrides cleanly.
    expect(saveV2GameState(staleTabA, { force: true })).toBe(true);
    expect(loadV2GameState().session?.run.runId).toBe(tabA.session!.run.runId);
  });
});
