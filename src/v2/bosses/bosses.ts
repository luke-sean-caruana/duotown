// V2 Bosses (all 11 V2BossRuleId), 10 Sea Chart Mini-Bosses, Heat 0..10 modifiers,
// multi-phase Breakbars, Armor Plates, Weak Points, and dynamic taunts.

import { RARITY_ORDER } from '../../data/fish';
import { createDefaultPhysicsMod, mergePhysicsMod } from '../core/modifiers';
import type {
  ActId,
  CreatureMoveKind,
  Edition,
  FishTrait,
  HatId,
  HeatLevel,
  MiniBossId,
  Rarity,
  RelicRodId,
  V2BossRuleId,
  V2FishFamily,
} from '../types/ids';
import type {
  BossFightState,
  BossPhaseSpec,
  ModifierRule,
  PhysicsMod,
} from '../types/state';

export type BossTauntTrigger =
  | 'intro'
  | 'phase_shift'
  | 'armor_break'
  | 'weak_point'
  | 'breakbar_hit'
  | 'line_snap'
  | 'low_casts'
  | 'tax_collected'
  | 'player_ahead'
  | 'victory'
  | 'defeat';

export interface WeakPointRule {
  desc: string;
  families?: V2FishFamily[];
  traits?: FishTrait[];
  minWeightKg?: number;
  editions?: Edition[];
  minRarity?: Rarity;
  requiresPerfectHook?: boolean;
  minParries?: number;
  matchesDecreeFamily?: boolean;
}

export type BossArchetype = 'rival' | 'beast';

export interface V2BossDef {
  id: V2BossRuleId;
  archetype: BossArchetype;
  name: string;
  title: string;
  portraitId: string;
  badgeColor: string;
  minTide: number;
  isStoryFinal?: boolean;
  isSecret?: boolean;
  shortDesc: string;
  mechanicTitle: string;
  mechanicSummary: string;
  dropHatId?: HatId;
  dropRelicRodId?: RelicRodId;
  creatureMoves: CreatureMoveKind[];
  weakPoint: WeakPointRule;
  phases: BossPhaseSpec[];
  rules: ModifierRule[];
  taunts: Record<BossTauntTrigger, string[]>;
}

export interface MiniBossDef {
  id: MiniBossId;
  archetype: BossArchetype;
  name: string;
  title: string;
  actRange: [ActId, ActId];
  shortDesc: string;
  targetScoreMult: number;
  moneyRewardBonus: number;
  pearlRewardBonus: number;
  armorPlates: number;
  armorPctPerPlate: number;
  physicsPatch: Partial<PhysicsMod>;
  creatureMoves: CreatureMoveKind[];
  weakPoint: WeakPointRule;
  rules: ModifierRule[];
  taunts: Record<'intro' | 'weak_point' | 'armor_break' | 'victory' | 'defeat', string>;
}

export interface HeatStepSpec {
  level: Exclude<HeatLevel, 0>;
  name: string;
  desc: string;
  targetScoreMultDelta: number;
  maxLineDurability?: number;
  shopPriceMultDelta?: number;
  debtMultDelta?: number;
  dreadGainMultDelta?: number;
  bonusBossArmorPlates?: number;
  startingMoneyDelta?: number;
  extraBreakbar?: boolean;
  phaseThresholdShift?: number;
  championChanceBonus?: number;
  startingCurses?: number;
  physicsPatch?: Partial<PhysicsMod>;
}

export interface HeatModifiers {
  heat: HeatLevel;
  activeSteps: HeatStepSpec[];
  targetScoreMult: number;
  maxLineDurability: number;
  shopPriceMult: number;
  debtMult: number;
  dreadGainMult: number;
  bonusBossArmorPlates: number;
  startingMoneyDelta: number;
  extraBreakbar: boolean;
  phaseThresholdShift: number;
  championChanceBonus: number;
  startingCurses: number;
  physicsPatch: PhysicsMod;
}

const DECREE_FAMILIES: readonly V2FishFamily[] = [
  'shoreline',
  'reef',
  'crustacean',
  'deepwater',
  'bog',
  'pelagic',
  'phantom',
  'leviathan',
];

const rarityAtLeast = (r: Rarity, min: Rarity): boolean =>
  RARITY_ORDER.indexOf(r) >= RARITY_ORDER.indexOf(min);

// ---------------------------------------------------------------------------
// 11 V2 Boss Definitions (8 V1 Rivals + Tide 9 Vane + Tide 10 Keeper + Secret Angler)
// ---------------------------------------------------------------------------

