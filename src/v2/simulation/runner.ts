import { createV2Game, dispatchV2, validateV2State } from '../engine';
import { makeLocalRng } from '../core/rng';
import { makePolicy, type Policy } from './policies';
import type { RodId } from '../types/ids';
const MAX_COMMANDS = 80000;
export function emptyCoverage() {
  return {
    debtPayments: 0,
    amendments: 0,
    merges: 0,
    tankDrafts: 0,
    saltCleanses: 0,
    cursedBuys: 0,
    reorders: 0,
    lureSales: 0,
    baitUses: 0,
    anchors: 0,
    sonars: 0,
    brakeTicks: 0,
  };
}

export function runSimulation(seed: number, policy: Policy, rodId: RodId = 'bamboo') {
  const agent = makePolicy(policy, makeLocalRng(seed ^ 0x123abc));
  let state = dispatchV2(createV2Game(), { type: 'run.start', rodId, seed }).state;
  const coverage = emptyCoverage();
  let decisionSeconds = 0,
    commands = 0,
    casts = 0,
    fishingNodes = 0,
    shops = 0,
    bosses = 0,
    invalid = '',
    maxScore = 0;
  const seen = new Set<string>();
  for (; commands < MAX_COMMANDS; commands++) {
    const { phase, run } = state.session!;
    if (phase.kind === 'gameover' || phase.kind === 'victory') break;
    const c = agent.choose(state);
    const result = dispatchV2(state, c);
    if (!result.ok) {
      invalid = c.type + ' ' + result.reason;
      break;
    }
    if (!['fishing.tick_wait', 'fishing.tick_reel', 'fishing.tick_duel'].includes(c.type)) decisionSeconds += agent.seconds(c);
    if (c.type === 'audit.pay_debt') coverage.debtPayments++;
    if (c.type === 'audit.sign_amendment') coverage.amendments++;
    if (c.type === 'shop.merge_lures') coverage.merges++;
    if (
      c.type === 'shop.buy' &&
      phase.kind === 'shop' &&
      phase.shop.offers.some((o) => o.offerId === c.offerId && o.isCursed)
    )
      coverage.cursedBuys++;
    if (c.type === 'shop.reorder_lures') coverage.reorders++;
    if (c.type === 'shop.sell_lure') coverage.lureSales++;
    if (c.type === 'fishing.use_bait') coverage.baitUses++;
    if (c.type === 'fishing.tick_reel') {
      if (c.skillPressed === 'anchor') coverage.anchors++;
      if (c.skillPressed === 'sonar') coverage.sonars++;
      if (c.brakeHeld) coverage.brakeTicks++;
    }
    if (c.type === 'tank.draft_pick' && c.speciesId !== null) coverage.tankDrafts++;
    if (c.type === 'drydock.cleanse_salt_mark') coverage.saltCleanses++;
    if (c.type === 'chart.enter_node' && run.chart.nodes.find((n) => n.id === c.nodeId)?.targetScore)
      fishingNodes++;
    if (c.type === 'fishing.start_cast' || c.type === 'fishing.start_duel') casts++;
    if (c.type === 'shop.leave') shops++;
    if (
      c.type === 'clear.continue' &&
      phase.kind === 'encounter_clear' &&
      phase.summary.nodeKind === 'tide_boss'
    )
      bosses++;
    if (c.type === 'catch.collect') {
      for (const l of run.lures) seen.add(l.id);
    }
    state = result.state;
    maxScore = Math.max(maxScore, state.session!.run.roundScore);
    const errors = validateV2State(state);
    if (errors.length) {
      invalid = errors.join(', ');
      break;
    }
  }
  const { phase, run } = state.session!;
  // Physics can end a reel partway through the requested tick.
  const activePlaySeconds = run.estimatedPlaySeconds;
  const totalSeconds = activePlaySeconds + decisionSeconds;
  return {
    seed,
    coverage,
    activePlaySeconds,
    totalSeconds,
    rodId,
    fishingNodes,
    policy,
    commands,
    casts,
    shops,
    bosses,
    maxScore,
    minutes: totalSeconds / 60,
    tide: run.tide,
    catches: run.totalFishCaught,
    snaps: run.snapCount,
    lures: seen.size,
    reason: phase.kind === 'gameover' ? phase.reason : phase.kind,
    won: phase.kind === 'victory',
    invalid: invalid || (commands === MAX_COMMANDS ? 'timeout' : ''),
  };
}
