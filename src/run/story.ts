// Ten days in Duotown, told a line at a time each morning and each night.
import type { PortraitId } from '../art/portraits';

export type Speaker = 'vane' | 'marrow' | 'oona' | 'finch' | 'mags' | 'the_ink';

export const SPEAKERS: Record<Speaker, string> = {
  vane: 'Harbormaster Vane',
  marrow: 'Old Marrow',
  oona: 'Sister Oona',
  finch: 'Finch',
  mags: 'Mags',
  the_ink: 'The Ink',
};
export const portraitOf = (speaker: Speaker): PortraitId => `npc_${speaker}`;

export interface Line {
  /** `you` shows the angler, and is narrated like a line with no speaker. */
  speaker?: Speaker | 'you';
  text: string;
}
const say = (speaker: Speaker, text: string): Line => ({ speaker, text });
const narrate = (text: string): Line => ({ text });

/** Each act runs for two days. */
const ACTS = ['The Debt', 'The Back Drawer', 'The Counterweight', 'The Trench', 'The Drowned Ledger'];

const DAY_BEATS: Record<number, { open: Line[]; clear: Line[] }> = {
  1: {
    open: [
      narrate('Duotown. Fog, gulls, and a harbor that bills you for docking.'),
      { speaker: 'you', text: "You inherited your grandfather's bamboo rod. His debt came with it, compounding." },
      say('vane', 'Welcome. You owe the Syndicate. The amount is in the Ledger. So are you.'),
      say('mags', "Catch fish. Pay Vane. Don't read the margins. That's the whole job, love."),
    ],
    clear: [
      say('vane', 'First payment received. Only eleven hundred more to go.'),
      say('the_ink', 'Hello.'),
    ],
  },
  2: {
    open: [
      narrate('The water smells like wet paper.'),
      say('finch', 'Rival boats and worse guard the cove. Vane calls them collection agents.'),
    ],
    clear: [
      say('vane', 'Your account remains in good standing. For now. Everything is for now.'),
      say('the_ink', 'Page one of you is finished. I tore it out for safekeeping.'),
    ],
  },
  3: {
    open: [
      narrate("Marrow's shop has a drawer that hums."),
      say('marrow', 'Cursed tackle outsells clean. Do not ask why. I never do.'),
      say('oona', 'The Choir sings louder this tide. Some of the notes have teeth.'),
    ],
    clear: [say('mags', "A fish came in wearing Vane's tag. Nobody tagged it. Nobody living.")],
  },
  4: {
    open: [
      say('finch', 'Rumor says the Ledger is missing pages. Missing pages are worth money.'),
      say('vane', 'Pages are not missing. They are overdue.'),
    ],
    clear: [
      narrate('The fog peels back. Past the breakwater, the water goes very dark.'),
      say('the_ink', 'You keep finding my pages. Keep going. I want to be whole.'),
    ],
  },
  5: {
    open: [
      narrate('Vane bolts a brass scale to the pier.'),
      say('vane', 'Your debt on one pan. Your worth on the other. Let us see.'),
      say('mags', "He weighed my brother once. Scale tipped. Brother didn't come home."),
    ],
    clear: [say('vane', 'Balanced. Barely. The scale and I both remember barely.')],
  },
  6: {
    open: [
      say('oona', 'The Choir keeps a scale too. It weighs voices, not coins.'),
      say('finch', 'Pick a side, friend. The neutral ones drown first.'),
    ],
    clear: [
      narrate('The tide goes out and does not fully come back.'),
      say('the_ink', 'Half your story is mine now. The better half.'),
    ],
  },
  7: {
    open: [
      narrate('The harbor tilts toward a hole in the sea.'),
      say('oona', 'The Mouth has opened. The Choir goes down to sing. Come.'),
      say('marrow', 'Sold a lantern to everyone who went down. Nobody returned one.'),
    ],
    clear: [say('finch', 'Something down there has been fishing for us. Patiently. For years.')],
  },
  8: {
    open: [
      say('mags', 'Half the town stopped sleeping. The other half stopped waking.'),
      say('vane', 'The Syndicate will continue operations, pending an audit of the abyss.'),
    ],
    clear: [
      narrate('Your line comes up wet with ink instead of water.'),
      say('the_ink', 'Almost there. Bring the book home.'),
    ],
  },
  9: {
    open: [
      narrate('The book that owns Duotown floats up.'),
      say('vane', 'Every debt in this town is written in there. Including mine.'),
      say('oona', 'Read it and you will hear the whole song at once.'),
    ],
    clear: [say('finch', 'Last chance to run. I have a boat. It leaks less than most.')],
  },
  10: {
    open: [
      narrate('The Drowned Ledger opens. Last Light burns low. You are the bait.'),
      say('the_ink', "Settle the account. Any way you like. I'll write it down."),
    ],
    clear: [narrate('The line goes slack. The sea exhales. The Ledger turns its final page.')],
  },
};

const SPECIAL = {
  /** The first payment missed. The second ends the run. */
  late: {
    title: 'Final Notice',
    lines: [
      say('vane', 'Short. I have taken what you had and carried the rest to tomorrow, with a quarter on top.'),
      say('vane', 'There is no second notice. I find it saves ink.'),
    ],
  },
  won: {
    title: 'Paid in Full',
    lines: [
      say('vane', 'Balance: zero. I have never written that number. My pen hesitated.'),
      say('mags', 'Drinks are on you. Kidding. Go home while you still have one.'),
      narrate('You leave Duotown lighter. The Ledger keeps a blank page warm.'),
    ],
  },
  lost: {
    title: 'Boat Impounded',
    lines: [
      narrate('Harbormaster Vane seals your ledger and seizes the vessel.'),
      say('the_ink', 'Do not worry. I saved your page.'),
    ],
  },
};

export type Beat = 'open' | 'clear' | keyof typeof SPECIAL;

/** The act a day belongs to, and whether the day is its first. */
export function actOf(day: number): { number: number; title: string; opens: boolean } {
  const number = Math.ceil(day / 2);
  return { number, title: ACTS[number - 1], opens: day % 2 === 1 };
}

export function getBeat(day: number, beat: Beat): { title: string; lines: readonly Line[] } {
  if (beat === 'open') return { title: `Day ${day}: ${actOf(day).title}`, lines: DAY_BEATS[day].open };
  if (beat === 'clear') return { title: `Day ${day} paid`, lines: DAY_BEATS[day].clear };
  return SPECIAL[beat];
}