export const V2_BOSS_LIST: V2BossDef[] = [
  {
    id: 'snag',
    archetype: 'rival',
    name: 'Barnacle Pete',
    title: 'Snagger of the Shallows',
    portraitId: 'boss_barnacle_pete',
    badgeColor: '#a7793f',
    minTide: 1,
    shortDesc: 'Tangles lines with kelp snags and barnacle-plated flanks.',
    mechanicTitle: 'Barnacle Crates',
    mechanicSummary: 'Tighter kelp snag cadence; shattering his barnacle Armor triggers a +15% resolve spike.',
    dropHatId: 'rusty_cap',
    creatureMoves: [],
    weakPoint: {
      desc: 'Shoreline or Crustacean catch (or Perfect Hook) shatters his barnacle crust.',
      families: ['shoreline', 'crustacean'],
      requiresPerfectHook: true,
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Shallow Reef',
        thresholdRatio: 1.0,
        desc: 'Periodic kelp snags lock the line.',
        physicsPatch: { snagIntervalMult: 0.85 },
        armorPlates: 1,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Shoreline, Crustacean, or Perfect Hook',
      },
      {
        phaseIndex: 2,
        name: 'Tangled Pilings',
        thresholdRatio: 0.65,
        desc: 'Snag cadence tightens and fish dart harder.',
        physicsPatch: { snagIntervalMult: 0.72, speedMult: 1.08 },
        armorPlates: 2,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Shoreline, Crustacean, or Perfect Hook',
      },
      {
        phaseIndex: 3,
        name: 'Anchor Reef',
        thresholdRatio: 0.3,
        desc: 'Dense snags and heavier tension drain.',
        physicsPatch: { snagIntervalMult: 0.62, drainMult: 1.12 },
        armorPlates: 2,
        armorPctPerPlate: 0.18,
        weakPointDesc: 'Shoreline, Crustacean, or Perfect Hook',
      },
    ],
    rules: [
      {
        id: 'boss_snag_physics',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { snagIntervalMult: 0.8 } }],
      },
    ],
    taunts: {
      intro: ["Yer line's already tangled, tadpole!"],
      phase_shift: ['Ha! Wrapped right around the pilings!'],
      armor_break: ['Oi! Mind the barnacles, that took me decades!'],
      weak_point: ['Clean slice right through the kelp!'],
      breakbar_hit: ['Hold on, me knot slipped!'],
      line_snap: ['Snap goes the twine! Better buy thicker rope!'],
      low_casts: ['Last couple casts, kid. Dont snag on the dock!'],
      tax_collected: ['Dock toll! Drop a coin in the bucket.'],
      player_ahead: ['Yer pullin faster than me winch can foul!'],
      victory: ['Alright, alright—take the cap and clear my pier!'],
      defeat: ['Told ya the shallows keep what they catch.'],
    },
  },
  {
    id: 'murk',
    archetype: 'rival',
    name: 'Old Foggy',
    title: 'Warden of the Murk',
    portraitId: 'boss_old_foggy',
    badgeColor: '#5c7a4a',
    minTide: 1,
    shortDesc: 'Shrouds shadows in marsh fog and periodic ink wisps.',
    mechanicTitle: 'Marsh Phantom',
    mechanicSummary: 'Sends periodic ink wisps across the lane even at low Tides; Bioluminescent catches and Sonar pierce the murk.',
    dropHatId: 'lantern_beanie',
    dropRelicRodId: 'bog_witch_reed',
    creatureMoves: ['ink'],
    weakPoint: {
      desc: 'Bioluminescent, Bog, or Phantom fish pierce the murk.',
      families: ['bog', 'phantom'],
      traits: ['biolum'],
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Peat Fog',
        thresholdRatio: 1.0,
        desc: 'Shadows dim across the water.',
        physicsPatch: { ghostFlickerAmp: 0.15 },
        armorPlates: 1,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Bog, Phantom, or Biolum trait',
      },
      {
        phaseIndex: 2,
        name: 'Silt Cloud',
        thresholdRatio: 0.65,
        desc: 'Reversals come quicker through the haze.',
        physicsPatch: { ghostFlickerAmp: 0.25, switchIntervalMult: 0.9 },
        armorPlates: 2,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Bog, Phantom, or Biolum trait',
      },
      {
        phaseIndex: 3,
        name: 'Shroud Mire',
        thresholdRatio: 0.3,
        desc: 'Thick murk obscures the lane.',
        physicsPatch: { ghostFlickerAmp: 0.4, speedMult: 1.1 },
        armorPlates: 2,
        armorPctPerPlate: 0.18,
        weakPointDesc: 'Bog, Phantom, or Biolum trait',
      },
    ],
    rules: [
      {
        id: 'boss_murk_physics',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { ghostFlickerAmp: 0.2 } }],
      },
    ],
    taunts: {
      intro: ["Can't hook what you can't see, heh heh."],
      phase_shift: ['Breathe deep—the marsh swallows the lantern!'],
      armor_break: ['Ack! Too bright! Who lit a flare in my bog?!'],
      weak_point: ['That glow cuts right through my silt!'],
      breakbar_hit: ['The fog parted... just for a second!'],
      line_snap: ['Lost it in the reeds, didn’t ya?'],
      low_casts: ['Mist is rising. Only a cast or two left!'],
      tax_collected: ['Swamp tolls are paid in silt and silver.'],
      player_ahead: ['How are you tracking them in this soup?!'],
      victory: ['Fine, fine—take my beanie and follow the lantern!'],
      defeat: ['Swallowed by the bog, just like the rest.'],
    },
  },
  {
    id: 'undertow',
    archetype: 'rival',
    name: 'Riptide Rita',
    title: 'Queen of the Undertow',
    portraitId: 'boss_riptide_rita',
    badgeColor: '#2f7fb8',
    minTide: 2,
    shortDesc: 'Drags lines with relentless undertow and reversing cross-currents.',
    mechanicTitle: 'Reversing Cross-Current Wake',
    mechanicSummary: 'Sweeps a cross-current wake that reverses every 3.5s alongside heavy undertow drag.',
    dropHatId: 'storm_souwester',
    dropRelicRodId: 'clockwork_winch',
    creatureMoves: [],
    weakPoint: {
      desc: 'Pelagic, Tidal, or Reef catches ride her undertow.',
      families: ['pelagic', 'reef'],
      traits: ['tidal'],
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Pulling Tide',
        thresholdRatio: 1.0,
        desc: 'Steady undertow drains reel progress.',
        physicsPatch: { undertowDrainAdd: 2.4 },
        armorPlates: 1,
        armorPctPerPlate: 0.16,
        weakPointDesc: 'Pelagic, Reef, or Tidal trait',
      },
      {
        phaseIndex: 2,
        name: 'Cross-Current',
        thresholdRatio: 0.65,
        desc: 'Undertow strengthens and surges spike.',
        physicsPatch: { undertowDrainAdd: 3.2, surgeSpikeMult: 1.15 },
        armorPlates: 2,
        armorPctPerPlate: 0.16,
        weakPointDesc: 'Pelagic, Reef, or Tidal trait',
      },
      {
        phaseIndex: 3,
        name: 'Maelstrom Lip',
        thresholdRatio: 0.3,
        desc: 'Raging drag threatens every slack moment.',
        physicsPatch: { undertowDrainAdd: 4.0, speedMult: 1.12 },
        armorPlates: 2,
        armorPctPerPlate: 0.2,
        weakPointDesc: 'Pelagic, Reef, or Tidal trait',
      },
    ],
    rules: [
      {
        id: 'boss_undertow_physics',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { undertowDrainAdd: 2.8 } }],
      },
    ],
    taunts: {
      intro: ['Blink and the tide takes your rod, darling.'],
      phase_shift: ['Feel that pull? The whole shelf is sliding out!'],
      armor_break: ['Missed a crest—nice timing, sailor!'],
      weak_point: ['You surfed right up my current!'],
      breakbar_hit: ['Tch! That swell broke against my bow!'],
      line_snap: ['Down to the sandbar goes your tackle!'],
      low_casts: ['Tide is turning fast—last casts!'],
      tax_collected: ['The current always takes a cut.'],
      player_ahead: ['Still standing in this rip? Impressive.'],
      victory: ["You've got sea legs, darling. Keep the sou'wester."],
      defeat: ['Swept clean off the jetty.'],
    },
  },
  {
    id: 'famine',
    archetype: 'rival',
    name: 'Famine Jack',
    title: 'The Empty Net',
    portraitId: 'boss_famine_jack',
    badgeColor: '#c9a24b',
    minTide: 2,
    shortDesc: 'Starves your casts (-1 Max Cast) and punishes bailed casts with hunger drain.',
    mechanicTitle: 'Lean Shoals',
    mechanicSummary: 'Cuts -1 Max Cast; bailing a cast in these waters adds +2 hunger drain on your next reel.',
    dropHatId: 'straw_sunhat',
    creatureMoves: [],
    weakPoint: {
      desc: 'Heavy fish (>= 10 kg) or Schooling catches break his famine.',
      minWeightKg: 10,
      traits: ['schooling'],
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Lean Shoals',
        thresholdRatio: 1.0,
        desc: '1 fewer cast; smaller catches fight lean and fast.',
        physicsPatch: { switchIntervalMult: 0.92 },
        armorPlates: 1,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Weight >= 10 kg or Schooling trait',
      },
      {
        phaseIndex: 2,
        name: 'Hollow Bucket',
        thresholdRatio: 0.65,
        desc: 'Fish fatigue slower when starved.',
        physicsPatch: { fatigueGainMult: 0.88, switchIntervalMult: 0.88 },
        armorPlates: 2,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Weight >= 10 kg or Schooling trait',
      },
      {
        phaseIndex: 3,
        name: 'Last Scrap',
        thresholdRatio: 0.3,
        desc: 'Desperate speed and slippery pumps.',
        physicsPatch: { speedMult: 1.14, wrongPumpSlipMult: 1.25 },
        armorPlates: 2,
        armorPctPerPlate: 0.18,
        weakPointDesc: 'Weight >= 10 kg or Schooling trait',
      },
    ],
    rules: [
      {
        id: 'boss_famine_casts',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'maxCasts', delta: -1 }],
      },
    ],
    taunts: {
      intro: ['I ate the bait. And the bucket.'],
      phase_shift: ['Still hungry! Hope you packed spare casts!'],
      armor_break: ['Oof—now THAT is a proper meal!'],
      weak_point: ['A fat haul like that fills even my net!'],
      breakbar_hit: ['Belly’s full... barely!'],
      line_snap: ['No fish for dinner tonight!'],
      low_casts: ['One cast left? Might as well chew your boots!'],
      tax_collected: ['Taking a bite out of your purse too.'],
      player_ahead: ['Where are you finding all those fish?!'],
      victory: ['Ugh, stuffed. Take the sunhat and leave me be.'],
      defeat: ['Empty net, empty ledger.'],
    },
  },
  {
    id: 'kraken_tax',
    archetype: 'beast',
    name: 'Baron Tentacle',
    title: 'Collector of the Deep',
    portraitId: 'boss_baron_tentacle',
    badgeColor: '#b04ac2',
    minTide: 1,
    shortDesc: 'Charges $1 toll per catch at $5+ and sweeps ink tentacles behind sucker plates.',
    mechanicTitle: 'Sucker Vault & Tentacle Ink',
    mechanicSummary: 'Sweeps tentacle ink across the water and collects a $1 sucker toll on catches while holding $5+.',
    dropHatId: 'gilded_tricorne',
    creatureMoves: ['ink'],
    weakPoint: {
      desc: 'Foil, Holo, or Polychrome catches (or Deepwater) outbid the Baron.',
      editions: ['foil', 'holo', 'polychrome'],
      families: ['deepwater'],
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Toll Gate',
        thresholdRatio: 1.0,
        desc: '$1 catch tax while holding $5+.',
        physicsPatch: { drainMult: 1.04 },
        armorPlates: 2,
        armorPctPerPlate: 0.14,
        weakPointDesc: 'Special Edition or Deepwater fish',
      },
      {
        phaseIndex: 2,
        name: 'Eightfold Audit',
        thresholdRatio: 0.65,
        desc: 'Extra suction slows pumps slightly.',
        physicsPatch: { pumpGainMult: 0.92, speedMult: 1.08 },
        armorPlates: 2,
        armorPctPerPlate: 0.16,
        weakPointDesc: 'Special Edition or Deepwater fish',
      },
      {
        phaseIndex: 3,
        name: 'Vault Grip',
        thresholdRatio: 0.3,
        desc: 'Thick ink and heavy drag.',
        physicsPatch: { drainMult: 1.15, switchIntervalMult: 0.85 },
        armorPlates: 3,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Special Edition or Deepwater fish',
      },
    ],
    rules: [
      {
        id: 'boss_kraken_tax',
        phase: 'score_penalty',
        when: { kind: 'stat_cmp', metric: 'money', op: '>=', value: 5 },
        ops: [{ op: 'money_add', value: -1 }],
      },
    ],
    taunts: {
      intro: ['Eight arms, and every one is in your wallet.'],
      phase_shift: ['Interest compounds, little minnow!'],
      armor_break: ['Unhand my coin-purse!'],
      weak_point: ['Gilded scales! Even I must appraise that!'],
      breakbar_hit: ['My vault door—cracked!'],
      line_snap: ['Confiscated as collateral!'],
      low_casts: ['Pay up before the bell rings!'],
      tax_collected: ['One coin for the Baron. Pleasure doing business.'],
      player_ahead: ['You are ruining my quarterly margin!'],
      victory: ['Fine! Take the tricorne—just stop auditing my tentacles!'],
      defeat: ['Foreclosed on the pier.'],
    },
  },
  {
    id: 'heavy_swell',
    archetype: 'rival',
    name: 'Captain Swellbeard',
    title: 'Terror of the Heavy Swell',
    portraitId: 'boss_swellbeard',
    badgeColor: '#4a64d8',
    minTide: 1,
    shortDesc: 'Narrows the sweet zone and slams rogue rollers after every reversal.',
    mechanicTitle: 'Rogue Roller',
    mechanicSummary: 'Triggers a brief speed surge right after each direction reversal; steady the deck with Brake or Parries.',
    dropHatId: 'diving_helm',
    dropRelicRodId: 'captains_harpoon',
    creatureMoves: [],
    weakPoint: {
      desc: 'Trophy catches (>= 15 kg) or Parries cut straight through the swell.',
      minWeightKg: 15,
      minParries: 1,
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Whitecaps',
        thresholdRatio: 1.0,
        desc: 'Sweet zone narrowed by heavy rollers.',
        physicsPatch: { sweetZoneAdd: -0.05 },
        armorPlates: 2,
        armorPctPerPlate: 0.14,
        weakPointDesc: 'Weight >= 15 kg or >= 1 Parry',
      },
      {
        phaseIndex: 2,
        name: 'Cross-Swell',
        thresholdRatio: 0.65,
        desc: 'Stronger surging spikes across the lane.',
        physicsPatch: { sweetZoneAdd: -0.06, surgeSpikeMult: 1.2 },
        armorPlates: 2,
        armorPctPerPlate: 0.16,
        weakPointDesc: 'Weight >= 15 kg or >= 1 Parry',
      },
      {
        phaseIndex: 3,
        name: 'Rogue Wave',
        thresholdRatio: 0.3,
        desc: 'Relentless swell speed and tight margins.',
        physicsPatch: { sweetZoneAdd: -0.07, speedMult: 1.15, drainMult: 1.12 },
        armorPlates: 3,
        armorPctPerPlate: 0.16,
        weakPointDesc: 'Weight >= 15 kg or >= 1 Parry',
      },
    ],
    rules: [
      {
        id: 'boss_heavy_swell_physics',
        phase: 'reel_physics',
        when: { kind: 'always' },
        ops: [{ op: 'physics_mod', patch: { sweetZoneAdd: -0.06 } }],
      },
    ],
    taunts: {
      intro: ["Call that a fish? I've got bigger in me beard!"],
      phase_shift: ['All hands brace! Swell is doubling!'],
      armor_break: ['Bwahaha! Now THAT broke over the gunwale!'],
      weak_point: ['A proper sea beast! Respect, deckhand!'],
      breakbar_hit: ['Steady! Who loosened the mainmast?!'],
      line_snap: ['Swallowed by a thirty-footer!'],
      low_casts: ['Last wave coming through—hold tight!'],
      tax_collected: ['Salvage rights belong to the Captain!'],
      player_ahead: ['By thunder, ye handle a gale well!'],
      victory: ['Har! Take the diving helm and my harpoon, matey!'],
      defeat: ['Washed overboard with the bait!'],
    },
  },
  {
    id: 'rust_hook',
    archetype: 'rival',
    name: 'Tetanus Ned',
    title: 'The Rusted Hook',
    portraitId: 'boss_tetanus_ned',
    badgeColor: '#c85a32',
    minTide: 3,
    shortDesc: 'Corrodes Surge (×0.75), sparks shock, and wears down your line faster.',
    mechanicTitle: 'Rust Overload',
    mechanicSummary: 'Sparks periodic shock and adds +15% pump heat past 70% heat unless feathered with Brake [Shift].',
    dropHatId: 'tinfoil_bucket',
    creatureMoves: ['shock'],
    weakPoint: {
      desc: 'Armored or Electric catches (or Rare+ editions) resist Ned’s rust.',
      traits: ['armored', 'electric'],
      editions: ['foil', 'holo', 'polychrome'],
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Salt Corrosion',
        thresholdRatio: 1.0,
        desc: 'Catches lose 25% Surge; rusted gear bites back.',
        physicsPatch: { drainMult: 1.06 },
        armorPlates: 2,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Armored/Electric trait or Special Edition',
      },
      {
        phaseIndex: 2,
        name: 'Jagged Barb',
        thresholdRatio: 0.65,
        desc: 'Wrong pumps slip further.',
        physicsPatch: { wrongPumpSlipMult: 1.35, speedMult: 1.1 },
        armorPlates: 2,
        armorPctPerPlate: 0.17,
        weakPointDesc: 'Armored/Electric trait or Special Edition',
      },
      {
        phaseIndex: 3,
        name: 'Scrapstorm',
        thresholdRatio: 0.3,
        desc: 'High tension and rapid turn cadence.',
        physicsPatch: { drainMult: 1.16, switchIntervalMult: 0.85 },
        armorPlates: 3,
        armorPctPerPlate: 0.16,
        weakPointDesc: 'Armored/Electric trait or Special Edition',
      },
    ],
    rules: [
      {
        id: 'boss_rust_hook_mult',
        phase: 'score_penalty',
        when: { kind: 'always' },
        ops: [{ op: 'mult_x', value: 0.75 }],
      },
      {
        id: 'boss_rust_hook_wear',
        phase: 'run_passive',
        when: { kind: 'always' },
        ops: [{ op: 'passive_mod', key: 'lineWearMult', delta: 1.25, mode: 'mult' }],
      },
    ],
    taunts: {
      intro: ['Go on, touch the hook. Best day of my life!'],
      phase_shift: ['Hear that screech? Your swivel is seizing up!'],
      armor_break: ['Clang! Hey, you knocked off my best rust!'],
      weak_point: ['Chrome-plated catch! Rust slides right off it!'],
      breakbar_hit: ['My tetanus charm cracked!'],
      line_snap: ['Frayed clean through! Shoulda oiled it!'],
      low_casts: ['Clock’s ticking, and the salt never sleeps!'],
      tax_collected: ['Scrap fee!'],
      player_ahead: ['Stop polishing your tackle mid-fight!'],
      victory: ['Fine, take the bucket. Keep it dry!'],
      defeat: ['Nothing left but orange dust.'],
    },
  },
  {
    id: 'leviathan',
    archetype: 'beast',
    name: 'Choog Sovereign',
    title: 'Crowned Horror of the Abyss',
    portraitId: 'boss_choog_sovereign',
    badgeColor: '#e23b5a',
    minTide: 4,
    shortDesc: 'Halves Surge on Common/Uncommon catches while elevating Bog & Leviathan tribute (×1.25 Surge).',
    mechanicTitle: 'Swamp Crown Tithe',
    mechanicSummary: 'Curses Common/Uncommon catches (×0.5 Surge) while elevating Bog and Leviathan tribute (×1.25 Surge).',
    dropHatId: 'choog_crown',
    dropRelicRodId: 'prismglass_rod',
    creatureMoves: ['shock', 'ink'],
    weakPoint: {
      desc: 'Rare+ catches, Leviathans, or Bog oddities pierce the Sovereign’s crown.',
      families: ['leviathan', 'bog'],
      minRarity: 'rare',
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Royal Decree',
        thresholdRatio: 1.0,
        desc: 'Common/Uncommon fish score half Surge; Bog & Leviathan tribute surges ×1.25.',
        physicsPatch: { speedMult: 1.06 },
        armorPlates: 2,
        armorPctPerPlate: 0.16,
        weakPointDesc: 'Rare+ rarity, Leviathan, or Bog',
      },
      {
        phaseIndex: 2,
        name: 'Sovereign Choir',
        thresholdRatio: 0.65,
        desc: 'Faster surges and heavier fatigue resistance.',
        physicsPatch: { speedMult: 1.12, fatigueGainMult: 0.85, switchIntervalMult: 0.88 },
        armorPlates: 3,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Rare+ rarity, Leviathan, or Bog',
      },
      {
        phaseIndex: 3,
        name: 'Choog Awakening',
        thresholdRatio: 0.3,
        desc: 'Abyssal pressure across all depths.',
        physicsPatch: { speedMult: 1.18, drainMult: 1.18, undertowDrainAdd: 1.8 },
        armorPlates: 3,
        armorPctPerPlate: 0.18,
        weakPointDesc: 'Rare+ rarity, Leviathan, or Bog',
      },
    ],
    rules: [
      {
        id: 'boss_leviathan_penalty',
        phase: 'score_penalty',
        when: { kind: 'rarity_at_most', max: 'uncommon' },
        ops: [{ op: 'mult_x', value: 0.5 }],
      },
      {
        id: 'boss_leviathan_tribute',
        phase: 'score_finisher',
        when: { kind: 'family', in: ['bog', 'leviathan'] },
        ops: [{ op: 'mult_x', value: 1.25 }],
      },
    ],
    taunts: {
      intro: ['CHOOG. (Kneel.)'],
      phase_shift: ['CHOOOOG! (The trench answers.)'],
      armor_break: ['...Choog?! (A plate shatters.)'],
      weak_point: ['CHOOG! (Worthy tribute!)'],
      breakbar_hit: ['(The crown tilts.)'],
      line_snap: ['CHOOG. (Returned to the dark.)'],
      low_casts: ['(Only echoes remain.)'],
      tax_collected: ['(Tithe claimed.)'],
      player_ahead: ['(The Sovereign regards you with unsettling respect.)'],
      victory: ['CHOOG. (You have earned the crown.)'],
      defeat: ['CHOOG. (Silence.)'],
    },
  },
  {
    id: 'ledger_audit',
    archetype: 'rival',
    name: 'Harbor Comptroller Vane',
    title: 'Tide 9 — The Ledger Audit',
    portraitId: 'boss_vane_audit',
    badgeColor: '#d4a64a',
    minTide: 9,
    isStoryFinal: true,
    shortDesc:
      'Rotates Harbor Decrees, audits Surge bonuses on non-decreed catches, and enforces debt liens across 4 phases.',
    mechanicTitle: 'Contraband Decree',
    mechanicSummary: 'Rotates Harbor Decrees across phases; non-Decree catches strike Audit Armor while Decree catches shred armor for a +15% resolve surge.',
    creatureMoves: ['shock', 'mimic'],
    weakPoint: {
      desc: 'Catching Vane’s active Decree family (or Polychrome) voids his audit seal.',
      matchesDecreeFamily: true,
      editions: ['polychrome'],
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Opening Docket',
        thresholdRatio: 1.0,
        desc: 'Decree rotates; non-decreed catches face 2 plates of audit armor.',
        physicsPatch: { speedMult: 1.08, switchIntervalMult: 0.92 },
        armorPlates: 2,
        armorPctPerPlate: 0.16,
        weakPointDesc: 'Active Decree family or Polychrome',
      },
      {
        phaseIndex: 2,
        name: 'Margin Call',
        thresholdRatio: 0.72,
        desc: 'Faster currents and tighter pump margins.',
        physicsPatch: { speedMult: 1.14, drainMult: 1.12, wrongPumpSlipMult: 1.25 },
        armorPlates: 3,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Active Decree family or Polychrome',
      },
      {
        phaseIndex: 3,
        name: 'Foreclosure Stamp',
        thresholdRatio: 0.42,
        desc: 'Mimic feints and heavy undertow tax every slack moment.',
        physicsPatch: { speedMult: 1.2, undertowDrainAdd: 2.0, switchIntervalMult: 0.85 },
        armorPlates: 3,
        armorPctPerPlate: 0.17,
        weakPointDesc: 'Active Decree family or Polychrome',
      },
      {
        phaseIndex: 4,
        name: 'Final Balance',
        thresholdRatio: 0.18,
        desc: 'Full syndicate pressure; high-heat stamina required.',
        physicsPatch: { speedMult: 1.25, drainMult: 1.22, fatigueGainMult: 0.85 },
        armorPlates: 4,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Active Decree family or Polychrome',
      },
    ],
    rules: [
      {
        id: 'boss_ledger_audit_tax',
        phase: 'score_penalty',
        when: { kind: 'stat_cmp', metric: 'debtOwed', op: '>=', value: 1 },
        ops: [{ op: 'mult_x', value: 0.85 }],
      },
    ],
    taunts: {
      intro: ['Line item by line item, captain. Your boat belongs to the Syndicate by sundown.'],
      phase_shift: ['Amending the manifest! New family quota effective immediately.'],
      armor_break: ['Tch—who signed off on that exemption?!'],
      weak_point: ['Exact manifest match! The seal is voided!'],
      breakbar_hit: ['Audited past the threshold! Hold the stamps!'],
      line_snap: ['Default recorded in red ink.'],
      low_casts: ['Two entries left on the docket before seizure.'],
      tax_collected: ['Syndicate surcharge deducted cleanly.'],
      player_ahead: ['Impossible—your ledger is actually balancing!'],
      victory: ['Paid in full... Take the stamp, then. The harbor remembers.'],
      defeat: ['Foreclosed. Return your license at the gate.'],
    },
  },
  {
    id: 'last_light',
    archetype: 'beast',
    name: 'The Drowned Ledger',
    title: 'Tide 10 — Last Light',
    portraitId: 'boss_last_light',
    badgeColor: '#5eead4',
    minTide: 10,
    isStoryFinal: true,
    shortDesc:
      'The Keeper of the Drowned Ledger cycles the Three Ledger Seals across 4 phases with ink, shock, mimicry, and dread pressure.',
    mechanicTitle: 'Three Ledger Seals',
    mechanicSummary: 'Cycles the Three Seals across phases (Ink → Shock → Mimic → All Seals) with escalating abyssal drain.',
    creatureMoves: ['ink', 'shock', 'mimic'],
    weakPoint: {
      desc: 'Bioluminescent, Spectral, or Rare+ catches (or Parries) rekindle the Keeper’s light.',
      traits: ['biolum', 'spectral'],
      minRarity: 'rare',
      minParries: 1,
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'First Wick',
        thresholdRatio: 1.0,
        desc: 'First Seal (Ink): steady abyssal drag and ink shrouds.',
        physicsPatch: { speedMult: 1.12, undertowDrainAdd: 1.6 },
        armorPlates: 3,
        armorPctPerPlate: 0.14,
        weakPointDesc: 'Biolum/Spectral, Rare+, or >= 1 Parry',
      },
      {
        phaseIndex: 2,
        name: 'Wax & Salt',
        thresholdRatio: 0.72,
        desc: 'Second Seal (Shock): arcing line shocks and quicker reversals.',
        physicsPatch: { speedMult: 1.18, drainMult: 1.1, switchIntervalMult: 0.88, ghostFlickerAmp: 0.25 },
        armorPlates: 3,
        armorPctPerPlate: 0.16,
        weakPointDesc: 'Biolum/Spectral, Rare+, or >= 1 Parry',
      },
      {
        phaseIndex: 3,
        name: 'Gutter Flame',
        thresholdRatio: 0.42,
        desc: 'Third Seal (Mimic): false turns, snags, and heavier abyssal drain.',
        physicsPatch: { speedMult: 1.24, drainMult: 1.18, undertowDrainAdd: 2.0, snagIntervalMult: 0.78 },
        armorPlates: 4,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Biolum/Spectral, Rare+, or >= 1 Parry',
      },
      {
        phaseIndex: 4,
        name: 'Last Light',
        thresholdRatio: 0.18,
        desc: 'All Three Seals break; ink, shock, and mimicry converge in total dark.',
        physicsPatch: { speedMult: 1.3, drainMult: 1.25, undertowDrainAdd: 2.6, fatigueGainMult: 0.82, surgeSpikeMult: 1.2 },
        armorPlates: 4,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Biolum/Spectral, Rare+, or >= 1 Parry',
      },
    ],
    rules: [
      {
        id: 'boss_last_light_dread',
        phase: 'post_catch',
        when: { kind: 'always' },
        ops: [{ op: 'dread_add', value: 4 }],
      },
    ],
    taunts: {
      intro: ['Every name written in salt must eventually be balanced in ink.'],
      phase_shift: ['Another page turns. The lantern dims.'],
      armor_break: ['A wax seal cracks—the old ink bleeds!'],
      weak_point: ['Light from the trench! You remember the surface!'],
      breakbar_hit: ['The binding splits! Keep pulling!'],
      line_snap: ['Your name dries into the margin.'],
      low_casts: ['Only embers in the glass now.'],
      tax_collected: ['The Ledger takes its ink.'],
      player_ahead: ['You are rewriting the final column...'],
      victory: ['The Last Light holds. Burn the page or take the helm—your choice, Keeper.'],
      defeat: ['Darkness closes the ledger.'],
    },
  },
  {
    id: 'abyssal_angler',
    archetype: 'beast',
    name: 'The Angler Below',
    title: 'Secret — Sovereign of the False Sun',
    portraitId: 'boss_abyssal_angler',
    badgeColor: '#ff3870',
    minTide: 10,
    isSecret: true,
    shortDesc:
      'True secret sea monster lurking beneath the Drowned Ledger. Chains mimic feints, piercing deep currents, shock, ink, and 4 thick-plated phases.',
    mechanicTitle: 'False-Sun Ambush',
    mechanicSummary: 'Spawns deceptive mimic feints behind a piercing deep-trench current.',
    creatureMoves: ['mimic', 'shock', 'ink'],
    weakPoint: {
      desc: 'Apex, Spectral, or Polychrome catches (or 2+ Parries) shatter the False Sun.',
      traits: ['apex', 'spectral'],
      editions: ['polychrome'],
      minParries: 2,
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'False Dawn',
        thresholdRatio: 1.0,
        desc: 'Decoy lures and heavy abyssal pull.',
        physicsPatch: { speedMult: 1.18, ghostFlickerAmp: 0.3, undertowDrainAdd: 2.0 },
        armorPlates: 3,
        armorPctPerPlate: 0.16,
        weakPointDesc: 'Apex/Spectral, Polychrome, or >= 2 Parries',
      },
      {
        phaseIndex: 2,
        name: 'Esophagus Trench',
        thresholdRatio: 0.72,
        desc: 'Aggressive snags and rapid reversals.',
        physicsPatch: { speedMult: 1.24, snagIntervalMult: 0.72, switchIntervalMult: 0.82 },
        armorPlates: 4,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Apex/Spectral, Polychrome, or >= 2 Parries',
      },
      {
        phaseIndex: 3,
        name: 'Lure Mimicry',
        thresholdRatio: 0.42,
        desc: 'High drain and intense electric/ink pressure.',
        physicsPatch: { speedMult: 1.3, drainMult: 1.24, fatigueGainMult: 0.8 },
        armorPlates: 4,
        armorPctPerPlate: 0.15,
        weakPointDesc: 'Apex/Spectral, Polychrome, or >= 2 Parries',
      },
      {
        phaseIndex: 4,
        name: 'The Maw Opens',
        thresholdRatio: 0.18,
        desc: 'Full abyssal fury; breaks only to true mastery.',
        physicsPatch: { speedMult: 1.36, drainMult: 1.3, surgeSpikeMult: 1.25, wrongPumpSlipMult: 1.3 },
        armorPlates: 5,
        armorPctPerPlate: 0.12,
        weakPointDesc: 'Apex/Spectral, Polychrome, or >= 2 Parries',
      },
    ],
    rules: [
      {
        id: 'boss_abyssal_angler_dread',
        phase: 'score_penalty',
        when: { kind: 'rarity_at_most', max: 'rare' },
        ops: [{ op: 'mult_x', value: 0.7 }],
      },
    ],
    taunts: {
      intro: ['You followed every page past the edge of the map. Now stare into my lantern.'],
      phase_shift: ['Closer to the teeth, little hook-bearer!'],
      armor_break: ['A rib-plate fractures—warm blood in cold water!'],
      weak_point: ['You struck the lantern-bulb itself!'],
      breakbar_hit: ['The false sun flickers!'],
      line_snap: ['Only the light remains down here.'],
      low_casts: ['One last cast before the trench closes above you.'],
      tax_collected: ['Even the abyss keeps a tally.'],
      player_ahead: ['No angler has ever dragged me toward the surface...'],
      victory: ['The lantern shatters. The truth beneath the harbor is yours.'],
      defeat: ['Drawn down below the last ink line.'],
    },
  },
];

