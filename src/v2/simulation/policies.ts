import { RARITY_ORDER } from '../../data/fish';
import { findMergeRecipe, getFish, getLure } from '../content/registry';
import type { OwnedV2Lure, V2GameState, V2Command } from '../types/state';
import { pick } from '../engine/seaChart';
import { canSocket, crewPrice } from '../engine/economy';
import { lureLimit } from '../engine/rules';
import { legalV2Actions } from '../engine/gameEngine';
import { createDuelBot } from '../bosses/duelBot';
import { HUNTER_WARNING_TIME, SKILL_COOLDOWNS } from '../fishing/reelPhysics';
import { waterDistance } from '../fishing/casting';
import { BITE_HABITS, baitAppeal, HUNTER_WINDUP_MS } from '../fishing/tempt';

const cursedPicks = ['greedy_maw', 'drowned_clock', 'blood_treble'];
const copies = ['echo_lure', 'blueprint_jig'];
function optimizeBuild(equipped: OwnedV2Lure[], pearls: number): V2Command | undefined {
  for (const [i, a] of equipped.entries()) {
    for (const b of equipped.slice(i + 1)) {
      const recipe = findMergeRecipe(a.id, b.id);
      if (recipe && pearls >= (recipe.mergePearlCost ?? 0))
        return { type: 'shop.merge_lures', leftInstanceId: a.instanceId, rightInstanceId: b.instanceId };
    }
  }
  const active = equipped.filter((l) => !l.rusted);
  const blueprint = active.find((l) => l.id === 'blueprint_jig');
  const echo = active.find((l) => l.id === 'echo_lure');
  const clock = active.find((l) => l.id === 'drowned_clock');
  if (!blueprint && !echo && !clock) return;
  const rank = (l: OwnedV2Lure) => l.scalingValue + RARITY_ORDER.indexOf(getLure(l.id).rarity);
  const target = active
    .filter(
      (l) =>
        !copies.includes(l.id) &&
        (['scaling', 'xmult'].includes(getLure(l.id).category) || l.id === 'blood_treble'),
    )
    .sort((a, b) => rank(b) - rank(a))[0];
  if (!target) return;
  // Echo retriggers slot zero, Blueprint copies right, Clock retriggers left.
  const order = [blueprint, target, clock, echo].filter((l): l is OwnedV2Lure => !!l);
  for (const [toIdx, lure] of order.entries()) {
    const fromIdx = equipped.indexOf(lure);
    if (fromIdx !== toIdx) return { type: 'shop.reorder_lures', fromIdx, toIdx };
  }
}

