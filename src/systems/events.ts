import type { RunState } from '../types/game';
import type { HarborEventChoice, HarborEventDef, HarborEventId } from './types';

// Outcome contract: moneyDelta is net and already includes any upfront cost.
// Sale value from sellLeftmostLureDouble is not in moneyDelta, so whoever applies it must add it.

const hasLureSlot = (run: RunState): boolean => run.lures.length < run.lureSlots;
const hasBaitSlot = (run: RunState): boolean => run.baits.length < run.baitSlots;
const always = (): boolean => true;

const leave = (label: string, summary: string): HarborEventChoice => ({
  id: 'leave',
  label,
  rewardText: 'Nothing',
  canAfford: always,
  resolve: () => ({ summary }),
});

export const HARBOR_EVENT_LIST: HarborEventDef[] = [
  {
    id: 'shady_smuggler',
    title: 'Shady Smuggler',
    prompt: 'A smuggler opens a coat lined with shiny Lures.',
    spriteId: 'prism_feather',
    choices: [
      {
        id: 'buy',
        label: 'Buy a Lure',
        costText: '$9',
        rewardText: 'Random Polychrome Lure',
        canAfford: (run) => run.money >= 9 && hasLureSlot(run),
        resolve: () => ({ summary: 'You paid $9 for a Polychrome Lure.', moneyDelta: -9, grantPolychromeLure: true }),
      },
      {
        id: 'steal',
        label: 'Steal some Bait',
        riskText: '40% chance to lose up to $4',
        rewardText: 'Random Bait',
        canAfford: hasBaitSlot,
        resolve: (run, rng) => {
          if (rng() < 0.6) return { summary: 'You got away with a Bait.', grantRandomBait: true };
          const fine = Math.min(4, Math.max(0, run.money));
          return fine > 0
            ? { summary: `Caught. You paid $${fine}.`, moneyDelta: -fine }
            : { summary: 'Caught, but you had no money to take.' };
        },
      },
      leave('Walk away', 'You kept walking.'),
    ],
  },
  {
    id: 'driftwood_bottle',
    title: 'Driftwood Bottle',
    prompt: 'A bottle washes up with a map and some coins inside.',
    spriteId: 'ui_chart_shoreline',
    choices: [
      {
        id: 'map',
        label: 'Read the map',
        rewardText: 'Level up 2 random fish families',
        canAfford: always,
        resolve: () => ({ summary: 'The map leveled up 2 fish families.', upgradeRandomFamilies: 2 }),
      },
      {
        id: 'coins',
        label: 'Take the coins',
        rewardText: '+$6',
        canAfford: always,
        resolve: () => ({ summary: 'You shook out $6.', moneyDelta: 6 }),
      },
    ],
  },
  {
    id: 'old_mans_wager',
    title: "Old Man's Wager",
    prompt: 'An old angler flips a coin and names the stakes.',
    spriteId: 'gamblers_dice',
    choices: [
      {
        id: 'bet',
        label: 'Take the bet',
        costText: '$6',
        riskText: '50% chance to win nothing',
        rewardText: 'Win $15',
        canAfford: (run) => run.money >= 6,
        resolve: (_run, rng) =>
          rng() < 0.5
            ? { summary: 'You won $15 on a $6 bet.', moneyDelta: 9 }
            : { summary: 'You lost the $6 bet.', moneyDelta: -6 },
      },
      leave('Walk away', 'You kept your money.'),
    ],
  },
  {
    id: 'wishing_well',
    title: 'Wishing Well',
    prompt: 'Old coins glint at the bottom of the harbor well.',
    spriteId: 'ui_coin',
    choices: [
      {
        id: 'toss',
        label: 'Make a wish',
        costText: '$3',
        riskText: 'Random prize',
        rewardText: '3 Pearls, 3 Chum or a Polychrome next catch',
        canAfford: (run) => run.money >= 3,
        resolve: (run, rng) => {
          const roll = rng();
          // A second Polychrome cast would be wasted, so it falls through to Pearls.
          if (roll < 0.2 && !run.activeBuffs.nextCastPoly) {
            return { summary: 'Your next catch will be Polychrome.', moneyDelta: -3, grantNextCastPoly: true };
          }
          return roll < 0.6
            ? { summary: 'The well gave you 3 Pearls.', moneyDelta: -3, pearlDelta: 3 }
            : { summary: 'The well gave you 3 Chum.', moneyDelta: -3, chumDelta: 3 };
        },
      },
      leave('Save your coins', 'You left the well alone.'),
    ],
  },
  {
    id: 'sunken_crate',
    title: 'Sunken Crate',
    prompt: 'A sealed crate hangs from the dock winch.',
    spriteId: 'greedy_crab_pot',
    choices: [
      {
        id: 'pry',
        label: 'Pry it open',
        costText: '$3',
        riskText: '50% Lure, 50% Bait',
        rewardText: 'Random Lure, or random Bait and $4',
        canAfford: (run) => run.money >= 3 && hasLureSlot(run) && hasBaitSlot(run),
        resolve: (_run, rng) =>
          rng() < 0.5
            ? { summary: 'You found a Lure in the crate.', moneyDelta: -3, grantRandomLure: true }
            : { summary: 'You found a Bait and $4 in the crate.', moneyDelta: 1, grantRandomBait: true },
      },
      {
        id: 'sell',
        label: 'Sell it unopened',
        rewardText: '+$4',
        canAfford: always,
        resolve: () => ({ summary: 'You sold the crate for $4.', moneyDelta: 4 }),
      },
    ],
  },
  {
    id: 'bio_bloom',
    title: 'Bio Bloom',
    prompt: 'Glowing plankton fills the harbor and fish crowd in.',
    spriteId: 'lantern_angler',
    choices: [
      {
        id: 'study',
        label: 'Study the fish',
        rewardText: 'Level up 2 random fish families',
        canAfford: always,
        resolve: () => ({ summary: 'You leveled up 2 fish families.', upgradeRandomFamilies: 2 }),
      },
      {
        id: 'scoop',
        label: 'Scoop the plankton',
        rewardText: '+3 Chum',
        canAfford: always,
        resolve: () => ({ summary: 'You scooped up 3 Chum.', chumDelta: 3 }),
      },
    ],
  },
  {
    id: 'harbor_inspector',
    title: 'Harbor Inspector',
    prompt: 'The inspector eyes your tackle box and taps a clipboard.',
    spriteId: 'tax_collector',
    choices: [
      {
        id: 'sell',
        label: 'Sell your leftmost Lure',
        costText: 'Leftmost Lure',
        rewardText: '2× its sell value',
        canAfford: (run) => run.lures.length > 0,
        resolve: () => ({ summary: 'You sold your leftmost Lure for double.', sellLeftmostLureDouble: true }),
      },
      {
        id: 'fine',
        label: 'Pay the fine',
        costText: '$4',
        rewardText: '+3 Pearls',
        canAfford: (run) => run.money >= 4,
        resolve: () => ({ summary: 'You paid $4 and got 3 Pearls.', moneyDelta: -4, pearlDelta: 3 }),
      },
      leave('Show your permit', 'The inspector let you pass.'),
    ],
  },
  {
    id: 'barnacle_shrine',
    title: 'Barnacle Shrine',
    prompt: 'A crusted idol sits under the pier with an open palm.',
    spriteId: 'choog_idol',
    choices: [
      {
        id: 'prism',
        label: 'Ask for color',
        costText: '$5',
        rewardText: 'Next catch is Polychrome',
        canAfford: (run) => run.money >= 5 && !run.activeBuffs.nextCastPoly,
        resolve: () => ({ summary: 'Your next catch will be Polychrome.', moneyDelta: -5, grantNextCastPoly: true }),
      },
      {
        id: 'capsule',
        label: 'Ask for luck',
        costText: '$5',
        rewardText: '3 Pearls for Gacha',
        canAfford: (run) => run.money >= 5,
        resolve: () => ({ summary: 'The shrine gave you 3 Pearls for Gacha.', moneyDelta: -5, freeGachaPulls: 1 }),
      },
      leave('Leave it be', 'You left the shrine alone.'),
    ],
  },
  {
    id: 'tide_cartographer',
    title: 'Tide Cartographer',
    prompt: 'A mapmaker is selling charts before the tide turns.',
    spriteId: 'ui_chart_deepwater',
    choices: [
      {
        id: 'survey',
        label: 'Buy the full survey',
        costText: '$5',
        rewardText: 'Level up 2 random fish families',
        canAfford: (run) => run.money >= 5,
        resolve: () => ({ summary: 'The survey leveled up 2 fish families.', moneyDelta: -5, upgradeRandomFamilies: 2 }),
      },
      {
        id: 'discount',
        label: 'Buy a discount chart',
        costText: '$2',
        rewardText: 'Level up 1 random fish family',
        canAfford: (run) => run.money >= 2,
        resolve: () => ({ summary: 'The chart leveled up 1 fish family.', moneyDelta: -2, upgradeRandomFamilies: 1 }),
      },
      leave('Pass', 'You passed on the charts.'),
    ],
  },
  {
    id: 'golden_pelican',
    title: 'Golden Pelican',
    prompt: 'A golden pelican lands with a beak full of coins.',
    spriteId: 'golden_hook',
    choices: [
      {
        id: 'grab',
        label: 'Grab the coins',
        rewardText: '+$8',
        canAfford: always,
        resolve: () => ({ summary: 'You grabbed $8.', moneyDelta: 8 }),
      },
      {
        id: 'feed',
        label: 'Feed the pelican',
        rewardText: '+3 Pearls',
        canAfford: always,
        resolve: () => ({ summary: 'The pelican gave you 3 Pearls.', pearlDelta: 3 }),
      },
    ],
  },
  {
    id: 'deep_peddler',
    title: 'Deep Peddler',
    prompt: 'A diver surfaces with a dripping sack of goods.',
    spriteId: 'tide_pearl',
    choices: [
      {
        id: 'trade',
        label: 'Buy the bundle',
        costText: '$7',
        rewardText: 'Random Bait and 2 Pearls',
        canAfford: (run) => run.money >= 7 && hasBaitSlot(run),
        resolve: () => ({
          summary: 'You bought a Bait and 2 Pearls for $7.',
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
        resolve: () => ({ summary: 'You took 2 Chum.', chumDelta: 2 }),
      },
    ],
  },
  {
    id: 'ghost_wreck',
    title: 'Ghost Wreck',
    prompt: 'A lost ship drifts in with a light in the hold.',
    spriteId: 'ghost_shark',
    choices: [
      {
        id: 'dive',
        label: 'Search the hold',
        costText: '$5',
        riskText: '40% chance to find nothing',
        rewardText: 'Random Polychrome Lure',
        canAfford: (run) => run.money >= 5 && hasLureSlot(run),
        resolve: (_run, rng) =>
          rng() < 0.6
            ? { summary: 'You found a Polychrome Lure in the hold.', moneyDelta: -5, grantPolychromeLure: true }
            : { summary: 'The hold was empty. You lost $5.', moneyDelta: -5 },
      },
      {
        id: 'salvage',
        label: 'Salvage the deck',
        rewardText: '+$4',
        canAfford: always,
        resolve: () => ({ summary: 'You salvaged $4 of scrap.', moneyDelta: 4 }),
      },
    ],
  },
];

export const HARBOR_EVENT_BY_ID = Object.fromEntries(
  HARBOR_EVENT_LIST.map((event) => [event.id, event]),
) as Record<HarborEventId, HarborEventDef>;

/** Polychrome Lure sellers wait until Tide 2, when players can usually pay for them. */
const MIN_TIDE: Partial<Record<HarborEventId, number>> = { shady_smuggler: 2, ghost_wreck: 2 };

/**
 * Picks among the least-seen events, so nothing repeats until all 12 have appeared.
 * Append every pick to seenIds, repeats included, and each later cycle is repeat-free too.
 */
export function pickHarborEvent(
  tide: number,
  seenIds: HarborEventId[],
  rng: () => number = Math.random,
): HarborEventDef {
  const timesSeen = (event: HarborEventDef): number => seenIds.filter((id) => id === event.id).length;
  const fewest = Math.min(...HARBOR_EVENT_LIST.map(timesSeen));
  const freshest = HARBOR_EVENT_LIST.filter((event) => timesSeen(event) === fewest);

  const unlocked = freshest.filter((event) => tide >= (MIN_TIDE[event.id] ?? 1));
  const pool = unlocked.length > 0 ? unlocked : freshest;

  // Stops the last event of one cycle from opening the next.
  const lastSeen = seenIds[seenIds.length - 1];
  const notLast = pool.filter((event) => event.id !== lastSeen);
  const options = notLast.length > 0 ? notLast : pool;
  return options[Math.floor(rng() * options.length)];
}
