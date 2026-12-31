// BAITRO v2 Relics (16), Curses (10), Ledger Amendments (4), Tide Charts (8),
// Locations (8), Angler Origins (4), and 10-Tide target/debt curves.

import type {
  AmendmentId,
  CurseId,
  RelicId,
  RodId,
  V2FishFamily,
  V2LocationId,
  WaterType,
} from '../types/ids';
import type {
  AmendmentDef,
  CurseDef,
  OriginDef,
  RelicDef,
  V2LocationDef,
} from '../types/state';

// ===========================================================================
// 16 RELICS
// ===========================================================================
export const V2_RELIC_BY_ID: Record<RelicId, RelicDef> = {
  rel_captains_bunk: {
    id: 'rel_captains_bunk',
    name: "Captain's Bunk",
    rarity: 'uncommon',
    price: 14,
    source: 'shop',
    shortDesc: '+1 Crew slot and -10% Dread gain',
    rules: [
      {
        id: 'rel_captains_bunk_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'crewSlots', delta: 1 },
          { op: 'passive_mod', key: 'dreadGainMult', delta: 0.9, mode: 'mult' },
        ],
      },
    ],
  },
  rel_velvet_tray: {
    id: 'rel_velvet_tray',
    name: 'Velvet Lure Tray',
    rarity: 'rare',
    price: 16,
    source: 'shop',
    shortDesc: '+1 Lure slot',
    rules: [
      {
        id: 'rel_velvet_tray_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'lureSlots', delta: 1 }],
      },
    ],
  },
  rel_brass_vise: {
    id: 'rel_brass_vise',
    name: 'Brass Fly Vise',
    rarity: 'uncommon',
    price: 12,
    source: 'shop',
    shortDesc: '+20 Score per Tackle Mod socketed across all Lures',
    rules: [
      {
        id: 'rel_brass_vise_score',
        phase: 'score_board',
        when: { kind: 'always' },
        ops: [{ op: 'score_add', value: { base: 0, per: 'modCount', factor: 20, floor: 0, cap: 240 } }],
      },
    ],
  },
  rel_tackle_ledger: {
    id: 'rel_tackle_ledger',
    name: 'Tackle Ledger',
    rarity: 'uncommon',
    price: 12,
    source: 'shop',
    shortDesc: '+2 Bait slots and +1 free shop reroll',
    rules: [
      {
        id: 'rel_tackle_ledger_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'baitSlots', delta: 2 },
          { op: 'passive_mod', key: 'freeRerolls', delta: 1 },
        ],
      },
    ],
  },
  rel_salted_hull: {
    id: 'rel_salted_hull',
    name: 'Salted Hull Plating',
    rarity: 'rare',
    price: 16,
    source: 'shop',
    shortDesc: '-25% line wear and +15% Fish Market prices',
    rules: [
      {
        id: 'rel_salted_hull_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'lineWearMult', delta: 0.75, mode: 'mult' },
          { op: 'passive_mod', key: 'marketPriceMult', delta: 0.15 },
        ],
      },
    ],
  },
  rel_gilded_cleat: {
    id: 'rel_gilded_cleat',
    name: 'Gilded Cleat',
    rarity: 'rare',
    price: 16,
    source: 'shop',
    shortDesc: '+$5 interest cap and +$2 on Rare+ catches',
    rules: [
      {
        id: 'rel_gilded_cleat_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'interestCap', delta: 5 }],
      },
      {
        id: 'rel_gilded_cleat_cash',
        phase: 'score_board',
        when: { kind: 'rarity_at_least', min: 'rare' },
        ops: [{ op: 'money_add', value: 2 }],
      },
    ],
  },
  rel_lucky_albatross: {
    id: 'rel_lucky_albatross',
    name: 'Lucky Albatross',
    rarity: 'epic',
    price: 10,
    source: 'boss',
    shortDesc: '+30% Rare+ luck and +15% Edition chance',
    rules: [
      {
        id: 'rel_lucky_albatross_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'rarityLuck', delta: 0.3 },
          { op: 'passive_mod', key: 'editionChance', delta: 0.15 },
        ],
      },
    ],
  },
  rel_echo_bell: {
    id: 'rel_echo_bell',
    name: 'Echo Bell',
    rarity: 'epic',
    price: 10,
    source: 'boss',
    shortDesc: '+1 Retrigger depth and ×1.2 Surge on Echo casts',
    rules: [
      {
        id: 'rel_echo_bell_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'retriggerDepth', delta: 1 }],
      },
      {
        id: 'rel_echo_bell_xmult',
        phase: 'score_board',
        when: { kind: 'flag', key: 'echoActive' },
        ops: [{ op: 'mult_x', value: 1.2 }],
      },
    ],
  },
  rel_museum_pass: {
    id: 'rel_museum_pass',
    name: 'Harbor Museum Pass',
    rarity: 'rare',
    price: 16,
    source: 'shop',
    shortDesc: '+35% Aquarium aura strength',
    rules: [
      {
        id: 'rel_museum_pass_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'aquariumAuraMult', delta: 0.35 }],
      },
    ],
  },
  rel_iron_stomach: {
    id: 'rel_iron_stomach',
    name: 'Iron Stomach',
    rarity: 'uncommon',
    price: 12,
    source: 'shop',
    shortDesc: 'Reduces Curse penalties by 30% and Dread gain by 15%',
    rules: [
      {
        id: 'rel_iron_stomach_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'curseDampenPct', delta: 0.3 },
          { op: 'passive_mod', key: 'dreadGainMult', delta: 0.85, mode: 'mult' },
        ],
      },
    ],
  },
  rel_pact_chalice: {
    id: 'rel_pact_chalice',
    name: 'Pact Chalice',
    rarity: 'epic',
    price: 9,
    source: 'pact',
    shortDesc: '×1.35 Surge while Dread is 30 or higher; +1 Pearl on Epic+ catches',
    rules: [
      {
        id: 'rel_pact_chalice_xmult',
        phase: 'score_finisher',
        when: { kind: 'stat_cmp', metric: 'dread', op: '>=', value: 30 },
        ops: [{ op: 'mult_x', value: 1.35 }],
      },
      {
        id: 'rel_pact_chalice_pearl',
        phase: 'score_board',
        when: { kind: 'rarity_at_least', min: 'epic' },
        ops: [{ op: 'pearl_add', value: 1 }],
      },
    ],
  },
  rel_silver_pliers: {
    id: 'rel_silver_pliers',
    name: 'Silver Pliers',
    rarity: 'uncommon',
    price: 14,
    source: 'shop',
    shortDesc: '15% shop discount and +30 Score on Crustacean or Armored fish',
    rules: [
      {
        id: 'rel_silver_pliers_shop',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'shopDiscountPct', delta: 0.15 }],
      },
      {
        id: 'rel_silver_pliers_score',
        phase: 'score_board',
        when: {
          kind: 'any',
          rules: [
            { kind: 'family', in: ['crustacean'] },
            { kind: 'trait', anyOf: ['armored'] },
          ],
        },
        ops: [{ op: 'score_add', value: 30 }],
      },
    ],
  },
  rel_ghost_compass: {
    id: 'rel_ghost_compass',
    name: 'Ghost Compass',
    rarity: 'epic',
    price: 10,
    source: 'boss',
    shortDesc: '×1.3 Surge on Phantom fish or Astral water; +4% sweet zone width',
    rules: [
      {
        id: 'rel_ghost_compass_xmult',
        phase: 'score_board',
        when: {
          kind: 'any',
          rules: [
            { kind: 'family', in: ['phantom'] },
            { kind: 'water', in: ['astral'] },
          ],
        },
        ops: [{ op: 'mult_x', value: 1.3 }],
      },
      {
        id: 'rel_ghost_compass_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { sweetZoneAdd: 0.04 } }],
      },
    ],
  },
  rel_deep_winch: {
    id: 'rel_deep_winch',
    name: 'Deep-Sea Winch',
    rarity: 'rare',
    price: 8,
    source: 'boss',
    shortDesc: '+1 Max Cast and -15% reel drain',
    rules: [
      {
        id: 'rel_deep_winch_casts',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'maxCasts', delta: 1 }],
      },
      {
        id: 'rel_deep_winch_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { drainMult: 0.85 } }],
      },
    ],
  },
  rel_chum_engine: {
    id: 'rel_chum_engine',
    name: 'Chum Engine',
    rarity: 'uncommon',
    price: 12,
    source: 'shop',
    shortDesc: '+2 starting Chum each stretch and +15 Score per Chum held',
    rules: [
      {
        id: 'rel_chum_engine_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'startingChum', delta: 2 }],
      },
      {
        id: 'rel_chum_engine_score',
        phase: 'score_board',
        when: { kind: 'always' },
        ops: [{ op: 'score_add', value: { base: 0, per: 'chum', factor: 15, floor: 0, cap: 120 } }],
      },
    ],
  },
  rel_crown_of_barbs: {
    id: 'rel_crown_of_barbs',
    name: 'Crown of Barbs',
    rarity: 'legendary',
    price: 12,
    source: 'pact',
    shortDesc: '+1 Lure slot and ×1.5 Surge on Epic+ fish, but +20% Dread gain',
    rules: [
      {
        id: 'rel_crown_of_barbs_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'lureSlots', delta: 1 },
          { op: 'passive_mod', key: 'dreadGainMult', delta: 1.2, mode: 'mult' },
        ],
      },
      {
        id: 'rel_crown_of_barbs_xmult',
        phase: 'score_finisher',
        when: { kind: 'rarity_at_least', min: 'epic' },
        ops: [{ op: 'mult_x', value: 1.5 }],
      },
    ],
  },
};

