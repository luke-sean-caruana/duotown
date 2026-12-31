// BAITRO II harbor events: 12 upgraded v1 events + 8 story anchor/dynamic events.
// Each choice may be gated by Origin, Dread, Debt or Truth (Ledger pages / clues).
//
// Outcome contract:
// - moneyDelta is net and already includes any upfront cost (same as v1).
// - sellLeftmostLureDouble sale value is NOT in moneyDelta; the applier adds it.
// - grantAmendment hands the AmendmentDef to the engine, which applies its own
//   dreadCost/debtRelief/cashGain. Outcomes never double-count those numbers.
// - dreadDelta is raw; the engine applies dreadGainMult before committing.

import type {
  ActId,
  AmendmentId,
  CurseId,
  FactionId,
  NpcId,
  RelicId,
  RodId,
  StoryFlag,
  V2EventId,
} from '../types/ids';
import type { NarrativeRunState, V2ActiveEventState, V2EventChoiceView, V2RunState } from '../types/state';
import { actForTide } from './campaign';
import { clampDread, dreadTierFor, hashText, mutateByDread, NPCS } from './npcs';

// ---------------------------------------------------------------------------
// Contracts
// ---------------------------------------------------------------------------

export interface V2EventContext {
  tide: number;
  originId: RodId;
  money: number;
  pearls: number;
  dread: number;
  debtPrincipal: number;
  lineDurability: number;
  lureCount: number;
  lureSlots: number;
  baitCount: number;
  baitSlots: number;
  curseCount: number;
  hasNextCastPoly: boolean;
  flags: StoryFlag[];
  factionStanding: Record<FactionId, number>;
  seenEventIds: V2EventId[];
  queuedFollowupEventIds: V2EventId[];
}

export interface V2EventOutcome {
  summary: string;
  moneyDelta?: number;
  pearlDelta?: number;
  chumDelta?: number;
  lineDelta?: number;
  dreadDelta?: number;
  debtDelta?: number;
  addFlags?: StoryFlag[];
  removeFlags?: StoryFlag[];
  factionDelta?: Partial<Record<FactionId, number>>;
  grantAmendment?: AmendmentId;
  queueFollowupEventId?: V2EventId;
  upgradeRandomFamilies?: number;
  grantRandomLure?: boolean;
  grantPolychromeLure?: boolean;
  grantCursedLure?: boolean;
  grantRandomBait?: boolean;
  grantNextCastPoly?: boolean;
  sellLeftmostLureDouble?: boolean;
  freeGachaPulls?: number;
  applyCurse?: CurseId | 'random';
  cleanseCurses?: number;
  grantRelic?: RelicId;
}

export type ChoiceBadge = NonNullable<V2EventChoiceView['badge']>;

export interface V2EventChoiceDef {
  id: string;
  label: string;
  costText?: string;
  riskText?: string;
  rewardText: string;
  badge?: ChoiceBadge;
  /** Gate. When false the choice is hidden, not greyed out. */
  visible?: (ctx: V2EventContext) => boolean;
  canAfford: (ctx: V2EventContext) => boolean;
  resolve: (ctx: V2EventContext, rng: () => number) => V2EventOutcome;
}

export type V2EventKind = 'harbor' | 'anchor' | 'dynamic';

export interface V2EventDef {
  id: V2EventId;
  title: string;
  kind: V2EventKind;
  speakerNpc: NpcId;
  prompt: string;
  spriteId: string;
  minTide: number;
  /** Anchor events fire on the first event node at or after this tide. */
  anchorTide?: number;
  /** Dynamic events only enter the pool when this passes. */
  eligible?: (ctx: V2EventContext) => boolean;
  choices: V2EventChoiceDef[];
}

export const NEXT_CAST_POLY_EFFECT_ID = 'next_cast_poly';
export const FACTION_MIN = -5;
export const FACTION_MAX = 5;

// ---------------------------------------------------------------------------
// Gates & helpers
// ---------------------------------------------------------------------------

const always = (): boolean => true;
const hasLureSlot = (c: V2EventContext): boolean => c.lureCount < c.lureSlots;
const hasBaitSlot = (c: V2EventContext): boolean => c.baitCount < c.baitSlots;
const cash = (n: number) => (c: V2EventContext): boolean => c.money >= n;
const both =
  (...gates: Array<(c: V2EventContext) => boolean>) =>
  (c: V2EventContext): boolean =>
    gates.every((g) => g(c));

export const isOrigin = (rod: RodId) => (c: V2EventContext): boolean => c.originId === rod;
export const dreadAtLeast = (tier: 1 | 2 | 3) => (c: V2EventContext): boolean => dreadTierFor(c.dread) >= tier;
export const inDebt = (c: V2EventContext): boolean => c.debtPrincipal > 0;
export const hasFlags =
  (...flags: StoryFlag[]) =>
  (c: V2EventContext): boolean =>
    flags.every((f) => c.flags.includes(f));
const hasAnyPage = (c: V2EventContext): boolean =>
  c.flags.includes('page_1') || c.flags.includes('page_2') || c.flags.includes('page_3');

const leave = (label: string, summary: string, extra: Partial<V2EventOutcome> = {}): V2EventChoiceDef => ({
  id: 'leave',
  label,
  rewardText: 'Nothing',
  canAfford: always,
  resolve: () => ({ summary, ...extra }),
});

// ---------------------------------------------------------------------------
// Event list
// ---------------------------------------------------------------------------

