// The first week in Duotown, told a line at a time each morning and each night. Only ever funny: the hints are
// explained in docs/first-run-script.md.
import type { Face } from '../art/cast';

export type Speaker = 'vane' | 'marrow' | 'oona' | 'finch' | 'mags' | 'pelican' | 'journal' | 'the_ink';

export const SPEAKERS: Record<Speaker, string> = {
  vane: 'Harbormaster Vane',
  marrow: 'Old Marrow',
  oona: 'Sister Oona',
  finch: 'Finch',
  mags: 'Mags',
  pelican: 'The Pelican',
  journal: "Grandfather's journal",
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
  { title: 'The Inheritance', fromDay: 1 },
  { title: 'Local Customs', fromDay: 3 },
  { title: 'In Good Standing', fromDay: 4 },
  { title: 'Deep Water', fromDay: 6 },
  { title: 'Nearly There', fromDay: 7 },
];

const DAY_BEATS: Record<number, { open: Line[]; clear: Line[] }> = {
  1: {
    open: [
      narrate('Duotown. Fog, gulls, and a harbor that bills you for docking.'),
      narrate('Your grandfather has left you a shack, a bamboo rod, a debt and a journal.'),
      say('journal', "To my smartest and only grandson. If you're reading this, I'm dead. Very sad. Anyway, bass."),
      say('vane', 'Your grandfather was lost at sea. His paperwork was not.'),
      say('vane', 'Seven days. Seven payments. The envelope is extra.'),
      say('mags', "Catch fish, pay Vane, eat something. That's the whole town, love."),
    ],
    clear: [
      say('vane', 'Paid, and on time. I had a speech ready for the other thing.'),
      say('mags', "Sit anywhere but there. That's my brother Tam's place. He's back any day."),
    ],
  },
  2: {
    open: [
      say('journal', "Always let the first bass go. It's good manners, and he talks to the others."),
      say('vane', 'There was fog this morning. You were in it. I have opened a fog account.'),
      say('mags', "Rats in the attic again. Big ones. I'd swear they're wearing boots."),
    ],
    clear: [
      say('finch', 'Finch. I sell maps. Some of them are of places.'),
      say('finch', 'Your grandfather owes me for a barrel. No rush. It was a good barrel, though.'),
    ],
  },
  3: {
    open: [
      say('marrow', 'Tackle. No refunds, no returns, no browsing.'),
      say('oona', "I was so sorry about your grandfather. At least he didn't drown, dear. Terrible way to go."),
      say('oona', "You have a tenor's chin! We rehearse on Thursdays. Bring a coat.", 'happy'),
    ],
    clear: [
      say('mags', "That's Tam's dinner gone again. Plate licked clean."),
      say('mags', "It's that pelican. Look at him. Not a flicker."),
    ],
  },
  4: {
    open: [
      say('journal', 'Caught a trout as long as my arm. Congradulations to me. Short arms run in the family.'),
      say('marrow', "I've a coffin out the back. Barely used. No refunds."),
    ],
    clear: [
      say('oona', "You came to rehearsal! You were dreadful. You'll fit right in.", 'happy'),
      say('oona', 'We do have one lovely baritone. Joined us eleven years ago. Never misses a night.'),
    ],
  },
  5: {
    open: [
      say('journal', 'There is a gull on the pier called Gerald. He knows what he did.'),
      say('vane', "In forty years I have had four thousand complaints. All of them in your grandfather's handwriting."),
      say('vane', 'The post is very quiet now.'),
      say('finch', "Once you're paid up, I've a boat going south. Sets off beautifully. Always seems to end up back here."),
    ],
    clear: [
      say('mags', "That pelican's started using a fork."),
    ],
  },
  6: {
    open: [
      say('marrow', 'Off to the Trench? I used to rent out lanterns for that. Nobody ever brought one back. Thieves, the lot of them.'),
      say('journal', 'Fought something in the Trench for six hours. Told everyone it was a boot. It was a very big boot.'),
      say('vane', 'The Trench lies outside harbor limits. There is a fee for that.'),
    ],
    clear: [
      say('oona', "I ask Mags to come and hear us every week. She's always just washing a glass."),
      say('mags', "There's no party tomorrow, so stop asking. And don't look behind the bar."),
      say('vane', 'One payment left. I have pressed my good hat.'),
    ],
  },
  7: {
    open: [
      narrate('The last day. Somebody has swept the pier.'),
      say('marrow', 'Somebody bought a tin of red paint. Never saw him. Money on the step, not a word of thanks.'),
      say('journal', "If you've got this far, you're a better man than me. Better looking, too. It skips a generation."),
      say('vane', 'The last of it, by dusk. I find I have sharpened all my pencils.'),
    ],
    clear: [
      say('vane', "Balance: zero. I have run out of boxes to tick. I don't know what to do with my hands."),
    ],
  },
};

const SPECIAL = {
  /** The first payment missed. The second ends the run. */
  late: {
    title: 'Final Notice',
    lines: [
      say('vane', 'You are short. I have taken what there is, and added a quarter for my disappointment.'),
      say('mags', 'Eat something. Everyone misses one, love.'),
    ],
  },
  won: {
    title: 'Paid in Full',
    lines: [
      narrate('The whole town is in the pub. A banner hangs over the bar, still dripping red paint: CONGRADULATIONS.'),
      say('mags', "Nobody'll own up to the spelling. Drinks are on Vane. He doesn't know yet."),
      say('oona', "We've prepared a song! It has eleven verses. I'm so sorry.", 'happy'),
      say('vane', 'Your deed. The shack is yours. So is the damp.'),
      narrate('You walk home owing nobody anything. It is the best you have slept all week.'),
    ],
  },
  lost: {
    title: 'Boat Impounded',
    lines: [
      narrate('Vane tows your boat away. He has brought his own rope. He charges you for the rope.'),
      say('mags', "He'll give it back. He always does. Come and sit down."),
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