export const V2_RELIC_LIST: RelicDef[] = Object.values(V2_RELIC_BY_ID);

// ===========================================================================
// 10 CURSES
// ===========================================================================
export const V2_CURSE_BY_ID: Record<CurseId, CurseDef> = {
  cur_rust_lungs: {
    id: 'cur_rust_lungs',
    name: 'Rust Lungs',
    severity: 'mild',
    shortDesc: '-15% pump gain while reeling',
    rules: [
      {
        id: 'cur_rust_lungs_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { pumpGainMult: 0.85 } }],
      },
    ],
  },
  cur_thin_twine: {
    id: 'cur_thin_twine',
    name: 'Thin Twine',
    severity: 'medium',
    shortDesc: '+25% line wear on every cast',
    rules: [
      {
        id: 'cur_thin_twine_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'lineWearMult', delta: 1.25, mode: 'mult' }],
      },
    ],
  },
  cur_empty_pockets: {
    id: 'cur_empty_pockets',
    name: 'Empty Pockets',
    severity: 'mild',
    shortDesc: '-$1 earned on every catch',
    rules: [
      {
        id: 'cur_empty_pockets_pen',
        phase: 'score_penalty',
        when: { kind: 'always' },
        ops: [{ op: 'money_add', value: -1 }],
      },
    ],
  },
  cur_blind_fog: {
    id: 'cur_blind_fog',
    name: 'Sea Fog',
    severity: 'medium',
    shortDesc: 'Adds ghost flicker and trims 0.15s off reel telegraphs',
    rules: [
      {
        id: 'cur_blind_fog_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { ghostFlickerAmp: 0.3, telegraphAddSec: -0.15 } }],
      },
    ],
  },
  cur_tax_hex: {
    id: 'cur_tax_hex',
    name: 'Tax Hex',
    severity: 'medium',
    shortDesc: '-20% Fish Market prices and +10% shop prices',
    rules: [
      {
        id: 'cur_tax_hex_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'marketPriceMult', delta: -0.2 },
          { op: 'passive_mod', key: 'shopDiscountPct', delta: -0.1 },
        ],
      },
    ],
  },
  cur_dull_foil: {
    id: 'cur_dull_foil',
    name: 'Dull Foil',
    severity: 'mild',
    shortDesc: '-15% Edition chance and -20 Score on Edition fish',
    rules: [
      {
        id: 'cur_dull_foil_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'editionChance', delta: -0.15 }],
      },
      {
        id: 'cur_dull_foil_pen',
        phase: 'score_penalty',
        when: { kind: 'edition', in: ['foil', 'holo', 'polychrome'] },
        ops: [{ op: 'score_add', value: -20 }],
      },
    ],
  },
  cur_shallow_curse: {
    id: 'cur_shallow_curse',
    name: 'Shallow Curse',
    severity: 'medium',
    shortDesc: '-30% Rare+ luck',
    rules: [
      {
        id: 'cur_shallow_curse_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'rarityLuck', delta: -0.3 }],
      },
    ],
  },
  cur_heavy_tide: {
    id: 'cur_heavy_tide',
    name: 'Heavy Tide',
    severity: 'severe',
    shortDesc: '+25% reel drain and +15% fish speed',
    rules: [
      {
        id: 'cur_heavy_tide_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { drainMult: 1.25, speedMult: 1.15 } }],
      },
    ],
  },
  cur_sinking_heart: {
    id: 'cur_sinking_heart',
    name: 'Sinking Heart',
    severity: 'severe',
    shortDesc: '×0.85 Surge on Common/Uncommon fish and +2 Dread per catch',
    rules: [
      {
        id: 'cur_sinking_heart_mult',
        phase: 'score_penalty',
        when: { kind: 'rarity_at_most', max: 'uncommon' },
        ops: [{ op: 'mult_x', value: 0.85 }],
      },
      {
        id: 'cur_sinking_heart_dread',
        phase: 'score_penalty',
        when: { kind: 'always' },
        ops: [{ op: 'dread_add', value: 2 }],
      },
    ],
  },
  cur_debtors_oar: {
    id: 'cur_debtors_oar',
    name: "Debtor's Oar",
    severity: 'severe',
    shortDesc: '-1 Max Cast until cleansed',
    rules: [
      {
        id: 'cur_debtors_oar_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'maxCasts', delta: -1 }],
      },
    ],
  },
};

