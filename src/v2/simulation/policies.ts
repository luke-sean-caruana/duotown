import { RARITY_ORDER } from '../../data/fish';
import { getFish, getCrew, getLure } from '../content/registry';
import type { V2GameState, V2Command } from '../types/state';
import { pick } from '../engine/seaChart';
export const policies = {
  novice: { reactionMs: 485, accuracy: 0.68, aim: 0.25, decision: 1.4 },
  average: { reactionMs: 330, accuracy: 0.83, aim: 0.52, decision: 1.15 },
  skilled: { reactionMs: 245, accuracy: 0.93, aim: 0.7, decision: 1 },
  exploiter: { reactionMs: 115, accuracy: 0.999, aim: 1, decision: 0.6 },
};
export type Policy = keyof typeof policies;
export function makePolicy(name: Policy, rng: () => number) {
  const { reactionMs, accuracy, aim, decision } = policies[name],
    expert = name === 'skilled' || name === 'exploiter';
  let lastDir: 1 | -1 = 1,
    delay = 0;
  function choose(state: V2GameState): V2Command {
    const { phase: p, run: r } = state.session!;
    if (r.narrative.pendingBeat) return { type: 'story.skip_beat' };
    switch (p.kind) {
      case 'chart': {
        const choices = r.chart.nodes.filter((n) => n.state === 'reachable');
        const node =
          choices.find((x) => x.kind === 'harbor_outpost') ??
          choices.find((x) => x.kind === 'fishing_choppy') ??
          pick(choices, rng);
        return { type: 'chart.enter_node', nodeId: node.id };
      }
      case 'fishing': {
        const st = p.stage;
        switch (st.kind) {
          case 'idle': {
            const fish = [...r.pondFish].sort((a, b) =>
              name === 'exploiter'
                ? getFish(b.speciesId).baseScore - getFish(a.speciesId).baseScore
                : RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity),
            );
            const f = rng() < aim ? fish[0] : pick(fish, rng);
            const head = rng() < aim;
            return {
              type: 'fishing.start_cast',
              tier: r.money > r.debt.currentTideDue + 9 && expert && r.tide >= 6 && r.line.durability > 15 ? 3 : 1,
              bobberX: f?.x ?? 0.5,
              bobberY: f?.y ?? 0.5,
              headSweetSpot: head,
              spotBonus: head || rng() < accuracy,
              targetedSpeciesId: head || rng() < aim ? f?.speciesId : undefined,
            };
          }
          case 'waiting': {
            const j = st.jig,
              delta = j.nextPulseAtMs - j.elapsedMs;
            if (
              Math.abs(delta) < 100 &&
              j.lastPulseIdScored !== Math.round(j.nextPulseAtMs / j.pulseIntervalMs) &&
              rng() < aim
            )
              return { type: 'fishing.jig_tap' };
            return {
              type: 'fishing.tick_wait',
              dtMs: Math.max(1, Math.min(j.remainingWaitMs, delta > 100 ? delta : 200)),
            };
          }
          case 'bite':
            if (st.biteTimerMs === 1200)
              return { type: 'fishing.tick_wait', dtMs: Math.round(reactionMs * (0.75 + rng() * 0.5)) };
            return { type: 'fishing.hook_bite' };
          case 'reeling': {
            const x = st.reel;
            if (x.elapsed > 50) return { type: 'fishing.bail_cast' };
            if (x.elapsed === 0) {
              lastDir = x.fishDir;
              delay = 0;
            }
            if (lastDir !== x.fishDir) {
              delay += 100;
              if (delay >= reactionMs * (0.75 + rng() * 0.5)) {
                lastDir = x.fishDir;
                delay = 0;
              }
            } else delay = 0;
            const slack = x.lineHeat > 0.86 && expert;
            const skillPressed =
              expert && r.tide >= 7 && !x.skills.harpoon.cooldownRemaining
                ? 'harpoon'
                : r.tide >= 4 && !x.skills.anchor.cooldownRemaining
                  ? 'anchor'
                  : r.tide >= 5 && !x.skills.sonar.cooldownRemaining
                    ? 'sonar'
                    : null;
            return {
              type: 'fishing.tick_reel',
              dtSec: 0.1,
              pull: slack ? 0 : lastDir === 1 ? -1 : 1,
              depthInput: 0,
              pointerDepthY: x.fishY + (rng() - 0.5) * (1 - accuracy),
              brakeHeld: false,
              pumpPressed: !slack && rng() < accuracy && x.elapsed - x.lastPumpElapsed >= reactionMs / 1000 - 0.08,
              skillPressed,
              parryPressed: x.lunge.phase === 'windup' && rng() < aim,
            };
          }
          case 'reveal':
            return { type: 'catch.collect' };
          default:
            throw Error('Unexpected cast stage');
        }
      }
      case 'shop': {
        if (r.iceHold.length) return { type: 'shop.sell_all_hold' };
        const cash = r.money - r.debt.currentTideDue;
        if (r.line.durability < 75 && r.money >= 10)
          return { type: 'shop.repair_line', amountPct: r.line.maxDurability - r.line.durability };
        const l = r.lures.find((x) => x.sockets.length < x.maxSockets);
        if (l && r.looseMods.length)
          return { type: 'shop.socket_mod', modId: r.looseMods[0], lureInstanceId: l.instanceId };
        const offers = p.shop.offers.filter(
          (o) => !o.sold && o.price <= cash && (name !== 'exploiter' || !o.isCursed),
        );
        const lure = offers
          .filter((o) => o.kind === 'lure')
          .sort((a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity));
        if (r.lures.length < r.lureSlots - r.debt.lockedLureSlots && lure.length) {
          const good = lure.find((x) =>
            ['xmult', 'mult', 'scaling'].includes(getLure(x.refId as Parameters<typeof getLure>[0]).category),
          );
          if (good || r.lures.length < 3 || !expert)
            return { type: 'shop.buy', offerId: (good ?? lure[0]).offerId };
        }
        const crew = p.shop.crewOffers.find((x) => getCrew(x).cost <= cash);
        if (crew && r.crew.length < r.crewSlots) return { type: 'shop.recruit_crew', crewId: crew };
        const o =
          offers.find((x) => x.kind === 'mod' && l) ||
          offers.find((x) => x.kind === 'relic') ||
          offers.find((x) => x.kind === 'chart');
        if (o) return { type: 'shop.buy', offerId: o.offerId };
        if (expert && p.shop.rerollsUsed < 2 && cash > 14) return { type: 'shop.reroll' };
        return { type: 'shop.leave' };
      }
      case 'drydock':
        return p.repaired ? { type: 'drydock.leave' } : { type: 'drydock.respool', paidUpgrade: false };
      case 'event':
        return p.event.outcomeSummary !== null
          ? { type: 'event.continue' }
          : { type: 'event.choose', choiceId: p.event.choices.find((x) => x.canAfford)!.id };
      case 'encounter_clear':
        if (p.summary.livewellChoicesRemaining && r.iceHold.length < r.iceHoldSlots)
          return { type: 'clear.pack_fish', uid: [...r.livewell].sort((a, b) => b.weightKg - a.weightKg)[0].uid };
        return { type: 'clear.continue' };
      case 'tank_draft':
        return { type: 'tank.draft_pick', speciesId: p.options[0] ?? null };
      case 'debt_audit': {
        if (r.money >= p.dueAmount) return { type: 'audit.pay_debt' };
        const id = (['ink_in_veins', 'mortgage_tank', 'pawn_slot', 'short_the_tide'] as const).find(
          (x) => !r.narrative.amendments.includes(x),
        );
        return id ? { type: 'audit.sign_amendment', amendmentId: id } : { type: 'audit.forfeit' };
      }
      case 'limp_home':
        return { type: 'limp_home.accept' };
      default:
        throw Error('Policy called outside play');
    }
  }
  function seconds(c: V2Command) {
    if (c.type === 'fishing.tick_reel') return c.dtSec;
    if (c.type === 'fishing.tick_wait') return c.dtMs / 1000;
    if (c.type === 'fishing.jig_tap' || c.type === 'fishing.hook_bite') return 0;
    const costs: Partial<Record<V2Command['type'], number>> = {
      'story.skip_beat': 7,
      'chart.enter_node': 7,
      'fishing.start_cast': 4,
      'catch.collect': 4,
      'shop.leave': 12,
      'shop.buy': 6,
      'event.choose': 12,
      'audit.pay_debt': 5,
    };
    return (costs[c.type] ?? 2.5) * decision;
  }
  return { choose, seconds };
}