export const V2_EVENT_LIST: V2EventDef[] = [
  // ----- Upgraded v1 harbor events -----------------------------------------
  {
    id: 'shady_smuggler',
    title: 'Shady Smuggler',
    kind: 'harbor',
    speakerNpc: 'finch',
    prompt: "Finch opens a coat lined with stolen Lures. 'Prices are fair. Provenance is not.'",
    spriteId: 'prism_feather',
    minTide: 2,
    choices: [
      {
        id: 'buy',
        label: 'Buy a Lure',
        costText: '$9',
        rewardText: 'Polychrome Lure, Smugglers +1',
        canAfford: both(cash(9), hasLureSlot),
        resolve: () => ({
          summary: 'You paid $9. Finch winks. The Lure is still warm.',
          moneyDelta: -9,
          grantPolychromeLure: true,
          factionDelta: { smugglers: 1 },
        }),
      },
      {
        id: 'steal',
        label: 'Steal some Bait',
        riskText: '40% chance to lose up to $4',
        rewardText: 'Random Bait',
        canAfford: hasBaitSlot,
        resolve: (c, rng) => {
          if (rng() < 0.6) return { summary: 'You palmed a Bait. Finch pretends not to notice.', grantRandomBait: true };
          const fine = Math.min(4, Math.max(0, c.money));
          return fine > 0
            ? { summary: `Finch caught your wrist. That'll be $${fine}.`, moneyDelta: -fine, factionDelta: { smugglers: -1 } }
            : { summary: 'Caught, but your pockets were already empty. Finch laughs.' };
        },
      },
      {
        id: 'tab',
        label: "Put it on Finch's tab",
        badge: 'DEBT',
        riskText: 'Smuggler debt',
        rewardText: 'Polychrome Lure, free',
        visible: inDebt,
        canAfford: hasLureSlot,
        resolve: () => ({
          summary: "Finch writes your name in a smaller, meaner ledger. 'We'll talk.'",
          grantPolychromeLure: true,
          addFlags: ['smuggler_debt'],
          factionDelta: { smugglers: 1 },
          queueFollowupEventId: 'finch_vault_map',
        }),
      },
      leave('Walk away', 'You kept walking. Finch kept smiling.'),
    ],
  },
  {
    id: 'driftwood_bottle',
    title: 'Driftwood Bottle',
    kind: 'harbor',
    speakerNpc: 'the_ink',
    prompt: 'A bottle washes up. Inside: a map, some coins, and handwriting that is not dry.',
    spriteId: 'ui_chart_shoreline',
    minTide: 1,
    choices: [
      {
        id: 'map',
        label: 'Read the map',
        rewardText: 'Level up 2 random fish families',
        canAfford: always,
        resolve: () => ({ summary: 'The map marks two good spots. Both are circled in red.', upgradeRandomFamilies: 2 }),
      },
      {
        id: 'coins',
        label: 'Take the coins',
        rewardText: '+$6',
        canAfford: always,
        resolve: () => ({ summary: 'You shook out $6. One coin was warm.', moneyDelta: 6 }),
      },
      {
        id: 'margins',
        label: 'Read the wet margins',
        badge: 'DREAD',
        riskText: '+8 Dread',
        rewardText: 'A Ledger page',
        visible: dreadAtLeast(1),
        canAfford: always,
        resolve: () => ({
          summary: 'The margins are a Ledger page. Page one. Your name is on it.',
          addFlags: ['page_1'],
          dreadDelta: 8,
        }),
      },
    ],
  },
  {
    id: 'old_mans_wager',
    title: "Old Man's Haul",
    kind: 'harbor',
    speakerNpc: 'marrow',
    prompt: "Old Marrow hefts a knotted haul-bag. 'Six bucks buys the catch inside. Ambergris, or rotted kelp.'",
    spriteId: 'gamblers_dice',
    minTide: 1,
    choices: [
      {
        id: 'bet',
        label: 'Buy the haul',
        costText: '$6',
        riskText: '50% chance of rotted kelp',
        rewardText: '$15 ambergris haul',
        canAfford: cash(6),
        resolve: (_c, rng) =>
          rng() < 0.5
            ? { summary: 'Ambergris! Worth $15 on the dock. Marrow checks the bag twice.', moneyDelta: 9 }
            : { summary: 'Rotted kelp and mud. Six dollars gone. Marrow wheezes his apologies.', moneyDelta: -6 },
      },
      {
        id: 'short',
        label: 'Short the next tide',
        badge: 'DEBT',
        riskText: 'Signs an Amendment',
        rewardText: 'Amendment: Short the Tide',
        visible: inDebt,
        canAfford: always,
        resolve: () => ({
          summary: "Marrow slides you Vane's paperwork. 'Everyone shorts the tide eventually.'",
          grantAmendment: 'short_the_tide',
        }),
      },
      leave('Walk away', 'You kept your silver. Marrow dragged the net back inside.'),
    ],
  },
  {
    id: 'wishing_well',
    title: 'Wishing Well',
    kind: 'harbor',
    speakerNpc: 'oona',
    prompt: "Sister Oona tends the harbor well. 'Coins down, wishes up. The Choir takes a cut.'",
    spriteId: 'ui_coin',
    minTide: 1,
    choices: [
      {
        id: 'toss',
        label: 'Make a wish',
        costText: '$3',
        riskText: 'Random prize',
        rewardText: '3 Pearls, 3 Chum or a Polychrome next catch',
        canAfford: cash(3),
        resolve: (c, rng) => {
          const roll = rng();
          if (roll < 0.2 && !c.hasNextCastPoly) {
            return { summary: 'The well glitters. Your next catch will be Polychrome.', moneyDelta: -3, grantNextCastPoly: true };
          }
          return roll < 0.6
            ? { summary: 'Three Pearls float up. Oona does not look surprised.', moneyDelta: -3, pearlDelta: 3 }
            : { summary: 'The well coughs up 3 Chum. Wishes are literal here.', moneyDelta: -3, chumDelta: 3 };
        },
      },
      {
        id: 'quiet',
        label: 'Wish for quiet',
        badge: 'DREAD',
        costText: '$5',
        rewardText: '-12 Dread',
        visible: dreadAtLeast(1),
        canAfford: cash(5),
        resolve: () => ({
          summary: 'The whispers stop. Oona says they are only resting.',
          moneyDelta: -5,
          dreadDelta: -12,
          factionDelta: { choir: 1 },
        }),
      },
      leave('Save your coins', 'You left the well alone. It hummed at your back.'),
    ],
  },
  {
    id: 'sunken_crate',
    title: 'Sunken Crate',
    kind: 'harbor',
    speakerNpc: 'mags',
    prompt: "Mags hauls a crate up on the pub winch. 'Found it under the pier. Didn't open it. Smart.'",
    spriteId: 'greedy_crab_pot',
    minTide: 1,
    choices: [
      {
        id: 'pry',
        label: 'Pry it open',
        costText: '$3',
        riskText: '50% Lure, 50% Bait',
        rewardText: 'Random Lure, or random Bait and $4',
        canAfford: both(cash(3), hasLureSlot, hasBaitSlot),
        resolve: (_c, rng) =>
          rng() < 0.5
            ? { summary: 'A Lure inside, wrapped in old wanted posters.', moneyDelta: -3, grantRandomLure: true }
            : { summary: 'Bait and $4, plus a smell Mags will charge you for.', moneyDelta: 1, grantRandomBait: true },
      },
      {
        id: 'sell',
        label: 'Sell it unopened',
        rewardText: '+$4',
        canAfford: always,
        resolve: () => ({ summary: 'Mags buys it for $4. She will never open it either.', moneyDelta: 4 }),
      },
      {
        id: 'dive',
        label: 'Dive for the rest',
        badge: 'ORIGIN',
        riskText: '+5 Dread',
        rewardText: 'Random Lure and random Bait',
        visible: isOrigin('deep_carbon'),
        canAfford: both(hasLureSlot, hasBaitSlot),
        resolve: () => ({
          summary: 'You dive the pier and find the rest of the shipment. And a hand.',
          grantRandomLure: true,
          grantRandomBait: true,
          dreadDelta: 5,
        }),
      },
    ],
  },
  {
    id: 'bio_bloom',
    title: 'Bio Bloom',
    kind: 'harbor',
    speakerNpc: 'oona',
    prompt: 'The harbor glows green. Oona calls it a sermon. The fish call it dinner.',
    spriteId: 'lantern_angler',
    minTide: 1,
    choices: [
      {
        id: 'study',
        label: 'Study the fish',
        rewardText: 'Level up 2 random fish families',
        canAfford: always,
        resolve: () => ({ summary: 'You learn their habits. They learn yours.', upgradeRandomFamilies: 2 }),
      },
      {
        id: 'scoop',
        label: 'Scoop the plankton',
        rewardText: '+3 Chum',
        canAfford: always,
        resolve: () => ({ summary: 'You scoop 3 Chum. Your hands glow for an hour.', chumDelta: 3 }),
      },
      {
        id: 'drink',
        label: 'Drink the light',
        badge: 'DREAD',
        riskText: '+10 Dread',
        rewardText: 'Level up 3 families, Choir +1',
        visible: dreadAtLeast(2),
        canAfford: always,
        resolve: () => ({
          summary: 'It tastes like a hymn. You understand fish now. Too well.',
          upgradeRandomFamilies: 3,
          dreadDelta: 10,
          factionDelta: { choir: 1 },
        }),
      },
    ],
  },
  {
    id: 'harbor_inspector',
    title: 'Harbor Inspector',
    kind: 'harbor',
    speakerNpc: 'vane',
    prompt: "Vane taps your tackle box with a pen. 'Routine inspection. Everything I do is routine.'",
    spriteId: 'tax_collector',
    minTide: 1,
    choices: [
      {
        id: 'sell',
        label: 'Sell your leftmost Lure',
        costText: 'Leftmost Lure',
        rewardText: '2× its sell value',
        canAfford: (c) => c.lureCount > 0,
        resolve: () => ({ summary: "Vane buys your leftmost Lure at double. 'Asset reallocation.'", sellLeftmostLureDouble: true }),
      },
      {
        id: 'fine',
        label: 'Pay the fine',
        costText: '$4',
        rewardText: '+3 Pearls, Syndicate +1',
        canAfford: cash(4),
        resolve: () => ({
          summary: "You pay $4. Vane hands back 3 Pearls. 'Rebate. Don't tell anyone.'",
          moneyDelta: -4,
          pearlDelta: 3,
          factionDelta: { syndicate: 1 },
        }),
      },
      {
        id: 'pawn',
        label: 'Pawn a Lure slot',
        badge: 'DEBT',
        riskText: 'Signs an Amendment',
        rewardText: 'Amendment: Pawn Slot',
        visible: inDebt,
        canAfford: always,
        resolve: () => ({ summary: "Vane notarizes the pawn. 'A slot for a slot. Very civilized.'", grantAmendment: 'pawn_slot' }),
      },
      leave('Show your permit', 'Vane reads your permit twice, then lets you pass. Slowly.'),
    ],
  },
  {
    id: 'barnacle_shrine',
    title: 'Barnacle Shrine',
    kind: 'harbor',
    speakerNpc: 'oona',
    prompt: 'A crusted Choog idol squats under the pier, palm up, patient as barnacles.',
    spriteId: 'choog_idol',
    minTide: 1,
    choices: [
      {
        id: 'prism',
        label: 'Ask for color',
        costText: '$5',
        rewardText: 'Next catch is Polychrome',
        canAfford: (c) => c.money >= 5 && !c.hasNextCastPoly,
        resolve: () => ({ summary: 'The idol glints. Your next catch will be Polychrome.', moneyDelta: -5, grantNextCastPoly: true }),
      },
      {
        id: 'capsule',
        label: 'Ask for a capsule',
        costText: '$5',
        rewardText: '1 free Pearl Capsule',
        canAfford: cash(5),
        resolve: () => ({ summary: 'A capsule rolls out of its mouth. Do not ask how.', moneyDelta: -5, freeGachaPulls: 1 }),
      },
      {
        id: 'palm',
        label: 'Press your palm to its palm',
        badge: 'DREAD',
        riskText: '+12 Dread',
        rewardText: 'Choir blessing, Choir +1',
        visible: dreadAtLeast(2),
        canAfford: always,
        resolve: () => ({
          summary: 'The barnacles close around your fingers. Somewhere below, a Choir cheers.',
          addFlags: ['choir_blessed'],
          factionDelta: { choir: 1 },
          dreadDelta: 12,
        }),
      },
      leave('Leave it be', 'You left the idol alone. It kept its palm open.'),
    ],
  },
  {
    id: 'tide_cartographer',
    title: 'Tide Cartographer',
    kind: 'harbor',
    speakerNpc: 'finch',
    prompt: "Finch unrolls charts still wet from the press. 'Accurate to within one shipwreck.'",
    spriteId: 'ui_chart_deepwater',
    minTide: 1,
    choices: [
      {
        id: 'survey',
        label: 'Buy the full survey',
        costText: '$5',
        rewardText: 'Level up 2 random fish families',
        canAfford: cash(5),
        resolve: () => ({ summary: 'The survey is good. Suspiciously good.', moneyDelta: -5, upgradeRandomFamilies: 2 }),
      },
      {
        id: 'discount',
        label: 'Buy a discount chart',
        costText: '$2',
        rewardText: 'Level up 1 random fish family',
        canAfford: cash(2),
        resolve: () => ({ summary: 'Half a chart. The useful half, Finch swears.', moneyDelta: -2, upgradeRandomFamilies: 1 }),
      },
      {
        id: 'correct',
        label: 'Correct his charts',
        badge: 'ORIGIN',
        rewardText: '+$6, level up 1 family, Smugglers +1',
        visible: isOrigin('gacha_angler'),
        canAfford: always,
        resolve: () => ({
          summary: "You fix three reefs and a coastline. Finch pays you to stop.",
          moneyDelta: 6,
          upgradeRandomFamilies: 1,
          factionDelta: { smugglers: 1 },
        }),
      },
      leave('Pass', 'You passed. Finch sold the charts to someone who drowned.'),
    ],
  },
  {
    id: 'golden_pelican',
    title: 'Golden Pelican',
    kind: 'harbor',
    speakerNpc: 'mags',
    prompt: "A golden pelican lands on Mags' bar with a beak full of coins. It stares.",
    spriteId: 'golden_hook',
    minTide: 1,
    choices: [
      {
        id: 'grab',
        label: 'Grab the coins',
        rewardText: '+$8',
        canAfford: always,
        resolve: () => ({ summary: 'You grab $8. The pelican memorizes your face.', moneyDelta: 8 }),
      },
      {
        id: 'feed',
        label: 'Feed the pelican',
        rewardText: '+3 Pearls',
        canAfford: always,
        resolve: () => ({ summary: 'It swallows your sardine and coughs up 3 Pearls.', pearlDelta: 3 }),
      },
      {
        id: 'whistle',
        label: "Whistle your grandfather's tune",
        badge: 'ORIGIN',
        rewardText: '+$8 and +3 Pearls',
        visible: isOrigin('bamboo'),
        canAfford: always,
        resolve: () => ({ summary: 'The pelican knows the tune. It knew him. It pays you both ways.', moneyDelta: 8, pearlDelta: 3 }),
      },
    ],
  },
  {
    id: 'deep_peddler',
    title: 'Deep Peddler',
    kind: 'harbor',
    speakerNpc: 'marrow',
    prompt: "Marrow drags in a dripping sack. 'Fresh off a wreck. The wreck didn't need it.'",
    spriteId: 'tide_pearl',
    minTide: 1,
    choices: [
      {
        id: 'trade',
        label: 'Buy the bundle',
        costText: '$7',
        rewardText: 'Random Bait and 2 Pearls',
        canAfford: both(cash(7), hasBaitSlot),
        resolve: () => ({
          summary: 'A Bait and 2 Pearls for $7. The sack keeps dripping.',
          moneyDelta: -7,
          pearlDelta: 2,
          grantRandomBait: true,
        }),
      },
      {
        id: 'sample',
        label: 'Take a free sample',
        rewardText: '+2 Chum',
        canAfford: always,
        resolve: () => ({ summary: "Marrow hands you 2 Chum. 'First one's free. So is the second.'", chumDelta: 2 }),
      },
      {
        id: 'haggle',
        label: 'Haggle like a broker',
        badge: 'ORIGIN',
        costText: '$4',
        rewardText: 'Random Bait and 2 Pearls',
        visible: isOrigin('high_roller'),
        canAfford: both(cash(4), hasBaitSlot),
        resolve: () => ({
          summary: "You talk him down to $4. Marrow looks genuinely hurt.",
          moneyDelta: -4,
          pearlDelta: 2,
          grantRandomBait: true,
        }),
      },
    ],
  },
  {
    id: 'ghost_wreck',
    title: 'Ghost Wreck',
    kind: 'harbor',
    speakerNpc: 'the_ink',
    prompt: 'A wreck surfaces at dusk. Its hull is lettered in crimson: your name, misspelled.',
    spriteId: 'ghost_shark',
    minTide: 2,
    choices: [
      {
        id: 'search',
        label: 'Search the hold',
        costText: '$5',
        riskText: '40% chance to find nothing, +5 Dread',
        rewardText: 'Random Polychrome Lure',
        canAfford: both(cash(5), hasLureSlot),
        resolve: (_c, rng) =>
          rng() < 0.6
            ? { summary: 'A Polychrome Lure, still in its box. Addressed to you.', moneyDelta: -5, grantPolychromeLure: true, dreadDelta: 5 }
            : { summary: 'The hold is empty except for your footprints. You just arrived.', moneyDelta: -5, dreadDelta: 5 },
      },
      {
        id: 'salvage',
        label: 'Salvage the deck',
        rewardText: '+$4',
        canAfford: always,
        resolve: () => ({ summary: 'You strip $4 of brass. The wreck lets you.', moneyDelta: 4 }),
      },
      {
        id: 'log',
        label: "Read the captain's log",
        badge: 'TRUTH',
        riskText: '+6 Dread',
        rewardText: '+4 Pearls, a clue',
        visible: hasAnyPage,
        canAfford: always,
        resolve: () => ({
          summary: "The log ends mid-sentence: 'The Angler is not a fish. It is—'",
          pearlDelta: 4,
          dreadDelta: 6,
          addFlags: ['angler_clues_seen'],
        }),
      },
    ],
  },

  // ----- Story anchors (fixed tides) ---------------------------------------
  {
    id: 'tagged_catch',
    title: 'The Tagged Catch',
    kind: 'anchor',
    speakerNpc: 'vane',
    prompt: "Your catch wears a brass Syndicate tag. Vane holds out a gloved hand. 'Mine, I believe.'",
    spriteId: 'npc_vane',
    minTide: 2,
    anchorTide: 2,
    choices: [
      {
        id: 'return',
        label: 'Return it to Vane',
        rewardText: '-$10 debt, Syndicate +1, a voucher',
        canAfford: always,
        resolve: () => ({
          summary: "Vane pockets the fish. 'Your honesty is noted. And invoiced, at a discount.'",
          debtDelta: -10,
          addFlags: ['syndicate_voucher'],
          factionDelta: { syndicate: 1 },
        }),
      },
      {
        id: 'keep',
        label: 'Keep it',
        riskText: 'Syndicate -1, an inspection follows',
        rewardText: '+3 Pearls, Smugglers +1',
        canAfford: always,
        resolve: () => ({
          summary: "You keep it. Vane writes something down. 'We'll be in touch.'",
          pearlDelta: 3,
          addFlags: ['tagged_fish_kept'],
          factionDelta: { syndicate: -1, smugglers: 1 },
          queueFollowupEventId: 'harbor_inspector',
        }),
      },
      {
        id: 'burn',
        label: 'Burn the tag',
        riskText: '+6 Dread, Syndicate -1',
        rewardText: 'Reveal the first Ledger page',
        canAfford: always,
        resolve: () => ({
          summary: 'The tag melts green, revealing page one of the Ledger in the ash.',
          addFlags: ['tagged_fish_burned', 'page_1'],
          dreadDelta: 6,
          factionDelta: { syndicate: -1 },
        }),
      },
      {
        id: 'route',
        label: 'Chart and burn the tag',
        badge: 'ORIGIN',
        riskText: '+5 Dread',
        rewardText: 'A Ledger page',
        visible: isOrigin('gacha_angler'),
        canAfford: always,
        resolve: () => ({
          summary: 'The route leads to page one in the reeds. You burn the tag.',
          addFlags: ['page_1', 'tagged_fish_burned'],
          dreadDelta: 5,
        }),
      },
      {
        id: 'serial',
        label: 'Match the serial to your page',
        badge: 'TRUTH',
        riskText: '+10 Dread',
        rewardText: 'A clue, the tag burned',
        visible: hasFlags('page_1'),
        canAfford: always,
        resolve: () => ({
          summary: 'The serial is your name. You burn the tag before it blinks.',
          addFlags: ['tagged_fish_burned', 'angler_clues_seen'],
          dreadDelta: 10,
        }),
      },
    ],
  },
  {
    id: 'marrows_back_drawer',
    title: "Marrow's Back Drawer",
    kind: 'anchor',
    speakerNpc: 'marrow',
    prompt: "Marrow unlocks the back drawer. It hums. 'Cursed stock. Strong stuff. Weak warranties.'",
    spriteId: 'npc_marrow',
    minTide: 3,
    anchorTide: 3,
    choices: [
      {
        id: 'buy',
        label: 'Buy a Cursed Lure',
        costText: '$6',
        riskText: '+8 Dread',
        rewardText: 'Cursed Lure, cursed stock unlocked',
        canAfford: both(cash(6), hasLureSlot),
        resolve: () => ({
          summary: "It bites your thumb on the way into the box. 'That means it likes you.'",
          moneyDelta: -6,
          grantCursedLure: true,
          addFlags: ['marrow_cursed_unlocked'],
          dreadDelta: 8,
          queueFollowupEventId: 'salt_chapel_tithe',
        }),
      },
      {
        id: 'browse',
        label: 'Just look',
        riskText: '+3 Dread',
        rewardText: 'Cursed stock unlocked in shops',
        canAfford: always,
        resolve: () => ({
          summary: "You look. Something in the drawer looks back. Marrow nods. 'Now you know.'",
          addFlags: ['marrow_cursed_unlocked'],
          dreadDelta: 3,
        }),
      },
      {
        id: 'dad',
        label: 'Ask what your grandfather bought',
        badge: 'ORIGIN',
        riskText: '+5 Dread',
        rewardText: 'Cursed Lure, free',
        visible: isOrigin('bamboo'),
        canAfford: hasLureSlot,
        resolve: () => ({
          summary: "'This. He never collected it.' The Lure is already wearing his tooth marks.",
          grantCursedLure: true,
          addFlags: ['marrow_cursed_unlocked'],
          dreadDelta: 5,
        }),
      },
      {
        id: 'bottom',
        label: 'Ask about the false bottom',
        badge: 'TRUTH',
        riskText: '+10 Dread',
        rewardText: 'A Ledger page, cursed stock unlocked',
        visible: hasFlags('page_1'),
        canAfford: always,
        resolve: () => ({
          summary: "Marrow goes pale and pries it up. Page two. 'Take it. It whispers prices.'",
          addFlags: ['page_2', 'marrow_cursed_unlocked'],
          dreadDelta: 10,
        }),
      },
      leave('Close the drawer', 'You close it. The humming takes a while to stop.'),
    ],
  },
  {
    id: 'the_counterweight',
    title: 'The Counterweight',
    kind: 'anchor',
    speakerNpc: 'vane',
    prompt: "Vane's brass scale gleams on the pier. 'Place your worth on the pan. Let us see.'",
    spriteId: 'npc_vane',
    minTide: 5,
    anchorTide: 5,
    choices: [
      {
        id: 'coin',
        label: 'Weigh your coin',
        costText: '$10',
        rewardText: '-$20 debt, Syndicate +1',
        canAfford: cash(10),
        resolve: () => ({
          summary: "Coin on the pan counts double. 'The scale is generous. I am not.'",
          moneyDelta: -10,
          debtDelta: -20,
          factionDelta: { syndicate: 1 },
        }),
      },
      {
        id: 'self',
        label: 'Step on the scale yourself',
        riskText: '+8 Dread',
        rewardText: '-$5 debt, Syndicate +1',
        canAfford: always,
        resolve: () => ({
          summary: "You weigh less than you owe. Vane sighs. 'Most people do.'",
          debtDelta: -5,
          dreadDelta: 8,
          factionDelta: { syndicate: 1 },
        }),
      },
      {
        id: 'mortgage',
        label: 'Mortgage the tank',
        badge: 'DEBT',
        riskText: 'Signs an Amendment',
        rewardText: 'Amendment: Mortgage Tank',
        visible: inDebt,
        canAfford: always,
        resolve: () => ({
          summary: "Vane weighs your fish tank instead. 'Collateral swims. I'll allow it.'",
          grantAmendment: 'mortgage_tank',
        }),
      },
      {
        id: 'tip',
        label: 'Tip the scale into the sea',
        riskText: 'Syndicate -2, +5 Dread',
        rewardText: 'Smugglers +1, deep satisfaction',
        canAfford: always,
        resolve: () => ({
          summary: "Splash. Vane watches it sink. 'That was a family heirloom.' Finch applauds.",
          addFlags: ['vane_insulted'],
          dreadDelta: 5,
          factionDelta: { syndicate: -2, smugglers: 1 },
        }),
      },
    ],
  },
  {
    id: 'mouth_of_the_trench',
    title: 'Mouth of the Trench',
    kind: 'anchor',
    speakerNpc: 'oona',
    prompt: 'The sea opens a mouth at the harbor edge. Oona kneels at the lip, humming.',
    spriteId: 'npc_oona',
    minTide: 7,
    anchorTide: 7,
    choices: [
      {
        id: 'descend',
        label: 'Lower your line',
        riskText: '+12 Dread',
        rewardText: '+6 Pearls, level up 1 family',
        canAfford: always,
        resolve: () => ({
          summary: 'Something tugs back, politely. Your line returns heavy with pearls.',
          pearlDelta: 6,
          upgradeRandomFamilies: 1,
          dreadDelta: 12,
        }),
      },
      {
        id: 'sing',
        label: 'Answer the singing',
        badge: 'DREAD',
        riskText: '+10 Dread',
        rewardText: 'Crown of Barbs, Choir blessing, Choir +2',
        visible: dreadAtLeast(2),
        canAfford: always,
        resolve: () => ({
          grantRelic: 'rel_crown_of_barbs',
          summary: 'You sing a note you never learned. Oona weeps. The Mouth smiles.',
          addFlags: ['choir_blessed'],
          factionDelta: { choir: 2 },
          dreadDelta: 10,
        }),
      },
      {
        id: 'teeth',
        label: 'Read the writing on its teeth',
        badge: 'TRUTH',
        riskText: '+15 Dread',
        rewardText: 'A Ledger page',
        visible: hasFlags('page_2'),
        canAfford: always,
        resolve: () => ({
          summary: 'Each tooth is a line of the Ledger. Page three. You copy it fast.',
          addFlags: ['page_3'],
          dreadDelta: 15,
        }),
      },
      leave('Turn back', 'You walk away. The humming follows for three streets.', { dreadDelta: -3 }),
    ],
  },

  // ----- Dynamic story events (triggered by state) -------------------------
  {
    id: 'three_lanterns',
    title: 'Three Lanterns',
    kind: 'dynamic',
    speakerNpc: 'mags',
    prompt: "Three lanterns bob past the Gutted Gull: gold, green, blue. 'Follow one,' says Mags. 'Not all three.'",
    spriteId: 'npc_mags',
    minTide: 3,
    choices: [
      {
        id: 'gold',
        label: 'Follow the gold lantern',
        rewardText: '+$5, Syndicate +1',
        canAfford: always,
        resolve: () => ({ summary: "It leads to Vane's office. He tips you $5 for the visit.", moneyDelta: 5, factionDelta: { syndicate: 1 } }),
      },
      {
        id: 'green',
        label: 'Follow the green lantern',
        rewardText: '+2 Pearls, Smugglers +1',
        canAfford: always,
        resolve: () => ({ summary: "It leads to Finch's cellar. Payment in pearls, no questions.", pearlDelta: 2, factionDelta: { smugglers: 1 } }),
      },
      {
        id: 'blue',
        label: 'Follow the blue lantern',
        rewardText: '-5 Dread, Choir +1',
        canAfford: always,
        resolve: () => ({ summary: 'It leads to the Salt Chapel. You sleep well for once.', dreadDelta: -5, factionDelta: { choir: 1 } }),
      },
      {
        id: 'fourth',
        label: 'Follow the fourth lantern',
        badge: 'DREAD',
        riskText: '+10 Dread',
        rewardText: 'A clue. Something writes back.',
        visible: dreadAtLeast(2),
        canAfford: always,
        resolve: () => ({
          summary: 'There were only three. The fourth leads you home and waits outside.',
          addFlags: ['angler_clues_seen'],
          dreadDelta: 10,
          queueFollowupEventId: 'ledgers_margin_offer',
        }),
      },
    ],
  },
  {
    id: 'ledgers_margin_offer',
    title: "The Ledger's Margin",
    kind: 'dynamic',
    speakerNpc: 'the_ink',
    prompt: "Crimson words bloom in your logbook margin: 'I can make the numbers smaller.'",
    spriteId: 'npc_the_ink',
    minTide: 3,
    eligible: dreadAtLeast(2),
    choices: [
      {
        id: 'sign',
        label: 'Sign in the margin',
        badge: 'DREAD',
        riskText: 'Signs an Amendment',
        rewardText: 'Amendment: Ink in Veins',
        canAfford: always,
        resolve: () => ({
          summary: 'Your signature soaks in. Your veins go a little darker. The numbers shrink.',
          grantAmendment: 'ink_in_veins',
        }),
      },
      {
        id: 'strike',
        label: 'Strike it out',
        costText: '$8',
        rewardText: '-12 Dread',
        canAfford: cash(8),
        resolve: () => ({ summary: 'You buy correction fluid from Mags. It hisses. The words retreat.', moneyDelta: -8, dreadDelta: -12 }),
      },
      {
        id: 'name',
        label: 'Ask the Ink its name',
        badge: 'TRUTH',
        riskText: '+10 Dread',
        rewardText: 'A Ledger page, a clue',
        visible: hasFlags('page_1', 'page_2'),
        canAfford: always,
        resolve: () => ({
          summary: "It writes a name. Then a page number. Three. 'Now you owe me a name.'",
          addFlags: ['page_3', 'angler_clues_seen'],
          dreadDelta: 10,
        }),
      },
      leave('Close the book', 'You close the book. Through the cover, it keeps writing.', { dreadDelta: 2 }),
    ],
  },
  {
    id: 'finch_vault_map',
    title: "Finch's Vault Map",
    kind: 'dynamic',
    speakerNpc: 'finch',
    prompt: "Finch slides a map across the bar. 'Syndicate vault. Under the pier. Guards nap at low tide.'",
    spriteId: 'npc_finch',
    minTide: 4,
    eligible: (c) => c.factionStanding.smugglers >= 1 || c.flags.includes('smuggler_debt'),
    choices: [
      {
        id: 'buy',
        label: 'Buy the map',
        costText: '$8',
        rewardText: 'Smugglers +1, a wreck to search',
        canAfford: cash(8),
        resolve: () => ({
          summary: "The vault is a wreck. The wreck is waiting. 'Bring a bag,' says Finch.",
          moneyDelta: -8,
          factionDelta: { smugglers: 1 },
          queueFollowupEventId: 'ghost_wreck',
        }),
      },
      {
        id: 'rob',
        label: 'Rob the vault tonight',
        riskText: '50%: +$15 debt and Syndicate -1',
        rewardText: '50%: +$15, Syndicate -2',
        canAfford: always,
        resolve: (_c, rng) =>
          rng() < 0.5
            ? { summary: 'In, out, $15. Vane will notice next audit. Probably.', moneyDelta: 15, factionDelta: { syndicate: -2 } }
            : { summary: 'Caught on the ladder. Vane adds the fine to your page. Neatly.', debtDelta: 15, factionDelta: { syndicate: -1 } },
      },
      {
        id: 'appraise',
        label: 'Appraise the forgery',
        badge: 'ORIGIN',
        riskText: '+8 Dread',
        rewardText: 'A Ledger page',
        visible: isOrigin('high_roller'),
        canAfford: always,
        resolve: () => ({
          summary: "The map is drawn on the back of a Ledger page. Page two. Finch had no idea.",
          addFlags: ['page_2'],
          dreadDelta: 8,
        }),
      },
      {
        id: 'settle',
        label: "Settle Finch's tab",
        badge: 'DEBT',
        costText: '$6',
        rewardText: 'Smuggler debt cleared, Smugglers +2',
        visible: hasFlags('smuggler_debt'),
        canAfford: cash(6),
        resolve: () => ({
          summary: "Finch tears out your page. 'Pleasure. Truly. Come owe me again.'",
          moneyDelta: -6,
          removeFlags: ['smuggler_debt'],
          factionDelta: { smugglers: 2 },
        }),
      },
      {
        id: 'sell_out',
        label: 'Sell Finch to Vane',
        riskText: 'Smugglers -2',
        rewardText: '+$5, Syndicate +2',
        canAfford: always,
        resolve: () => ({
          summary: "Vane pays $5 and a nod. Finch's stool is empty by sundown.",
          moneyDelta: 5,
          factionDelta: { syndicate: 2, smugglers: -2 },
        }),
      },
    ],
  },
  {
    id: 'salt_chapel_tithe',
    title: 'Salt Chapel Tithe',
    kind: 'dynamic',
    speakerNpc: 'oona',
    prompt: "Sister Oona passes a bowl of salt. 'A tithe for the Choir. Coin, or something warmer.'",
    spriteId: 'npc_oona',
    minTide: 2,
    eligible: (c) => dreadTierFor(c.dread) >= 1 || c.factionStanding.choir >= 1,
    choices: [
      {
        id: 'coin',
        label: 'Tithe coin',
        costText: '$5',
        rewardText: '-15 Dread, Choir +1',
        canAfford: cash(5),
        resolve: () => ({
          summary: 'The salt drinks your coins. The whispers go quiet. Three lanterns light outside.',
          moneyDelta: -5,
          dreadDelta: -15,
          factionDelta: { choir: 1 },
          queueFollowupEventId: 'three_lanterns',
        }),
      },
      {
        id: 'warm',
        label: 'Tithe something warmer',
        costText: 'A random Curse',
        riskText: '+5 Dread',
        rewardText: 'Pact Chalice, Choir blessing, Choir +1',
        canAfford: always,
        resolve: () => ({
          summary: 'You bleed into the salt. It turns pink and sings. You are blessed. Mostly.',
          grantRelic: 'rel_pact_chalice',
          applyCurse: 'random',
          addFlags: ['choir_blessed'],
          factionDelta: { choir: 1 },
          dreadDelta: 5,
        }),
      },
      {
        id: 'intercede',
        label: 'Ask the Choir to pay Vane',
        badge: 'DEBT',
        riskText: '+10 Dread, Syndicate -1',
        rewardText: '-$20 debt, Choir +1',
        visible: inDebt,
        canAfford: always,
        resolve: () => ({
          summary: "Oona sends a choirboy with a sack of wet coins. Vane counts them. Twice.",
          debtDelta: -20,
          dreadDelta: 10,
          factionDelta: { choir: 1, syndicate: -1 },
        }),
      },
      leave('Keep your salt', 'Oona smiles anyway. She has time. The sea has more.'),
    ],
  },
];

