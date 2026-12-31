import { createV2Game, dispatchV2, validateV2State } from '../engine';
import { makeLocalRng } from '../core/rng';
import { makePolicy, type Policy } from './policies';
import type { RodId } from '../types/ids';
export function runSimulation(seed: number, policy: Policy, rodId: RodId = 'bamboo') {
  const agent = makePolicy(policy, makeLocalRng(seed ^ 0x123abc));
  let state = dispatchV2(createV2Game(), { type: 'run.start', rodId, seed }).state;
  let seconds = 0,
    commands = 0,
    casts = 0,
    fishingNodes = 0,
    shops = 0,
    bosses = 0,
    invalid = '',
    maxScore = 0;
  const seen = new Set<string>();
  for (; commands < 40000; commands++) {
    const { phase, run } = state.session!;
    if (phase.kind === 'gameover' || phase.kind === 'victory') break;
    const c = agent.choose(state);
    seconds += agent.seconds(c);
    if (c.type === 'chart.enter_node' && run.chart.nodes.find((n) => n.id === c.nodeId)?.targetScore)
      fishingNodes++;
    if (c.type === 'fishing.start_cast') casts++;
    if (c.type === 'shop.leave') shops++;
    if (c.type === 'clear.continue' && phase.kind === 'encounter_clear' && phase.summary.nodeKind === 'tide_boss')
      bosses++;
    if (c.type === 'catch.collect') {
      for (const l of run.lures) seen.add(l.id);
    }
    const result = dispatchV2(state, c);
    if (!result.ok) {
      invalid = c.type + ' ' + result.reason;
      break;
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
  return {
    seed,
    rodId,
    fishingNodes,
    policy,
    commands,
    casts,
    shops,
    bosses,
    maxScore,
    minutes: seconds / 60,
    tide: run.tide,
    catches: run.totalFishCaught,
    snaps: run.snapCount,
    lures: seen.size,
    reason: phase.kind === 'gameover' ? phase.reason : phase.kind,
    won: phase.kind === 'victory',
    invalid: invalid || (commands === 40000 ? 'timeout' : ''),
  };
}
