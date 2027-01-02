// Who turns up on the dock some evenings. Every offer trades cash, bait, tackle and tomorrow's payment.
import type { Speaker } from './story';

export interface Outcome {
  summary: string;
  cash?: number;
  /** Added to tomorrow's payment. Negative takes some off. */
  due?: number;
  /** Extra bait for tomorrow only. */
  bait?: number;
  /** Bait lost every day from now on. */
  baitLost?: number;
  /** A random piece of tackle. */
  tackle?: boolean;
}

export interface Choice {
  label: string;
  effect: string;
  cost?: number;
  resolve: (rng: () => number, cash: number) => Outcome;
}

export interface DockEvent {
  title: string;
  speaker: Speaker;
  prompt: string;
  minDay: number;
  /** Kept off the dock until there is a second week to put it in. */
  held?: boolean;
  choices: readonly Choice[];
}

const leave = (label: string, summary: string): Choice => ({ label, effect: 'Nothing', resolve: () => ({ summary }) });

const EVENT_DATA = {
  old_mans_wager: {
    title: "Old Man's Haul", speaker: 'marrow', minDay: 1,
    prompt: "Fifteen for the bag. Could be treasure, could be kelp. I've looked. I'm not saying.",
    choices: [
      {
        label: 'Buy the haul', cost: 15, effect: 'Even odds: $40, or nothing',
        resolve: (rng) => (rng() < 0.5
          ? { summary: 'Ambergris! Worth $40 on the dock. Marrow checks the bag twice.', cash: 40 }
          : { summary: 'Rotted kelp and mud. Fifteen dollars gone. Marrow wheezes his apologies.' }),
      },
      leave('Walk away', 'You kept your silver. Marrow dragged the net back inside.'),
    ],
  },
  sunken_crate: {
    title: 'Sunken Crate', speaker: 'mags', minDay: 1,
    prompt: "Found this under the pier. I've not opened it. That's how you get involved.",
    choices: [
      {
        label: 'Pry it open', cost: 10, effect: 'Even odds: a piece of tackle, or 2 extra bait tomorrow',
        resolve: (rng) => (rng() < 0.5
          ? { summary: 'Tackle inside, wrapped in old wanted posters.', tackle: true }
          : { summary: 'Bait, plus a smell Mags will charge you for.', bait: 2 }),
      },
      { label: 'Sell it unopened', effect: '+$10', resolve: () => ({ summary: 'Mags buys it for $10. She will never open it either.', cash: 10 }) },
    ],
  },
  shady_smuggler: {
    title: 'Shady Smuggler', speaker: 'finch', minDay: 2,
    prompt: 'All of this fell off a boat. I was on the boat. I was quite near the edge.',
    choices: [
      { label: 'Buy a piece', cost: 18, effect: 'Random tackle', resolve: () => ({ summary: 'You paid $18. Finch winks. The tackle is still warm.', tackle: true }) },
      {
        label: "Put it on Finch's tab", effect: 'Random tackle, but tomorrow costs $25 more',
        resolve: () => ({ summary: "Finch writes your name in a smaller, meaner ledger. 'We'll talk.'", tackle: true, due: 25 }),
      },
      leave('Walk away', 'You kept walking. Finch kept smiling.'),
    ],
  },
  golden_pelican: {
    title: 'The Regular', speaker: 'pelican', minDay: 1,
    prompt: "The pelican lands on Mags' bar, sets down a lantern and opens its beak. It is full of coins. It stares.",
    choices: [
      { label: 'Grab the coins', effect: '+$15', resolve: () => ({ summary: 'You grab $15. The pelican memorizes your face.', cash: 15 }) },
      { label: 'Feed the pelican', effect: '+2 bait tomorrow', resolve: () => ({ summary: 'It swallows your sardine and coughs up something livelier.', bait: 2 }) },
    ],
  },
  tagged_catch: {
    title: 'The Unlicensed Fish', speaker: 'vane', minDay: 2,
    prompt: 'This fish has no permit. One of you will have to answer for it.',
    choices: [
      {
        label: 'Hand it to Vane', effect: 'Tomorrow costs $25 less',
        resolve: () => ({ summary: "Vane pockets the fish. 'Your honesty is noted. And invoiced, at a discount.'", due: -25 }),
      },
      { label: 'Keep it', effect: '+$18', resolve: () => ({ summary: "You keep it. Vane writes something down. 'We'll be in touch.'", cash: 18 }) },
    ],
  },
  ledgers_margin: {
    title: "The Ledger's Margin", speaker: 'the_ink', minDay: 3, held: true,
    prompt: "Crimson words bloom in your logbook margin: 'I can make the numbers smaller.'",
    choices: [
      {
        label: 'Sign in the margin', effect: 'Tomorrow costs $50 less, but you get 1 less bait every day',
        resolve: () => ({ summary: 'Your signature soaks in. Your veins go a little darker. The numbers shrink.', due: -50, baitLost: 1 }),
      },
      leave('Strike it out', 'You buy correction fluid from Mags. It hisses. The words retreat.'),
    ],
  },
  finch_vault_map: {
    title: "Finch's Treasure Map", speaker: 'finch', minDay: 4,
    prompt: 'Genuine treasure map. X marks the spot. Ignore that it looks like your shack.',
    choices: [
      {
        label: 'Dig for it tonight', effect: 'Even odds: +$50, or tomorrow costs $40 more',
        resolve: (rng) => (rng() < 0.5
          ? { summary: 'It was your shack. There was $50 under the floor. Finch looks more surprised than you.', cash: 50 }
          : { summary: 'It was your shack. Vane fines you $40 for digging up a floor without a permit.', due: 40 }),
      },
      leave('Slide it back', "Finch folds the map away. 'Your loss. Possibly mine.'"),
    ],
  },
  the_counterweight: {
    title: 'Weights and Measures', speaker: 'vane', minDay: 5,
    prompt: 'The scale is new. I am very pleased with it. Put something on it. Anything.',
    choices: [
      {
        label: 'Weigh your coin', cost: 30, effect: 'Tomorrow costs $50 less',
        resolve: () => ({ summary: "Coin on the pan counts for more. 'The scale is generous. I am not.'", due: -50 }),
      },
      {
        label: 'Step on the scale yourself', effect: 'Tomorrow costs $15 less',
        resolve: () => ({ summary: "You weigh less than you owe. Vane sighs. 'Most people do.'", due: -15 }),
      },
    ],
  },
} satisfies Record<string, DockEvent>;

export type EventId = keyof typeof EVENT_DATA;
export const EVENTS: Record<EventId, DockEvent> = EVENT_DATA;

export function rollEvent(seen: readonly EventId[], day: number, rng: () => number): EventId | null {
  const left = (Object.keys(EVENTS) as EventId[]).filter((id) => !EVENTS[id].held && !seen.includes(id) && day >= EVENTS[id].minDay);
  return left[Math.floor(rng() * left.length)] ?? null;
}
