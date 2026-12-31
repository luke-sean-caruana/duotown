import type {
  BaitDef,
  BaitId,
  BossRuleDef,
  BossRuleId,
  RodDef,
  RodId,
  TideChartDef,
  TideTagDef,
  TideTagId,
} from '../types/game';

export const BAIT_LIST: BaitDef[] = [
  { id: 'bloodworm', name: 'Bloodworm', rarity: 'common', price: 3, targetable: 'cast', shortDesc: 'Next cast hooks a Rare or better fish' },
  { id: 'lead_sinker', name: 'Lead Sinker', rarity: 'common', price: 2, targetable: 'cast', shortDesc: 'Next fish weighs 60% more' },
  { id: 'turbo_reel', name: 'Turbo Reel', rarity: 'common', price: 2, targetable: 'cast', shortDesc: 'Next reel is faster with a wider sweet zone' },
  { id: 'lucky_chum', name: 'Lucky Chum', rarity: 'common', price: 2, targetable: 'instant', shortDesc: '+2 Chum in these waters' },
  { id: 'echo_sonar', name: 'Echo Sonar', rarity: 'uncommon', price: 3, targetable: 'cast', shortDesc: 'Next fish has double base Score' },
  { id: 'midas_hook', name: 'Midas Hook', rarity: 'uncommon', price: 4, targetable: 'instant', shortDesc: 'Doubles your money (max +$15)' },
  { id: 'tide_pearl', name: 'Tide Pearl', rarity: 'uncommon', price: 4, targetable: 'instant', shortDesc: '+3 Pearls banked for Gacha' },
  { id: 'prism_scale', name: 'Prism Scale', rarity: 'rare', price: 4, targetable: 'cast', shortDesc: 'Next fish is Polychrome' },
  { id: 'clone_jar', name: 'Clone Jar', rarity: 'epic', price: 6, targetable: 'lure', shortDesc: 'Copies a random Lure, or pays $8 if slots are full' },
  { id: 'leviathan_scent', name: 'Leviathan Scent', rarity: 'epic', price: 6, targetable: 'instant', shortDesc: 'Big fish swarm throughout these waters' },
];

export const BAIT_BY_ID = Object.fromEntries(BAIT_LIST.map((b) => [b.id, b])) as Record<BaitId, BaitDef>;

export const TIDE_CHART_LIST: TideChartDef[] = [
  { id: 'ui_chart_shoreline', spriteId: 'ui_chart_shoreline', family: 'shoreline', name: 'Shoreline Chart', price: 3, scoreBonus: 12, multBonus: 1, shortDesc: 'Shoreline fish: +12 Score, +1 Surge' },
  { id: 'ui_chart_reef', spriteId: 'ui_chart_reef', family: 'reef', name: 'Reef Chart', price: 3, scoreBonus: 15, multBonus: 1, shortDesc: 'Reef fish: +15 Score, +1 Surge' },
  { id: 'ui_chart_crustacean', spriteId: 'ui_chart_crustacean', family: 'crustacean', name: 'Crustacean Chart', price: 3, scoreBonus: 15, multBonus: 1, shortDesc: 'Crustaceans: +15 Score, +1 Surge' },
  { id: 'ui_chart_deepwater', spriteId: 'ui_chart_deepwater', family: 'deepwater', name: 'Deepwater Chart', price: 4, scoreBonus: 20, multBonus: 2, shortDesc: 'Deepwater fish: +20 Score, +2 Surge' },
  { id: 'ui_chart_bog', spriteId: 'ui_chart_bog', family: 'bog', name: 'Bog Chart', price: 3, scoreBonus: 8, multBonus: 2, shortDesc: 'Bog fish: +8 Score, +2 Surge' },
  { id: 'ui_chart_leviathan', spriteId: 'ui_chart_leviathan', family: 'leviathan', name: 'Leviathan Chart', price: 5, scoreBonus: 60, multBonus: 4, shortDesc: 'Leviathans: +60 Score, +4 Surge' },
];

export const TIDE_CHART_BY_ID: Record<string, TideChartDef> = Object.fromEntries(
  TIDE_CHART_LIST.map((c) => [c.id, c]),
);

