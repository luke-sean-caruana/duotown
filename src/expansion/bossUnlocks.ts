// Rival Bosses and the trade-off gear they drop: Hats and Relic Rods.

import type { BossRuleId, Edition, FishFamily, Rarity } from '../types/game';
import type {
  ExpansionMetaState,
  GearEffectResult,
  HatDef,
  HatId,
  PendingBossReward,
  RelicRodDef,
  RelicRodId,
  RivalBossDef,
} from './types';

export const HAT_LIST: HatDef[] = [
  {
    id: 'rusty_cap',
    name: 'Rusty Cap',
    bossRuleId: 'snag',
    rarity: 'uncommon',
    price: 5,
    upside: '+25 Score on first 2 casts',
    tradeoff: '-15% sell price on Common fish',
    shortDesc: 'Open strong, sell cheap.',
  },
  {
    id: 'lantern_beanie',
    name: 'Lantern Beanie',
    bossRuleId: 'murk',
    rarity: 'uncommon',
    price: 6,
    upside: '+1 Pearl on Deepwater & Bog catches',
    tradeoff: '-15 Base Score on Shoreline fish',
    shortDesc: 'Lights the deep, spooks the shallows.',
  },
  {
    id: 'storm_souwester',
    name: "Storm Sou'wester",
    bossRuleId: 'undertow',
    rarity: 'rare',
    price: 8,
    upside: '×1.35 Mult on Reef & Leviathan fish',
    tradeoff: '-1 Max Cast',
    shortDesc: 'Fewer casts, bigger waves.',
  },
  {
    id: 'straw_sunhat',
    name: 'Straw Sunhat',
    bossRuleId: 'famine',
    rarity: 'uncommon',
    price: 6,
    upside: 'Common fish sell 2× & gain +4 Mult',
    tradeoff: 'Rare+ fish sell 25% less',
    shortDesc: 'Small fry pay double, trophies pay less.',
  },
  {
    id: 'gilded_tricorne',
    name: 'Gilded Tricorne',
    bossRuleId: 'kraken_tax',
    rarity: 'epic',
    price: 10,
    upside: 'Interest cap $10 & +1 Mult per $5 held',
    tradeoff: 'Pay $1 tax on every catch',
    shortDesc: 'Hoard gold, pay the Baron.',
  },
  {
    id: 'diving_helm',
    name: 'Diving Helm',
    bossRuleId: 'heavy_swell',
    rarity: 'rare',
    price: 8,
    upside: '×2 Mult on fish ≥20 kg',
    tradeoff: 'Fish <5 kg give ×0.6 Mult',
    shortDesc: 'Go big or go home.',
  },
  {
    id: 'tinfoil_bucket',
    name: 'Tinfoil Bucket',
    bossRuleId: 'rust_hook',
    rarity: 'rare',
    price: 8,
    upside: 'Non-standard editions gain +10 Mult & +$2',
    tradeoff: 'Standard fish lose -2 Mult',
    shortDesc: 'Shiny fish only, please.',
  },
  {
    id: 'choog_crown',
    name: 'Choog Crown',
    bossRuleId: 'leviathan',
    rarity: 'legendary',
    price: 14,
    upside: '×1.6 Mult on Bog/Legendary/Mythic & +$3',
    tradeoff: 'Non-Bog Commons give 0 Mult bonus',
    shortDesc: 'Royalty ignores the riffraff.',
  },
];

export const HAT_BY_ID = Object.fromEntries(HAT_LIST.map((h) => [h.id, h])) as Record<
  HatId,
  HatDef
>;

