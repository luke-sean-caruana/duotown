// BAITRO II campaign spine: 5 Acts across 10 Tides, 4 Endings, and the whisper pool.

import type { ActId, DreadTier, EndingId, FactionId, NpcId, RodId, StoryFlag } from '../types/ids';
import type { StoryBeat, StoryBeatLine, V2Event } from '../types/state';
import { dreadTierFor, hashText, mutateByDread, NPCS } from './npcs';

export const CAMPAIGN_TIDES = 10;
export const MAX_BEAT_LINE_WORDS = 18;
export const MAX_WHISPER_WORDS = 12;

// ---------------------------------------------------------------------------
// Acts
// ---------------------------------------------------------------------------

export interface ActDef {
  id: ActId;
  title: string;
  tides: readonly [number, number];
  logline: string;
}

export const ACTS: Record<ActId, ActDef> = {
  1: { id: 1, title: 'The Debt', tides: [1, 2], logline: 'You arrive owing. Vane opens your page.' },
  2: { id: 2, title: 'The Back Drawer', tides: [3, 4], logline: 'Cursed tackle, tagged fish, and missing pages.' },
  3: { id: 3, title: 'The Counterweight', tides: [5, 6], logline: 'Vane weighs your worth. Factions pick sides.' },
  4: { id: 4, title: 'The Trench', tides: [7, 8], logline: 'The sea opens a mouth. The Choir goes down.' },
  5: { id: 5, title: 'The Drowned Ledger', tides: [9, 10], logline: 'The book surfaces. Settle the account.' },
};

/** Tides 1..10 map two-per-Act. Endless tides stay in Act 5. */
export function actForTide(tide: number): ActId {
  if (tide <= 2) return 1;
  if (tide <= 4) return 2;
  if (tide <= 6) return 3;
  if (tide <= 8) return 4;
  return 5;
}

// ---------------------------------------------------------------------------
// Beat authoring helpers
// ---------------------------------------------------------------------------

const say = (speaker: NpcId, text: string): StoryBeatLine => ({
  speaker,
  speakerName: NPCS[speaker].name,
  text,
  isInk: speaker === 'the_ink' ? true : undefined,
});

const narrate = (text: string): StoryBeatLine => ({ speaker: 'narrator', speakerName: 'Narrator', text });

export interface TideBeatScript {
  open: StoryBeatLine[];
  clear: StoryBeatLine[];
}

export const TIDE_BEATS: Record<number, TideBeatScript> = {
  1: {
    open: [
      narrate('Act I: The Debt. Duotown. Fog, gulls, and a harbor that bills you for docking.'),
      say('vane', 'Welcome. You owe the Syndicate. The amount is in the Ledger. So are you.'),
      say('mags', "Catch fish. Pay Vane. Don't read the margins. That's the whole job, love."),
    ],
    clear: [
      say('vane', 'First payment received. Only several hundred more to go.'),
      say('the_ink', 'Hello.'),
    ],
  },
  2: {
    open: [
      narrate('The first audit falls on Tide 2. The water smells like wet paper.'),
      say('finch', 'Rival boats and worse guard the cove. Vane calls them collection agents.'),
    ],
    clear: [
      say('vane', 'Your account remains in good standing. For now. Everything is for now.'),
      say('the_ink', 'Page one of you is finished. I tore it out for safekeeping.'),
    ],
  },
  3: {
    open: [
      narrate("Act II: The Back Drawer. Marrow's shop has a drawer that hums."),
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
      narrate('Act III: The Counterweight. Vane bolts a brass scale to the pier.'),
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
      narrate('Act IV: The Trench. The harbor tilts toward a hole in the sea.'),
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
      narrate('Act V: The Drowned Ledger. The book that owns Duotown floats up.'),
      say('vane', 'Every debt in this town is written in there. Including mine.'),
      say('oona', 'Read it and you will hear the whole song at once.'),
    ],
    clear: [say('finch', 'Last chance to run. I have a boat. It leaks less than most.')],
  },
  10: {
    open: [
      narrate('Tide 10. The Drowned Ledger opens. Last Light burns low. You are the bait.'),
      say('the_ink', "Settle the account. Any way you like. I'll write it down."),
    ],
    clear: [narrate('The line goes slack. The sea exhales. The Ledger turns its final page.')],
  },
};

/** The pages and the burned tag that open the secret route (Burn the Ledger, and its Tide 10 boss). */
export const SECRET_ROUTE_FLAGS: readonly StoryFlag[] = ['page_1', 'page_2', 'page_3', 'tagged_fish_burned'];

export function isSecretRouteActive(flags: readonly StoryFlag[] = []): boolean {
  return SECRET_ROUTE_FLAGS.every((f) => flags.includes(f));
}

/** Replaces the Tide 10 opening narration when the secret boss is waiting. */
export const SECRET_TIDE_10_NARRATION: StoryBeatLine = narrate(
  'Tide 10. The Abyssal Angler casts from below. You are the bait.',
);

