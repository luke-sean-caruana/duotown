// A week in Duotown, told a line at a time each morning and each night.
import type { Face } from '../art/cast';

export type Speaker = 'vane' | 'marrow' | 'oona' | 'finch' | 'mags' | 'pelican' | 'the_ink';

export const SPEAKERS: Record<Speaker, string> = {
  vane: 'Harbormaster Vane',
  marrow: 'Old Marrow',
  oona: 'Sister Oona',
  finch: 'Finch',
  mags: 'Mags',
  pelican: 'The Pelican',
  the_ink: 'The Ink',
};

export interface Line {
  /** Without one the line is narrated, as is anything about you. */
  speaker?: Speaker;
  text: string;
  face?: Face;
}
const say = (speaker: Speaker, text: string, face?: Face): Line => ({ speaker, text, face });
const narrate = (text: string): Line => ({ text });

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const dayName = (day: number) => WEEK[day - 1];

const ACTS = [
  { title: 'The Debt', fromDay: 1 },
  { title: 'The Back Drawer', fromDay: 3 },
  { title: 'The Counterweight', fromDay: 4 },
  { title: 'The Trench', fromDay: 6 },
  { title: 'The Drowned Ledger', fromDay: 7 },
];

const DAY_BEATS: Record<number, { open: Line[]; clear: Line[] }> = {
  1: {
    open: [
      narrate('Duotown. Fog, gulls, and a harbor that bills you for docking.'),
      narrate("You inherited your grandfather's bamboo rod. His debt came with it, compounding."),
      say('vane', 'Welcome. You owe the Syndicate. The amount is in the Ledger. So are you.'),
      say('mags', "Catch fish. Pay Vane. Don't read the margins. That's the whole job, love."),
    ],
    clear: [
      say('vane', 'First payment received. Only five hundred and seventy-four more to go.'),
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
      narrate('Vane bolts a brass scale to the pier.'),
      say('vane', 'Your debt on one pan. Your worth on the other. Let us see.'),
      say('mags', "He weighed my brother once. Scale tipped. Brother didn't come home."),
    ],
    clear: [say('vane', 'Balanced. Barely. The scale and I both remember barely.')],
  },
  5: {
    open: [
      say('oona', 'The Choir keeps a scale too. It weighs voices, not coins.', 'happy'),
      say('finch', 'Pick a side, friend. The neutral ones drown first.'),
    ],
    clear: [
      narrate('The tide goes out and does not fully come back.'),
      say('the_ink', 'Half your story is mine now. The better half.'),
    ],
  },
  6: {
    open: [
      narrate('The harbor tilts toward a hole in the sea.'),
      say('oona', 'The Mouth has opened. The Choir goes down to sing. Come.'),
      say('marrow', 'Sold a lantern to everyone who went down. Nobody returned one.'),
    ],
    clear: [
      say('finch', 'Something down there has been fishing for us. Patiently. For years.'),
      say('the_ink', 'Almost there. Bring the book home.'),
    ],
  },
  7: {
    open: [
      narrate('The book that owns Duotown floats up.'),
      say('vane', 'Every debt in this town is written in there. Including mine.'),
      say('oona', 'Read it and you will hear the whole song at once.'),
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
  const number = ACTS.filter((act) => day >= act.fromDay).length;
  const { title, fromDay } = ACTS[number - 1];
  return { number, title, opens: day === fromDay };
}

export function getBeat(day: number, beat: Beat): { title: string; lines: readonly Line[] } {
  if (beat === 'open') return { title: `${dayName(day)}: ${actOf(day).title}`, lines: DAY_BEATS[day].open };
  if (beat === 'clear') return { title: `${dayName(day)} paid`, lines: DAY_BEATS[day].clear };
  return SPECIAL[beat];
}