export const RELIC_ROD_LIST: RelicRodDef[] = [
  {
    id: 'captains_harpoon',
    name: "Captain's Harpoon",
    bossRuleId: 'heavy_swell',
    rarity: 'epic',
    price: 12,
    upside: '×1.75 Mult on Deepwater & ≥15 kg fish',
    tradeoff: 'Fish <5 kg score ×0.5',
    shortDesc: 'Built for monsters, wasted on minnows.',
    startingMoney: 4,
    startingPearls: 3,
    startingCasts: 5,
    startingChum: 2,
    lureSlots: 5,
    baitSlots: 2,
    rarityLuckBonus: 0.05,
    sweetZoneBonus: 0,
  },
  {
    id: 'bog_witch_reed',
    name: 'Bog Witch Reed',
    bossRuleId: 'murk',
    rarity: 'epic',
    price: 12,
    upside: '+2 Chum & +12 Mult on Bog/Crustacean',
    tradeoff: 'Start with 1 fewer Lure slot (4)',
    shortDesc: 'The swamp provides, for a price.',
    startingMoney: 4,
    startingPearls: 3,
    startingCasts: 5,
    startingChum: 4, // standard rods start with 2
    lureSlots: 4, // standard rods have 5
    baitSlots: 2,
    rarityLuckBonus: 0.05,
    sweetZoneBonus: 0,
  },
  {
    id: 'clockwork_winch',
    name: 'Clockwork Winch',
    bossRuleId: 'undertow',
    rarity: 'epic',
    price: 12,
    upside: '+2 Score per Sweet Streak (max +12) & up to +$2',
    tradeoff: 'Snapping the line ends the round',
    shortDesc: 'Steady pay for perfect rhythm, ruin if you snap.',
    startingMoney: 4,
    startingPearls: 3,
    startingCasts: 5,
    startingChum: 2,
    lureSlots: 5,
    baitSlots: 2,
    rarityLuckBonus: 0,
    sweetZoneBonus: 0.02,
  },
  {
    id: 'prismglass_rod',
    name: 'Prismglass Rod',
    bossRuleId: 'leviathan',
    rarity: 'legendary',
    price: 16,
    upside: 'Every 3rd catch forces Foil/Holo/Polychrome',
    tradeoff: 'Standard fish gain -3 Mult',
    shortDesc: 'Two dull catches, then a rainbow.',
    startingMoney: 4,
    startingPearls: 4,
    startingCasts: 5,
    startingChum: 2,
    lureSlots: 5,
    baitSlots: 2,
    rarityLuckBonus: 0.1,
    sweetZoneBonus: 0,
  },
];

export const RELIC_ROD_BY_ID = Object.fromEntries(
  RELIC_ROD_LIST.map((r) => [r.id, r]),
) as Record<RelicRodId, RelicRodDef>;

export const RIVAL_BOSS_BY_RULE: Record<BossRuleId, RivalBossDef> = {
  snag: {
    bossRuleId: 'snag',
    portraitId: 'boss_barnacle_pete',
    name: 'Barnacle Pete',
    title: 'Snagger of the Shallows',
    taunt: "Yer line's already tangled, tadpole!",
    dropHatId: 'rusty_cap',
  },
  murk: {
    bossRuleId: 'murk',
    portraitId: 'boss_old_foggy',
    name: 'Old Foggy',
    title: 'Warden of the Murk',
    taunt: "Can't hook what you can't see, heh heh.",
    dropHatId: 'lantern_beanie',
    dropRelicRodId: 'bog_witch_reed',
  },
  undertow: {
    bossRuleId: 'undertow',
    portraitId: 'boss_riptide_rita',
    name: 'Riptide Rita',
    title: 'Queen of the Undertow',
    taunt: 'Blink and the tide takes your rod, darling.',
    dropHatId: 'storm_souwester',
    dropRelicRodId: 'clockwork_winch',
  },
  famine: {
    bossRuleId: 'famine',
    portraitId: 'boss_famine_jack',
    name: 'Famine Jack',
    title: 'The Empty Net',
    taunt: 'I ate the bait. And the bucket.',
    dropHatId: 'straw_sunhat',
  },
  kraken_tax: {
    bossRuleId: 'kraken_tax',
    portraitId: 'boss_baron_tentacle',
    name: 'Baron Tentacle',
    title: 'Collector of the Deep',
    taunt: 'Eight arms, and every one is in your wallet.',
    dropHatId: 'gilded_tricorne',
  },
  heavy_swell: {
    bossRuleId: 'heavy_swell',
    portraitId: 'boss_swellbeard',
    name: 'Captain Swellbeard',
    title: 'Terror of the Heavy Swell',
    taunt: "Call that a fish? I've got bigger in me beard!",
    dropHatId: 'diving_helm',
    dropRelicRodId: 'captains_harpoon',
  },
  rust_hook: {
    bossRuleId: 'rust_hook',
    portraitId: 'boss_tetanus_ned',
    name: 'Tetanus Ned',
    title: 'The Rusted Hook',
    taunt: 'Go on, touch the hook. Best day of my life!',
    dropHatId: 'tinfoil_bucket',
  },
  leviathan: {
    bossRuleId: 'leviathan',
    portraitId: 'boss_choog_sovereign',
    name: 'Choog Sovereign',
    title: 'Crowned Horror of the Abyss',
    taunt: 'CHOOG. (Kneel.)',
    dropHatId: 'choog_crown',
    dropRelicRodId: 'prismglass_rod',
  },
};