export const V2_EVENT_BY_ID = Object.fromEntries(V2_EVENT_LIST.map((e) => [e.id, e])) as Record<V2EventId, V2EventDef>;

export const V2_EVENT_IDS: V2EventId[] = V2_EVENT_LIST.map((e) => e.id);

// ---------------------------------------------------------------------------
// Context, views & resolution
// ---------------------------------------------------------------------------

export function eventContextFromRun(run: V2RunState): V2EventContext {
  const lureSlots = Math.max(0, run.lureSlots - run.debt.lockedLureSlots);
  return {
    tide: run.tide,
    originId: run.narrative.originId,
    money: run.money,
    pearls: run.pearls,
    dread: run.narrative.dread,
    debtPrincipal: run.debt.principal,
    lineDurability: run.line.durability,
    lureCount: Math.min(run.lures.length, lureSlots),
    lureSlots,
    baitCount: run.baits.length,
    baitSlots: run.baitSlots,
    curseCount: run.curses.length,
    hasNextCastPoly: run.activeEffects.some((e) => e.id === NEXT_CAST_POLY_EFFECT_ID),
    flags: run.narrative.flags,
    factionStanding: run.narrative.factionStanding,
    seenEventIds: run.narrative.seenEventIds,
    queuedFollowupEventIds: run.narrative.queuedFollowupEventIds,
  };
}

