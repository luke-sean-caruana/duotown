// Single source of truth for all BAITROO domain types and IDs.

export type Rarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

export type FishFamily =
  | 'shoreline'
  | 'reef'
  | 'crustacean'
  | 'deepwater'
  | 'bog'
  | 'leviathan';

export type Edition = 'standard' | 'foil' | 'holo' | 'polychrome';

export type ReelBehavior = 'calm' | 'darting' | 'thrashing' | 'heavy' | 'erratic';

export type FishSpeciesId =
  // Shoreline (6)
  | 'bass'
  | 'emerald_perch'
  | 'crimson_koi'
  | 'sunfish'
  | 'harbor_carp'
  | 'silver_trout'
  // Reef (5)
  | 'striped_reef_bass'
  | 'clown_tang'
  | 'lionfish'
  | 'parrotfish'
  | 'volt_eel'
  // Crustacean (5)
  | 'tiger_shrimp'
  | 'king_crab'
  | 'opal_lobster'
  | 'mantis_prawn'
  | 'abyssal_nautilus'
  // Deepwater (5)
  | 'lantern_angler'
  | 'swordfish'
  | 'coelacanth'
  | 'oarfish'
  | 'ghost_shark'
  // Bog & Oddity (5)
  | 'choogfish'
  | 'mudskipper'
  | 'frogfish'
  | 'glass_catfish'
  | 'barreleye'
  // Leviathan (4)
  | 'sun_koi'
  | 'void_whale'
  | 'prismatic_kraken'
  | 'astral_sturgeon';

export type LureId =
  | 'rusty_spoon'
  | 'ruby_bobber'
  | 'heavy_lead'
  | 'combo_spinner'
  | 'greedy_crab_pot'
  | 'golden_hook'
  | 'prism_feather'
  | 'chum_bucket'
  | 'last_cast_hero'
  | 'choog_idol'
  | 'gamblers_dice'
  | 'lucky_clover'
  | 'trophy_scale'
  | 'snap_insurance'
  | 'aquarium_whisperer'
  | 'blueprint_jig'
  | 'abyssal_bell'
  | 'schooling_net'
  | 'power_reel'
  | 'pearl_diver'
  | 'coral_crown'
  | 'depth_charge'
  | 'bait_hoarder'
  | 'tax_collector'
  | 'mythic_magnet'
  | 'gilded_scale'
  | 'oddity_lens'
  | 'echo_lure';

export type BaitId =
  | 'bloodworm'
  | 'prism_scale'
  | 'lead_sinker'
  | 'echo_sonar'
  | 'midas_hook'
  | 'clone_jar'
  | 'lucky_chum'
  | 'tide_pearl'
  | 'turbo_reel'
  | 'leviathan_scent';

export type RodId = 'bamboo' | 'gacha_angler' | 'deep_carbon' | 'high_roller';

export type BossRuleId =
  | 'snag'
  | 'murk'
  | 'undertow'
  | 'famine'
  | 'kraken_tax'
  | 'heavy_swell'
  | 'rust_hook'
  | 'leviathan';

export type TideTagId =
  | 'mythic_capsule'
  | 'free_rerolls'
  | 'poly_next'
  | 'cash_stash'
  | 'chart_surge'
  | 'pearl_rain';

export type UiSpriteId =
  | 'ui_hook'
  | 'ui_bobber'
  | 'ui_coin'
  | 'ui_pearl'
  | 'ui_star'
  | 'ui_trophy'
  | 'ui_chum'
  | 'ui_capsule_std'
  | 'ui_capsule_epic'
  | 'ui_capsule_gold'
  | 'ui_capsule_mythic'
  | 'ui_rod_bamboo'
  | 'ui_rod_gacha'
  | 'ui_rod_carbon'
  | 'ui_rod_gold'
  | 'ui_chart_shoreline'
  | 'ui_chart_reef'
  | 'ui_chart_crustacean'
  | 'ui_chart_deepwater'
  | 'ui_chart_bog'
  | 'ui_chart_leviathan';

export type ArtSpriteId = FishSpeciesId | LureId | BaitId | UiSpriteId;

export type AquariumBuffKind =
  | 'score_flat'
  | 'mult_flat'
  | 'mult_x'
  | 'family_score'
  | 'family_mult'
  | 'rarity_luck'
  | 'sweet_zone'
  | 'cash_per_catch'
  | 'pearl_bonus'
  | 'weight_bonus';

export interface AquariumBuff {
  kind: AquariumBuffKind;
  value: number;
  family?: FishFamily;
  label: string;
}

export interface FishSpecies {
  id: FishSpeciesId;
  name: string;
  family: FishFamily;
  rarity: Rarity;
  baseScore: number;
  baseMult: number;
  baseWeightMinKg: number;
  baseWeightMaxKg: number;
  reelDifficulty: number; // 1 (easy) to 10 (boss-grade fight)
  reelBehavior: ReelBehavior;
  minTide: number; // earliest tide it naturally spawns
  dropWeight: number; // relative spawn weight within its rarity pool
  aquariumBuff: AquariumBuff;
  flavor: string;
}