export const V2_CURSE_LIST: CurseDef[] = Object.values(V2_CURSE_BY_ID);

// ===========================================================================
// 4 LEDGER AMENDMENTS (Debt Audit Deals)
// ===========================================================================
export const V2_AMENDMENT_BY_ID: Record<AmendmentId, AmendmentDef> = {
  pawn_slot: {
    id: 'pawn_slot',
    name: 'Pawn Tackle Slot',
    shortDesc: 'Surrender 1 Lure slot to clear $18 of debt and pocket $14 now (+8 Dread).',
    dreadCost: 8,
    debtRelief: 18,
    cashGain: 14,
    rules: [
      {
        id: 'amend_pawn_slot',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'lureSlots', delta: -1 }],
      },
    ],
  },
  ink_in_veins: {
    id: 'ink_in_veins',
    name: 'Ink in the Veins',
    shortDesc: 'Sign in ledger-ink: clears $24 debt and pays $10, but +25% Dread gain (+15 Dread). ×1.15 Surge at Dread 40+.',
    dreadCost: 15,
    debtRelief: 24,
    cashGain: 10,
    rules: [
      {
        id: 'amend_ink_dread',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'dreadGainMult', delta: 1.25, mode: 'mult' }],
      },
      {
        id: 'amend_ink_power',
        phase: 'score_finisher',
        when: { kind: 'stat_cmp', metric: 'dread', op: '>=', value: 40 },
        ops: [{ op: 'mult_x', value: 1.15 }],
      },
    ],
  },
  mortgage_tank: {
    id: 'mortgage_tank',
    name: 'Mortgage the Tank',
    shortDesc: 'Halves Aquarium aura strength to clear $22 debt and receive $12 (+10 Dread).',
    dreadCost: 10,
    debtRelief: 22,
    cashGain: 12,
    rules: [
      {
        id: 'amend_mortgage_tank',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'aquariumAuraMult', delta: 0.5, mode: 'mult' }],
      },
    ],
  },
  short_the_tide: {
    id: 'short_the_tide',
    name: 'Short the Tide',
    shortDesc: 'Lose 1 Max Cast per stretch to wipe $28 of debt and take $16 cash (+12 Dread).',
    dreadCost: 12,
    debtRelief: 28,
    cashGain: 16,
    rules: [
      {
        id: 'amend_short_tide',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'maxCasts', delta: -1 }],
      },
    ],
  },
};