export function visibleChoices(def: V2EventDef, ctx: V2EventContext): V2EventChoiceDef[] {
  return def.choices.filter((ch) => (ch.visible ? ch.visible(ctx) : true));
}

export function buildActiveEventState(def: V2EventDef, ctx: V2EventContext): V2ActiveEventState {
  const tier = dreadTierFor(ctx.dread);
  const prompt = def.speakerNpc === 'the_ink' ? def.prompt : mutateByDread(def.prompt, tier, hashText(def.id));
  return {
    eventId: def.id,
    title: def.title,
    speakerName: NPCS[def.speakerNpc].name,
    speakerNpc: def.speakerNpc,
    prompt,
    spriteId: def.spriteId,
    choices: visibleChoices(def, ctx).map((ch) => ({
      id: ch.id,
      label: ch.label,
      costText: ch.costText,
      riskText: ch.riskText,
      rewardText: ch.rewardText,
      badge: ch.badge,
      canAfford: ch.canAfford(ctx),
    })),
    outcomeSummary: null,
  };
}

/** Resolves a choice. Returns null for unknown, hidden, or unaffordable choices. */
export function resolveV2EventChoice(
  eventId: V2EventId,
  choiceId: string,
  ctx: V2EventContext,
  rng: () => number,
): V2EventOutcome | null {
  const def = V2_EVENT_BY_ID[eventId];
  if (!def) return null;
  const choice = visibleChoices(def, ctx).find((ch) => ch.id === choiceId);
  if (!choice || !choice.canAfford(ctx)) return null;
  return choice.resolve(ctx, rng);
}

