import { describe, expect, it } from 'vitest';
import {
  createV2Game,
  dispatchV2,
  evaluateV2CatchScore,
  generateSeaChart,
  legalV2Actions,
  validateSeaChart,
  validateV2State,
} from '..';
import { lure, rerollPrice, rollShop } from '../economy';
import { getFish } from '../../content/registry';
import { createBossFightState } from '../../bosses/bosses';
import { makeLocalRng } from '../../core/rng';
import type { V2Command, V2GameState } from '../../types/state';
import type { CatchInput } from '../scoring';
import { runSimulation } from '../../simulation/runner';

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
    const bite = step(cast, { type: 'fishing.tick_wait', dtMs: 4000 });
    const miss = step(bite, { type: 'fishing.tick_wait', dtMs: 1300 });
    expect(miss.session!.run.money).toBe(g.session!.run.money);
    expect(miss.session!.run.line).toEqual(g.session!.run.line);
    expect(miss.session!.run.castsRemaining).toBe(g.session!.run.castsRemaining);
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
    expect(b.cappedPoints).toBe(x.run.bossFight.breakbarThresholds[0]);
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
  it.each(['fishing_standard', 'tide_boss'] as const)('pays interest only at the tide boss (%s)', (kind) => {
    const g = start(),
      r = g.session!.run;
    const node = r.chart.nodes.find((x) => x.kind === kind)!;
    for (const n of r.chart.nodes) n.state = n === node ? 'reachable' : 'locked';
    const entered = step(g, { type: 'chart.enter_node', nodeId: node.id });
    const cast = step(entered, {
      type: 'fishing.start_cast',
      tier: 1,
      bobberX: 0.5,
      bobberY: 0.5,
      headSweetSpot: false,
      spotBonus: false,
    });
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