export const V2_AMENDMENT_LIST: AmendmentDef[] = Object.values(V2_AMENDMENT_BY_ID);

// ===========================================================================
// 8 TIDE CHARTS (one per V2FishFamily)
// ===========================================================================
export interface V2TideChartDef {
  id: string;
  family: V2FishFamily;
  spriteId: string;
  name: string;
  price: number;
  scoreBonus: number;
  multBonus: number;
  shortDesc: string;
}

export const V2_TIDE_CHART_LIST: V2TideChartDef[] = [
  {
    id: 'ui_chart_shoreline',
    spriteId: 'ui_chart_shoreline',
    family: 'shoreline',
    name: 'Shoreline Chart',
    price: 3,
    scoreBonus: 12,
    multBonus: 1,
    shortDesc: 'Shoreline fish: +12 Score, +1 Surge',
  },
  {
    id: 'ui_chart_reef',
    spriteId: 'ui_chart_reef',
    family: 'reef',
    name: 'Reef Chart',
    price: 3,
    scoreBonus: 15,
    multBonus: 1,
    shortDesc: 'Reef fish: +15 Score, +1 Surge',
  },
  {
    id: 'ui_chart_crustacean',
    spriteId: 'ui_chart_crustacean',
    family: 'crustacean',
    name: 'Crustacean Chart',
    price: 3,
    scoreBonus: 15,
    multBonus: 1,
    shortDesc: 'Crustaceans: +15 Score, +1 Surge',
  },
  {
    id: 'ui_chart_deepwater',
    spriteId: 'ui_chart_deepwater',
    family: 'deepwater',
    name: 'Deepwater Chart',
    price: 4,
    scoreBonus: 20,
    multBonus: 2,
    shortDesc: 'Deepwater fish: +20 Score, +2 Surge',
  },
  {
    id: 'ui_chart_bog',
    spriteId: 'ui_chart_bog',
    family: 'bog',
    name: 'Bog Chart',
    price: 3,
    scoreBonus: 8,
    multBonus: 2,
    shortDesc: 'Bog fish: +8 Score, +2 Surge',
  },
  {
    id: 'ui_chart_leviathan',
    spriteId: 'ui_chart_leviathan',
    family: 'leviathan',
    name: 'Leviathan Chart',
    price: 5,
    scoreBonus: 60,
    multBonus: 4,
    shortDesc: 'Leviathans: +60 Score, +4 Surge',
  },
  {
    id: 'ui_chart_pelagic',
    spriteId: 'ui_chart_pelagic',
    family: 'pelagic',
    name: 'Pelagic Chart',
    price: 4,
    scoreBonus: 18,
    multBonus: 2,
    shortDesc: 'Pelagic fish: +18 Score, +2 Surge',
  },
  {
    id: 'ui_chart_phantom',
    spriteId: 'ui_chart_phantom',
    family: 'phantom',
    name: 'Phantom Chart',
    price: 4,
    scoreBonus: 24,
    multBonus: 2,
    shortDesc: 'Phantom fish: +24 Score, +2 Surge',
  },
];