const uniq = <T>(xs: T[]): T[] => Array.from(new Set(xs));

const clampFaction = (n: number): number => Math.max(FACTION_MIN, Math.min(FACTION_MAX, n));

/**
 * Applies the narrative half of an outcome (dread, flags, factions, amendments, queue, seen).
 * Money, pearls, debt, lures and curses belong to the engine.
 */
export function applyOutcomeToNarrative(
  narrative: NarrativeRunState,
  eventId: V2EventId,
  outcome: V2EventOutcome,
): NarrativeRunState {
  const dread = clampDread(narrative.dread + (outcome.dreadDelta ?? 0));
  const removed = new Set(outcome.removeFlags ?? []);
  const flags = uniq([...narrative.flags, ...(outcome.addFlags ?? [])]).filter((f) => !removed.has(f));

  const factionStanding = { ...narrative.factionStanding };
  for (const [k, v] of Object.entries(outcome.factionDelta ?? {}) as Array<[FactionId, number]>) {
    factionStanding[k] = clampFaction((factionStanding[k] ?? 0) + v);
  }

  const queue = [...narrative.queuedFollowupEventIds];
  const qi = queue.indexOf(eventId);
  if (qi >= 0) queue.splice(qi, 1);
  if (outcome.queueFollowupEventId && !queue.includes(outcome.queueFollowupEventId)) queue.push(outcome.queueFollowupEventId);

  const amendments =
    outcome.grantAmendment && !narrative.amendments.includes(outcome.grantAmendment)
      ? [...narrative.amendments, outcome.grantAmendment]
      : narrative.amendments;

  return {
    ...narrative,
    dread,
    dreadTier: dreadTierFor(dread),
    flags,
    factionStanding,
    amendments,
    seenEventIds: [...narrative.seenEventIds, eventId],
    queuedFollowupEventIds: queue,
  };
}