export const V2_BOSS_BY_ID = Object.fromEntries(
  V2_BOSS_LIST.map((b) => [b.id, b]),
) as Record<V2BossRuleId, V2BossDef>;

// ---------------------------------------------------------------------------
// 10 Sea Chart Mini-Boss Elites
// ---------------------------------------------------------------------------

export const MINI_BOSS_LIST: MiniBossDef[] = [
  {
    id: 'mb_gull_gang',
    archetype: 'beast',
    name: 'Gull Gang',
    title: 'Pier Scavengers',
    actRange: [1, 2],
    shortDesc: 'Swarming seabirds harass your cast; fast lateral darts.',
    targetScoreMult: 1.25,
    moneyRewardBonus: 4,
    pearlRewardBonus: 1,
    armorPlates: 1,
    armorPctPerPlate: 0.15,
    physicsPatch: { speedMult: 1.1, switchIntervalMult: 0.9 },
    creatureMoves: [],
    weakPoint: {
      desc: 'Schooling or Pelagic fish scatter the flock.',
      families: ['pelagic'],
      traits: ['schooling'],
    },
    rules: [],
    taunts: {
      intro: 'MINE! MINE! Drop that bait, angler!',
      weak_point: 'Squawk! Too many fins to peck!',
      armor_break: 'Feathers everywhere!',
      victory: 'Fine! Keep the shiny fish, stingy!',
      defeat: 'Dinner time for the flock!',
    },
  },
  {
    id: 'mb_tollbooth_crab',
    archetype: 'beast',
    name: 'Tollbooth Crab',
    title: 'Claw of the Breakwater',
    actRange: [1, 2],
    shortDesc: 'Heavy shell plates block raw score until cracked.',
    targetScoreMult: 1.3,
    moneyRewardBonus: 5,
    pearlRewardBonus: 1,
    armorPlates: 2,
    armorPctPerPlate: 0.18,
    physicsPatch: { drainMult: 1.08, snagIntervalMult: 0.85 },
    creatureMoves: [],
    weakPoint: {
      desc: 'Crustacean catches or Weight >= 8 kg crack his shell.',
      families: ['crustacean'],
      minWeightKg: 8,
    },
    rules: [],
    taunts: {
      intro: 'Exact change or shell-bash. Step up!',
      weak_point: 'CRACK! Hey, watch the carapace!',
      armor_break: 'Chipped my good pincer!',
      victory: 'Gate’s open. Pass through.',
      defeat: 'No toll, no passage!',
    },
  },
  {
    id: 'mb_ledger_clerk',
    archetype: 'rival',
    name: 'Ledger Clerk',
    title: 'Junior Syndicate Auditor',
    actRange: [2, 3],
    shortDesc: 'Taxes standard catches; seeks an audited family match.',
    targetScoreMult: 1.3,
    moneyRewardBonus: 5,
    pearlRewardBonus: 1,
    armorPlates: 2,
    armorPctPerPlate: 0.15,
    physicsPatch: { wrongPumpSlipMult: 1.2 },
    creatureMoves: [],
    weakPoint: {
      desc: 'Decree family or Special Edition bypasses the clerk’s stamp.',
      matchesDecreeFamily: true,
      editions: ['foil', 'holo', 'polychrome'],
    },
    rules: [],
    taunts: {
      intro: 'Papers, catch-slips, and stamp duty, please.',
      weak_point: 'Form 4-B is... actually in order?!',
      armor_break: 'You smudged my carbon copy!',
      victory: 'Approved under protest.',
      defeat: 'Marked delinquent on page twelve.',
    },
  },
  {
    id: 'mb_puddlemoss_eel',
    archetype: 'beast',
    name: 'Puddlemoss Eel',
    title: 'Bog-Spark Stalker',
    actRange: [2, 3],
    shortDesc: 'Lurks in brackish reeds and discharges line shocks.',
    targetScoreMult: 1.35,
    moneyRewardBonus: 6,
    pearlRewardBonus: 2,
    armorPlates: 2,
    armorPctPerPlate: 0.15,
    physicsPatch: { speedMult: 1.12, fatigueGainMult: 0.9 },
    creatureMoves: ['shock'],
    weakPoint: {
      desc: 'Bog or Electric catches ground the eel.',
      families: ['bog'],
      traits: ['electric'],
    },
    rules: [],
    taunts: {
      intro: 'Sss—don’t touch the water when the moss glows!',
      weak_point: 'Grounded! My sparks fizzled out!',
      armor_break: 'Slime shield ruptured!',
      victory: 'Back into the mud I slide...',
      defeat: 'Zapped clean off the bank!',
    },
  },
  {
    id: 'mb_ghost_trawler',
    archetype: 'rival',
    name: 'Ghost Trawler',
    title: 'Wreck of the Pale Hull',
    actRange: [3, 4],
    shortDesc: 'Drags spectral wakes across the lane and shrouds telegraphs.',
    targetScoreMult: 1.35,
    moneyRewardBonus: 6,
    pearlRewardBonus: 2,
    armorPlates: 2,
    armorPctPerPlate: 0.16,
    physicsPatch: { ghostFlickerAmp: 0.3, undertowDrainAdd: 1.6 },
    creatureMoves: ['mimic'],
    weakPoint: {
      desc: 'Phantom or Spectral catches pierce the hull.',
      families: ['phantom'],
      traits: ['spectral'],
    },
    rules: [],
    taunts: {
      intro: 'Nets down! All hands that never returned, haul!',
      weak_point: 'Spirit-hooked! The mist parts!',
      armor_break: 'Timber groans in the fog!',
      victory: 'Cleared the channel... smooth sailing.',
      defeat: 'Another hull for the shoal.',
    },
  },
  {
    id: 'mb_bottle_imp',
    archetype: 'beast',
    name: 'Bottle Imp',
    title: 'Corked Trickster',
    actRange: [2, 4],
    shortDesc: 'Unpredictable erratic shifts and cheeky ink puffs.',
    targetScoreMult: 1.32,
    moneyRewardBonus: 6,
    pearlRewardBonus: 2,
    armorPlates: 2,
    armorPctPerPlate: 0.14,
    physicsPatch: { switchIntervalMult: 0.84, speedMult: 1.1 },
    creatureMoves: ['ink', 'mimic'],
    weakPoint: {
      desc: 'Bioluminescent traits or Foil/Holo/Polychrome catches trap the imp.',
      traits: ['biolum'],
      editions: ['foil', 'holo', 'polychrome'],
    },
    rules: [],
    taunts: {
      intro: 'Uncorked and feeling wicked! Catch me if you can!',
      weak_point: 'Ack! Shiny glass! Put me down!',
      armor_break: 'Cork popped!',
      victory: 'Back in the bottle... for now!',
      defeat: 'Heh! Shoulda left the drift-bottle sealed!',
    },
  },
  {
    id: 'mb_diver_dan',
    archetype: 'rival',
    name: 'Diver Dan',
    title: 'Brass-Helm Salvager',
    actRange: [3, 4],
    shortDesc: 'Heavy diving suit cuts pump progress until armor plates crack.',
    targetScoreMult: 1.38,
    moneyRewardBonus: 7,
    pearlRewardBonus: 2,
    armorPlates: 3,
    armorPctPerPlate: 0.14,
    physicsPatch: { pumpGainMult: 0.9, snagIntervalMult: 0.82 },
    creatureMoves: [],
    weakPoint: {
      desc: 'Deepwater or Armored catches dent his brass helm.',
      families: ['deepwater'],
      traits: ['armored'],
    },
    rules: [],
    taunts: {
      intro: 'Down here, salvage goes to whoever wears the heavier boots!',
      weak_point: 'BONK! Right on the faceplate!',
      armor_break: 'Rivet popped!',
      victory: 'Fair salvage, surface-dweller.',
      defeat: 'Back to the dock with empty hands!',
    },
  },
  {
    id: 'mb_siren_trio',
    archetype: 'beast',
    name: 'Siren Trio',
    title: 'Harmonic Reef Choir',
    actRange: [3, 5],
    shortDesc: 'Three-part mimicry and ink clouds test your parry rhythm.',
    targetScoreMult: 1.4,
    moneyRewardBonus: 7,
    pearlRewardBonus: 2,
    armorPlates: 3,
    armorPctPerPlate: 0.14,
    physicsPatch: { speedMult: 1.15, sweetZoneAdd: -0.03 },
    creatureMoves: ['mimic', 'ink'],
    weakPoint: {
      desc: 'Pelagic, Tidal, or >= 1 Parry breaks their harmony.',
      families: ['pelagic'],
      traits: ['tidal'],
      minParries: 1,
    },
    rules: [],
    taunts: {
      intro: 'Three voices, one hook—guess which chord is real!',
      weak_point: 'Discord! Who missed the cue?!',
      armor_break: 'A harmony note shattered!',
      victory: 'Curtain call... well sung, angler.',
      defeat: 'Lulled right off the rail.',
    },
  },
  {
    id: 'mb_iron_lamprey',
    archetype: 'beast',
    name: 'Iron Lamprey',
    title: 'Hull-Biter of the Trench',
    actRange: [4, 5],
    shortDesc: 'Latches on with high drain and shock discharges.',
    targetScoreMult: 1.42,
    moneyRewardBonus: 8,
    pearlRewardBonus: 3,
    armorPlates: 3,
    armorPctPerPlate: 0.15,
    physicsPatch: { drainMult: 1.18, surgeSpikeMult: 1.18 },
    creatureMoves: ['shock'],
    weakPoint: {
      desc: 'Leviathan, Deepwater, or Weight >= 15 kg prises the lamprey loose.',
      families: ['leviathan', 'deepwater'],
      minWeightKg: 15,
    },
    rules: [],
    taunts: {
      intro: 'Teeth set! Let us see how long your line holds!',
      weak_point: 'Prised clean off the keel!',
      armor_break: 'Iron scale split!',
      victory: 'Released... retreating to the cold shelf.',
      defeat: 'Bled the spool dry!',
    },
  },
  {
    id: 'mb_mirror_carp',
    archetype: 'beast',
    name: 'Mirror Carp',
    title: 'Silver-Foil Illusion',
    actRange: [4, 5],
    shortDesc: 'Mirrors movement with mimic decoys and rapid reversals.',
    targetScoreMult: 1.45,
    moneyRewardBonus: 8,
    pearlRewardBonus: 3,
    armorPlates: 3,
    armorPctPerPlate: 0.15,
    physicsPatch: { speedMult: 1.16, switchIntervalMult: 0.85 },
    creatureMoves: ['mimic'],
    weakPoint: {
      desc: 'Foil/Holo/Polychrome catches or Perfect Hook crack the mirror.',
      editions: ['foil', 'holo', 'polychrome'],
      requiresPerfectHook: true,
    },
    rules: [],
    taunts: {
      intro: 'Pull left, pull right—which reflection is the real fish?',
      weak_point: 'Seven years of luck—for YOU!',
      armor_break: 'Glass splinters in the current!',
      victory: 'The mirror stills. Well read.',
      defeat: 'Chasing shadows in silver water.',
    },
  },
];