export const V2_TIDE_CHART_BY_ID: Record<string, V2TideChartDef> = Object.fromEntries(
  V2_TIDE_CHART_LIST.map((c) => [c.id, c]),
);

export const V2_TIDE_CHART_BY_FAMILY: Record<V2FishFamily, V2TideChartDef> = Object.fromEntries(
  V2_TIDE_CHART_LIST.map((c) => [c.family, c]),
) as Record<V2FishFamily, V2TideChartDef>;

// ===========================================================================
// 8 LOCATIONS (6 v1 + 2 new: tradewind_blue, drowned_wharf)
// ===========================================================================
export const V2_WATER_TYPE_LABELS: Record<WaterType, string> = {
  freshwater: 'Freshwater',
  saltwater: 'Saltwater',
  brackish: 'Brackish',
  abyssal: 'Abyssal',
  astral: 'Astral',
};

export const V2_LOCATION_BY_ID: Record<V2LocationId, V2LocationDef> = {
  freshwater_creek: {
    id: 'freshwater_creek',
    name: 'Freshwater Creek',
    waterType: 'freshwater',
    actHint: 1,
    shortDesc: 'Gentle shallows full of Shoreline fish. Easy on the reel and calm on the nerves.',
    favoredFamilies: ['shoreline'],
    matchedBaits: ['bloodworm', 'lucky_chum', 'calm_oil'],
    baitBonusLabel: 'Bloodworm, Lucky Chum & Calm Oil ×1.25',
    marketDemandFamily: 'shoreline',
    marketPriceMult: 1.4,
    difficultyMod: 0.92,
    dreadPerNode: 0,
  },
  coral_atoll: {
    id: 'coral_atoll',
    name: 'Coral Atoll',
    waterType: 'saltwater',
    actHint: 1,
    shortDesc: 'Bright saltwater reef. Reef fish and Crustaceans swarm across the shoals.',
    favoredFamilies: ['reef', 'crustacean'],
    matchedBaits: ['prism_scale', 'echo_sonar', 'spark_krill'],
    baitBonusLabel: 'Prism Scale, Echo Sonar & Spark Krill ×1.25',
    marketDemandFamily: 'reef',
    marketPriceMult: 1.45,
    difficultyMod: 1.0,
    dreadPerNode: 1,
  },
  gilded_wharf: {
    id: 'gilded_wharf',
    name: 'Gilded Wharf',
    waterType: 'saltwater',
    actHint: 2,
    shortDesc: 'A Syndicate harbor where brokers overpay for Crustaceans and clean fillets.',
    favoredFamilies: ['shoreline', 'crustacean'],
    matchedBaits: ['midas_hook', 'tide_pearl', 'guild_voucher'],
    baitBonusLabel: 'Midas Hook, Tide Pearl & Guild Voucher ×1.25',
    marketDemandFamily: 'crustacean',
    marketPriceMult: 1.5,
    difficultyMod: 0.98,
    dreadPerNode: 1,
  },
  misty_bayou: {
    id: 'misty_bayou',
    name: 'Misty Bayou',
    waterType: 'brackish',
    actHint: 2,
    shortDesc: 'Murky brackish backwater where Bog oddities and Phantoms drift beneath lantern-moss.',
    favoredFamilies: ['bog', 'crustacean', 'phantom'],
    matchedBaits: ['clone_jar', 'lucky_chum', 'glow_paste'],
    baitBonusLabel: 'Clone Jar, Lucky Chum & Glow Paste ×1.25',
    marketDemandFamily: 'bog',
    marketPriceMult: 1.5,
    difficultyMod: 1.06,
    dreadPerNode: 3,
  },
  tradewind_blue: {
    id: 'tradewind_blue',
    name: 'Tradewind Blue',
    waterType: 'saltwater',
    actHint: 3,
    shortDesc: 'Open-ocean bluewater currents packed with fast-running Pelagic shoals.',
    favoredFamilies: ['pelagic', 'reef'],
    matchedBaits: ['wind_shrimp', 'turbo_reel', 'double_drop'],
    baitBonusLabel: 'Wind Shrimp, Turbo Reel & Double Drop ×1.25',
    marketDemandFamily: 'pelagic',
    marketPriceMult: 1.5,
    difficultyMod: 1.08,
    dreadPerNode: 2,
  },
  midnight_trench: {
    id: 'midnight_trench',
    name: 'Midnight Trench',
    waterType: 'abyssal',
    actHint: 4,
    shortDesc: 'Lightless abyssal drop-off. Deepwater giants and Leviathans pull toward the floor.',
    favoredFamilies: ['deepwater', 'leviathan'],
    matchedBaits: ['lead_sinker', 'leviathan_scent', 'iron_roe'],
    baitBonusLabel: 'Lead Sinker, Leviathan Scent & Iron Roe ×1.25',
    marketDemandFamily: 'deepwater',
    marketPriceMult: 1.55,
    difficultyMod: 1.15,
    dreadPerNode: 5,
  },
  storm_shoals: {
    id: 'storm_shoals',
    name: 'Storm Shoals',
    waterType: 'abyssal',
    actHint: 4,
    shortDesc: 'Violent squall-lashed swells. Punishing reels, and Leviathans command top coin.',
    favoredFamilies: ['deepwater', 'leviathan', 'pelagic'],
    matchedBaits: ['turbo_reel', 'lead_sinker', 'spark_krill'],
    baitBonusLabel: 'Turbo Reel, Lead Sinker & Spark Krill ×1.25',
    marketDemandFamily: 'leviathan',
    marketPriceMult: 1.6,
    difficultyMod: 1.18,
    dreadPerNode: 5,
  },
  drowned_wharf: {
    id: 'drowned_wharf',
    name: 'The Drowned Wharf',
    waterType: 'astral',
    actHint: 5,
    shortDesc: 'Half-sunken pier where the ledger ink meets the tide. Phantoms and Leviathans circle the pilings.',
    favoredFamilies: ['phantom', 'leviathan', 'deepwater'],
    matchedBaits: ['wisp_nectar', 'purifying_salt', 'abyssal_bell_toll'],
    baitBonusLabel: 'Wisp Nectar, Purifying Salt & Abyssal Bell Toll ×1.25',
    marketDemandFamily: 'phantom',
    marketPriceMult: 1.65,
    difficultyMod: 1.22,
    dreadPerNode: 7,
  },
};