export interface CaughtFish {
  uid: string;
  speciesId: FishSpeciesId;
  name: string;
  family: FishFamily;
  rarity: Rarity;
  edition: Edition;
  weightKg: number;
  percentile: number; // 0..100 ("Beat X% of anglers")
  starRank: number; // 1..5
  isNewSpecies: boolean;
  isNewWeightRecord: boolean;
  isNewScoreRecord: boolean;
  scoreValue: number;
  moneyEarned: number;
  pearlsEarned: number;
  caughtAtTide: number;
}

export interface PondFishEntity {
  id: string;
  speciesId: FishSpeciesId;
  rarity: Rarity;
  family: FishFamily;
  x: number; // normalized 0.1..0.9
  y: number; // normalized 0.25..0.85
  vx: number;
  vy: number;
  size: number; // visual scale multiplier
  dir: 1 | -1;
  glint: boolean; // true for rare+ glint shimmer
  phase: number;
}

export interface LureDef {
  id: LureId;
  name: string;
  rarity: Rarity;
  price: number;
  sellValue: number;
  shortDesc: string;
  category: 'score' | 'mult' | 'xmult' | 'economy' | 'scaling' | 'utility';
  maxScalable?: boolean;
}

export interface OwnedLure {
  instanceId: string;
  id: LureId;
  edition: Edition;
  scalingValue: number; // used by trophy_scale, prism_feather, bait_hoarder, etc.
}

export interface BaitDef {
  id: BaitId;
  name: string;
  rarity: Rarity;
  price: number;
  shortDesc: string;
  targetable: 'cast' | 'lure' | 'instant';
}

export interface TideChartDef {
  id: string;
  family: FishFamily;
  spriteId: UiSpriteId;
  name: string;
  price: number;
  scoreBonus: number;
  multBonus: number;
  shortDesc: string;
}

export interface RodDef {
  id: RodId;
  name: string;
  spriteId: UiSpriteId;
  shortDesc: string;
  startingMoney: number;
  startingPearls: number;
  startingCasts: number;
  startingChum: number;
  lureSlots: number;
  baitSlots: number;
  rarityLuckBonus: number; // additive multiplier to rare+ weight
  sweetZoneBonus: number; // additive normalized width bonus
  startingLureIds: LureId[];
}

export interface BossRuleDef {
  id: BossRuleId;
  name: string;
  shortDesc: string;
  badgeColor: string;
}

export interface TideTagDef {
  id: TideTagId;
  name: string;
  shortDesc: string;
  spriteId: UiSpriteId;
}

export type CastTier = 1 | 2 | 3;

export interface CatchPerformance {
  perfectHook: boolean;
  sweetStreak: number; // consecutive full-sweet ticks or catches
  spotBonus: boolean; // landed near a fish shadow
  headSweetSpot?: boolean; // landed in the sweet-spot right in front of a fish's head
  castTier: CastTier;
}

export type ComboId =
  | 'pair'
  | 'school'
  | 'full_cooler'
  | 'heavy_chain'
  | 'rarity_climb'
  | 'rainbow_haul';

export interface ComboResult {
  id: ComboId;
  name: string;
  scoreBonus: number;
  multBonus: number;
  multFactor: number;
  shortDesc: string;
}

export type CharmId =
  | 'dock_ledger'
  | 'brass_swivel'
  | 'lucky_charm'
  | 'prism_polish'
  | 'anglers_bankroll'
  | 'astral_compass';

export interface CharmDef {
  id: CharmId;
  name: string;
  rarity: Rarity;
  spriteId: ArtSpriteId;
  maxRank: number;
  shortDesc: string;
  activeDesc: (rank: number) => string;
}

export interface MetaCharmBonuses {
  startingMoney: number;
  sweetZoneBonus: number;
  rarityLuck: number;
  editionChance: number;
  interestCapBonus: number;
  multX: number;
}

export interface ScoringStep {
  sourceType:
    | 'fish'
    | 'family'
    | 'star'
    | 'edition'
    | 'skill'
    | 'combo'
    | 'lure'
    | 'aquarium'
    | 'charm'
    | 'boss';
  sourceId: string;
  label: string;
  scoreDelta?: number;
  multDelta?: number;
  multFactor?: number;
  moneyDelta?: number;
  pearlDelta?: number;
  runningScore: number;
  runningMult: number;
}

export interface ScoringBreakdown {
  steps: ScoringStep[];
  finalScore: number;
  finalMult: number;
  totalPoints: number;
  moneyEarned: number;
  pearlsEarned: number;
  combos: ComboResult[];
  updatedLures: OwnedLure[];
}

