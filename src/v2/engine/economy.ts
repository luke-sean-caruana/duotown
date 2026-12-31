import { RARITY_ORDER } from '../../data/fish';
import type { FishFamily } from '../../types/game';
import { HAT_LIST, RELIC_ROD_LIST, evaluateHatAndRodEffects } from '../../expansion/bossUnlocks';
import { rollEdition } from '../../game/gacha';
import { getHeatModifiers } from '../bosses/bosses';
import * as db from '../content/registry';
import { clampDread, dreadTierFor } from '../narrative/npcs';
import type { Edition, V2LureId, V2BaitId, RelicId, HatId, RelicRodId, TackleModId, CurseId } from '../types/ids';
import type {
  V2Command,
  V2SessionState,
  V2RunState,
  V2ShopState,
  V2ShopOffer,
  OwnedV2Lure,
  EffectOp,
} from '../types/state';
import { pick } from './seaChart';
import { activeLures, lureLimit, passive, refreshSlots } from './rules';

export class IllegalCommand extends Error {}
export function requireAction(ok: unknown, msg = 'Unavailable action'): asserts ok {
  if (!ok) throw new IllegalCommand(msg);
}
export function entity(s: V2SessionState) {
  return s.run.runId + '-' + s.nextEntityId++;
}
export function lure(instanceId: string, id: V2LureId, edition: Edition = 'standard'): OwnedV2Lure {
  return {
    instanceId,
    id,
    edition,
    scalingValue: ['bait_hoarder', 'sin_eater_jig'].includes(id) ? 0 : 1,
    tideGrowthCount: 0,
    sockets: [],
    maxSockets: db.getLure(id).maxSockets,
    corrupted: false,
    rusted: false,
  };
}
export function dread(r: V2RunState, delta: number) {
  const n = r.narrative;
  n.dread = clampDread(
    n.dread +
      (delta > 0
        ? Math.round(delta * passive(r, 'dreadGainMult', getHeatModifiers(r.heat).dreadGainMult))
        : delta),
  );
  if (n.dread >= 100) {
    n.markOfKrakenCount++;
    n.dread = 60;
    n.saltMarks = Math.min(3, n.saltMarks + 1);
  }
  n.dreadTier = dreadTierFor(n.dread);
}
export function repair(r: V2RunState, value: number) {
  r.line.durability = Math.min(r.line.maxDurability, Math.max(0, r.line.durability + value));
}
function grow(r: V2RunState, tag: string) {
  for (const l of activeLures(r))
    for (const rule of db.getLure(l.id).rules)
      if (rule.tags?.includes(tag))
        for (const op of rule.ops)
          if (op.op === 'scale_inc') l.scalingValue = Math.min(op.cap ?? Infinity, l.scalingValue + op.delta);
}
function cleanse(r: V2RunState, id: CurseId) {
  const i = r.curses.indexOf(id);
  requireAction(i >= 0);
  r.curses.splice(i, 1);
  grow(r, 'on_curse_cleansed');
}
export function applyEffect(r: V2RunState, op: EffectOp, rng: () => number) {
  switch (op.op) {
    case 'dread_add':
      dread(r, op.value);
      break;
    case 'line_repair':
      repair(r, op.value);
      break;
    case 'chum_add':
      r.chumRemaining += op.value;
      break;
    case 'apply_curse': {
      const available = db.V2_CURSE_LIST.filter((x) => !r.curses.includes(x.id));
      if (!available.length) break;
      const id = op.curseId === 'random' ? pick(available, rng).id : op.curseId;
      if (!r.curses.includes(id)) r.curses.push(id);
      break;
    }
    case 'cleanse_curse':
      for (let i = 0; i < op.count && r.curses.length; i++) cleanse(r, r.curses[0]);
      break;
    case 'grant_bait':
      if (r.baits.length < r.baitSlots)
        r.baits.push(
          pick(
            db.V2_BAIT_LIST.filter((b) => op.pool !== 'bench' || b.targetable === 'lure'),
            rng,
          ).id,
        );
      break;
    case 'money_add':
      r.money += typeof op.value === 'number' ? op.value : Math.min(r.money, op.value.cap ?? Infinity);
      break;
    case 'pearl_add':
      if (typeof op.value === 'number') r.pearls += op.value;
      break;
    case 'convert_to': {
      const amount = Math.min(r.chumRemaining, Math.floor((op.cap ?? Infinity) / op.ratio));
      r.chumRemaining -= amount;
      r.money += amount * op.ratio;
      break;
    }
  }
}
export function syncSlots(r: V2RunState) {
  refreshSlots(r);
  r.iceHoldSlots = Math.max(1, Math.min(6, passive(r, 'iceHoldSlots', 4)));
}
export function useBait(s: V2SessionState, i: number, rng: () => number, targetInstanceId?: string) {
  const r = s.run;
  requireAction(Number.isInteger(i) && r.baits[i]);
  const b = db.getBait(r.baits[i]);
  let targetLure: OwnedV2Lure | undefined;
  if (b.targetable === 'lure' && b.id !== 'clone_jar') {
    const pool = activeLures(r);
    if (targetInstanceId !== undefined) {
      targetLure = pool.find((x) => x.instanceId === targetInstanceId);
    } else if (b.id === 'polishing_cloth') {
      targetLure = pool.find((x) => x.edition !== 'polychrome') ?? pool[0];
    } else if (b.id === 'forge_spark') {
      targetLure =
        pool.find((x) => {
          const growth = db
            .getLure(x.id)
            .rules.flatMap((rule) => rule.ops)
            .find((op) => op.op === 'scale_inc');
          return x.maxSockets < 3 || (!!growth && x.scalingValue < (growth.cap ?? Infinity));
        }) ?? pool[0];
    } else if (b.id === 'corrupt_ichor') {
      targetLure = pool.find((x) => !x.corrupted) ?? pool[0];
    } else {
      targetLure = pool[0];
    }
    requireAction(targetLure);
  }
  r.baits.splice(i, 1);
  grow(r, 'on_bait_used');
  if (b.id === 'clone_jar') {
    const pool = activeLures(r).filter((x) => db.getLure(x.id).category !== 'evolved');
    if (!pool.length || r.lures.length >= lureLimit(r)) r.money += 8;
    else r.lures.push({ ...lure(entity(s), pick(pool, rng).id), scalingValue: 1 });
    syncSlots(r);
    return;
  }
  if (targetLure) {
    if (b.id === 'polishing_cloth')
      targetLure.edition =
        targetLure.edition === 'standard' ? 'foil' : targetLure.edition === 'foil' ? 'holo' : 'polychrome';
    if (b.id === 'forge_spark') {
      targetLure.maxSockets = Math.min(3, targetLure.maxSockets + 1);
      const growth = db
        .getLure(targetLure.id)
        .rules.flatMap((x) => x.ops)
        .find((x) => x.op === 'scale_inc');
      targetLure.scalingValue = Math.min(growth?.cap ?? Infinity, targetLure.scalingValue + 0.15);
    }
    if (b.id === 'corrupt_ichor') targetLure.corrupted = true;
  }
  if (b.id === 'tackle_kit' && s.phase.kind === 'shop') {
    s.phase.shop.freeRerolls += 1;
  }
  for (const rule of b.rules)
    if (rule.phase === 'run_passive' || rule.phase === 'market_eval')
      for (const op of rule.ops) applyEffect(r, op, rng);
  if (b.targetable !== 'lure' && (b.targetable !== 'instant' || b.id === 'tackle_kit'))
    r.activeEffects.push({
      id: b.id,
      name: b.name,
      expires: b.targetable === 'cast' ? 'cast' : b.targetable === 'blind' ? 'blind' : 'shop',
      rules: b.rules,
    });
  syncSlots(r);
}
export function rerollPrice(n: number) {
  return 4 + (n * (n + 1)) / 2;
}
function priceMultiplier(r: V2RunState) {
  return (
    getHeatModifiers(r.heat).shopPriceMult *
    (1 + 0.15 * r.narrative.saltMarks) *
    (1 - passive(r, 'shopDiscountPct'))
  );
}
export function crewPrice(r: V2RunState, id: V2RunState['crew'][number]['id']) {
  return Math.ceil(db.getCrew(id).cost * priceMultiplier(r));
}
export function cleanseCursePrice(r: V2RunState) {
  return Math.max(1, Math.ceil(6 * priceMultiplier(r)));
}
export function repairLinePrice(r: V2RunState, amountPct: number) {
  const effective = Math.max(0, Math.min(amountPct, r.line.maxDurability - r.line.durability));
  return Math.max(1, Math.ceil(Math.ceil(effective / 10) * priceMultiplier(r)));
}
export function canSocket(l: OwnedV2Lure, id: TackleModId) {
  return (
    l.sockets.length < l.maxSockets && !l.sockets.some((x) => db.getTackleMod(x).kind === db.getTackleMod(id).kind)
  );
}
export function rollShop(s: V2SessionState, rng: () => number, old?: V2ShopState): V2ShopState {
  const r = s.run,
    offers: V2ShopOffer[] = [],
    n = old ? old.rerollsUsed + (old.freeRerolls ? 0 : 1) : 0;
  const priceMult = priceMultiplier(r);
  function add(
    kind: V2ShopOffer['kind'],
    items: readonly {
      id: string;
      name: string;
      price: number;
      rarity?: V2ShopOffer['rarity'];
      shortDesc: string;
      isCursed?: boolean;
    }[],
  ) {
    const pool = items.filter(
      (x) => (kind !== 'lure' || !r.lures.some((l) => l.id === x.id)) && !offers.some((y) => y.refId === x.id),
    );
    if (!pool.length) return;
    const d = pick(pool, rng);
    offers.push({
      offerId: entity(s),
      refId: d.id,
      kind,
      price: Math.max(1, Math.ceil(d.price * priceMult)),
      rarity: d.rarity ?? 'common',
      name: d.name,
      shortDesc: d.shortDesc,
      isCursed: !!d.isCursed,
      sold: false,
      edition: kind === 'lure' ? rollEdition(rng, passive(r, 'editionChance')) : undefined,
    });
  }
  for (let i = 0; i < 3; i++)
    add(
      'lure',
      i === 2 && r.narrative.flags.includes('marrow_cursed_unlocked') ? db.V2_CURSED_LURES : db.V2_STANDARD_LURES,
    );
  if (!old && r.pendingTags.includes('poly_next') && offers[0]) offers[0].edition = 'polychrome';
  add('bait', db.V2_BAIT_LIST);
  add(
    'chart',
    db.V2_TIDE_CHART_LIST.filter((x) => (r.familyLevels[x.family] ?? 1) < 6),
  );
  add('mod', db.V2_TACKLE_MOD_LIST);
  if (!old && r.relics.length < 6 && rng() < 0.35)
    add(
      'relic',
      db.V2_RELIC_LIST.filter((x) => x.source === 'shop' && !r.relics.includes(x.id)),
    );
  const wildcard = r.tide >= 4 && rng() < 0.25;
  const unlocked = (x: { bossRuleId: string }) => wildcard || Object.hasOwn(r.bossDurabilityLostMap, x.bossRuleId);
  add(
    'hat',
    HAT_LIST.filter((x) => x.id !== r.equippedHatId && unlocked(x)),
  );
  add(
    'relic_rod',
    RELIC_ROD_LIST.filter((x) => x.id !== r.activeRelicRodId && unlocked(x)),
  );
  const crewOffers: V2ShopState['crewOffers'] = [];
  for (let i = 0; i < 3; i++) {
    const pool = db.V2_CREW_LIST.filter((x) => !crewOffers.includes(x.id) && !r.crew.some((c) => c.id === x.id));
    if (pool.length) crewOffers.push(pick(pool, rng).id);
  }
  return {
    offers,
    crewOffers,
    rerollsUsed: n,
    rerollCost: rerollPrice(n),
    freeRerolls: old
      ? Math.max(0, old.freeRerolls - 1)
      : passive(r, 'freeRerolls') + r.pendingTags.filter((t) => t === 'free_rerolls').length,
    prepaidDebtThisVisit: old?.prepaidDebtThisVisit ?? false,
  };
}
function spend(r: V2RunState, n: number) {
  requireAction(Number.isSafeInteger(n) && n >= 0 && r.money >= n, 'Insufficient funds');
  r.money -= n;
}
function release(r: V2RunState, rarity: V2ShopOffer['rarity']) {
  dread(r, -5);
  if (rarity === 'mythic') r.pearls++;
}
export function economy(s: V2SessionState, c: V2Command, rng: () => number) {
  const { run: r, phase: p } = s,
    d = r.debt;
  if (p.kind === 'encounter_clear' && 'uid' in c) {
    const f = r.livewell.find((x) => x.uid === c.uid);
    requireAction(f && !p.summary.fieldActionUsed);
    if (c.type === 'clear.pack_fish') {
      requireAction(r.iceHold.length < r.iceHoldSlots);
      const rank = RARITY_ORDER.indexOf(f.rarity);
      r.iceHold.push({
        uid: f.uid,
        speciesId: f.speciesId,
        name: f.name,
        family: f.family,
        rarity: f.rarity,
        edition: f.edition,
        weightKg: f.weightKg,
        baseSellPrice: 3 + rank * 2 + Math.min(12, Math.floor(2 * Math.log2(1 + f.weightKg))),
        pearlValue: rank >= 4 ? 1 : 0,
        aberrant: f.aberrant,
        icePacked: r.activeEffects.some((x) => x.id === 'deck_olga'),
      });
    } else if (c.type === 'clear.gut_fish') {
      r.chumRemaining++;
      r.activeEffects.push({ id: 'field_chum', name: 'Field Chum', expires: 'run', rules: [] });
    } else release(r, f.rarity);
    r.livewell.splice(r.livewell.indexOf(f), 1);
    p.summary.fieldActionUsed = true;
    p.summary.livewellChoicesRemaining = false;
    return;
  }
  if (p.kind === 'drydock') {
    switch (c.type) {
      case 'drydock.respool':
        requireAction(!p.repaired);
        if (c.paidUpgrade) {
          spend(r, 6);
          r.line.hasSpareSpool = true;
          r.line.temperedBuffer = 20;
        }
        repair(r, 100);
        p.repaired = true;
        return;
      case 'drydock.shore_leave':
        requireAction(!p.rested);
        spend(r, 3);
        dread(r, -18);
        p.rested = true;
        return;
      case 'drydock.expand_hold':
        requireAction(!p.expandedHold && r.iceHoldSlots < 6);
        spend(r, 8);
        r.activeEffects.push({
          id: 'hold',
          name: 'Expanded Hold',
          expires: 'run',
          rules: [
            {
              id: 'hold',
              phase: 'run_passive',
              when: { kind: 'always' },
              ops: [{ op: 'passive_mod', key: 'iceHoldSlots', delta: 1 }],
            },
          ],
        });
        syncSlots(r);
        p.expandedHold = true;
        return;
      case 'drydock.cleanse_salt_mark':
        requireAction(r.narrative.saltMarks > 0);
        spend(r, 6);
        r.narrative.saltMarks--;
        return;
    }
  }
  requireAction(p.kind === 'shop');
  const shop = p.shop;
  function owned(id: string) {
    const l = r.lures.slice(0, lureLimit(r)).find((x) => x.instanceId === id);
    requireAction(l);
    return l;
  }
  switch (c.type) {
    case 'shop.buy': {
      const o = shop.offers.find((x) => x.offerId === c.offerId);
      requireAction(o && !o.sold);
      spend(r, o.price);
      switch (o.kind) {
        case 'lure':
          requireAction(r.lures.length < lureLimit(r));
          r.lures.push(lure(entity(s), o.refId as V2LureId, o.edition));
          break;
        case 'bait':
          requireAction(r.baits.length < r.baitSlots);
          r.baits.push(o.refId as V2BaitId);
          break;
        case 'mod':
          r.looseMods.push(o.refId as TackleModId);
          break;
        case 'relic':
          requireAction(r.relics.length < 6 && !r.relics.includes(o.refId as RelicId));
          r.relics.push(o.refId as RelicId);
          break;
        case 'chart': {
          const fam = db.V2_TIDE_CHART_BY_ID[o.refId].family;
          requireAction(r.familyLevels[fam] < 6);
          r.familyLevels[fam] = Math.min(6, r.familyLevels[fam] + 1);
          break;
        }
        case 'hat':
          r.equippedHatId = o.refId as HatId;
          break;
        case 'relic_rod':
          r.activeRelicRodId = o.refId as RelicRodId;
          break;
      }
      o.sold = true;
      break;
    }
    case 'shop.recruit_crew':
      requireAction(shop.crewOffers.includes(c.crewId) && r.crew.length < r.crewSlots);
      spend(r, crewPrice(r, c.crewId));
      r.crew.push({ id: c.crewId, bondLevel: 1, blindsSurvived: 0, activeUsedThisBlind: false });
      shop.crewOffers.splice(shop.crewOffers.indexOf(c.crewId), 1);
      break;
    case 'shop.reroll':
      if (!shop.freeRerolls) spend(r, shop.rerollCost);
      p.shop = rollShop(s, rng, shop);
      break;
    case 'shop.sell_lure': {
      const l = owned(c.instanceId);
      r.money += db.getLure(l.id).sellValue;
      r.looseMods.push(...l.sockets);
      r.lures.splice(r.lures.indexOf(l), 1);
      break;
    }
    case 'shop.reorder_lures':
      requireAction(c.fromIdx < lureLimit(r) && c.toIdx < lureLimit(r) && r.lures[c.fromIdx] && r.lures[c.toIdx]);
      r.lures.splice(c.toIdx, 0, ...r.lures.splice(c.fromIdx, 1));
      break;
    case 'shop.socket_mod': {
      const l = owned(c.lureInstanceId);
      requireAction(canSocket(l, c.modId) && r.looseMods.includes(c.modId));
      l.sockets.push(...r.looseMods.splice(r.looseMods.indexOf(c.modId), 1));
      break;
    }
    case 'shop.unsocket_mod': {
      const l = owned(c.lureInstanceId);
      requireAction(l.sockets[c.modIndex]);
      r.looseMods.push(...l.sockets.splice(c.modIndex, 1));
      break;
    }
    case 'shop.merge_lures': {
      const a = owned(c.leftInstanceId),
        b = owned(c.rightInstanceId),
        recipe = db.findMergeRecipe(a.id, b.id),
        cost = recipe?.mergePearlCost ?? 0;
      requireAction(recipe && a !== b && r.pearls >= cost);
      r.pearls -= cost;
      r.looseMods.push(...a.sockets, ...b.sockets);
      const editions: Edition[] = ['standard', 'foil', 'holo', 'polychrome'];
      const edition = editions[Math.max(editions.indexOf(a.edition), editions.indexOf(b.edition))];
      r.lures[r.lures.indexOf(a)] = {
        ...lure(entity(s), recipe.id, edition),
        scalingValue: Math.max(a.scalingValue, b.scalingValue),
        corrupted: a.corrupted || b.corrupted,
      };
      r.lures.splice(r.lures.indexOf(b), 1);
      break;
    }
    case 'shop.cleanse_curse':
      spend(r, cleanseCursePrice(r));
      cleanse(r, c.curseId);
      break;
    case 'shop.sell_hold_fish':
    case 'shop.sell_all_hold':
    case 'shop.release_hold_fish': {
      const loc = db.getLocation(r.chart.selectedLocationId);
      const batch = r.iceHold.filter((f) => c.type === 'shop.sell_all_hold' || f.uid === c.uid);
      requireAction(batch.length);
      for (const f of batch) {
        if (c.type === 'shop.release_hold_fish') release(r, f.rarity);
        else {
          const gear = evaluateHatAndRodEffects({
            hatId: r.equippedHatId,
            relicRodId: r.activeRelicRodId,
            family: f.family as FishFamily,
            rarity: f.rarity,
            edition: f.edition,
            weightKg: f.weightKg,
            money: r.money,
            sweetStreak: 0,
            castIndexInBlind: 0,
            totalCastsThisBlind: r.maxCasts,
          });
          const gain = Math.round(
            f.baseSellPrice *
              gear.sellValueMult *
              passive(r, 'marketPriceMult', 1) *
              (loc.marketDemandFamily === f.family ? loc.marketPriceMult : 1) *
              (f.icePacked ? 1.25 : 1),
          );
          r.money += gain;
          r.totalMoneyEarned += gain;
          r.pearls += f.pearlValue;
        }
        r.iceHold.splice(r.iceHold.indexOf(f), 1);
      }
      break;
    }
    case 'shop.repair_line': {
      requireAction(
        Number.isInteger(c.amountPct) &&
          c.amountPct > 0 &&
          c.amountPct <= 100 &&
          r.line.durability < r.line.maxDurability,
      );
      const effective = Math.min(c.amountPct, r.line.maxDurability - r.line.durability);
      spend(r, repairLinePrice(r, effective));
      repair(r, effective);
      break;
    }
    case 'shop.prepay_debt':
      requireAction(!shop.prepaidDebtThisVisit && c.amount > 0 && c.amount <= d.principal);
      spend(r, c.amount);
      d.paidThisTide += c.amount;
      d.principal -= c.amount;
      shop.prepaidDebtThisVisit = true;
      break;
    case 'shop.take_loan':
      requireAction(!d.loanTakenThisTide);
      d.loanTakenThisTide = true;
      d.principal += 25;
      r.money += 15;
      dread(r, 8);
      break;
    default:
      throw new IllegalCommand();
  }
  syncSlots(r);
}