export const V2_LOCATION_LIST: V2LocationDef[] = Object.values(V2_LOCATION_BY_ID);

// ===========================================================================
// 4 ANGLER ORIGINS (mapped 1:1 to RodId)
// ===========================================================================
export const V2_ORIGIN_BY_ID: Record<RodId, OriginDef> = {
  bamboo: {
    rodId: 'bamboo',
    anglerName: 'Rowan Gale',
    title: 'The Dockside Heir',
    backstory:
      "Inherited a patched skiff, a split-bamboo rod, and three winters of unpaid Syndicate mooring fees from a grandfather who vanished past the breakwater.",
    startingDebt: 60,
    startingDread: 0,
    originFlag: 'origin_heir',
    perkDesc: 'Starts with Rusty Spoon, $6 cash, lowest starting debt ($60), and unique harbor-heir dialogue.',
  },
  gacha_angler: {
    rodId: 'gacha_angler',
    anglerName: 'Caleb Vance',
    title: 'The Trench Surveyor',
    backstory:
      'Charted the Hadal shelves and pearl beds for Harbormaster Vane until his sounding lead brought back something written in his own handwriting.',
    startingDebt: 75,
    startingDread: 5,
    originFlag: 'origin_surveyor',
    perkDesc: 'Starts with Pearl Diver, +20% Rare+ luck, and deep-chart surveyor insights.',
  },
  deep_carbon: {
    rodId: 'deep_carbon',
    anglerName: 'Nadia Pearl',
    title: 'The Bell Diver',
    backstory:
      'Used to salvage sunken strongboxes for the Salt Choir until a cracked diving bell left her owing Marrow for a new lung and a new boat.',
    startingDebt: 80,
    startingDread: 10,
    originFlag: 'origin_diver',
    perkDesc: 'Starts with Heavy Lead, +7% sweet zone width, and Choir-diver salvage options.',
  },
  high_roller: {
    rodId: 'high_roller',
    anglerName: 'Julian Mercer',
    title: 'The Margin Broker',
    backstory:
      'Shorted the winter mackerel futures on the Syndicate exchange and signed a red-ink harbor note to cover the margin call before dawn.',
    startingDebt: 100,
    startingDread: 5,
    originFlag: 'origin_broker',
    perkDesc: "Starts with $12, 6 Lure slots, and Loaded Bone Dice (4 casts), plus high-stakes Syndicate broker deals.",
  },
};