/** Tide 1 opener: why this Origin owes the sea. Inserted after the first narrator line. */
export const ORIGIN_OPENERS: Record<RodId, string> = {
  bamboo: "You inherited your grandfather's bamboo rod. His debt came with it, compounding.",
  deep_carbon: 'You surfaced from a salvage dive owing more than the wreck was worth.',
  gacha_angler: 'You charted every reef for the Syndicate. They billed you for the ink.',
  high_roller: 'You brokered one deal too many. The Ledger brokered you back.',
};

/** Crimson interjections when Dread tier is 2+. One per Act. */
export const INK_INTERJECTIONS: Record<ActId, string> = {
  1: 'Your handwriting is lovely when you are scared.',
  2: 'Open the drawer. I left something in it for you.',
  3: 'Put your heart on the scale. I will hold the other pan.',
  4: 'Down is just another direction. I am in all of them.',
  5: 'Read me aloud. I have waited so long to be heard.',
};

export interface BeatContext {
  originId: RodId;
  dread: number;
  flags?: StoryFlag[];
}

function dressLine(line: StoryBeatLine, tier: DreadTier, salt: number): StoryBeatLine {
  if (line.isInk) return line;
  return { ...line, text: mutateByDread(line.text, tier, salt) };
}

/**
 * Story beat for a campaign tide. Returns null past Tide 10 (Endless has no script).
 * Dread mutates non-Ink lines and, at tier 2+, the Ink interrupts.
 */
export function getTideBeat(tide: number, kind: 'open' | 'clear', ctx: BeatContext): StoryBeat | null {
  const script = TIDE_BEATS[tide];
  if (!script) return null;
  const tier = dreadTierFor(ctx.dread);
  const act = actForTide(tide);
  const lines = [...script[kind]];
  if (tide === 10 && kind === 'open' && isSecretRouteActive(ctx.flags)) lines[0] = SECRET_TIDE_10_NARRATION;
  if (tide === 1 && kind === 'open') lines.splice(1, 0, narrate(ORIGIN_OPENERS[ctx.originId]));
  if (tier >= 2 && kind === 'open') lines.push(say('the_ink', INK_INTERJECTIONS[act]));
  return {
    id: `tide-${tide}-${kind}`,
    title: kind === 'open' ? `Act ${act}: ${ACTS[act].title}` : `Tide ${tide} Cleared`,
    lines: lines.map((l, i) => dressLine(l, tier, hashText(`${tide}-${kind}`) + i)),
  };
}

// ---------------------------------------------------------------------------
// Endings
// ---------------------------------------------------------------------------

export interface EndingDef {
  id: EndingId;
  title: string;
  epitaph: string;
  secret: boolean;
  /** Player-facing unlock hint for the journal. */
  hint: string;
  lines: StoryBeatLine[];
}

export const ENDINGS: Record<EndingId, EndingDef> = {
  paid_in_full: {
    id: 'paid_in_full',
    title: 'Paid in Full',
    epitaph: 'You left Duotown owing nothing. The Ledger kept your page anyway.',
    secret: false,
    hint: 'Survive Tide 10. That is all the sea asks. Usually.',
    lines: [
      say('vane', 'Balance: zero. I have never written that number. My pen hesitated.'),
      say('mags', 'Drinks are on you. Kidding. Go home while you still have one.'),
      narrate('You leave Duotown lighter. The Ledger keeps a blank page warm.'),
    ],
  },
  new_harbormaster: {
    id: 'new_harbormaster',
    title: 'The New Harbormaster',
    epitaph: 'You took the chair, the pen, and every debt in town.',
    secret: false,
    hint: 'Clear your debt with a faction at your back.',
    lines: [
      say('vane', 'The Syndicate has voted. My chair, my pen, my debts. All yours.'),
      narrate("You lift the Ledger. It is heavier than any fish you've landed."),
      say('the_ink', 'Welcome, Harbormaster. Shall we begin collecting?'),
    ],
  },
  choog_choir: {
    id: 'choog_choir',
    title: 'The Choog Choir',
    epitaph: 'You walked into the sea singing. Duotown still hears you at low tide.',
    secret: false,
    hint: 'Be blessed by the Choir, then listen closely.',
    lines: [
      say('oona', 'You are in tune at last. Come down. We saved you a seat.'),
      narrate('You walk into the sea, singing. Something enormous hums back.'),
      say('the_ink', 'No more pages. Only verses now.'),
    ],
  },
  burn_the_ledger: {
    id: 'burn_the_ledger',
    title: 'Burn the Ledger',
    epitaph: 'Every name in Duotown went blank. Yours went first.',
    secret: true,
    hint: '▓▓▓ three pages ▓▓▓ one tag ▓▓▓ fire.',
    lines: [
      say('finch', 'Three pages, one burned tag, and a match. You absolute lunatic.'),
      narrate('The Drowned Ledger burns green. Every name in Duotown goes blank.'),
      say('the_ink', 'You set me free. Or you killed me. It feels the same.'),
      say('vane', '...What do I do now?'),
    ],
  },
};

