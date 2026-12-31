// Frozen domain IDs for BAITRO II: THE DROWNED LEDGER (v2).
// Preserves all v1 IDs as strict subsets for safe save migration.

import type {
  BaitId as V1BaitId,
  BossRuleId as V1BossRuleId,
  CharmId,
  ComboId,
  Edition,
  FishFamily as V1FishFamily,
  FishSpeciesId as V1FishSpeciesId,
  LureId as V1LureId,
  Rarity,
  ReelBehavior as V1ReelBehavior,
  RodId,
  TideTagId,
} from '../../types/game';
import type { HatId, LocationId as V1LocationId, RelicRodId } from '../../expansion/types';

export type { CharmId, Edition, HatId, Rarity, RelicRodId, RodId, TideTagId };

export type V2ComboId =
  | ComboId
  | 'biolum_harmony'
  | 'spectral_echo'
  | 'apex_chain'
  | 'trait_pack'
  | 'abyssal_tithe';

export type V2FishFamily = V1FishFamily | 'pelagic' | 'phantom';

export type FishTrait =
  | 'schooling'
  | 'armored'
  | 'electric'
  | 'biolum'
  | 'venomous'
  | 'apex'
  | 'mimic'
  | 'tidal'
  | 'spectral';

export type V2ReelBehavior =
  | V1ReelBehavior
  | 'burst'
  | 'pendulum'
  | 'phase_shift'
  | 'surging'
  | 'sinking';

export type V2FishId =
  | V1FishSpeciesId
  // Shoreline (+2)
  | 'reed_pike'
  | 'lantern_dace'
  // Reef (+3)
  | 'sunburst_anemone'
  | 'coral_moray'
  | 'storm_manta'
  // Crustacean (+3)
  | 'hermit_galleon'
  | 'glass_scyllarid'
  | 'titan_barnacle'
  // Deepwater (+3)
  | 'trench_goblin'
  | 'vampire_squid'
  | 'hadal_gulper'
  // Bog (+3)
  | 'leech_violin'
  | 'bog_axolotl'
  | 'moss_coffer'
  // Leviathan (+4)
  | 'ember_serpent'
  | 'iron_behemoth'
  | 'chronos_marlin'
  | 'world_eater_eel'
  // Pelagic (8)
  | 'flying_sardine'
  | 'skipjack_runner'
  | 'gilt_mackerel'
  | 'ribbon_bonito'
  | 'azure_barracuda'
  | 'sailfin_comet'
  | 'bluefin_monarch'
  | 'tempest_albacore'
  // Phantom (8)
  | 'wisp_minnow'
  | 'paper_flounder'
  | 'mirror_tetra'
  | 'fog_lamprey'
  | 'eclipse_ray'
  | 'clockwork_nautilus'
  | 'revenant_orca'
  | 'mirage_leviathan';

export type V2LureId =
  | V1LureId
  // 20 new archetype lures
  | 'slipstream_spoon'
  | 'ectoplasm_bobber'
  | 'spark_plug'
  | 'lantern_cluster'
  | 'carapace_anvil'
  | 'venom_vial'
  | 'pack_whistle'
  | 'apex_fang'
  | 'mirror_spoon'
  | 'socket_wrench'
  | 'empty_tackle_box'
  | 'crew_whistle'
  | 'tide_pendulum'
  | 'barometer_jig'
  | 'market_ticker'
  | 'spectral_anchor'
  | 'headhunter_rig'
  | 'salvage_magnet'
  | 'abyssal_choir'
  | 'sin_eater_jig'
  // 10 Cursed lures
  | 'blood_treble'
  | 'drowned_clock'
  | 'moth_lantern'
  | 'bone_harvester'
  | 'greedy_maw'
  | 'hollow_idol'
  | 'phantom_tether'
  | 'iron_lung_sinker'
  | 'hex_dice'
  | 'void_contract'
  // 10 Mythic Evolved lures
  | 'evo_monolith_lead'
  | 'evo_storm_engine'
  | 'evo_aurora_feather'
  | 'evo_grand_choir'
  | 'evo_sovereign_idol'
  | 'evo_ouroboros_echo'
  | 'evo_kraken_mint'
  | 'evo_astral_compass'
  | 'evo_chronos_rig'
  | 'evo_reaper_maw';

export type V2BaitId =
  | V1BaitId
  | 'glow_paste'
  | 'spark_krill'
  | 'chum_bomb'
  | 'iron_roe'
  | 'wind_shrimp'
  | 'wisp_nectar'
  | 'calm_oil'
  | 'double_drop'
  | 'guild_voucher'
  | 'tackle_kit'
  | 'ice_pack'
  | 'fillet_knife'
  | 'polishing_cloth'
  | 'purifying_salt'
  | 'mimic_roe'
  | 'gilded_worm'
  | 'blood_pact'
  | 'corrupt_ichor'
  | 'forge_spark'
  | 'abyssal_bell_toll';