export const V2_ORIGIN_LIST: OriginDef[] = Object.values(V2_ORIGIN_BY_ID);

// ===========================================================================
// 10-TIDE TARGET & DEBT CURVES
// ===========================================================================
export interface V2TideTargetRow {
  tide: number;
  standard: number;
  choppy: number;
  elite: number;
  boss: number;
}

export const V2_TIDE_TARGETS: readonly V2TideTargetRow[] = [
  { tide: 1, standard: 528, choppy: 748, elite: 825, boss: 1100 },
  { tide: 2, standard: 1248, choppy: 1768, elite: 1950, boss: 2600 },
  { tide: 3, standard: 2592, choppy: 3672, elite: 4050, boss: 5400 },
  { tide: 4, standard: 6000, choppy: 8500, elite: 9375, boss: 12500 },
  { tide: 5, standard: 12960, choppy: 18360, elite: 20250, boss: 27000 },
  { tide: 6, standard: 29760, choppy: 42160, elite: 46500, boss: 62000 },
  { tide: 7, standard: 61440, choppy: 87040, elite: 96000, boss: 128000 },
  { tide: 8, standard: 148800, choppy: 210800, elite: 232500, boss: 310000 },
  { tide: 9, standard: 259200, choppy: 367200, elite: 405000, boss: 540000 },
  { tide: 10, standard: 403200, choppy: 571200, elite: 630000, boss: 840000 },
];