export const MINI_BOSS_BY_ID = Object.fromEntries(
  MINI_BOSS_LIST.map((m) => [m.id, m]),
) as Record<MiniBossId, MiniBossDef>;

// ---------------------------------------------------------------------------
// Heat 0..10 Cumulative Modifiers
// ---------------------------------------------------------------------------

export const HEAT_STEPS: readonly HeatStepSpec[] = [
  {
    level: 1,
    name: 'Choppy Ledger',
    desc: '+10% target scores in these waters.',
    targetScoreMultDelta: 0.1,
  },
  {
    level: 2,
    name: 'Frayed Twine',
    desc: 'Max Line Durability reduced from 100 to 80.',
    targetScoreMultDelta: 0.05,
    maxLineDurability: 80,
  },
  {
    level: 3,
    name: 'Tighter Interest',
    desc: 'Shop prices +15% and Tide debt +10%.',
    targetScoreMultDelta: 0.05,
    shopPriceMultDelta: 0.15,
    debtMultDelta: 0.1,
  },
  {
    level: 4,
    name: 'Aggressive Current',
    desc: 'Fish swim +12% faster and reverse 10% sooner.',
    targetScoreMultDelta: 0.05,
    physicsPatch: { speedMult: 1.12, switchIntervalMult: 0.9 },
  },
  {
    level: 5,
    name: 'Reinforced Scales',
    desc: 'Bosses and Mini-Bosses gain +1 Armor Plate.',
    targetScoreMultDelta: 0.05,
    bonusBossArmorPlates: 1,
  },
  {
    level: 6,
    name: 'Heavy Toll',
    desc: 'Dread gain +25% and Tide debt +15% more.',
    targetScoreMultDelta: 0.05,
    dreadGainMultDelta: 0.25,
    debtMultDelta: 0.15,
  },
  {
    level: 7,
    name: 'Restless Waters',
    desc: 'Snag frequency +15% and line drain +10%.',
    targetScoreMultDelta: 0.05,
    physicsPatch: { snagIntervalMult: 0.85, drainMult: 1.1 },
  },
  {
    level: 8,
    name: 'Leaner Hauls',
    desc: 'Start with -$2 and Bosses gain an extra Breakbar.',
    targetScoreMultDelta: 0.1,
    startingMoneyDelta: -2,
    extraBreakbar: true,
  },
  {
    level: 9,
    name: "Vane's Scrutiny",
    desc: 'Boss phase shifts trigger 5% earlier and +15% Champion spawns.',
    targetScoreMultDelta: 0.1,
    phaseThresholdShift: 0.05,
    championChanceBonus: 0.15,
  },
  {
    level: 10,
    name: 'Drowned Pact',
    desc: 'Start with 1 Curse, +20% target score, and apex fish surge (+10% speed).',
    targetScoreMultDelta: 0.2,
    startingCurses: 1,
    physicsPatch: { speedMult: 1.1 },
  },
];

