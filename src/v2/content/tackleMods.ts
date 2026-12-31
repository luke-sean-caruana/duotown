// Complete BAITRO v2 Tackle Mod catalog: 24 socketable mods (8 hooks, 8 sinkers, 8 coatings).

import type { TackleModId, TackleModKind } from '../types/ids';
import type { TackleModDef } from '../types/state';

export const V2_TACKLE_MOD_BY_ID: Record<TackleModId, TackleModDef> = {
  // =========================================================================
  // 8 HOOKS
  // =========================================================================
  hook_barbed: {
    id: 'hook_barbed',
    name: 'Barbed Hook',
    kind: 'hook',
    rarity: 'common',
    price: 4,
    shortDesc: '+25 Score and -20% wrong-pump slip while reeling',
    rules: [
      {
        id: 'hook_barbed_score',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [{ op: 'score_add', value: 25 }],
      },
      {
        id: 'hook_barbed_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { wrongPumpSlipMult: 0.8 } }],
      },
    ],
  },
  hook_treble: {
    id: 'hook_treble',
    name: 'Treble Hook',
    kind: 'hook',
    rarity: 'uncommon',
    price: 5,
    shortDesc: '+5 Surge; +20 Score on Schooling fish',
    rules: [
      {
        id: 'hook_treble_mult',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [{ op: 'mult_add', value: 5 }],
      },
      {
        id: 'hook_treble_school',
        phase: 'score_lure',
        when: { kind: 'trait', anyOf: ['schooling'] },
        ops: [{ op: 'score_add', value: 20 }],
      },
    ],
  },
  hook_circle: {
    id: 'hook_circle',
    name: 'Circle Hook',
    kind: 'hook',
    rarity: 'common',
    price: 4,
    shortDesc: '+4% sweet zone width and -10% line wear',
    rules: [
      {
        id: 'hook_circle_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { sweetZoneAdd: 0.04 } }],
      },
      {
        id: 'hook_circle_wear',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'lineWearMult', delta: 0.9, mode: 'mult' }],
      },
    ],
  },
  hook_j_sharp: {
    id: 'hook_j_sharp',
    name: 'J-Sharp Hook',
    kind: 'hook',
    rarity: 'uncommon',
    price: 6,
    shortDesc: '+45 Score on Perfect Hook or Head Sweet-Spot',
    rules: [
      {
        id: 'hook_j_sharp_score',
        phase: 'score_lure',
        when: {
          kind: 'any',
          rules: [
            { kind: 'flag', key: 'perfectHook' },
            { kind: 'flag', key: 'headSweetSpot' },
          ],
        },
        ops: [{ op: 'score_add', value: 45 }],
      },
    ],
  },
  hook_gold_eyed: {
    id: 'hook_gold_eyed',
    name: 'Gold-Eyed Hook',
    kind: 'hook',
    rarity: 'rare',
    price: 7,
    shortDesc: '+$2 on Uncommon or better catches',
    rules: [
      {
        id: 'hook_gold_eyed_cash',
        phase: 'score_lure',
        when: { kind: 'rarity_at_least', min: 'uncommon' },
        ops: [{ op: 'money_add', value: 2 }],
      },
    ],
  },
  hook_spectral: {
    id: 'hook_spectral',
    name: 'Spectral Hook',
    kind: 'hook',
    rarity: 'epic',
    price: 8,
    shortDesc: 'Grants Spectral trait; ×1.2 Surge on Phantom or Spectral fish',
    rules: [
      {
        id: 'hook_spectral_trait',
        phase: 'pre_score_mutate',
        when: { kind: 'always' },
        ops: [{ op: 'grant_trait', trait: 'spectral' }],
      },
      {
        id: 'hook_spectral_xmult',
        phase: 'score_lure',
        when: {
          kind: 'any',
          rules: [
            { kind: 'family', in: ['phantom'] },
            { kind: 'trait', anyOf: ['spectral'] },
          ],
        },
        ops: [{ op: 'mult_x', value: 1.2 }],
      },
    ],
  },
  hook_harpoon_tip: {
    id: 'hook_harpoon_tip',
    name: 'Harpoon Tip',
    kind: 'hook',
    rarity: 'epic',
    price: 9,
    shortDesc: '×1.25 Surge on Apex fish or >=20 kg catches; +15% pump gain',
    rules: [
      {
        id: 'hook_harpoon_xmult',
        phase: 'score_lure',
        when: {
          kind: 'any',
          rules: [
            { kind: 'trait', anyOf: ['apex'] },
            { kind: 'weight', gte: 20 },
          ],
        },
        ops: [{ op: 'mult_x', value: 1.25 }],
      },
      {
        id: 'hook_harpoon_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { pumpGainMult: 1.15 } }],
      },
    ],
  },
  hook_cursed_claw: {
    id: 'hook_cursed_claw',
    name: 'Cursed Claw',
    kind: 'hook',
    rarity: 'rare',
    price: 6,
    isCursed: true,
    shortDesc: '×1.35 Surge on all catches, but +3 Dread per catch',
    rules: [
      {
        id: 'hook_cursed_claw_xmult',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [
          { op: 'mult_x', value: 1.35 },
          { op: 'dread_add', value: 3 },
        ],
      },
    ],
  },

  // =========================================================================
  // 8 SINKERS
  // =========================================================================
  sink_split_shot: {
    id: 'sink_split_shot',
    name: 'Split-Shot Sinker',
    kind: 'sinker',
    rarity: 'common',
    price: 3,
    shortDesc: '+20 Score and -10% fish speed while reeling',
    rules: [
      {
        id: 'sink_split_shot_score',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [{ op: 'score_add', value: 20 }],
      },
      {
        id: 'sink_split_shot_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { speedMult: 0.9 } }],
      },
    ],
  },
  sink_pyramid: {
    id: 'sink_pyramid',
    name: 'Pyramid Sinker',
    kind: 'sinker',
    rarity: 'uncommon',
    price: 5,
    shortDesc: 'Reduces undertow drain and +35 Score in Saltwater or Abyssal',
    rules: [
      {
        id: 'sink_pyramid_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { undertowDrainAdd: -0.05 } }],
      },
      {
        id: 'sink_pyramid_score',
        phase: 'score_lure',
        when: { kind: 'water', in: ['saltwater', 'abyssal'] },
        ops: [{ op: 'score_add', value: 35 }],
      },
    ],
  },
  sink_drop_lead: {
    id: 'sink_drop_lead',
    name: 'Drop-Lead Sinker',
    kind: 'sinker',
    rarity: 'uncommon',
    price: 5,
    shortDesc: '+3 Score per kg (max +75)',
    rules: [
      {
        id: 'sink_drop_lead_weight',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [{ op: 'score_add', value: { base: 0, per: 'weightKg', factor: 3, floor: 1, cap: 75 } }],
      },
    ],
  },
  sink_bell: {
    id: 'sink_bell',
    name: 'Bell Sinker',
    kind: 'sinker',
    rarity: 'rare',
    price: 6,
    shortDesc: '+6 Surge on Deepwater fish; +0.15s telegraph window',
    rules: [
      {
        id: 'sink_bell_mult',
        phase: 'score_lure',
        when: { kind: 'family', in: ['deepwater'] },
        ops: [{ op: 'mult_add', value: 6 }],
      },
      {
        id: 'sink_bell_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { telegraphAddSec: 0.15 } }],
      },
    ],
  },
  sink_gyro: {
    id: 'sink_gyro',
    name: 'Gyro Sinker',
    kind: 'sinker',
    rarity: 'rare',
    price: 7,
    shortDesc: '+20% switch interval and +4% sweet zone width',
    rules: [
      {
        id: 'sink_gyro_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { switchIntervalMult: 1.2, sweetZoneAdd: 0.04 } }],
      },
    ],
  },
  sink_tungsten: {
    id: 'sink_tungsten',
    name: 'Tungsten Weight',
    kind: 'sinker',
    rarity: 'epic',
    price: 8,
    shortDesc: 'Snag-immune while reeling and +50 Score on Armored fish',
    rules: [
      {
        id: 'sink_tungsten_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { snagImmune: true } }],
      },
      {
        id: 'sink_tungsten_score',
        phase: 'score_lure',
        when: { kind: 'trait', anyOf: ['armored'] },
        ops: [{ op: 'score_add', value: 50 }],
      },
    ],
  },
  sink_buoy_float: {
    id: 'sink_buoy_float',
    name: 'Buoy Float',
    kind: 'sinker',
    rarity: 'uncommon',
    price: 5,
    shortDesc: '-20% reel drain and +35 Score on Shoreline or Pelagic fish',
    rules: [
      {
        id: 'sink_buoy_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { drainMult: 0.8 } }],
      },
      {
        id: 'sink_buoy_score',
        phase: 'score_lure',
        when: { kind: 'family', in: ['shoreline', 'pelagic'] },
        ops: [{ op: 'score_add', value: 35 }],
      },
    ],
  },
  sink_abyss_ball: {
    id: 'sink_abyss_ball',
    name: 'Abyss Ball',
    kind: 'sinker',
    rarity: 'epic',
    price: 8,
    isCursed: true,
    shortDesc: '+110 Score in Abyssal or Astral water, but +15% drain and +2 Dread per catch',
    rules: [
      {
        id: 'sink_abyss_ball_score',
        phase: 'score_lure',
        when: { kind: 'water', in: ['abyssal', 'astral'] },
        ops: [{ op: 'score_add', value: 110 }],
      },
      {
        id: 'sink_abyss_ball_dread',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [{ op: 'dread_add', value: 2 }],
      },
      {
        id: 'sink_abyss_ball_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { drainMult: 1.15 } }],
      },
    ],
  },

  // =========================================================================
  // 8 COATINGS
  // =========================================================================
  coat_glitter: {
    id: 'coat_glitter',
    name: 'Glitter Coat',
    kind: 'coating',
    rarity: 'common',
    price: 4,
    shortDesc: '+10% Edition chance and +25 Score on Edition fish',
    rules: [
      {
        id: 'coat_glitter_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'editionChance', delta: 0.1 }],
      },
      {
        id: 'coat_glitter_score',
        phase: 'score_lure',
        when: { kind: 'edition', in: ['foil', 'holo', 'polychrome'] },
        ops: [{ op: 'score_add', value: 25 }],
      },
    ],
  },
  coat_scent_oil: {
    id: 'coat_scent_oil',
    name: 'Scent Oil',
    kind: 'coating',
    rarity: 'uncommon',
    price: 5,
    shortDesc: '+20% Rare+ luck and +3 Surge',
    rules: [
      {
        id: 'coat_scent_oil_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'rarityLuck', delta: 0.2 }],
      },
      {
        id: 'coat_scent_oil_mult',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [{ op: 'mult_add', value: 3 }],
      },
    ],
  },
  coat_electric: {
    id: 'coat_electric',
    name: 'Electric Lacquer',
    kind: 'coating',
    rarity: 'rare',
    price: 6,
    shortDesc: 'Grants Electric trait and +7 Surge on Electric fish',
    rules: [
      {
        id: 'coat_electric_trait',
        phase: 'pre_score_mutate',
        when: { kind: 'always' },
        ops: [{ op: 'grant_trait', trait: 'electric' }],
      },
      {
        id: 'coat_electric_mult',
        phase: 'score_lure',
        when: { kind: 'trait', anyOf: ['electric'] },
        ops: [{ op: 'mult_add', value: 7 }],
      },
    ],
  },
  coat_luminescent: {
    id: 'coat_luminescent',
    name: 'Luminescent Paint',
    kind: 'coating',
    rarity: 'uncommon',
    price: 5,
    shortDesc: 'Grants Biolum trait and +45 Score in Abyssal or Brackish water',
    rules: [
      {
        id: 'coat_luminescent_trait',
        phase: 'pre_score_mutate',
        when: { kind: 'always' },
        ops: [{ op: 'grant_trait', trait: 'biolum' }],
      },
      {
        id: 'coat_luminescent_score',
        phase: 'score_lure',
        when: { kind: 'water', in: ['abyssal', 'brackish'] },
        ops: [{ op: 'score_add', value: 45 }],
      },
    ],
  },
  coat_salted: {
    id: 'coat_salted',
    name: 'Salted Wax',
    kind: 'coating',
    rarity: 'common',
    price: 4,
    shortDesc: '+15% Fish Market prices and +$1 per catch',
    rules: [
      {
        id: 'coat_salted_passive',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'marketPriceMult', delta: 0.15 }],
      },
      {
        id: 'coat_salted_cash',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [{ op: 'money_add', value: 1 }],
      },
    ],
  },
  coat_prismatic: {
    id: 'coat_prismatic',
    name: 'Prismatic Foil',
    kind: 'coating',
    rarity: 'epic',
    price: 9,
    shortDesc: '×1.25 Surge on Foil, Holo and Polychrome fish',
    rules: [
      {
        id: 'coat_prismatic_xmult',
        phase: 'score_lure',
        when: { kind: 'edition', in: ['foil', 'holo', 'polychrome'] },
        ops: [{ op: 'mult_x', value: 1.25 }],
      },
    ],
  },
  coat_soul_ash: {
    id: 'coat_soul_ash',
    name: 'Soul Ash Glaze',
    kind: 'coating',
    rarity: 'rare',
    price: 7,
    shortDesc: '-2 Dread per catch and +6 Surge on Phantom fish',
    rules: [
      {
        id: 'coat_soul_ash_dread',
        phase: 'post_catch',
        when: { kind: 'always' },
        ops: [{ op: 'dread_add', value: -2 }],
      },
      {
        id: 'coat_soul_ash_mult',
        phase: 'score_lure',
        when: { kind: 'family', in: ['phantom'] },
        ops: [{ op: 'mult_add', value: 6 }],
      },
    ],
  },
  coat_ichor: {
    id: 'coat_ichor',
    name: 'Abyssal Ichor',
    kind: 'coating',
    rarity: 'epic',
    price: 7,
    isCursed: true,
    shortDesc: '×1.3 Surge on Rare+ fish, but +15% line wear and +3 Dread per catch',
    rules: [
      {
        id: 'coat_ichor_xmult',
        phase: 'score_lure',
        when: { kind: 'rarity_at_least', min: 'rare' },
        ops: [{ op: 'mult_x', value: 1.3 }],
      },
      {
        id: 'coat_ichor_dread',
        phase: 'score_lure',
        when: { kind: 'always' },
        ops: [{ op: 'dread_add', value: 3 }],
      },
      {
        id: 'coat_ichor_wear',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'lineWearMult', delta: 1.15, mode: 'mult' }],
      },
    ],
  },
};

export const V2_TACKLE_MOD_LIST: TackleModDef[] = Object.values(V2_TACKLE_MOD_BY_ID);

export const V2_TACKLE_MODS_BY_KIND: Record<TackleModKind, TackleModDef[]> = {
  hook: V2_TACKLE_MOD_LIST.filter((m) => m.kind === 'hook'),
  sinker: V2_TACKLE_MOD_LIST.filter((m) => m.kind === 'sinker'),
  coating: V2_TACKLE_MOD_LIST.filter((m) => m.kind === 'coating'),
};
