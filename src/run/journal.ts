// The fisherman's journal: a page for every fish, written up at the end of the run that first landed it.
import { FISH, FISH_LIST, type FishId } from '../fishing/fish';

/** What a written page says. Each one should match how the fish really swims, bites and fights. */
export const NOTES: Record<FishId, { where: string; habits: string }> = {
  bass: {
    where: 'Open shallows, in no hurry to leave them.',
    habits: 'Glides along at an even pace and takes any bait set down close by. Pulls one way for a good while before it turns. Start with this one.',
  },
  sunfish: {
    where: 'Close to the surface, wherever the sun gets in.',
    habits: 'A tiny shadow that flicks forward, stops, and flicks again. Bites without fuss, then turns quickly on the line.',
  },
  reed_pike: {
    where: 'Hangs among the reeds like a sunken branch.',
    habits: 'Stays dead still, then lunges. On the line it pulls in hard bursts with a lull between them. Reel in the lulls.',
  },
  crimson_koi: {
    where: 'The quiet middle of the creek.',
    habits: 'Unhurried, and heavier than it looks. Fights like a bass with more weight behind it: long, steady pulls.',
  },
  lantern_dace: {
    where: 'Slow water. People row past it at dusk and never know.',
    habits: 'Sways back and forth as it drifts. On the line it swings wide from side to side, fastest through the middle.',
  },
  clown_tang: {
    where: 'In and out of the coral heads.',
    habits: 'A small shadow that moves in flicks. It taps the bait once or twice before it means it. Sit through the taps.',
  },
  striped_reef_bass: {
    where: 'The reef edge, where the snags are worst.',
    habits: 'Nibbles first, then thrashes. It changes direction more often than anything else on the reef.',
  },
  parrotfish: {
    where: 'Grazing along the reef, and loud about it.',
    habits: 'Cruises at one steady pace. Nibbles before it bites, then pulls long and slow. Mostly you are fighting its weight.',
  },
  lionfish: {
    where: 'Under ledges, spines out.',
    habits: 'A modest shadow with a bad temper. Nibbles, bites, then thrashes left and right with hardly a pause. Mind your hands.',
  },
  flying_sardine: {
    where: 'Just under the waves, and sometimes just over them.',
    habits: 'The smallest shadow out there. Hangs still, then shoots off. It chases moving bait, and barely troubles the line.',
  },
  skipjack_runner: {
    where: 'Open water, wherever the wind is blowing.',
    habits: 'Waits, then lunges a long way at once. Keep the bait moving or it loses interest. Runs in bursts once it is hooked.',
  },
  gilt_mackerel: {
    where: 'Out in the blue, glinting.',
    habits: 'Flicks along in short darts and goes after bait that moves. Quick to turn, so keep your eyes on it and not on the gold.',
  },
  azure_barracuda: {
    where: 'Far out, hanging alone.',
    habits: 'A long wait, then a lunge at anything that moves. Its bursts heat the line fast. Brake, breathe, then reel.',
  },
  sailfin_comet: {
    where: 'The far edge of the open water, in no company.',
    habits: 'Lunges at moving bait. Hooked, it pulls faster and faster until the moment it turns. Be ready for the turn.',
  },
  mudskipper: {
    where: 'Mud banks and shallows, half out of the water.',
    habits: 'Twitchy, and it chases bait that twitches too. There is no rhythm to the way it turns. Watch it and do not guess.',
  },
  frogfish: {
    where: 'Sulking near the bottom of the bayou.',
    habits: 'Barely moves until moving bait goes past. Slow and stubborn on the line, and it likes to sit a little deep.',
  },
  eclipse_ray: {
    where: 'Out in the fog, where the water goes dark in a ring.',
    habits: 'Circles the bait before it commits. Let it. On the line it changes depth each time it turns, so follow it down and up.',
  },
  barreleye: {
    where: 'Deep holes in the bayou, looking straight up.',
    habits: 'Comes for bait that keeps moving. Its turns are quick, then slow, then quick again. It sees you through its own head.',
  },
  trench_goblin: {
    where: 'The bottom of the Trench. It does not come up willingly.',
    habits: 'Drifts like something asleep. Wants still bait. Once hooked it dives and stays deep, so keep your line down there with it.',
  },
  lantern_angler: {
    where: 'Anywhere in the Trench dark enough to need a light.',
    habits: 'It fishes too, so it knows the trick. Hold the bait still. It turns without warning or pattern.',
  },
  swordfish: {
    where: 'Passing through the Trench on the way to somewhere else.',
    habits: 'One of the biggest shadows in the sea, moving in sudden darts. Takes still bait, then turns often for something that size.',
  },
  ghost_shark: {
    where: 'The Trench. The sounding line never found how deep.',
    habits: 'A pale, darting shape that only comes to still bait. Fast, and one of the hardest fights there is. Bring good tackle.',
  },
};

/** Everyone in Duotown knows the common fish, so those pages come already written. */
export const isWritten = (journal: readonly FishId[], id: FishId): boolean =>
  FISH[id].rarity === 'common' || journal.includes(id);

/** The fish from a run that still need a page written, in page order. */
export const newPages = (journal: readonly FishId[], caught: readonly FishId[]): FishId[] =>
  FISH_LIST.map(({ id }) => id).filter((id) => caught.includes(id) && !isWritten(journal, id));

export const JOURNAL_KEY = 'baitroo_journal_v1';

/** Kept apart from the run, since it outlives every one of them. */
export function loadJournal(): FishId[] {
  try {
    const ids: unknown = JSON.parse(window.localStorage.getItem(JOURNAL_KEY) ?? '[]');
    return Array.isArray(ids) ? FISH_LIST.map(({ id }) => id).filter((id) => ids.includes(id)) : [];
  } catch {
    return [];
  }
}

export function saveJournal(journal: readonly FishId[]): void {
  try {
    window.localStorage.setItem(JOURNAL_KEY, JSON.stringify(journal));
  } catch {
    // Storage may be full or turned off. The game still plays.
  }
}