/** Computes cumulative modifiers for Heat `0..10`. */
export function getHeatModifiers(heat: HeatLevel): HeatModifiers {
  const clamped = Math.max(0, Math.min(10, Math.floor(heat))) as HeatLevel;
  const activeSteps = HEAT_STEPS.filter((s) => s.level <= clamped);

  let targetScoreMult = 1;
  let maxLineDurability = 100;
  let shopPriceMult = 1;
  let debtMult = 1;
  let dreadGainMult = 1;
  let bonusBossArmorPlates = 0;
  let startingMoneyDelta = 0;
  let extraBreakbar = false;
  let phaseThresholdShift = 0;
  let championChanceBonus = 0;
  let startingCurses = 0;
  let physicsPatch = createDefaultPhysicsMod();

  for (const step of activeSteps) {
    targetScoreMult += step.targetScoreMultDelta;
    if (step.maxLineDurability !== undefined) {
      maxLineDurability = Math.min(maxLineDurability, step.maxLineDurability);
    }
    shopPriceMult += step.shopPriceMultDelta ?? 0;
    debtMult += step.debtMultDelta ?? 0;
    dreadGainMult += step.dreadGainMultDelta ?? 0;
    bonusBossArmorPlates += step.bonusBossArmorPlates ?? 0;
    startingMoneyDelta += step.startingMoneyDelta ?? 0;
    extraBreakbar = extraBreakbar || Boolean(step.extraBreakbar);
    phaseThresholdShift += step.phaseThresholdShift ?? 0;
    championChanceBonus += step.championChanceBonus ?? 0;
    startingCurses += step.startingCurses ?? 0;
    if (step.physicsPatch) {
      physicsPatch = mergePhysicsMod(physicsPatch, step.physicsPatch);
    }
  }

  return {
    heat: clamped,
    activeSteps,
    targetScoreMult: Math.round(targetScoreMult * 1000) / 1000,
    maxLineDurability,
    shopPriceMult: Math.round(shopPriceMult * 1000) / 1000,
    debtMult: Math.round(debtMult * 1000) / 1000,
    dreadGainMult: Math.round(dreadGainMult * 1000) / 1000,
    bonusBossArmorPlates,
    startingMoneyDelta,
    extraBreakbar,
    phaseThresholdShift: Math.round(phaseThresholdShift * 1000) / 1000,
    championChanceBonus: Math.round(championChanceBonus * 1000) / 1000,
    startingCurses,
    physicsPatch,
  };
}