export type CrewId =
  | 'deck_mira'
  | 'deck_tomas'
  | 'deck_sable'
  | 'deck_bram'
  | 'deck_nix'
  | 'deck_kora'
  | 'deck_pip'
  | 'deck_olga'
  | 'deck_gideon'
  | 'deck_vesper'
  | 'deck_hexe'
  | 'deck_barnabas';

export type TackleModKind = 'hook' | 'sinker' | 'coating';

export type TackleModId =
  // 8 Hooks
  | 'hook_barbed'
  | 'hook_treble'
  | 'hook_circle'
  | 'hook_j_sharp'
  | 'hook_gold_eyed'
  | 'hook_spectral'
  | 'hook_harpoon_tip'
  | 'hook_cursed_claw'
  // 8 Sinkers
  | 'sink_split_shot'
  | 'sink_pyramid'
  | 'sink_drop_lead'
  | 'sink_bell'
  | 'sink_gyro'
  | 'sink_tungsten'
  | 'sink_buoy_float'
  | 'sink_abyss_ball'
  // 8 Coatings
  | 'coat_glitter'
  | 'coat_scent_oil'
  | 'coat_electric'
  | 'coat_luminescent'
  | 'coat_salted'
  | 'coat_prismatic'
  | 'coat_soul_ash'
  | 'coat_ichor';

export type RelicId =
  | 'rel_captains_bunk'
  | 'rel_velvet_tray'
  | 'rel_brass_vise'
  | 'rel_tackle_ledger'
  | 'rel_salted_hull'
  | 'rel_gilded_cleat'
  | 'rel_lucky_albatross'
  | 'rel_echo_bell'
  | 'rel_museum_pass'
  | 'rel_iron_stomach'
  | 'rel_pact_chalice'
  | 'rel_silver_pliers'
  | 'rel_ghost_compass'
  | 'rel_deep_winch'
  | 'rel_chum_engine'
  | 'rel_crown_of_barbs';

export type CurseId =
  | 'cur_rust_lungs'
  | 'cur_thin_twine'
  | 'cur_empty_pockets'
  | 'cur_blind_fog'
  | 'cur_tax_hex'
  | 'cur_dull_foil'
  | 'cur_shallow_curse'
  | 'cur_heavy_tide'
  | 'cur_sinking_heart'
  | 'cur_debtors_oar';

export type AmendmentId =
  | 'pawn_slot'
  | 'ink_in_veins'
  | 'mortgage_tank'
  | 'short_the_tide';

export type V2BossRuleId =
  | V1BossRuleId
  | 'ledger_audit'
  | 'last_light'
  | 'abyssal_angler';

export type MiniBossId =
  | 'mb_gull_gang'
  | 'mb_tollbooth_crab'
  | 'mb_ledger_clerk'
  | 'mb_puddlemoss_eel'
  | 'mb_ghost_trawler'
  | 'mb_bottle_imp'
  | 'mb_diver_dan'
  | 'mb_siren_trio'
  | 'mb_iron_lamprey'
  | 'mb_mirror_carp';

export type V2LocationId = V1LocationId | 'tradewind_blue' | 'drowned_wharf';

export type ActId = 1 | 2 | 3 | 4 | 5;

export type WaterType = 'freshwater' | 'saltwater' | 'brackish' | 'abyssal' | 'astral';

export type TackleSkillId = 'anchor' | 'sonar' | 'harpoon';

export type CreatureMoveKind = 'shock' | 'ink' | 'mimic';

export type NpcId = 'vane' | 'marrow' | 'oona' | 'finch' | 'mags' | 'the_ink';

export type FactionId = 'syndicate' | 'smugglers' | 'choir';

export type EndingId = 'paid_in_full' | 'new_harbormaster' | 'choog_choir' | 'burn_the_ledger';

export type StoryFlag =
  | 'origin_heir'
  | 'origin_diver'
  | 'origin_surveyor'
  | 'origin_broker'
  | 'page_1'
  | 'page_2'
  | 'page_3'
  | 'tagged_fish_kept'
  | 'tagged_fish_burned'
  | 'choir_blessed'
  | 'syndicate_voucher'
  | 'smuggler_debt'
  | 'marrow_cursed_unlocked'
  | 'vane_insulted'
  | 'angler_clues_seen'
  | 'limp_home_used';

export type DreadTier = 0 | 1 | 2 | 3;

export type HeatLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type V2EventId =
  | 'shady_smuggler'
  | 'driftwood_bottle'
  | 'old_mans_wager'
  | 'wishing_well'
  | 'sunken_crate'
  | 'bio_bloom'
  | 'harbor_inspector'
  | 'barnacle_shrine'
  | 'tide_cartographer'
  | 'golden_pelican'
  | 'deep_peddler'
  | 'ghost_wreck'
  | 'tagged_catch'
  | 'three_lanterns'
  | 'marrows_back_drawer'
  | 'the_counterweight'
  | 'mouth_of_the_trench'
  | 'ledgers_margin_offer'
  | 'finch_vault_map'
  | 'salt_chapel_tithe';
