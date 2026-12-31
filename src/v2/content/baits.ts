// Complete BAITRO v2 bait and consumable catalog: 30 items (10 v1 + 20 new).

import type { V2BaitId } from '../types/ids';
import type { V2BaitDef } from '../types/state';

export const V2_BAIT_BY_ID: Record<V2BaitId, V2BaitDef> = {
  // =========================================================================
  // 10 MIGRATED V1 BAITS
  // =========================================================================
  bloodworm: {
    id: 'bloodworm',
    name: 'Bloodworm',
    rarity: 'common',
    price: 3,
    targetable: 'cast',
    shortDesc: 'Next cast hooks a Rare or better fish',
    rules: [
      {
        id: 'bloodworm_spawn',
        phase: 'spawn_roll',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'rarityLuck', delta: 2.0 }],
        tags: ['guarantee_min_rare'],
      },
    ],
  },
  lead_sinker: {
    id: 'lead_sinker',
    name: 'Lead Sinker',
    rarity: 'common',
    price: 2,
    targetable: 'cast',
    shortDesc: 'Next fish weighs 60% more',
    rules: [
      {
        id: 'lead_sinker_weight',
        phase: 'spawn_roll',
        when: { kind: 'always' },
        ops: [{ op: 'score_add', value: 15 }],
        tags: ['weight_mult_1_6'],
      },
    ],
  },
  turbo_reel: {
    id: 'turbo_reel',
    name: 'Turbo Reel',
    rarity: 'common',
    price: 2,
    targetable: 'cast',
    shortDesc: 'Next reel is faster with a wider sweet zone',
    rules: [
      {
        id: 'turbo_reel_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { pumpGainMult: 1.3, sweetZoneAdd: 0.08, drainMult: 0.85 } }],
      },
    ],
  },
  lucky_chum: {
    id: 'lucky_chum',
    name: 'Lucky Chum',
    rarity: 'common',
    price: 2,
    targetable: 'instant',
    shortDesc: '+2 Chum this blind',
    rules: [
      {
        id: 'lucky_chum_add',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'chum_add', value: 2 }],
      },
    ],
  },
  echo_sonar: {
    id: 'echo_sonar',
    name: 'Echo Sonar',
    rarity: 'uncommon',
    price: 3,
    targetable: 'cast',
    shortDesc: 'Next fish has double base Score',
    rules: [
      {
        id: 'echo_sonar_double',
        phase: 'score_fish',
        when: { kind: 'always' },
        ops: [{ op: 'score_x', value: 2 }],
        tags: ['echo_cast'],
      },
    ],
  },
  midas_hook: {
    id: 'midas_hook',
    name: 'Midas Hook',
    rarity: 'uncommon',
    price: 4,
    targetable: 'instant',
    shortDesc: 'Doubles your money (max +$15)',
    rules: [
      {
        id: 'midas_hook_cash',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'money_add', value: { base: 0, per: 'money', factor: 1, floor: 0, cap: 15 } }],
      },
    ],
  },
  tide_pearl: {
    id: 'tide_pearl',
    name: 'Tide Pearl',
    rarity: 'uncommon',
    price: 4,
    targetable: 'instant',
    shortDesc: '+3 Pearls banked for Gacha and Forge',
    rules: [
      {
        id: 'tide_pearl_add',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'pearl_add', value: 3 }],
      },
    ],
  },
  prism_scale: {
    id: 'prism_scale',
    name: 'Prism Scale',
    rarity: 'rare',
    price: 4,
    targetable: 'cast',
    shortDesc: 'Next fish is Polychrome',
    rules: [
      {
        id: 'prism_scale_poly',
        phase: 'pre_score_mutate',
        when: { kind: 'always' },
        ops: [{ op: 'force_edition', edition: 'polychrome' }],
      },
    ],
  },
  clone_jar: {
    id: 'clone_jar',
    name: 'Clone Jar',
    rarity: 'epic',
    price: 6,
    targetable: 'lure',
    shortDesc: 'Copies a random Lure, or pays $8 if slots are full',
    rules: [
      {
        id: 'clone_jar_fallback_cash',
        phase: 'run_passive',
        when: { kind: 'stat_cmp', metric: 'lureEmptySlots', op: '==', value: 0 },
        ops: [{ op: 'money_add', value: 8 }],
        tags: ['clone_random_lure'],
      },
    ],
  },
  leviathan_scent: {
    id: 'leviathan_scent',
    name: 'Leviathan Scent',
    rarity: 'epic',
    price: 6,
    targetable: 'blind',
    shortDesc: 'Big fish swarm for the whole blind (+150% Rare+ luck)',
    rules: [
      {
        id: 'leviathan_scent_swarm',
        phase: 'spawn_roll',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'rarityLuck', delta: 1.5 }],
        tags: ['leviathan_swarm'],
      },
    ],
  },

  // =========================================================================
  // 20 NEW V2 BAITS & CONSUMABLES
  // =========================================================================
  glow_paste: {
    id: 'glow_paste',
    name: 'Glow Paste',
    rarity: 'common',
    price: 3,
    targetable: 'cast',
    shortDesc: 'Grants Biolum trait to next catch; +45 Score and +4% sweet zone',
    rules: [
      {
        id: 'glow_paste_trait',
        phase: 'pre_score_mutate',
        when: { kind: 'always' },
        ops: [{ op: 'grant_trait', trait: 'biolum' }],
      },
      {
        id: 'glow_paste_score',
        phase: 'score_fish',
        when: { kind: 'always' },
        ops: [{ op: 'score_add', value: 45 }],
      },
      {
        id: 'glow_paste_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { sweetZoneAdd: 0.04 } }],
      },
    ],
  },
  spark_krill: {
    id: 'spark_krill',
    name: 'Spark Krill',
    rarity: 'uncommon',
    price: 4,
    targetable: 'cast',
    shortDesc: 'Grants Electric trait to next catch; +8 Mult and +15% pump gain',
    rules: [
      {
        id: 'spark_krill_trait',
        phase: 'pre_score_mutate',
        when: { kind: 'always' },
        ops: [{ op: 'grant_trait', trait: 'electric' }],
      },
      {
        id: 'spark_krill_mult',
        phase: 'score_fish',
        when: { kind: 'always' },
        ops: [{ op: 'mult_add', value: 8 }],
      },
      {
        id: 'spark_krill_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { pumpGainMult: 1.15 } }],
      },
    ],
  },
  chum_bomb: {
    id: 'chum_bomb',
    name: 'Chum Bomb',
    rarity: 'uncommon',
    price: 4,
    targetable: 'blind',
    shortDesc: '+3 Chum this blind and +25% Rare+ luck until the blind ends',
    rules: [
      {
        id: 'chum_bomb_chum',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'chum_add', value: 3 },
          { op: 'passive_mod', key: 'rarityLuck', delta: 0.25 },
        ],
      },
    ],
  },
  iron_roe: {
    id: 'iron_roe',
    name: 'Iron Roe',
    rarity: 'common',
    price: 3,
    targetable: 'cast',
    shortDesc: 'Grants Armored trait to next catch; +60 Score and snag immunity',
    rules: [
      {
        id: 'iron_roe_trait',
        phase: 'pre_score_mutate',
        when: { kind: 'always' },
        ops: [{ op: 'grant_trait', trait: 'armored' }],
      },
      {
        id: 'iron_roe_score',
        phase: 'score_fish',
        when: { kind: 'always' },
        ops: [{ op: 'score_add', value: 60 }],
      },
      {
        id: 'iron_roe_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { snagImmune: true } }],
      },
    ],
  },
  wind_shrimp: {
    id: 'wind_shrimp',
    name: 'Wind Shrimp',
    rarity: 'uncommon',
    price: 3,
    targetable: 'cast',
    shortDesc: 'Favors Pelagic fish; +50 Score and +0.25s telegraph on next cast',
    rules: [
      {
        id: 'wind_shrimp_score',
        phase: 'score_fish',
        when: { kind: 'always' },
        ops: [{ op: 'score_add', value: 50 }],
        tags: ['favor_family_pelagic'],
      },
      {
        id: 'wind_shrimp_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { telegraphAddSec: 0.25 } }],
      },
    ],
  },
  wisp_nectar: {
    id: 'wisp_nectar',
    name: 'Wisp Nectar',
    rarity: 'rare',
    price: 5,
    targetable: 'cast',
    shortDesc: 'Favors Phantom fish, grants Spectral trait, and ×1.35 Mult on next catch',
    rules: [
      {
        id: 'wisp_nectar_trait',
        phase: 'pre_score_mutate',
        when: { kind: 'always' },
        ops: [{ op: 'grant_trait', trait: 'spectral' }],
        tags: ['favor_family_phantom'],
      },
      {
        id: 'wisp_nectar_xmult',
        phase: 'score_finisher',
        when: { kind: 'always' },
        ops: [{ op: 'mult_x', value: 1.35 }],
      },
    ],
  },
  calm_oil: {
    id: 'calm_oil',
    name: 'Calm Oil',
    rarity: 'common',
    price: 3,
    targetable: 'blind',
    shortDesc: '-20% fish speed and -50% drain for the whole blind',
    rules: [
      {
        id: 'calm_oil_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { speedMult: 0.8, drainMult: 0.75, surgeSpikeMult: 0.7 } }],
      },
    ],
  },
  double_drop: {
    id: 'double_drop',
    name: 'Double Drop',
    rarity: 'rare',
    price: 5,
    targetable: 'cast',
    shortDesc: 'Retriggers your next caught fish once',
    rules: [
      {
        id: 'double_drop_retrigger',
        phase: 'score_fish',
        when: { kind: 'always' },
        ops: [{ op: 'retrigger_fish', count: 1, includeEditionFlat: true }],
      },
    ],
  },
  guild_voucher: {
    id: 'guild_voucher',
    name: 'Guild Voucher',
    rarity: 'uncommon',
    price: 4,
    targetable: 'market',
    shortDesc: '+40% Fish Market prices this visit and +$3 rebate',
    rules: [
      {
        id: 'guild_voucher_market',
        phase: 'market_eval',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'marketPriceMult', delta: 0.4 },
          { op: 'money_add', value: 3 },
        ],
      },
    ],
  },
  tackle_kit: {
    id: 'tackle_kit',
    name: 'Tackle Kit',
    rarity: 'uncommon',
    price: 4,
    targetable: 'instant',
    shortDesc: 'Repairs 35% Line Durability and grants +1 free shop reroll',
    rules: [
      {
        id: 'tackle_kit_repair',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'line_repair', value: 35 },
          { op: 'passive_mod', key: 'freeRerolls', delta: 1 },
        ],
      },
    ],
  },
  ice_pack: {
    id: 'ice_pack',
    name: 'Ice Pack',
    rarity: 'common',
    price: 3,
    targetable: 'market',
    shortDesc: 'Chills your Ice Hold for +25% Fish Market payout and +1 Hold slot this tide',
    rules: [
      {
        id: 'ice_pack_market',
        phase: 'market_eval',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'marketPriceMult', delta: 0.25 },
          { op: 'passive_mod', key: 'iceHoldSlots', delta: 1 },
        ],
      },
    ],
  },
  fillet_knife: {
    id: 'fillet_knife',
    name: 'Fillet Knife',
    rarity: 'uncommon',
    price: 4,
    targetable: 'market',
    shortDesc: 'Converts Chum into $3 each (max $12) and grants a random Bench bait',
    rules: [
      {
        id: 'fillet_knife_convert',
        phase: 'market_eval',
        when: { kind: 'always' },
        ops: [
          { op: 'convert_to', from: 'chum', to: 'money', ratio: 3, cap: 12 },
          { op: 'grant_bait', pool: 'bench' },
        ],
      },
    ],
  },
  polishing_cloth: {
    id: 'polishing_cloth',
    name: 'Polishing Cloth',
    rarity: 'rare',
    price: 5,
    targetable: 'lure',
    shortDesc: 'Cycles a Lure up one Edition tier (Foil -> Holo -> Polychrome)',
    rules: [
      {
        id: 'polishing_cloth_ed',
        phase: 'pre_score_mutate',
        when: { kind: 'always' },
        ops: [{ op: 'force_edition', edition: 'foil', cycle: ['foil', 'holo', 'polychrome'] }],
        tags: ['upgrade_lure_edition'],
      },
    ],
  },
  purifying_salt: {
    id: 'purifying_salt',
    name: 'Purifying Salt',
    rarity: 'rare',
    price: 5,
    targetable: 'instant',
    shortDesc: 'Cleanses 1 Curse and reduces Dread by 15',
    rules: [
      {
        id: 'purifying_salt_cleanse',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'cleanse_curse', count: 1 },
          { op: 'dread_add', value: -15 },
        ],
      },
    ],
  },
  mimic_roe: {
    id: 'mimic_roe',
    name: 'Mimic Roe',
    rarity: 'rare',
    price: 5,
    targetable: 'cast',
    shortDesc: 'Grants Mimic trait to next catch and retriggers your first Lure',
    rules: [
      {
        id: 'mimic_roe_trait',
        phase: 'pre_score_mutate',
        when: { kind: 'always' },
        ops: [{ op: 'grant_trait', trait: 'mimic' }],
      },
      {
        id: 'mimic_roe_retrigger',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [{ op: 'retrigger_slot', target: 'first', count: 1 }],
      },
    ],
  },
  gilded_worm: {
    id: 'gilded_worm',
    name: 'Gilded Worm',
    rarity: 'uncommon',
    price: 4,
    targetable: 'cast',
    shortDesc: 'Next catch is at least Foil and pays +$6',
    rules: [
      {
        id: 'gilded_worm_foil',
        phase: 'pre_score_mutate',
        when: { kind: 'edition', in: ['standard'] },
        ops: [{ op: 'force_edition', edition: 'foil' }],
      },
      {
        id: 'gilded_worm_cash',
        phase: 'score_fish',
        when: { kind: 'always' },
        ops: [{ op: 'money_add', value: 6 }],
      },
    ],
  },
  blood_pact: {
    id: 'blood_pact',
    name: 'Blood Pact',
    rarity: 'rare',
    price: 4,
    targetable: 'blind',
    shortDesc: '×1.5 Mult for the entire blind, but +12 Dread immediately',
    rules: [
      {
        id: 'blood_pact_dread',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'dread_add', value: 12 }],
      },
      {
        id: 'blood_pact_xmult',
        phase: 'score_finisher',
        when: { kind: 'always' },
        ops: [{ op: 'mult_x', value: 1.5 }],
      },
    ],
  },
  corrupt_ichor: {
    id: 'corrupt_ichor',
    name: 'Corrupt Ichor',
    rarity: 'epic',
    price: 6,
    targetable: 'lure',
    shortDesc: 'Corrupts a Lure for ×1.4 Mult power and grants +2 Pearls, but +10 Dread',
    rules: [
      {
        id: 'corrupt_ichor_apply',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'pearl_add', value: 2 },
          { op: 'dread_add', value: 10 },
        ],
        tags: ['corrupt_target_lure'],
      },
      {
        id: 'corrupt_ichor_xmult',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [{ op: 'mult_x', value: 1.4 }],
      },
    ],
  },
  forge_spark: {
    id: 'forge_spark',
    name: 'Forge Spark',
    rarity: 'epic',
    price: 6,
    targetable: 'lure',
    shortDesc: 'Adds +1 Tackle Mod socket (max 3) and boosts scaling value +0.15 on target Lure',
    rules: [
      {
        id: 'forge_spark_scale',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'scale_inc', delta: 0.15 }],
        tags: ['add_lure_socket'],
      },
    ],
  },
  abyssal_bell_toll: {
    id: 'abyssal_bell_toll',
    name: 'Abyssal Bell Toll',
    rarity: 'epic',
    price: 7,
    targetable: 'blind',
    shortDesc: 'Calls the deep this blind: +80 Score and +1 Pearl on Rare+ catches, +8 Dread',
    rules: [
      {
        id: 'abyssal_bell_toll_dread',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'dread_add', value: 8 },
          { op: 'passive_mod', key: 'rarityLuck', delta: 0.6 },
        ],
      },
      {
        id: 'abyssal_bell_toll_score',
        phase: 'score_board',
        when: { kind: 'rarity_at_least', min: 'rare' },
        ops: [
          { op: 'score_add', value: 80 },
          { op: 'pearl_add', value: 1 },
        ],
      },
    ],
  },
};

export const V2_BAIT_LIST: V2BaitDef[] = Object.values(V2_BAIT_BY_ID);