// --- Permanent unlocks -------------------------------------------------------

const STORAGE_KEY = 'baitro_expansion_meta_v1';

export function createDefaultExpansionMeta(): ExpansionMetaState {
  return { unlockedHats: [], unlockedRelicRods: [], defeatedBosses: [], equippedStartHat: null };
}

/** Keeps known ids only, without duplicates, so a corrupt save cannot crash lookups. */
function cleanIds<T extends string>(value: unknown, known: Record<T, unknown>): T[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((v): v is T => typeof v === 'string' && Object.hasOwn(known, v))),
  ];
}

export function loadExpansionMeta(): ExpansionMetaState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultExpansionMeta();
    const saved = JSON.parse(raw) as Partial<Record<keyof ExpansionMetaState, unknown>>;
    const unlockedHats = cleanIds<HatId>(saved.unlockedHats, HAT_BY_ID);
    return {
      unlockedHats,
      unlockedRelicRods: cleanIds<RelicRodId>(saved.unlockedRelicRods, RELIC_ROD_BY_ID),
      defeatedBosses: cleanIds<BossRuleId>(saved.defeatedBosses, RIVAL_BOSS_BY_RULE),
      equippedStartHat: unlockedHats.find((id) => id === saved.equippedStartHat) ?? null,
    };
  } catch {
    // No storage (Node, private browsing) or a corrupt save: start fresh.
    return createDefaultExpansionMeta();
  }
}

export function saveExpansionMeta(meta: ExpansionMetaState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Storage missing or full: unlocks still last for this session.
  }
}

const withId = <T>(list: T[], id: T): T[] => (list.includes(id) ? list : [...list, id]);

export function unlockBossReward(
  expMeta: ExpansionMetaState,
  bossRuleId: BossRuleId,
): { nextMeta: ExpansionMetaState; reward: PendingBossReward } {
  const { dropHatId, dropRelicRodId } = RIVAL_BOSS_BY_RULE[bossRuleId];
  const reward: PendingBossReward = {
    bossRuleId,
    hatId: dropHatId,
    isNewHatUnlock: !expMeta.unlockedHats.includes(dropHatId),
    isNewRodUnlock:
      dropRelicRodId !== undefined && !expMeta.unlockedRelicRods.includes(dropRelicRodId),
  };
  if (dropRelicRodId) reward.relicRodId = dropRelicRodId;

  return {
    nextMeta: {
      ...expMeta,
      unlockedHats: withId(expMeta.unlockedHats, dropHatId),
      unlockedRelicRods: dropRelicRodId
        ? withId(expMeta.unlockedRelicRods, dropRelicRodId)
        : expMeta.unlockedRelicRods,
      defeatedBosses: withId(expMeta.defeatedBosses, bossRuleId),
    },
    reward,
  };
}