// ---------------------------------------------------------------------------
// Picking
// ---------------------------------------------------------------------------

export type V2EventPickSource = 'followup' | 'anchor' | 'dynamic' | 'harbor';

export interface V2EventPick {
  def: V2EventDef;
  source: V2EventPickSource;
}

/** Chance a pool of eligible dynamic events pre-empts a harbor event. */
export const DYNAMIC_EVENT_CHANCE = 0.5;

const harborEvents = V2_EVENT_LIST.filter((e) => e.kind === 'harbor');
const anchorEvents = V2_EVENT_LIST.filter((e) => e.kind === 'anchor').sort(
  (a, b) => (a.anchorTide ?? 0) - (b.anchorTide ?? 0),
);
const dynamicEvents = V2_EVENT_LIST.filter((e) => e.kind === 'dynamic');

/**
 * Priority: queued follow-up → overdue anchor → eligible dynamic (coin flip) → least-seen harbor event.
 * Harbor picks keep the v1 rule: nothing repeats until every harbor event has appeared.
 */
export function pickV2EventWithSource(ctx: V2EventContext, rng: () => number): V2EventPick {
  const queued = ctx.queuedFollowupEventIds.find((id) => V2_EVENT_BY_ID[id]);
  if (queued) return { def: V2_EVENT_BY_ID[queued], source: 'followup' };

  const anchor = anchorEvents.find((e) => (e.anchorTide ?? 99) <= ctx.tide && !ctx.seenEventIds.includes(e.id));
  if (anchor) return { def: anchor, source: 'anchor' };

  const dyn = dynamicEvents.filter(
    (e) => ctx.tide >= e.minTide && !ctx.seenEventIds.includes(e.id) && (e.eligible ? e.eligible(ctx) : true),
  );
  if (dyn.length > 0 && rng() < DYNAMIC_EVENT_CHANCE) {
    return { def: dyn[Math.min(dyn.length - 1, Math.floor(rng() * dyn.length))], source: 'dynamic' };
  }

  const timesSeen = (e: V2EventDef): number => ctx.seenEventIds.filter((id) => id === e.id).length;
  const fewest = Math.min(...harborEvents.map(timesSeen));
  const freshest = harborEvents.filter((e) => timesSeen(e) === fewest);
  const unlocked = freshest.filter((e) => ctx.tide >= e.minTide);
  const pool = unlocked.length > 0 ? unlocked : freshest;
  const lastSeen = ctx.seenEventIds[ctx.seenEventIds.length - 1];
  const notLast = pool.filter((e) => e.id !== lastSeen);
  const options = notLast.length > 0 ? notLast : pool;
  return { def: options[Math.min(options.length - 1, Math.floor(rng() * options.length))], source: 'harbor' };
}

export function pickV2Event(ctx: V2EventContext, rng: () => number): V2EventDef {
  return pickV2EventWithSource(ctx, rng).def;
}

export function eventAct(def: V2EventDef): ActId {
  return actForTide(def.anchorTide ?? def.minTide);
}