export function applyHeatToPhysicsMod(base: PhysicsMod, heat: HeatLevel): PhysicsMod {
  const mods = getHeatModifiers(heat);
  return mergePhysicsMod(base, mods.physicsPatch);
}

export function scaleTargetScoreByHeat(baseTarget: number, heat: HeatLevel): number {
  const mods = getHeatModifiers(heat);
  return Math.max(1, Math.round(baseTarget * mods.targetScoreMult));
}

// ---------------------------------------------------------------------------
// Multi-phase Breakbars, Armor Plates, Weak Points, & Taunt State Machine
// ---------------------------------------------------------------------------

function getMiniBossPhase2Patch(mini: MiniBossDef): Partial<PhysicsMod> {
  const startAct = mini.actRange[0];
  if (startAct <= 1) return { speedMult: 1.05, switchIntervalMult: 0.95 };
  if (startAct === 2) return { speedMult: 1.06, drainMult: 1.04, switchIntervalMult: 0.94 };
  if (startAct === 3) return { speedMult: 1.08, drainMult: 1.06, switchIntervalMult: 0.92 };
  return { speedMult: 1.1, drainMult: 1.08, switchIntervalMult: 0.9 };
}

export function getMiniBossPhaseSpecs(mini: MiniBossDef): [BossPhaseSpec, BossPhaseSpec] {
  const phase2Physics = mergePhysicsMod(
    mergePhysicsMod(createDefaultPhysicsMod(), mini.physicsPatch),
    getMiniBossPhase2Patch(mini),
  );
  return [
    {
      phaseIndex: 1,
      name: mini.title,
      thresholdRatio: 1.0,
      desc: mini.shortDesc,
      physicsPatch: { ...mini.physicsPatch },
      armorPlates: mini.armorPlates,
      armorPctPerPlate: mini.armorPctPerPlate,
      weakPointDesc: mini.weakPoint.desc,
    },
    {
      phaseIndex: 2,
      name: `${mini.name} Surge`,
      thresholdRatio: 0.5,
      desc: `${mini.name} escalates with tighter currents and quicker turns.`,
      physicsPatch: phase2Physics,
      armorPlates: mini.armorPlates,
      armorPctPerPlate: mini.armorPctPerPlate,
      weakPointDesc: mini.weakPoint.desc,
    },
  ];
}