export interface GachaPullResult {
  kind: 'specimen' | 'charm';
  rarity: Rarity;
  itemId: string;
  spriteId: ArtSpriteId;
  isNew?: boolean;
  newStarRank?: number;
  newCharmRank?: number;
  pearlRebate?: number;
  title: string;
  subtitle: string;
}

export interface CollectionEntry {
  speciesId: FishSpeciesId;
  caughtCount: number;
  starRank: number; // 1..5
  bestWeightKg: number;
  bestScore: number;
  firstCaughtAt: number;
}

export interface MetaProfile {
  collection: Partial<Record<FishSpeciesId, CollectionEntry>>;
  aquariumSlots: (FishSpeciesId | null)[]; // length 6
  pearls: number;
  goldenTickets: number;
  charms: Partial<Record<CharmId, number>>;
  claimedDailyDate?: string;
  epicPity: number; // 0..5 (guaranteed epic+ on 5th)
  goldPity: number; // 0..12 (guaranteed legendary/mythic on 12th)
  totalCatches: number;
  bestRunTide: number;
  bestSingleCatchScore: number;
  runsPlayed: number;
  runsWon: number;
}

export type BlindType = 'calm' | 'choppy' | 'boss';

export interface BlindOffer {
  index: 0 | 1 | 2;
  type: BlindType;
  name: string;
  targetScore: number;
  moneyReward: number;
  pearlReward: number;
  bossRuleId?: BossRuleId;
  skipTagId?: TideTagId;
  cleared: boolean;
  skipped: boolean;
}

export interface ShopItem {
  itemId: string;
  kind: 'lure' | 'bait' | 'chart';
  refId: string; // LureId | BaitId | TideChartDef.id
  edition?: Edition;
  name: string;
  rarity: Rarity;
  price: number;
  shortDesc: string;
  sold: boolean;
}

export interface ShopState {
  items: ShopItem[];
  rerollCost: number;
  rerollsUsed: number;
  freeRerolls: number;
}

export type RunPhase =
  | 'title'
  | 'blind_select'
  | 'fishing'
  | 'blind_clear'
  | 'shop'
  | 'victory'
  | 'gameover';

export type FishingSubPhase =
  | 'idle'
  | 'casting'
  | 'waiting'
  | 'bite'
  | 'reeling'
  | 'reveal';

export interface ActiveBuffs {
  nextCastPoly: boolean;
  nextCastGuaranteedRare: boolean;
  nextCastWeightBoost: number; // multiplier e.g. 1.5
  nextCastEcho: boolean; // double fish base score
  nextCastTurboReel: boolean; // widen sweet zone + faster fill
  leviathanScentActive: boolean; // huge rare/legendary/mythic boost for blind
}

export interface BlindClearSummary {
  blindType: BlindType;
  blindName: string;
  targetScore: number;
  achievedScore: number;
  baseReward: number;
  interestEarned: number;
  unusedCastBonus: number;
  pearlsEarned: number;
  totalMoneyEarned: number;
}

export interface RunState {
  phase: RunPhase;
  rodId: RodId;
  tide: number; // 1..8 (9+ = Endless)
  endless: boolean;
  blinds: [BlindOffer, BlindOffer, BlindOffer];
  activeBlindIndex: 0 | 1 | 2;
  activeBossRuleId: BossRuleId | null;

  roundScore: number;
  targetScore: number;
  castsRemaining: number;
  maxCasts: number;
  chumRemaining: number;
  maxChum: number;

  money: number;
  pearls: number;
  lureSlots: number;
  baitSlots: number;
  lures: OwnedLure[];
  baits: BaitId[];
  familyLevels: Record<FishFamily, number>; // starts at 1 for each family
  livewell: CaughtFish[]; // current blind's catches
  pendingTags: TideTagId[];

  activeBuffs: ActiveBuffs;
  pondFish: PondFishEntity[];
  caughtPondSpecies?: FishSpeciesId[];
  shop: ShopState | null;
  lastClearSummary: BlindClearSummary | null;

  // Run statistics
  totalFishCaught: number;
  bestCatchScore: number;
  bestCatchSpeciesId: FishSpeciesId | null;
  totalMoneyEarned: number;
  snapCount: number;
  lastSnapProtected: boolean;
  catchesThisRunByRarity: Record<Rarity, number>;
}

export interface CastFishResult {
  species: FishSpecies;
  weightKg: number;
  edition: Edition;
  percentile: number;
}

export interface AquariumAuraSummary {
  scoreFlat: number;
  multFlat: number;
  multX: number;
  familyScore: Partial<Record<FishFamily, number>>;
  familyMult: Partial<Record<FishFamily, number>>;
  rarityLuck: number;
  sweetZoneBonus: number;
  cashPerCatch: number;
  pearlBonus: number;
  weightBonus: number;
  activeLabels: { speciesId: FishSpeciesId; label: string }[];
}
