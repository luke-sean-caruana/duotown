import type { LureDef, LureId } from '../types/game';

export const LURE_LIST: LureDef[] = [
  // +Score engines
  { id: 'rusty_spoon', name: 'Rusty Spoon', rarity: 'common', price: 4, sellValue: 2, category: 'score', shortDesc: '+30 Score' },
  { id: 'heavy_lead', name: 'Heavy Lead', rarity: 'common', price: 5, sellValue: 2, category: 'score', shortDesc: '+5 Score per kg (max +150)' },
  { id: 'coral_crown', name: 'Coral Crown', rarity: 'common', price: 5, sellValue: 2, category: 'score', shortDesc: '+60 Score on Reef fish' },
  { id: 'abyssal_bell', name: 'Abyssal Bell', rarity: 'uncommon', price: 6, sellValue: 3, category: 'score', shortDesc: '+90 Score on Deepwater fish' },
  { id: 'depth_charge', name: 'Depth Charge', rarity: 'uncommon', price: 6, sellValue: 3, category: 'score', shortDesc: '+60 Score on a ×2 cast, +150 on a ×3 cast' },

  // +Mult engines
  { id: 'ruby_bobber', name: 'Ruby Bobber', rarity: 'common', price: 4, sellValue: 2, category: 'mult', shortDesc: '+4 Surge' },
  { id: 'combo_spinner', name: 'Combo Spinner', rarity: 'uncommon', price: 6, sellValue: 3, category: 'mult', shortDesc: '+8 Surge if the catch triggers a Livewell Combo' },
  { id: 'last_cast_hero', name: 'Last Cast Hero', rarity: 'uncommon', price: 5, sellValue: 2, category: 'mult', shortDesc: '+14 Surge on your final cast' },
  { id: 'oddity_lens', name: 'Oddity Lens', rarity: 'uncommon', price: 5, sellValue: 2, category: 'mult', shortDesc: '+10 Surge on Bog fish' },
  { id: 'power_reel', name: 'Power Reel', rarity: 'rare', price: 7, sellValue: 3, category: 'mult', shortDesc: '+2 Surge per sweet-zone streak (max +16)' },

  // xMult finishers
  { id: 'prism_feather', name: 'Prism Feather', rarity: 'epic', price: 9, sellValue: 4, category: 'scaling', maxScalable: true, shortDesc: 'Gains ×0.1 Surge for every Rare+ fish caught' },
  { id: 'trophy_scale', name: 'Trophy Scale', rarity: 'rare', price: 8, sellValue: 4, category: 'scaling', maxScalable: true, shortDesc: 'Gains ×0.1 Surge for every species weight record this run' },
  { id: 'choog_idol', name: 'Choog Idol', rarity: 'legendary', price: 12, sellValue: 6, category: 'xmult', shortDesc: '×1.5 Surge. Retriggers Epic, Legendary and Mythic fish' },
  { id: 'aquarium_whisperer', name: 'Aquarium Whisperer', rarity: 'epic', price: 9, sellValue: 4, category: 'xmult', shortDesc: '×0.2 more Surge for each fish in your Aquarium' },
  { id: 'gilded_scale', name: 'Gilded Scale', rarity: 'rare', price: 7, sellValue: 3, category: 'xmult', shortDesc: '×1.5 Surge on Foil, Holo and Polychrome fish' },
  { id: 'echo_lure', name: 'Echo Lure', rarity: 'epic', price: 10, sellValue: 5, category: 'xmult', shortDesc: 'Retriggers your first Lure. ×1.25 Surge on Echo casts' },
  { id: 'blueprint_jig', name: 'Blueprint Jig', rarity: 'legendary', price: 12, sellValue: 6, category: 'utility', shortDesc: 'Copies the Lure to its right' },

  // Economy and gacha engines
  { id: 'golden_hook', name: 'Golden Hook', rarity: 'uncommon', price: 6, sellValue: 3, category: 'economy', shortDesc: '+$2 per catch' },
  { id: 'greedy_crab_pot', name: 'Greedy Crab Pot', rarity: 'common', price: 4, sellValue: 2, category: 'economy', shortDesc: '+$3 on Crustaceans' },
  { id: 'chum_bucket', name: 'Chum Bucket', rarity: 'uncommon', price: 6, sellValue: 3, category: 'economy', shortDesc: '+1 Chum each stretch. Catches pay $1 per Chum left (max $3)' },
  { id: 'tax_collector', name: 'Tax Collector', rarity: 'uncommon', price: 6, sellValue: 3, category: 'economy', shortDesc: '+$4 on Epic or better catches' },
  { id: 'pearl_diver', name: 'Pearl Diver', rarity: 'rare', price: 7, sellValue: 3, category: 'economy', shortDesc: '+1 Pearl on Uncommon or better catches' },
  { id: 'mythic_magnet', name: 'Mythic Magnet', rarity: 'epic', price: 9, sellValue: 4, category: 'economy', shortDesc: '+50% Rare+ luck. +1 Pearl on Rare or better catches' },

  // Utility and risk
  { id: 'gamblers_dice', name: "Loaded Bone Dice", rarity: 'rare', price: 7, sellValue: 3, category: 'xmult', shortDesc: '1 in 3 chance of ×3 Surge, otherwise +20 Score' },
  { id: 'lucky_clover', name: 'Lucky Clover', rarity: 'rare', price: 7, sellValue: 3, category: 'utility', shortDesc: 'Doubles lucky chances. +15% edition chance' },
  { id: 'snap_insurance', name: 'Snap Insurance', rarity: 'common', price: 4, sellValue: 2, category: 'utility', shortDesc: 'Saves 1 snapped line per stretch' },
  { id: 'schooling_net', name: 'Schooling Net', rarity: 'rare', price: 7, sellValue: 3, category: 'utility', shortDesc: 'Retriggers Shoreline and Reef fish, with their Foil or Holo bonus' },
  { id: 'bait_hoarder', name: 'Bait Hoarder', rarity: 'uncommon', price: 6, sellValue: 3, category: 'scaling', maxScalable: true, shortDesc: '+2 Surge per Bait held. Gains +3 Surge per Bait used' },
];

export const LURE_BY_ID = Object.fromEntries(LURE_LIST.map((l) => [l.id, l])) as Record<LureId, LureDef>;