export const policies = {
  novice: { pumpInterval: 200, reactionMs: 485, accuracy: 0.68, aim: 0.25, decision: 1.4 },
  average: { pumpInterval: 200, reactionMs: 330, accuracy: 0.83, aim: 0.52, decision: 1.15 },
  skilled: { pumpInterval: 150, reactionMs: 245, accuracy: 0.93, aim: 0.7, decision: 1 },
  exploiter: { pumpInterval: 150, reactionMs: 115, accuracy: 0.999, aim: 1, decision: 0.6 },
};
export type Policy = keyof typeof policies;
export function makePolicy(name: Policy, rng: () => number) {
  const { pumpInterval, reactionMs, accuracy, aim, decision } = policies[name],
    expert = name === 'skilled' || name === 'exploiter';
  const average = name === 'average';
  const exploiter = name === 'exploiter';
  let yankAt = 0,
    sawEyes = false,
    heedsEyes = true;
  const duelBot = createDuelBot({ reactionMs, accuracy }, rng);
  const nextAttempt = { anchor: 0, sonar: 0 };
  let rerolled = false;
  const bossBaits = [
    'bloodworm',
    'leviathan_scent',
    'echo_sonar',
    'prism_scale',
    'wisp_nectar',
    'double_drop',
    'spark_krill',
  ];
  const secretRoute = expert && rng() < 0.4;
  let lastDir: 1 | -1 = 1,
    delay = 0;
  function choose(state: V2GameState): V2Command {
    const { phase: p, run: r } = state.session!;
    if (r.narrative.pendingBeat) return { type: 'story.skip_beat' };
    switch (p.kind) {
      case 'chart': {
        rerolled = false;
        const choices = r.chart.nodes.filter((n) => n.state === 'reachable');
        const shrine =
          secretRoute && [2, 3, 5, 7, 8, 9].includes(r.tide) && !r.narrative.flags.includes('page_3');
        const node =
          (shrine ? choices.find((x) => x.kind === 'event_shrine') : undefined) ??
          (r.line.durability < (name === 'average' ? 45 : 25) ||
          r.narrative.dread > 75 ||
          (r.narrative.saltMarks > 0 && r.money >= 10 && exploiter)
            ? choices.find((x) => x.kind === 'drydock')
            : undefined) ??
          choices.find((x) => x.kind === 'harbor_outpost') ??
          (expert && r.line.durability > 55 && r.tide < 5
            ? choices.find((x) => x.kind === 'fishing_elite')
            : undefined) ??
          choices.find((x) => x.kind === 'fishing_choppy') ??
          pick(choices, rng);
        return { type: 'chart.enter_node', nodeId: node.id };
      }
      case 'fishing': {
        const st = p.stage;
        switch (st.kind) {
          case 'idle': {
            if ((average || expert) && r.bossFight && !r.bossFight.miniBossId) {
              const slotIdx = r.baits.findIndex(
                (id) => bossBaits.includes(id) && !r.activeEffects.some((x) => x.id === id),
              );
              if (slotIdx >= 0) return { type: 'fishing.use_bait', slotIdx };
            }
            const crewIdx = r.crew.findIndex(
              (x) =>
                !x.activeUsedThisBlind &&
                ([
                  'deck_mira',
                  'deck_sable',
                  'deck_pip',
                  'deck_olga',
                  'deck_vesper',
                  'deck_barnabas',
                ].includes(x.id) ||
                  (x.id === 'deck_bram' && r.line.durability < 80) ||
                  (x.id === 'deck_gideon' && r.chumRemaining > 0)),
            );
            if (crewIdx >= 0) return { type: 'fishing.use_crew', crewIdx };
            const fish = [...r.pondFish].sort((a, b) =>
              name === 'exploiter'
                ? getFish(b.speciesId).baseScore - getFish(a.speciesId).baseScore
                : RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity),
            );
            const f = rng() < aim ? fish[0] : pick(fish, rng);
            const head = rng() < aim;
            const tier =
              r.money > r.debt.currentTideDue + 9 && expert && r.tide >= 6 && r.line.durability > 15 ? 3 : 1;
            if (r.bossFight && !r.bossFight.miniBossId) {
              return { type: 'fishing.start_duel', tier, targetedSpeciesId: rng() < aim ? f?.speciesId : undefined };
            }
            return {
              type: 'fishing.start_cast',
              tier,
              bobberX: f?.x ?? 0.5,
              bobberY: f?.y ?? 0.5,
              headSweetSpot: head,
              spotBonus: head || rng() < accuracy,
              targetedSpeciesId: head || rng() < aim ? f?.speciesId : undefined,
            };
          }
          case 'waiting': {
            const x = st.tempt,
              h = x.hunter;
            const noticed = h?.phase === 'windup' && h.timerMs < HUNTER_WINDUP_MS - reactionMs;
            if (noticed && !x.yankMs && x.elapsedMs > yankAt + 900) {
              yankAt = x.elapsedMs;
              if (rng() < accuracy) return { type: 'fishing.yank' };
            }
            if (yankAt > x.elapsedMs) yankAt = 0;
            const dtMs = 100;
            // Lead with the best fish this bait can win, and move the way it likes.
            const value = (f: (typeof x.fish)[number]) => {
              const rank = RARITY_ORDER.indexOf(f.rarity);
              return (1 + rank) * baitAppeal(rank, x.baitRank) ** (expert ? 0.6 : 1.2) * (1 + f.want)
                - waterDistance(f.x, f.y, x.x, x.y);
            };
            const prey = name === 'novice' ? undefined : x.fish
              .filter((f) => RARITY_ORDER.indexOf(f.rarity) >= x.minRank)
              .sort((a, b) => value(b) - value(a))[0];
            if (!prey) return { type: 'fishing.tick_wait', dtMs };
            if (prey.mode === 'swim' && waterDistance(prey.x, prey.y, x.x, x.y) > 0.25)
              return { type: 'fishing.tick_wait', dtMs, aimX: prey.x, aimY: prey.y };
            if (BITE_HABITS[getFish(prey.speciesId).family].likes === 'moving' && rng() < accuracy)
              return {
                type: 'fishing.tick_wait', dtMs, aimY: x.y,
                aimX: prey.x + 0.1 * Math.sin(x.elapsedMs / 180),
              };
            return { type: 'fishing.tick_wait', dtMs };
          }
          case 'bite':
            if (st.biteTimerMs === st.biteWindowMs)
              return { type: 'fishing.tick_wait', dtMs: Math.round(reactionMs * (0.75 + rng() * 0.5)) };
            return { type: 'fishing.hook_bite' };
          case 'reeling': {
            const x = st.reel;
            if (x.elapsed > 50) return { type: 'fishing.bail_cast' };
            if (x.elapsed === 0) {
              lastDir = x.fishDir;
              delay = 0;
              nextAttempt.anchor = nextAttempt.sonar = 0;
            }
            if (lastDir !== x.fishDir) {
              delay += pumpInterval / 2;
              if (delay >= reactionMs * (0.75 + rng() * 0.5)) {
                lastDir = x.fishDir;
                delay = 0;
              }
            } else delay = 0;
            const slack = x.lineHeat > 0.86 && expert;
            const warned = x.hunter?.phase === 'warning';
            if (warned && !sawEyes) heedsEyes = rng() < accuracy;
            sawEyes = warned;
            const watched =
              warned && heedsEyes && HUNTER_WARNING_TIME - x.hunter!.timer > reactionMs / 1000;
            function ready(skill: 'anchor' | 'sonar') {
              if (x.skills[skill].cooldownRemaining || x.elapsed < nextAttempt[skill]) return false;
              if (!average) return true;
              // A missed activation costs a cooldown, not just one simulation frame.
              nextAttempt[skill] = x.elapsed + SKILL_COOLDOWNS[skill];
              return rng() < 0.55;
            }
            const skillPressed =
              expert && r.tide >= 7 && !x.skills.harpoon.cooldownRemaining
                ? 'harpoon'
                : r.tide >= 4 && ready('anchor')
                  ? 'anchor'
                  : r.tide >= 5 && ready('sonar')
                    ? 'sonar'
                    : null;
            const pull = slack ? 0 : lastDir === 1 ? -1 : 1;
            const holdSafe = name !== 'novice' ? pull === -x.fishDir : true;
            return {
              type: 'fishing.tick_reel',
              dtSec: pumpInterval / 2000,
              pull,
              depthInput: 0,
              pointerDepthY: x.fishY + (rng() - 0.5) * (1 - accuracy),
              brakeHeld: average && x.lineHeat > 0.78,
              pumpPressed:
                !slack &&
                !watched &&
                holdSafe &&
                rng() < accuracy &&
                x.elapsed - x.lastPumpElapsed >= pumpInterval / 1000 - 1e-6,
              skillPressed,
              parryPressed: x.lunge.phase === 'windup' && rng() < aim,
            };
          }
          case 'duel': {
            const crewIdx = r.crew.findIndex(
              (x) =>
                !x.activeUsedThisBlind &&
                (x.id === 'deck_tomas' || (x.id === 'deck_kora' && st.duel.mistakes > 0)),
            );
            if (crewIdx >= 0 && expert) return { type: 'fishing.use_crew', crewIdx };
            return { type: 'fishing.tick_duel', dtSec: 1 / 30, input: duelBot(st.duel) };
          }
          case 'reveal':
            return { type: 'catch.collect' };
          default:
            throw Error('Unexpected cast stage');
        }
      }
      case 'shop': {
        if (expert) {
          const slotIdx = r.baits.findIndex(
            (id) => id === 'midas_hook' || (id === 'corrupt_ichor' && r.lures.length),
          );
          if (slotIdx >= 0) return { type: 'fishing.use_bait', slotIdx };
        }
        if (r.iceHold.length) return { type: 'shop.sell_all_hold' };
        const cash = r.money - r.debt.currentTideDue;
        if (r.line.durability < 75 && r.money >= 10)
          return { type: 'shop.repair_line', amountPct: r.line.maxDurability - r.line.durability };
        if (r.curses.length && cash >= 6) return { type: 'shop.cleanse_curse', curseId: r.curses[0] };
        const equipped = r.lures.slice(0, lureLimit(r));
        if (exploiter) {
          const action = optimizeBuild(equipped, r.pearls);
          if (action) return action;
        }
        for (const modId of r.looseMods) {
          const l = equipped.find((x) => canSocket(x, modId));
          if (l) return { type: 'shop.socket_mod', modId, lureInstanceId: l.instanceId };
        }
        const offers = p.shop.offers.filter(
          (o) =>
            !o.sold &&
            o.price <= cash &&
            (!o.isCursed ||
              !expert ||
              (exploiter && r.narrative.dread < 70 && cursedPicks.includes(o.refId))),
        );
        const lures = offers
          .filter((o) => o.kind === 'lure')
          .map((o) => ({ ...o, def: getLure(o.refId as OwnedV2Lure['id']) }))
          .sort((a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity));
        const partner =
          exploiter &&
          lures.find((o) =>
            equipped.some((l) => (findMergeRecipe(l.id, o.def.id)?.mergePearlCost ?? Infinity) <= r.pearls),
          );
        const priority =
          partner ||
          (exploiter && lures.find((o) => copies.includes(o.refId) || cursedPicks.includes(o.refId)));
        const multiplier = lures.find((o) => ['xmult', 'mult'].includes(o.def.category));
        const good =
          priority ||
          (average && multiplier) ||
          lures.find((o) => ['xmult', 'mult', 'scaling'].includes(o.def.category));
        if (r.lures.length < lureLimit(r) && lures.length && (good || r.lures.length < 3 || !expert))
          return { type: 'shop.buy', offerId: (good ?? lures[0]).offerId };
        if ((average || exploiter) && r.lures.length === lureLimit(r)) {
          const upgrade = average ? multiplier : good;
          if (upgrade) {
            const weak = equipped.find((l) => {
              const def = getLure(l.id);
              return (
                ['common', 'uncommon'].includes(def.rarity) &&
                l.edition === 'standard' &&
                l.scalingValue <= 1 &&
                !l.corrupted &&
                !['xmult', 'scaling'].includes(def.category) &&
                (exploiter
                  ? !findMergeRecipe(l.id, upgrade.def.id) &&
                    (priority || def.category !== 'mult' || upgrade.def.category === 'xmult')
                  : RARITY_ORDER.indexOf(def.rarity) < RARITY_ORDER.indexOf(upgrade.rarity))
              );
            });
            if (weak) return { type: 'shop.sell_lure', instanceId: weak.instanceId };
          }
        }
        if (exploiter) {
          const gear = offers.find(
            (o) =>
              (o.kind === 'hat' && !r.equippedHatId) ||
              (o.kind === 'relic_rod' && !r.activeRelicRodId) ||
              (o.kind === 'relic' && r.relics.length < 6),
          );
          if (gear) return { type: 'shop.buy', offerId: gear.offerId };
        }
        const crew = p.shop.crewOffers.find((x) => crewPrice(r, x) <= cash);
        if (crew && r.crew.length < r.crewSlots) return { type: 'shop.recruit_crew', crewId: crew };
        const o =
          offers.find(
            (x) =>
              x.kind === 'mod' &&
              equipped.some((l) => canSocket(l, x.refId as Parameters<typeof canSocket>[1])),
          ) ||
          offers.find((x) => x.kind === 'relic' && r.relics.length < 6) ||
          (average &&
            cash > 14 &&
            r.baits.length < r.baitSlots &&
            offers.find((x) => x.kind === 'bait' && bossBaits.includes(x.refId))) ||
          (expert &&
            r.baits.length < r.baitSlots &&
            offers.find(
              (x) =>
                x.kind === 'bait' &&
                (x.refId === 'midas_hook' ||
                  (x.refId === 'corrupt_ichor' && equipped[0] && !equipped[0].corrupted) ||
                  (r.tide >= 6 && bossBaits.includes(x.refId))),
            )) ||
          offers.find((x) => x.kind === 'chart');
        if (o) return { type: 'shop.buy', offerId: o.offerId };
        if (
          average &&
          !rerolled &&
          !p.shop.rerollsUsed &&
          cash > 14 &&
          (r.baits.length < r.baitSlots || r.lures.length < lureLimit(r))
        ) {
          rerolled = true;
          return { type: 'shop.reroll' };
        }
        if (expert && (p.shop.freeRerolls || (p.shop.rerollsUsed < 2 && cash > 14)))
          return { type: 'shop.reroll' };
        return { type: 'shop.leave' };
      }
      case 'drydock':
        if (
          r.narrative.saltMarks > 0 &&
          r.money >= 10 &&
          legalV2Actions(state).includes('drydock.cleanse_salt_mark')
        )
          return { type: 'drydock.cleanse_salt_mark' };
        if (!p.rested && r.narrative.dread > 25 && r.money >= 3) return { type: 'drydock.shore_leave' };
        return p.repaired ? { type: 'drydock.leave' } : { type: 'drydock.respool', paidUpgrade: false };
      case 'event':
        return p.event.outcomeSummary !== null
          ? { type: 'event.continue' }
          : {
              type: 'event.choose',
              choiceId: (
                (secretRoute
                  ? p.event.choices.find(
                      (x) => x.canAfford && ['burn', 'bottom', 'teeth', 'name'].includes(x.id),
                    )
                  : undefined) ?? p.event.choices.find((x) => x.canAfford)!
              ).id,
            };
      case 'encounter_clear':
        if (expert && p.summary.livewellChoicesRemaining && r.narrative.dread >= 55 && r.livewell.length)
          return { type: 'clear.release_fish', uid: r.livewell[0].uid };
        if (p.summary.livewellChoicesRemaining && r.iceHold.length < r.iceHoldSlots)
          return {
            type: 'clear.pack_fish',
            uid: [...r.livewell].sort((a, b) => b.weightKg - a.weightKg)[0].uid,
          };
        return { type: 'clear.continue' };
      case 'tank_draft':
        return { type: 'tank.draft_pick', speciesId: p.options[0] ?? null };
      case 'debt_audit': {
        // Draft only specimens actually collected on this voyage.
        if ((average || expert) && [1, 4, 7].includes(r.tide)) {
          const slotIdx = [1, 4, 7].indexOf(r.tide);
          const speciesId = r.livewell.find(
            (x) => !state.profile.v2AquariumSlots.includes(x.speciesId),
          )?.speciesId;
          if (speciesId && !state.profile.v2AquariumSlots[slotIdx])
            return { type: 'meta.set_aquarium', slotIdx, speciesId };
        }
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
    if (c.type === 'fishing.tick_reel' || c.type === 'fishing.tick_duel') return c.dtSec;
    if (c.type === 'fishing.tick_wait') return c.dtMs / 1000;
    if (c.type === 'fishing.yank' || c.type === 'fishing.hook_bite') return 0;
    const costs: Partial<Record<V2Command['type'], number>> = {
      'story.skip_beat': 2,
      'chart.enter_node': 4,
      'fishing.start_cast': 4,
      'catch.collect': 4,
      'shop.leave': 3,
      'shop.buy': 4,
      'event.choose': 5,
      'audit.pay_debt': 5,
    };
    return Math.min(5, Math.max(2, (costs[c.type] ?? 2.5) * decision));
  }
  return { choose, seconds };
}