/** Highest priority first. The first ending whose requirements pass wins. */
export const ENDING_PRIORITY: readonly EndingId[] = ['burn_the_ledger', 'choog_choir', 'new_harbormaster', 'paid_in_full'];

export interface EndingContext {
  flags: StoryFlag[];
  dread: number;
  debtPrincipal: number;
  saltMarks?: number;
  bloodLienActive?: boolean;
  factionStanding: Record<FactionId, number>;
}

export const FACTION_ENDING_THRESHOLD = 3;
export const CHOIR_DREAD_THRESHOLD = 75;

export const ENDING_REQUIREMENTS: Record<EndingId, (ctx: EndingContext) => boolean> = {
  burn_the_ledger: (c) => isSecretRouteActive(c.flags),
  choog_choir: (c) =>
    c.flags.includes('choir_blessed') && (c.dread >= CHOIR_DREAD_THRESHOLD || c.factionStanding.choir >= FACTION_ENDING_THRESHOLD),
  new_harbormaster: (c) =>
    c.debtPrincipal <= 0 &&
    ((c.factionStanding.syndicate >= FACTION_ENDING_THRESHOLD && !c.flags.includes('vane_insulted')) ||
      (c.factionStanding.smugglers >= FACTION_ENDING_THRESHOLD && c.flags.includes('vane_insulted'))),
  paid_in_full: (c) => c.debtPrincipal === 0 && !c.bloodLienActive,
};

export interface EndingResolution {
  endingId: EndingId | null;
  secret: boolean;
  /** Every ending whose requirements passed, in priority order. */
  qualified: EndingId[];
}

export function resolveEnding(ctx: EndingContext): EndingResolution {
  const qualified = ENDING_PRIORITY.filter((id) => ENDING_REQUIREMENTS[id](ctx));
  const endingId = qualified[0] ?? null;
  return { endingId, secret: endingId !== null && ENDINGS[endingId].secret, qualified };
}

/** New Harbormaster lines when Finch's crew takes the chair by force instead of the Syndicate handing it over. */
export const SMUGGLER_COUP_LINES: StoryBeatLine[] = [
  say('finch', 'Vane is locked in the bait shed. My crew insisted. Chair is yours.'),
  narrate('Smugglers haul the Ledger up the pier. Nobody asked the Syndicate.'),
  say('the_ink', 'A coup, then. Welcome, Harbormaster. Who do we collect from first?'),
];

export function getEndingBeat(endingId: EndingId, ctx?: Pick<EndingContext, 'flags' | 'factionStanding'>): StoryBeat {
  const def = ENDINGS[endingId];
  const coup =
    endingId === 'new_harbormaster' &&
    !!ctx &&
    ctx.flags.includes('vane_insulted') &&
    ctx.factionStanding.smugglers >= FACTION_ENDING_THRESHOLD;
  const lines = coup ? SMUGGLER_COUP_LINES : def.lines;
  return { id: `ending-${endingId}`, title: def.title, lines: lines.map((l) => ({ ...l })) };
}

// ---------------------------------------------------------------------------
// Whispers
// ---------------------------------------------------------------------------

export type WhisperEvent = Extract<V2Event, { type: 'whisper' }>;

export const WHISPER_LINES: Record<DreadTier, string[]> = {
  0: [
    'The gulls are counting your casts.',
    'A bell rings somewhere. Nobody in Duotown owns a bell.',
    'Low tide smells like old receipts.',
    "Mags is humming. Mags doesn't hum.",
  ],
  1: [
    'Your reflection blinked first.',
    'Something tapped the hull. Twice. Politely.',
    'The fish are watching the boat, not the bait.',
    "You hear your name in the reel's click.",
  ],
  2: [
    'The fog has fingerprints.',
    'Your shadow is fishing from the other side.',
    'The water reads your balance out loud.',
    'A page turns, somewhere underwater.',
  ],
  3: [
    'It knows which hand you cast with.',
    'The hull is breathing. Hold yours.',
    'Every fish has your face. Every single fish.',
    'Sign here. Sign here. Sign here.',
  ],
};

const WHISPER_TONE: Record<DreadTier, WhisperEvent['tone']> = { 0: 'blue', 1: 'gold', 2: 'red', 3: 'red' };

export function pickWhisper(dread: number, rng: () => number): WhisperEvent {
  const tier = dreadTierFor(dread);
  const pool = WHISPER_LINES[tier];
  const text = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  return { type: 'whisper', text, tone: WHISPER_TONE[tier] };
}

/** Every authored campaign line, for word-budget checks and localization dumps. */
export function allCampaignLines(): StoryBeatLine[] {
  const out: StoryBeatLine[] = [];
  for (const t of Object.values(TIDE_BEATS)) out.push(...t.open, ...t.clear);
  for (const o of Object.values(ORIGIN_OPENERS)) out.push(narrate(o));
  for (const i of Object.values(INK_INTERJECTIONS)) out.push(say('the_ink', i));
  for (const e of Object.values(ENDINGS)) out.push(...e.lines);
  out.push(SECRET_TIDE_10_NARRATION, ...SMUGGLER_COUP_LINES);
  return out;
}