function getFightPhases(fight: Pick<BossFightState, 'bossId' | 'miniBossId'>): BossPhaseSpec[] {
  if (fight.miniBossId) return getMiniBossPhaseSpecs(MINI_BOSS_BY_ID[fight.miniBossId]);
  return V2_BOSS_BY_ID[fight.bossId].phases;
}

function getPhaseStartThresholds(
  phases: readonly BossPhaseSpec[],
  maxResolve: number,
  heat: HeatLevel,
): number[] {
  const shift = getHeatModifiers(heat).phaseThresholdShift;
  const thresholds: number[] = [];
  for (let i = 1; i < phases.length; i++) {
    const shiftedRatio = Math.min(0.95, phases[i].thresholdRatio + shift);
    const scoreCap = Math.max(1, Math.round((1 - shiftedRatio) * maxResolve));
    if (thresholds.length === 0 || scoreCap > thresholds[thresholds.length - 1]) {
      thresholds.push(scoreCap);
    }
  }
  return thresholds;
}

export function getActiveBossPhaseSpec(fight: BossFightState): BossPhaseSpec {
  const phases = getFightPhases(fight);
  const idx = Math.max(0, Math.min(phases.length - 1, fight.currentPhaseIndex));
  return phases[idx];
}

export interface EndlessBossScaling {
  tier: number;
  bonusArmorPlates: number;
  physicsPatch: Partial<PhysicsMod>;
  extraMoves: CreatureMoveKind[];
}

/** Milestone Endless scaling for Tide 11+ bosses (never applied to Sea Chart mini-bosses). */
export function getEndlessBossScaling(tide = 0): EndlessBossScaling {
  const t = Math.floor(tide);
  if (t < 11) {
    return { tier: 0, bonusArmorPlates: 0, physicsPatch: {}, extraMoves: [] };
  }
  if (t < 15) {
    return {
      tier: 1,
      bonusArmorPlates: 0,
      physicsPatch: { speedMult: 1.04, drainMult: 1.04 },
      extraMoves: [],
    };
  }
  if (t < 20) {
    return {
      tier: 2,
      bonusArmorPlates: 1,
      physicsPatch: { speedMult: 1.08, drainMult: 1.08, switchIntervalMult: 0.96 },
      extraMoves: ['ink'],
    };
  }
  if (t < 25) {
    return {
      tier: 3,
      bonusArmorPlates: 1,
      physicsPatch: { speedMult: 1.12, drainMult: 1.12, switchIntervalMult: 0.92 },
      extraMoves: ['ink', 'shock'],
    };
  }
  if (t < 30) {
    return {
      tier: 4,
      bonusArmorPlates: 2,
      physicsPatch: { speedMult: 1.16, drainMult: 1.16, switchIntervalMult: 0.88, snagIntervalMult: 0.92 },
      extraMoves: ['ink', 'shock', 'mimic'],
    };
  }
  return {
    tier: 5,
    bonusArmorPlates: 2,
    physicsPatch: { speedMult: 1.22, drainMult: 1.2, switchIntervalMult: 0.85, snagIntervalMult: 0.88 },
    extraMoves: ['ink', 'shock', 'mimic'],
  };
}

export function getEffectiveBossPhysicsMod(
  fight: BossFightState,
  heat: HeatLevel = 0,
  tide?: number,
): PhysicsMod {
  let mod = createDefaultPhysicsMod();
  const phase = getActiveBossPhaseSpec(fight);
  mod = mergePhysicsMod(mod, phase.physicsPatch);
  if (!fight.miniBossId && tide !== undefined && tide >= 11) {
    mod = mergePhysicsMod(mod, getEndlessBossScaling(tide).physicsPatch);
  }
  return applyHeatToPhysicsMod(mod, heat);
}

const LAST_LIGHT_SEAL_MOVES: readonly CreatureMoveKind[][] = [
  ['ink'],
  ['shock'],
  ['mimic'],
  ['ink', 'shock', 'mimic'],
];

export function getEffectiveBossCreatureMoves(
  fight: Pick<BossFightState, 'bossId' | 'miniBossId'> & { currentPhaseIndex?: number },
  tide?: number,
): CreatureMoveKind[] {
  if (fight.miniBossId) {
    return [...MINI_BOSS_BY_ID[fight.miniBossId].creatureMoves];
  }
  const base =
    fight.bossId === 'last_light' && fight.currentPhaseIndex !== undefined
      ? LAST_LIGHT_SEAL_MOVES[Math.max(0, Math.min(LAST_LIGHT_SEAL_MOVES.length - 1, fight.currentPhaseIndex))]
      : V2_BOSS_BY_ID[fight.bossId].creatureMoves;
  const extra = tide !== undefined && tide >= 11 ? getEndlessBossScaling(tide).extraMoves : [];
  return [...new Set([...base, ...extra])];
}