export const V2_TIDE_DEBT: readonly number[] = [
  6, // Tide 1
  9, // Tide 2
  12, // Tide 3
  16, // Tide 4
  20, // Tide 5
  26, // Tide 6
  32, // Tide 7
  40, // Tide 8
  50, // Tide 9
  65, // Tide 10
];

const V2_ENDLESS_DEBT_STEP = 8;

function getEndlessScoreGrowth(tide: number): number {
  let mult = 1;
  for (let step = V2_TIDE_TARGETS.length + 1; step <= tide; step++) {
    if (step <= 15) mult *= 1.45;
    else if (step <= 22) mult *= 1.6;
    else mult *= 1.8;
  }
  return mult;
}

function roundReadable(n: number): number {
  if (n < 100) return Math.round(n);
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / step) * step;
}

export function getV2TideTargets(tide: number): V2TideTargetRow {
  const t = Math.max(1, Math.floor(tide));
  if (t <= V2_TIDE_TARGETS.length) {
    return V2_TIDE_TARGETS[t - 1];
  }
  const last = V2_TIDE_TARGETS[V2_TIDE_TARGETS.length - 1];
  const boss = roundReadable(last.boss * getEndlessScoreGrowth(t));
  return {
    tide: t,
    standard: roundReadable(boss * 0.48),
    choppy: roundReadable(boss * 0.68),
    elite: roundReadable(boss * 0.75),
    boss,
  };
}

export function getV2TideDebtDue(tide: number): number {
  const t = Math.max(1, Math.floor(tide));
  if (t <= V2_TIDE_DEBT.length) {
    return V2_TIDE_DEBT[t - 1];
  }
  const last = V2_TIDE_DEBT[V2_TIDE_DEBT.length - 1];
  return last + V2_ENDLESS_DEBT_STEP * (t - V2_TIDE_DEBT.length);
}