/** Uniform roll across every permanently unlocked Hat and Relic Rod. */
export function rollUnlockedDrop(
  expMeta: ExpansionMetaState,
  rng: () => number = Math.random,
): { kind: 'hat'; id: HatId } | { kind: 'relic_rod'; id: RelicRodId } | null {
  const pool = [
    ...expMeta.unlockedHats.map((id) => ({ kind: 'hat' as const, id })),
    ...expMeta.unlockedRelicRods.map((id) => ({ kind: 'relic_rod' as const, id })),
  ];
  if (pool.length === 0) return null;
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

// --- Gear effects ------------------------------------------------------------

/** The Tricorne lifts the interest cap from this to $10. */
const BASE_INTEREST_CAP = 5;
const TRICORNE_INTEREST_CAP = 10;

const FORCED_EDITIONS: Edition[] = ['foil', 'holo', 'polychrome'];

/** Most Sweet Streak the Clockwork Winch scores, and the most cash it pays, on one catch. */
const WINCH_STREAK_CAP = 6;
const WINCH_CASH_CAP = 2;

/**
 * The edition Prismglass Rod forces on this catch (every 3rd one, cycling Foil, Holo,
 * Polychrome), or undefined when it does nothing. It never downgrades a natural special
 * edition. `catchCount` is the fish already landed this run, because a blind is too short
 * to ever cycle past Foil.
 */
export function getForcedEdition(
  relicRodId: RelicRodId | null | undefined,
  catchCount: number,
  edition: Edition,
): Edition | undefined {
  if (relicRodId !== 'prismglass_rod' || catchCount % 3 !== 2) return undefined;
  if (edition !== 'standard') return edition;
  return FORCED_EDITIONS[Math.floor(catchCount / 3) % FORCED_EDITIONS.length];
}

const isRarePlus = (r: Rarity) => r === 'rare' || r === 'epic' || r === 'legendary' || r === 'mythic';

/**
 * Choog Crown trade-off: non-Bog Commons get no Mult bonuses. `evaluateHatAndRodEffects`
 * already drops Mult bonuses from gear; the scoring engine must also check this to skip
 * Mult bonuses from its own sources (Lures, combos, aquarium).
 */
export function isMultBonusSuppressed(
  hatId: HatId | null,
  family: FishFamily,
  rarity: Rarity,
): boolean {
  return hatId === 'choog_crown' && family !== 'bog' && rarity === 'common';
}

/**
 * Both the upsides and trade-offs of the equipped Hat and Relic Rod for one catch.
 *
 * `castIndexInBlind` is 0-based (0 = first cast). `maxCastDelta`, `interestCapBonus` and
 * `snapEndsBlind` are passive, so they are returned whatever fish is passed in.
 * When `forceEdition` is set, the result is already scored as if the fish has that edition.
 */
export function evaluateHatAndRodEffects(params: {
  hatId: HatId | null;
  relicRodId: RelicRodId | null;
  family: FishFamily;
  rarity: Rarity;
  weightKg: number;
  edition: Edition;
  castIndexInBlind: number;
  totalCastsThisBlind: number;
  money: number;
  sweetStreak: number;
  /** Fish landed this run before this one. Falls back to `castIndexInBlind`. */
  totalFishCaught?: number;
}): GearEffectResult {
  const { hatId, relicRodId, family, rarity, weightKg, castIndexInBlind, money } = params;
  const result: GearEffectResult = {
    scoreDelta: 0,
    multDelta: 0,
    multFactor: 1,
    moneyDelta: 0,
    pearlDelta: 0,
    interestCapBonus: 0,
    sellValueMult: 1,
    maxCastDelta: 0,
    snapEndsBlind: false,
    notes: [],
  };
  const noMultBonus = isMultBonusSuppressed(hatId, family, rarity);

  /** Applies an effect to the totals and records the same numbers as a cascade note. */
  const apply = (
    sourceId: HatId | RelicRodId,
    label: string,
    effect: Omit<GearEffectResult['notes'][number], 'sourceId' | 'label'>,
  ) => {
    const e = { ...effect };
    if (noMultBonus) {
      // Penalties still apply; only bonuses are lost.
      if (e.multDelta !== undefined && e.multDelta > 0) delete e.multDelta;
      if (e.multFactor !== undefined && e.multFactor > 1) delete e.multFactor;
      if (Object.keys(e).length === 0) return;
    }
    result.scoreDelta += e.scoreDelta ?? 0;
    result.multDelta += e.multDelta ?? 0;
    result.multFactor *= e.multFactor ?? 1;
    result.moneyDelta += e.moneyDelta ?? 0;
    result.pearlDelta += e.pearlDelta ?? 0;
    result.notes.push({ sourceId, label, ...e });
  };

  // Resolve the forced edition first, because the Tinfoil Bucket reads it too.
  const forced = getForcedEdition(relicRodId, params.totalFishCaught ?? castIndexInBlind, params.edition);
  if (forced) result.forceEdition = forced;
  const edition = forced ?? params.edition;

  switch (hatId) {
    case 'rusty_cap':
      if (castIndexInBlind < 2) apply(hatId, 'Rusty Cap +25 Score', { scoreDelta: 25 });
      if (rarity === 'common') result.sellValueMult *= 0.85;
      break;
    case 'lantern_beanie':
      if (family === 'deepwater' || family === 'bog') {
        apply(hatId, 'Lantern Beanie +1 Pearl', { pearlDelta: 1 });
      }
      if (family === 'shoreline') apply(hatId, 'Lantern Beanie -15 Score', { scoreDelta: -15 });
      break;
    case 'storm_souwester':
      result.maxCastDelta -= 1;
      if (family === 'reef' || family === 'leviathan') {
        apply(hatId, "Storm Sou'wester ×1.35 Mult", { multFactor: 1.35 });
      }
      break;
    case 'straw_sunhat':
      if (rarity === 'common') {
        result.sellValueMult *= 2;
        apply(hatId, 'Straw Sunhat +4 Mult', { multDelta: 4 });
      } else if (isRarePlus(rarity)) {
        result.sellValueMult *= 0.75;
      }
      break;
    case 'gilded_tricorne': {
      result.interestCapBonus += TRICORNE_INTEREST_CAP - BASE_INTEREST_CAP;
      const multDelta = Math.max(0, Math.floor(money / 5));
      if (multDelta > 0) apply(hatId, `Gilded Tricorne +${multDelta} Mult`, { multDelta });
      apply(hatId, 'Gilded Tricorne -$1 tax', { moneyDelta: -1 });
      break;
    }
    case 'diving_helm':
      if (weightKg >= 20) apply(hatId, 'Diving Helm ×2 Mult', { multFactor: 2 });
      else if (weightKg < 5) apply(hatId, 'Diving Helm ×0.6 Mult', { multFactor: 0.6 });
      break;
    case 'tinfoil_bucket':
      if (edition === 'standard') apply(hatId, 'Tinfoil Bucket -2 Mult', { multDelta: -2 });
      else apply(hatId, 'Tinfoil Bucket +10 Mult & +$2', { multDelta: 10, moneyDelta: 2 });
      break;
    case 'choog_crown':
      if (family === 'bog' || rarity === 'legendary' || rarity === 'mythic') {
        apply(hatId, 'Choog Crown ×1.6 Mult & +$3', { multFactor: 1.6, moneyDelta: 3 });
      } else if (noMultBonus) {
        result.notes.push({ sourceId: hatId, label: 'Choog Crown: no Mult bonus', multDelta: 0 });
      }
      break;
    case null:
      break;
  }

  switch (relicRodId) {
    case 'captains_harpoon':
      if (family === 'deepwater' || weightKg >= 15) {
        apply(relicRodId, "Captain's Harpoon ×1.75 Mult", { multFactor: 1.75 });
      }
      // Points are Score × Mult, so halving Mult halves the catch's score.
      if (weightKg < 5) apply(relicRodId, "Captain's Harpoon ×0.5", { multFactor: 0.5 });
      break;
    case 'bog_witch_reed':
      // The +2 Chum and the lost Lure slot live in the rod's starting stats.
      if (family === 'bog' || family === 'crustacean') {
        apply(relicRodId, 'Bog Witch Reed +12 Mult', { multDelta: 12 });
      }
      break;
    case 'clockwork_winch': {
      result.snapEndsBlind = true;
      const ticks = Math.max(0, Math.min(WINCH_STREAK_CAP, Math.floor(params.sweetStreak)));
      const cash = Math.min(WINCH_CASH_CAP, ticks);
      if (ticks > 0) {
        apply(relicRodId, `Clockwork Winch +${ticks * 2} Score & +$${cash}`, {
          scoreDelta: ticks * 2,
          moneyDelta: cash,
        });
      }
      break;
    }
    case 'prismglass_rod':
      if (edition === 'standard') apply(relicRodId, 'Prismglass Rod -3 Mult', { multDelta: -3 });
      break;
    case null:
      break;
  }

  return result;
}

/** Gear effects that apply whatever is on the line, for use outside of scoring. */
export function getPassiveGearEffects(
  hatId: HatId | null,
  relicRodId: RelicRodId | null,
): Pick<GearEffectResult, 'maxCastDelta' | 'interestCapBonus' | 'snapEndsBlind'> {
  return evaluateHatAndRodEffects({
    hatId,
    relicRodId,
    family: 'shoreline',
    rarity: 'common',
    weightKg: 1,
    edition: 'standard',
    castIndexInBlind: 0,
    totalCastsThisBlind: 1,
    money: 0,
    sweetStreak: 0,
  });
}
