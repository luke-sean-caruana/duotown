// Complete BAITRO v2 Crew catalog: 12 deckhands across bow, reel, galley, and stern (3 per station).
// Forms 6 symmetric crew pairs with passiveRules, pairRules, and once-per-blind active abilities.

import type { CrewId } from '../types/ids';
import type { CrewDef, CrewStation } from '../types/state';

export const V2_CREW_BY_ID: Record<CrewId, CrewDef> = {
  // =========================================================================
  // BOW (3)
  // =========================================================================
  deck_mira: {
    id: 'deck_mira',
    name: 'Mira Vane',
    station: 'bow',
    cost: 7,
    shortDesc: '+20% Rare+ luck and +30 Score on Head Sweet-Spot casts',
    activeName: "Crow's Nest Call",
    activeDesc: 'Reveals the rarest shadow in the water and guarantees Head Sweet-Spot on your next cast.',
    pairWithId: 'deck_tomas',
    pairBonusDesc: 'With Tomas Hale: +15% Edition chance and +35 Score on Shoreline & Pelagic fish',
    passiveRules: [
      {
        id: 'crew_mira_luck',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'rarityLuck', delta: 0.2 }],
      },
      {
        id: 'crew_mira_spot',
        phase: 'score_board',
        when: { kind: 'flag', key: 'headSweetSpot' },
        ops: [{ op: 'score_add', value: 30 }],
      },
    ],
    pairRules: [
      {
        id: 'crew_mira_pair_ed',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'editionChance', delta: 0.15 }],
      },
      {
        id: 'crew_mira_pair_score',
        phase: 'score_board',
        when: { kind: 'family', in: ['shoreline', 'pelagic'] },
        ops: [{ op: 'score_add', value: 35 }],
      },
    ],
  },
  deck_sable: {
    id: 'deck_sable',
    name: 'Sable Drift',
    station: 'bow',
    cost: 8,
    shortDesc: '+50 Score on Apex or >=15 kg fish; +10% pump gain',
    activeName: 'Iron Cast',
    activeDesc: 'Upgrades your next cast to Trophy ×3 for free.',
    pairWithId: 'deck_bram',
    pairBonusDesc: 'With Bram Kettle: ×1.25 Surge on Armored or >=15 kg catches',
    passiveRules: [
      {
        id: 'crew_sable_score',
        phase: 'score_board',
        when: {
          kind: 'any',
          rules: [
            { kind: 'trait', anyOf: ['apex'] },
            { kind: 'weight', gte: 15 },
          ],
        },
        ops: [{ op: 'score_add', value: 50 }],
      },
      {
        id: 'crew_sable_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { pumpGainMult: 1.1 } }],
      },
    ],
    pairRules: [
      {
        id: 'crew_sable_pair_xmult',
        phase: 'score_board',
        when: {
          kind: 'any',
          rules: [
            { kind: 'trait', anyOf: ['armored'] },
            { kind: 'weight', gte: 15 },
          ],
        },
        ops: [{ op: 'mult_x', value: 1.25 }],
      },
    ],
  },
  deck_nix: {
    id: 'deck_nix',
    name: 'Nix Lantern',
    station: 'bow',
    cost: 7,
    shortDesc: '+35 Score on Biolum/Phantom fish and +0.15s telegraph window',
    activeName: 'Signal Flare',
    activeDesc: 'Clears ink in these waters, widens your lantern against Old Foggy, and grants Biolum to your next catch.',
    pairWithId: 'deck_vesper',
    pairBonusDesc: 'With Vesper Bell: ×1.25 Surge in Abyssal and Astral waters',
    passiveRules: [
      {
        id: 'crew_nix_score',
        phase: 'score_board',
        when: {
          kind: 'any',
          rules: [
            { kind: 'family', in: ['phantom'] },
            { kind: 'trait', anyOf: ['biolum'] },
          ],
        },
        ops: [{ op: 'score_add', value: 35 }],
      },
      {
        id: 'crew_nix_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { telegraphAddSec: 0.15 } }],
      },
    ],
    pairRules: [
      {
        id: 'crew_nix_pair_xmult',
        phase: 'score_board',
        when: { kind: 'water', in: ['abyssal', 'astral'] },
        ops: [{ op: 'mult_x', value: 1.25 }],
      },
    ],
  },

  // =========================================================================
  // REEL (3)
  // =========================================================================
  deck_tomas: {
    id: 'deck_tomas',
    name: 'Tomas Hale',
    station: 'reel',
    cost: 7,
    shortDesc: '+5% sweet zone width and -15% line wear',
    activeName: 'Double Crank',
    activeDesc: 'Boosts reel progress by +25% and freezes line drain for 2 seconds. In a boss duel, fills a quarter of the goal.',
    pairWithId: 'deck_mira',
    pairBonusDesc: 'With Mira Vane: +3 Surge per sweet-zone streak (max +15)',
    passiveRules: [
      {
        id: 'crew_tomas_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { sweetZoneAdd: 0.05 } }],
      },
      {
        id: 'crew_tomas_wear',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'lineWearMult', delta: 0.85, mode: 'mult' }],
      },
    ],
    pairRules: [
      {
        id: 'crew_tomas_pair_streak',
        phase: 'score_board',
        when: { kind: 'always' },
        ops: [{ op: 'mult_add', value: { base: 0, per: 'sweetStreak', factor: 3, floor: 0, cap: 15 } }],
      },
    ],
  },
  deck_bram: {
    id: 'deck_bram',
    name: 'Bram Kettle',
    station: 'reel',
    cost: 8,
    shortDesc: 'Snag-immune while reeling and +15 Score per socketed Tackle Mod',
    activeName: 'Quick Splice',
    activeDesc: 'Repairs 20% Line Durability mid-stretch.',
    pairWithId: 'deck_sable',
    pairBonusDesc: 'With Sable Drift: +0.25s telegraph window and +15% fatigue drain on fish',
    passiveRules: [
      {
        id: 'crew_bram_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { snagImmune: true } }],
      },
      {
        id: 'crew_bram_mods',
        phase: 'score_board',
        when: { kind: 'always' },
        ops: [{ op: 'score_add', value: { base: 0, per: 'modCount', factor: 15, floor: 0, cap: 180 } }],
      },
    ],
    pairRules: [
      {
        id: 'crew_bram_pair_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { telegraphAddSec: 0.25, fatigueGainMult: 1.15 } }],
      },
    ],
  },
  deck_kora: {
    id: 'deck_kora',
    name: 'Kora Coil',
    station: 'reel',
    cost: 9,
    shortDesc: '+6 Surge on Electric/Tidal fish and +15% pump gain',
    activeName: 'Static Surge',
    activeDesc: 'Stuns the hooked fish for 2.5 seconds, or erases one mistake in a boss duel. Grants Electric trait to the catch.',
    pairWithId: 'deck_hexe',
    pairBonusDesc: 'With Hexe Marrow: Retriggers your first Lure once on Rare+ catches',
    passiveRules: [
      {
        id: 'crew_kora_mult',
        phase: 'score_board',
        when: { kind: 'trait', anyOf: ['electric', 'tidal'] },
        ops: [{ op: 'mult_add', value: 6 }],
      },
      {
        id: 'crew_kora_phys',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { pumpGainMult: 1.15 } }],
      },
    ],
    pairRules: [
      {
        id: 'crew_kora_pair_retrigger',
        phase: 'score_board',
        when: { kind: 'rarity_at_least', min: 'rare' },
        ops: [{ op: 'retrigger_slot', target: 'first', count: 1 }],
      },
    ],
  },

  // =========================================================================
  // GALLEY (3)
  // =========================================================================
  deck_pip: {
    id: 'deck_pip',
    name: 'Pip Crumb',
    station: 'galley',
    cost: 6,
    shortDesc: '+1 starting Chum each stretch; +$1 per catch while holding Chum',
    activeName: 'Bucket Toss',
    activeDesc: 'Adds +2 Chum immediately and boosts Rare+ luck on your next cast.',
    pairWithId: 'deck_olga',
    pairBonusDesc: 'With Olga Brine: +20% Fish Market sell prices',
    passiveRules: [
      {
        id: 'crew_pip_chum',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'startingChum', delta: 1 }],
      },
      {
        id: 'crew_pip_cash',
        phase: 'score_board',
        when: { kind: 'stat_cmp', metric: 'chum', op: '>=', value: 1 },
        ops: [{ op: 'money_add', value: 1 }],
      },
    ],
    pairRules: [
      {
        id: 'crew_pip_pair_market',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'marketPriceMult', delta: 0.2 }],
      },
    ],
  },
  deck_olga: {
    id: 'deck_olga',
    name: 'Olga Brine',
    station: 'galley',
    cost: 7,
    shortDesc: '+1 Ice Hold slot and +15% Fish Market prices',
    activeName: 'Salt Cure',
    activeDesc: 'Marks your current Livewell fish as Ice-Packed and pays +$3 immediately.',
    pairWithId: 'deck_pip',
    pairBonusDesc: 'With Pip Crumb: +$2 on every Crustacean, Reef, or Shoreline catch',
    passiveRules: [
      {
        id: 'crew_olga_hold',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'iceHoldSlots', delta: 1 },
          { op: 'passive_mod', key: 'marketPriceMult', delta: 0.15 },
        ],
      },
    ],
    pairRules: [
      {
        id: 'crew_olga_pair_cash',
        phase: 'score_board',
        when: { kind: 'family', in: ['crustacean', 'reef', 'shoreline'] },
        ops: [{ op: 'money_add', value: 2 }],
      },
    ],
  },
  deck_gideon: {
    id: 'deck_gideon',
    name: 'Gideon Scale',
    station: 'galley',
    cost: 8,
    shortDesc: '+1 free shop reroll and 10% shop discount',
    activeName: 'Ledger Trim',
    activeDesc: 'Converts 1 Chum into $4 and repairs 10% Line Durability.',
    pairWithId: 'deck_barnabas',
    pairBonusDesc: 'With Barnabas Rook: +$5 interest cap and +1 Pearl on Epic+ catches',
    passiveRules: [
      {
        id: 'crew_gideon_shop',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [
          { op: 'passive_mod', key: 'freeRerolls', delta: 1 },
          { op: 'passive_mod', key: 'shopDiscountPct', delta: 0.1 },
        ],
      },
    ],
    pairRules: [
      {
        id: 'crew_gideon_pair_cap',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'interestCap', delta: 5 }],
      },
      {
        id: 'crew_gideon_pair_pearl',
        phase: 'score_board',
        when: { kind: 'rarity_at_least', min: 'epic' },
        ops: [{ op: 'pearl_add', value: 1 }],
      },
    ],
  },

  // =========================================================================
  // STERN (3)
  // =========================================================================
  deck_vesper: {
    id: 'deck_vesper',
    name: 'Vesper Bell',
    station: 'stern',
    cost: 8,
    shortDesc: '-20% Dread gain and +8 Surge on Deepwater or Phantom fish',
    activeName: 'Toll the Deep',
    activeDesc: 'Reduces Dread by 10 and makes your next catch an Echo cast.',
    pairWithId: 'deck_nix',
    pairBonusDesc: 'With Nix Lantern: ×1.2 Surge while Dread is below 50',
    passiveRules: [
      {
        id: 'crew_vesper_dread',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'dreadGainMult', delta: 0.8, mode: 'mult' }],
      },
      {
        id: 'crew_vesper_mult',
        phase: 'score_board',
        when: { kind: 'family', in: ['deepwater', 'phantom'] },
        ops: [{ op: 'mult_add', value: 8 }],
      },
    ],
    pairRules: [
      {
        id: 'crew_vesper_pair_xmult',
        phase: 'score_board',
        when: { kind: 'stat_cmp', metric: 'dread', op: '<=', value: 49 },
        ops: [{ op: 'mult_x', value: 1.2 }],
      },
    ],
  },
  deck_hexe: {
    id: 'deck_hexe',
    name: 'Hexe Marrow',
    station: 'stern',
    cost: 9,
    shortDesc: '+6 Surge per Curse or Cursed Lure; dampens Curse penalties by 25%',
    activeName: 'Hex Stitch',
    activeDesc: 'Doubles a random Cursed Lure trigger on your next catch (+5 Dread).',
    pairWithId: 'deck_kora',
    pairBonusDesc: 'With Kora Coil: ×1.3 Surge on Epic, Legendary and Mythic fish',
    passiveRules: [
      {
        id: 'crew_hexe_dampen',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'curseDampenPct', delta: 0.25 }],
      },
      {
        id: 'crew_hexe_mult',
        phase: 'score_board',
        when: { kind: 'always' },
        ops: [
          { op: 'mult_add', value: { base: 0, per: 'curseCount', factor: 6, floor: 0, cap: 24 } },
          { op: 'mult_add', value: { base: 0, per: 'cursedLureCount', factor: 6, floor: 0, cap: 24 } },
        ],
      },
    ],
    pairRules: [
      {
        id: 'crew_hexe_pair_xmult',
        phase: 'score_board',
        when: { kind: 'rarity_at_least', min: 'epic' },
        ops: [{ op: 'mult_x', value: 1.3 }],
      },
    ],
  },
  deck_barnabas: {
    id: 'deck_barnabas',
    name: 'Barnabas Rook',
    station: 'stern',
    cost: 9,
    shortDesc: '+1 Max Cast and ×1.15 Surge on your final cast',
    activeName: 'All Hands',
    activeDesc: 'Grants +1 bonus Cast in these waters.',
    pairWithId: 'deck_gideon',
    pairBonusDesc: 'With Gideon Scale: ×1.25 Surge when you hold $20 or more',
    passiveRules: [
      {
        id: 'crew_barnabas_casts',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'maxCasts', delta: 1 }],
      },
      {
        id: 'crew_barnabas_last',
        phase: 'score_board',
        when: { kind: 'cast_index', isLast: true },
        ops: [{ op: 'mult_x', value: 1.15 }],
      },
    ],
    pairRules: [
      {
        id: 'crew_barnabas_pair_xmult',
        phase: 'score_board',
        when: { kind: 'stat_cmp', metric: 'money', op: '>=', value: 20 },
        ops: [{ op: 'mult_x', value: 1.25 }],
      },
    ],
  },
};

export const V2_CREW_LIST: CrewDef[] = Object.values(V2_CREW_BY_ID);

export const V2_CREW_BY_STATION: Record<CrewStation, CrewDef[]> = {
  bow: V2_CREW_LIST.filter((c) => c.station === 'bow'),
  reel: V2_CREW_LIST.filter((c) => c.station === 'reel'),
  galley: V2_CREW_LIST.filter((c) => c.station === 'galley'),
  stern: V2_CREW_LIST.filter((c) => c.station === 'stern'),
};