export const ROD_LIST: RodDef[] = [
  {
    id: 'bamboo', name: 'Bamboo Classic', spriteId: 'ui_rod_bamboo',
    shortDesc: 'Reliable all-rounder with a Rusty Spoon.',
    startingMoney: 6, startingPearls: 0, startingCasts: 5, startingChum: 2,
    lureSlots: 5, baitSlots: 2, rarityLuckBonus: 0, sweetZoneBonus: 0.02,
    startingLureIds: ['rusty_spoon'],
  },
  {
    id: 'gacha_angler', name: 'Gacha Angler', spriteId: 'ui_rod_gacha',
    shortDesc: 'Starts with Pearl Diver and +20% Rare+ luck to farm Pearls for Gacha.',
    startingMoney: 4, startingPearls: 0, startingCasts: 5, startingChum: 2,
    lureSlots: 5, baitSlots: 2, rarityLuckBonus: 0.2, sweetZoneBonus: 0,
    startingLureIds: ['pearl_diver'],
  },
  {
    id: 'deep_carbon', name: 'Deep Carbon', spriteId: 'ui_rod_carbon',
    shortDesc: 'A much wider sweet zone and Heavy Lead.',
    startingMoney: 4, startingPearls: 0, startingCasts: 5, startingChum: 2,
    lureSlots: 5, baitSlots: 2, rarityLuckBonus: 0.05, sweetZoneBonus: 0.07,
    startingLureIds: ['heavy_lead'],
  },
  {
    id: 'high_roller', name: 'Syndicate Broker', spriteId: 'ui_rod_gold',
    shortDesc: "$12, a sixth Lure slot and Loaded Bone Dice, but only 4 casts.",
    startingMoney: 12, startingPearls: 0, startingCasts: 4, startingChum: 3,
    lureSlots: 6, baitSlots: 2, rarityLuckBonus: 0.25, sweetZoneBonus: 0,
    startingLureIds: ['gamblers_dice'],
  },
];

export const ROD_BY_ID = Object.fromEntries(ROD_LIST.map((r) => [r.id, r])) as Record<RodId, RodDef>;

export const BOSS_RULE_BY_ID: Record<BossRuleId, BossRuleDef> = {
  snag: { id: 'snag', name: 'The Snag', shortDesc: 'Your line locks up now and then while reeling', badgeColor: '#a7793f' },
  murk: { id: 'murk', name: 'The Murk', shortDesc: 'Fish shadows are hard to see', badgeColor: '#5c7a4a' },
  undertow: { id: 'undertow', name: 'The Undertow', shortDesc: 'A current drags your bobber down', badgeColor: '#2f7fb8' },
  famine: { id: 'famine', name: 'The Famine', shortDesc: '1 fewer cast and half as many fish', badgeColor: '#c9a24b' },
  kraken_tax: { id: 'kraken_tax', name: 'Kraken Tax', shortDesc: 'Catches cost $1 while you hold $5 or more', badgeColor: '#b04ac2' },
  heavy_swell: { id: 'heavy_swell', name: 'Heavy Swell', shortDesc: 'The sweet zone is much narrower', badgeColor: '#4a64d8' },
  rust_hook: { id: 'rust_hook', name: 'The Rust Hook', shortDesc: 'Every catch loses 25% of its Surge', badgeColor: '#c85a32' },
  leviathan: { id: 'leviathan', name: 'The Leviathan', shortDesc: 'Common and Uncommon fish score half Surge', badgeColor: '#e23b5a' },
};

export const TIDE_TAG_BY_ID: Record<TideTagId, TideTagDef> = {
  mythic_capsule: { id: 'mythic_capsule', name: 'Golden Ticket', shortDesc: '+3 Pearls. Next Gacha pull is Legendary or better', spriteId: 'ui_trophy' },
  free_rerolls: { id: 'free_rerolls', name: 'Free Rerolls', shortDesc: '3 free rerolls in the next shop', spriteId: 'ui_bobber' },
  poly_next: { id: 'poly_next', name: 'Prism Tag', shortDesc: 'First Lure in the next shop is Polychrome', spriteId: 'ui_star' },
  cash_stash: { id: 'cash_stash', name: 'Cash Stash', shortDesc: '+$6 now', spriteId: 'ui_coin' },
  chart_surge: { id: 'chart_surge', name: 'Chart Surge', shortDesc: 'Levels up 2 random fish families', spriteId: 'ui_chart_reef' },
  pearl_rain: { id: 'pearl_rain', name: 'Pearl Rain', shortDesc: '+4 Pearls banked for Gacha', spriteId: 'ui_pearl' },
};

const TIDE_TARGETS: readonly (readonly [number, number, number])[] = [
  [420, 680, 1_050],
  [900, 1_400, 2_150],
  [1_800, 2_700, 4_500],
  [3_400, 5_400, 8_400],
  [6_300, 10_000, 14_000],
  [11_000, 17_500, 24_500],
  [18_000, 28_500, 44_000],
  [27_500, 43_500, 68_000],
];

const ENDLESS_GROWTH = 2.2;

/** Rounds to 2 significant figures so targets stay readable. */
function roundTarget(n: number): number {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / step) * step;
}

export function getTideTargetScores(tide: number): { calm: number; choppy: number; boss: number } {
  const t = Math.max(1, Math.floor(tide));
  const [calm, choppy, boss] = TIDE_TARGETS[Math.min(t, 8) - 1];
  if (t <= 8) return { calm, choppy, boss };
  const growth = ENDLESS_GROWTH ** (t - 8);
  return {
    calm: roundTarget(calm * growth),
    choppy: roundTarget(choppy * growth),
    boss: roundTarget(boss * growth),
  };
}