export function getBossTaunt(
  bossId: V2BossRuleId,
  trigger: BossTauntTrigger,
  rng: () => number = Math.random,
): string {
  const pool = V2_BOSS_BY_ID[bossId].taunts[trigger];
  if (!pool || pool.length === 0) return '';
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

function rollDecreeFamily(rng: () => number): V2FishFamily {
  return DECREE_FAMILIES[Math.min(DECREE_FAMILIES.length - 1, Math.floor(rng() * DECREE_FAMILIES.length))];
}

export function createBossFightState(params: {
  bossId: V2BossRuleId;
  miniBossId?: MiniBossId;
  maxResolve: number;
  heat?: HeatLevel;
  tide?: number;
  decreeFamily?: V2FishFamily;
  rng?: () => number;
}): BossFightState {
  const rng = params.rng ?? Math.random;
  const heat = params.heat ?? 0;
  const heatMods = getHeatModifiers(heat);
  const boss = V2_BOSS_BY_ID[params.bossId];
  const mini = params.miniBossId ? MINI_BOSS_BY_ID[params.miniBossId] : null;
  const endlessScaling = mini ? null : getEndlessBossScaling(params.tide);
  const maxResolve = Math.max(100, Math.round(params.maxResolve));

  const phases = mini ? getMiniBossPhaseSpecs(mini) : boss.phases;
  // Build cumulative score breakbar thresholds from phases 2..N.
  const thresholds = getPhaseStartThresholds(phases, maxResolve, heat);
  if (!mini && heatMods.extraBreakbar && thresholds.length > 0 && thresholds[0] > maxResolve * 0.22) {
    thresholds.unshift(Math.max(1, Math.round(maxResolve * 0.18)));
  }

  const phase1 = phases[0];
  const basePlates = mini ? mini.armorPlates : phase1.armorPlates;
  const needsDecree = params.bossId === 'ledger_audit' || params.miniBossId === 'mb_ledger_clerk';

  return {
    bossId: params.bossId,
    miniBossId: params.miniBossId,
    maxResolve,
    currentPhaseIndex: 0,
    breakbarThresholds: thresholds,
    activeBreakbarIndex: 0,
    armorPlatesRemaining: basePlates + heatMods.bonusBossArmorPlates + (endlessScaling?.bonusArmorPlates ?? 0),
    weakPointTriggeredCount: 0,
    championSpawnedInPhase: false,
    grudgeActive: false,
    taxPaidThisBlind: 0,
    currentDecreeFamily: needsDecree ? (params.decreeFamily ?? rollDecreeFamily(rng)) : undefined,
    durabilityLostThisFight: 0,
    lastTaunt: mini ? mini.taunts.intro : getBossTaunt(params.bossId, 'intro', rng),
  };
}

export interface BossCatchContext {
  family: V2FishFamily;
  traits: FishTrait[];
  rarity: Rarity;
  weightKg: number;
  edition: Edition;
  perfectHook?: boolean;
  parryCount?: number;
}

export function checkWeakPointHit(
  rule: WeakPointRule,
  catchInfo: BossCatchContext,
  decreeFamily?: V2FishFamily,
): boolean {
  if (rule.families?.includes(catchInfo.family)) return true;
  if (rule.traits?.some((t) => catchInfo.traits.includes(t))) return true;
  if (rule.editions?.includes(catchInfo.edition)) return true;
  if (rule.minRarity && rarityAtLeast(catchInfo.rarity, rule.minRarity)) return true;
  if (rule.minWeightKg !== undefined && catchInfo.weightKg >= rule.minWeightKg) return true;
  if (rule.requiresPerfectHook && catchInfo.perfectHook) return true;
  if (rule.minParries !== undefined && (catchInfo.parryCount ?? 0) >= rule.minParries) return true;
  if (rule.matchesDecreeFamily && decreeFamily && catchInfo.family === decreeFamily) return true;
  return false;
}

export interface BossCatchHitResult {
  nextFight: BossFightState;
  cappedPoints: number;
  armorBlockedPct: number;
  weakPointHit: boolean;
  brokeArmorPlate: boolean;
  hitBreakbar: boolean;
  phaseChanged: boolean;
  taunt: string | null;
  tauntTrigger: BossTauntTrigger | null;
}

/**
 * Evaluates a catch against boss/mini-boss armor plates, weak points, and breakbars.
 * - Weak Points bypass current armor mitigation and shatter 1 Armor Plate.
 * - Breakbars cap single-catch overflow, advance to the next phase, and refresh phase Armor Plates.
 */
export function evaluateBossCatchHit(
  fight: BossFightState,
  params: {
    currentScore: number;
    rawPoints: number;
    fish: BossCatchContext;
    heat?: HeatLevel;
    tide?: number;
    rng?: () => number;
  },
): BossCatchHitResult {
  const rng = params.rng ?? Math.random;
  const heat = params.heat ?? 0;
  const heatMods = getHeatModifiers(heat);
  const boss = V2_BOSS_BY_ID[fight.bossId];
  const mini = fight.miniBossId ? MINI_BOSS_BY_ID[fight.miniBossId] : null;
  const endlessArmorBonus = mini ? 0 : getEndlessBossScaling(params.tide).bonusArmorPlates;
  const phases = getFightPhases(fight);
  const phaseSpec = getActiveBossPhaseSpec(fight);

  const weakRule = mini ? mini.weakPoint : boss.weakPoint;
  const weakPointHit = checkWeakPointHit(weakRule, params.fish, fight.currentDecreeFamily);

  let armorPlatesRemaining = fight.armorPlatesRemaining;
  let armorBlockedPct = 0;
  let brokeArmorPlate = false;

  const pctPerPlate = mini ? mini.armorPctPerPlate : phaseSpec.armorPctPerPlate;
  if (weakPointHit) {
    if (armorPlatesRemaining > 0) {
      armorPlatesRemaining -= 1;
      brokeArmorPlate = true;
    }
    armorBlockedPct = 0;
  } else if (armorPlatesRemaining > 0) {
    armorBlockedPct = Math.min(0.6, Math.round(armorPlatesRemaining * pctPerPlate * 1000) / 1000);
    // Massive non-weakpoint blows (>= 25% of resolve) still chip 1 plate.
    if (params.rawPoints >= fight.maxResolve * 0.25) {
      armorPlatesRemaining -= 1;
      brokeArmorPlate = true;
    }
  }

  let resolveBonusMult = 1;
  if (!mini && fight.bossId === 'snag' && brokeArmorPlate) {
    resolveBonusMult *= 1.15;
  }
  if (
    !mini &&
    fight.bossId === 'ledger_audit' &&
    Boolean(fight.currentDecreeFamily) &&
    params.fish.family === fight.currentDecreeFamily
  ) {
    resolveBonusMult *= 1.15;
  }

  const afterArmor = Math.max(0, Math.round(params.rawPoints * (1 - armorBlockedPct) * resolveBonusMult));
  let cappedPoints = afterArmor;
  let hitBreakbar = false;
  let phaseChanged = false;
  let activeBreakbarIndex = fight.activeBreakbarIndex;
  let currentPhaseIndex = fight.currentPhaseIndex;
  let championSpawnedInPhase = fight.championSpawnedInPhase;
  let nextDecree = fight.currentDecreeFamily;

  const activeCap = fight.breakbarThresholds[activeBreakbarIndex];
  if (activeCap !== undefined && params.currentScore + afterArmor >= activeCap) {
    const pointsToFirstBar = Math.max(0, activeCap - params.currentScore);
    cappedPoints = pointsToFirstBar;
    hitBreakbar = true;
    activeBreakbarIndex += 1;

    // Allow an unarmored / weak-point-broken or Heat 8+ extra-breakbar massive overshoot catch
    // to carry across at most 2 breakbars with 0.5x spillover above the first breakbar.
    const overflowAboveFirst = afterArmor - pointsToFirstBar;
    const nextCap = fight.breakbarThresholds[activeBreakbarIndex];
    const overshootRef = nextCap ?? fight.maxResolve;
    const canSpillover =
      overflowAboveFirst > 0 &&
      params.rawPoints > overshootRef * 1.5 &&
      (armorPlatesRemaining === 0 || heatMods.extraBreakbar);

    if (canSpillover) {
      const spilled = Math.round(overflowAboveFirst * 0.5);
      const candidateScore = activeCap + spilled;
      if (nextCap !== undefined) {
        if (candidateScore >= nextCap) {
          cappedPoints = Math.max(0, nextCap - params.currentScore);
          activeBreakbarIndex += 1;
        } else {
          cappedPoints = Math.max(0, candidateScore - params.currentScore);
        }
      } else {
        cappedPoints = Math.max(0, candidateScore - params.currentScore);
      }
    }
  }

  // Derive target phase from real phase thresholds so extra breakbars or multi-bar spillovers
  // never shift currentPhaseIndex ahead of or behind phase physics.
  const newScore = params.currentScore + cappedPoints;
  const phaseThresholds = getPhaseStartThresholds(phases, fight.maxResolve, heat);
  let targetPhaseIndex = currentPhaseIndex;
  for (let i = 0; i < phaseThresholds.length; i++) {
    if (newScore >= phaseThresholds[i]) {
      targetPhaseIndex = Math.max(targetPhaseIndex, i + 1);
    }
  }
  targetPhaseIndex = Math.min(phases.length - 1, targetPhaseIndex);

  if (targetPhaseIndex > currentPhaseIndex) {
    currentPhaseIndex = targetPhaseIndex;
    phaseChanged = true;
    championSpawnedInPhase = false;
    const newPhase = phases[currentPhaseIndex];
    armorPlatesRemaining =
      (mini ? mini.armorPlates : newPhase.armorPlates) + heatMods.bonusBossArmorPlates + endlessArmorBonus;
    if (fight.bossId === 'ledger_audit' || fight.miniBossId === 'mb_ledger_clerk') {
      nextDecree = rollDecreeFamily(rng);
    }
  }

  const nextWeakPointCount = fight.weakPointTriggeredCount + (weakPointHit ? 1 : 0);
  const grudgeActive =
    fight.grudgeActive ||
    (brokeArmorPlate && armorPlatesRemaining === 0) ||
    nextWeakPointCount >= 2;

  let tauntTrigger: BossTauntTrigger | null = null;
  let taunt: string | null = null;
  if (phaseChanged) {
    tauntTrigger = 'phase_shift';
    taunt = mini ? mini.taunts.armor_break : getBossTaunt(fight.bossId, 'phase_shift', rng);
  } else if (hitBreakbar) {
    tauntTrigger = 'breakbar_hit';
    taunt = mini ? mini.taunts.armor_break : getBossTaunt(fight.bossId, 'breakbar_hit', rng);
  } else if (weakPointHit) {
    tauntTrigger = 'weak_point';
    taunt = mini ? mini.taunts.weak_point : getBossTaunt(fight.bossId, 'weak_point', rng);
  } else if (brokeArmorPlate) {
    tauntTrigger = 'armor_break';
    taunt = mini ? mini.taunts.armor_break : getBossTaunt(fight.bossId, 'armor_break', rng);
  } else if (!mini && (grudgeActive || newScore >= fight.maxResolve * 0.5) && cappedPoints > 0) {
    tauntTrigger = 'player_ahead';
    taunt = getBossTaunt(fight.bossId, 'player_ahead', rng);
  }

  return {
    nextFight: {
      ...fight,
      currentPhaseIndex,
      activeBreakbarIndex,
      armorPlatesRemaining,
      weakPointTriggeredCount: nextWeakPointCount,
      championSpawnedInPhase,
      grudgeActive,
      currentDecreeFamily: nextDecree,
      lastTaunt: taunt ?? fight.lastTaunt,
    },
    cappedPoints,
    armorBlockedPct,
    weakPointHit,
    brokeArmorPlate,
    hitBreakbar,
    phaseChanged,
    taunt,
    tauntTrigger,
  };
}

/** Updates boss fight state for non-catch dynamic triggers (line snap, low casts, tax, victory/defeat). */
export function applyBossFightEvent(
  fight: BossFightState,
  trigger: BossTauntTrigger,
  extra: {
    durabilityLost?: number;
    taxPaid?: number;
    nextDecreeFamily?: V2FishFamily;
    rng?: () => number;
  } = {},
): BossFightState {
  const taunt = getBossTaunt(fight.bossId, trigger, extra.rng ?? Math.random);
  return {
    ...fight,
    grudgeActive: fight.grudgeActive || trigger === 'line_snap',
    durabilityLostThisFight: fight.durabilityLostThisFight + (extra.durabilityLost ?? 0),
    taxPaidThisBlind: fight.taxPaidThisBlind + (extra.taxPaid ?? 0),
    currentDecreeFamily: extra.nextDecreeFamily ?? fight.currentDecreeFamily,
    lastTaunt: taunt || fight.lastTaunt,
  };
}

const ENDLESS_MILESTONE_BOSSES: Partial<Record<number, V2BossRuleId>> = {
  15: 'leviathan',
  20: 'ledger_audit',
  25: 'last_light',
  30: 'abyssal_angler',
};

/**
 * Returns bosses eligible for a given Tide:
 * - Tides 1..8: standard rivals gated by minTide.
 * - Tide 9: Vane (`ledger_audit`).
 * - Tide 10: The Drowned Ledger (`last_light`), plus secret `abyssal_angler` when unlocked.
 * - Tide 11+ (Endless): iconic rematches pinned at Tides 15/20/25/30; otherwise all 10 non-secret bosses
 *   (plus `abyssal_angler` when `includeSecret` is true).
 */
export function getAvailableBossesForTide(
  tide: number,
  options: { includeSecret?: boolean } = {},
): V2BossDef[] {
  if (tide === 9) return [V2_BOSS_BY_ID.ledger_audit];
  if (tide === 10) {
    return options.includeSecret
      ? [V2_BOSS_BY_ID.last_light, V2_BOSS_BY_ID.abyssal_angler]
      : [V2_BOSS_BY_ID.last_light];
  }
  if (tide >= 11) {
    const milestoneId = ENDLESS_MILESTONE_BOSSES[tide];
    if (milestoneId) return [V2_BOSS_BY_ID[milestoneId]];
    return V2_BOSS_LIST.filter((b) => !b.isSecret || Boolean(options.includeSecret));
  }
  return V2_BOSS_LIST.filter(
    (b) => !b.isStoryFinal && !b.isSecret && b.minTide <= Math.max(1, tide),
  );
}
