// Captain's Log: reactive journal entries that rewrite themselves as Dread climbs.
// Each entry stores a clear reading, a Dread reading, and optional crimson marginalia from the Ink.
// Entry #0 carries memory across runs from MetaProfile.lastRunSummary.

import type { AmendmentId, EndingId, FactionId, RodId, StoryFlag, V2BossRuleId, V2EventId } from '../types/ids';
import type { CaptainLogEntry, LastRunSummary, NarrativeRunState, V2MetaProfile } from '../types/state';
import { ENDINGS } from './campaign';
import { BOSS_NAMES, DREAD_TIER_NAMES, dreadTierFor, hashText, isRivalBoss, mutateByDread, ORIGIN_TITLE_BY_ROD } from './npcs';
import { V2_EVENT_BY_ID } from './events';

export const MAX_LOG_WORDS = 24;
export const MAX_EVENT_LOG_WORDS = 32;
export const ENTRY_ZERO_ID = 'log-0';

export type LogTrigger =
  | 'run_start'
  | 'tide_clear'
  | 'boss_defeated'
  | 'limp_home'
  | 'debt_paid'
  | 'debt_defaulted'
  | 'amendment_signed'
  | 'dread_tier_up'
  | 'page_found'
  | 'event'
  | 'ending';

export interface LogInput {
  trigger: LogTrigger;
  tide: number;
  dread: number;
  originId: RodId;
  eventId?: V2EventId;
  eventSummary?: string;
  bossId?: V2BossRuleId;
  amendmentId?: AmendmentId;
  endingId?: EndingId;
  amount?: number;
  pageNumber?: 1 | 2 | 3;
  flags?: StoryFlag[];
}

export const AMENDMENT_NAMES: Record<AmendmentId, string> = {
  pawn_slot: 'the Pawn Slot amendment',
  ink_in_veins: 'Ink in Veins',
  mortgage_tank: 'the Tank Mortgage',
  short_the_tide: 'Short the Tide',
};

interface LogTemplate {
  clear: (i: LogInput) => string;
  dread: (i: LogInput) => string;
  marginalia: (i: LogInput) => string;
  /** Marginalia is written even at low Dread for these triggers. */
  alwaysMarked?: boolean;
}

const boss = (i: LogInput): string => (i.bossId ? BOSS_NAMES[i.bossId] : 'the thing below');
const cap = (s: string): string => (s.length > 0 ? s[0].toUpperCase() + s.slice(1) : s);
const amend = (i: LogInput): string => (i.amendmentId ? AMENDMENT_NAMES[i.amendmentId] : 'something');

export const LOG_TEMPLATES: Record<LogTrigger, LogTemplate> = {
  run_start: {
    clear: (i) => `Tide ${i.tide}. Arrived in Duotown owing the Syndicate. ${ORIGIN_TITLE_BY_ROD[i.originId]}, Vane called me.`,
    dread: (i) => `Tide ${i.tide}. Arrived. Or returned. Vane already had my page open.`,
    marginalia: () => 'Welcome back.',
  },
  tide_clear: {
    clear: (i) => `Tide ${i.tide} cleared. Quota met, line holding, hold smelling of profit.`,
    dread: (i) => `Tide ${i.tide} cleared. The quota was fed. Something else was fed too.`,
    marginalia: () => 'You fed me as well. Thank you.',
  },
  boss_defeated: {
    clear: (i) =>
      isRivalBoss(i.bossId)
        ? `Tide ${i.tide}. Outfished ${boss(i)} on open water. Their skiff turned back empty.`
        : `Tide ${i.tide}. Drove back ${boss(i)}. My arms will remember that pull for years.`,
    dread: (i) =>
      isRivalBoss(i.bossId)
        ? `Tide ${i.tide}. Outfished ${boss(i)}. They grinned across the chop like I lost.`
        : `Tide ${i.tide}. ${cap(boss(i))} rose smiling from the deep. I do not think it lost.`,
    marginalia: (i) => (isRivalBoss(i.bossId) ? 'They let you win. Ask why.' : 'It let you win. Ask why.'),
  },
  limp_home: {
    clear: (i) => `Tide ${i.tide}. Limped home from ${boss(i)}. Pride costs less than a hull.`,
    dread: (i) =>
      isRivalBoss(i.bossId)
        ? `Tide ${i.tide}. Fled ${boss(i)}. Their lantern trailed my stern to the harbor, then waited.`
        : `Tide ${i.tide}. Fled ${boss(i)}. It followed my wake to the harbor, then waited.`,
    marginalia: () => 'Running is a kind of signature.',
  },
  debt_paid: {
    clear: (i) => `Tide ${i.tide}. Paid Vane $${i.amount ?? 0}. He smiled like a drawer closing.`,
    dread: (i) => `Tide ${i.tide}. Paid $${i.amount ?? 0}. The coins were warm when he took them.`,
    marginalia: () => 'Coin was never the currency.',
  },
  debt_defaulted: {
    clear: (i) => `Tide ${i.tide}. Missed the payment. Vane wrote something small and permanent.`,
    dread: (i) => `Tide ${i.tide}. Missed it. My page got heavier. I could feel it in my chest.`,
    marginalia: () => 'Late fees are paid in breath.',
  },
  amendment_signed: {
    clear: (i) => `Tide ${i.tide}. Signed ${amend(i)}. Read it twice. Understood it once.`,
    dread: (i) => `Tide ${i.tide}. Signed ${amend(i)}. The ink kept moving after I stopped.`,
    marginalia: () => 'Good. Now we are partners.',
    alwaysMarked: true,
  },
  dread_tier_up: {
    clear: (i) => `Tide ${i.tide}. Slept badly. The ${DREAD_TIER_NAMES[dreadTierFor(i.dread)].toLowerCase()} kind of badly.`,
    dread: (i) => `Tide ${i.tide}. I did not sleep. Someone else did, in my bunk.`,
    marginalia: () => 'Shh.',
  },
  page_found: {
    clear: (i) => `Tide ${i.tide}. Found Ledger page ${i.pageNumber ?? '?'}. The handwriting changes halfway down.`,
    dread: (i) => `Tide ${i.tide}. Page ${i.pageNumber ?? '?'}. The handwriting is mine. I never wrote it.`,
    marginalia: () => 'Collect them all. Then read them aloud.',
    alwaysMarked: true,
  },
  event: {
    clear: (i) => `Tide ${i.tide}. ${eventTitle(i)}. ${i.eventSummary ?? 'Nothing worth writing. Writing it anyway.'}`,
    dread: (i) =>
      `Tide ${i.tide}. ${eventTitle(i)}. ${mutateByDread(i.eventSummary ?? 'I do not remember choosing.', 3, hashText(i.eventId ?? ''))}`,
    marginalia: (i) => (i.eventId && EVENT_MARGINALIA[i.eventId]) || 'I was there too.',
  },
  ending: {
    clear: (i) => {
      const e = ENDINGS[i.endingId ?? 'paid_in_full'];
      return `Final entry. ${e.title}. ${e.epitaph}`;
    },
    dread: (i) => `Final entry. ${ENDINGS[i.endingId ?? 'paid_in_full'].title}. The rest of this page is water.`,
    marginalia: () => 'The end. For now. Everything is for now.',
    alwaysMarked: true,
  },
};

/** Story events get bespoke crimson notes. Harbor events fall back to a generic one. */
export const EVENT_MARGINALIA: Partial<Record<V2EventId, string>> = {
  tagged_catch: 'That fish was mine before it was his.',
  three_lanterns: 'There were always four.',
  marrows_back_drawer: 'The drawer remembers every hand.',
  the_counterweight: 'You were lighter than you thought. I was heavier.',
  mouth_of_the_trench: 'It was not humming. It was reading.',
  ledgers_margin_offer: 'You wrote back. Nobody writes back.',
  finch_vault_map: 'There is no vault. There is only me.',
  salt_chapel_tithe: 'Salt preserves. Ask what she is preserving.',
  driftwood_bottle: 'I put that bottle there.',
  ghost_wreck: 'Your name is spelled right on the inside.',
};

function eventTitle(i: LogInput): string {
  return i.eventId ? V2_EVENT_BY_ID[i.eventId].title : 'Harbor business';
}

function triggerKey(i: LogInput): string {
  if (i.trigger === 'event' && i.eventId) return `event:${i.eventId}`;
  if (i.trigger === 'boss_defeated' && i.bossId) return `boss_defeated:${i.bossId}`;
  if (i.trigger === 'ending' && i.endingId) return `ending:${i.endingId}`;
  return i.trigger;
}

/** Builds a single entry. `index` is the entry's position in the log (used for a stable id). */
export function createLogEntry(input: LogInput, index: number): CaptainLogEntry {
  const tpl = LOG_TEMPLATES[input.trigger];
  const tier = dreadTierFor(input.dread);
  const marked = tpl.alwaysMarked || tier >= 2;
  return {
    id: `log-${input.tide}-${index}`,
    tide: input.tide,
    trigger: triggerKey(input),
    clearText: tpl.clear(input),
    dreadText: tpl.dread(input),
    marginalia: marked ? tpl.marginalia(input) : undefined,
    recordedAtDread: Math.max(0, Math.min(100, Math.round(input.dread))),
  };
}

export function appendLogEntry(
  narrative: NarrativeRunState,
  input: LogInput,
): { narrative: NarrativeRunState; entry: CaptainLogEntry } {
  const entry = createLogEntry(input, narrative.log.length);
  return {
    entry,
    narrative: { ...narrative, log: [...narrative.log, entry], unreadLogCount: narrative.unreadLogCount + 1 },
  };
}

export function markLogRead(narrative: NarrativeRunState): NarrativeRunState {
  return narrative.unreadLogCount === 0 ? narrative : { ...narrative, unreadLogCount: 0 };
}

export interface LogDisplay {
  text: string;
  marginalia: string | null;
  /** Render marginalia in crimson. */
  crimson: boolean;
  /** True when the reader is seeing a Dread-altered reading. */
  altered: boolean;
}

/**
 * Reactive reading: the same entry reads differently as the captain's Dread changes.
 * Tier 0: clear text. Tier 1: lightly warped clear text. Tier 2+: the Dread reading.
 * Marginalia surfaces once the reader is uneasy, or if the entry was written haunted.
 */
export function displayLogEntry(entry: CaptainLogEntry, currentDread: number): LogDisplay {
  const tier = dreadTierFor(currentDread);
  const text = tier >= 2 ? entry.dreadText : tier === 1 ? mutateByDread(entry.clearText, 1, hashText(entry.id)) : entry.clearText;
  const showMargin = !!entry.marginalia && (tier >= 1 || dreadTierFor(entry.recordedAtDread) >= 2);
  return {
    text,
    marginalia: showMargin ? (entry.marginalia as string) : null,
    crimson: showMargin,
    altered: text !== entry.clearText,
  };
}

// ---------------------------------------------------------------------------
// Entry #0 — cross-run memory
// ---------------------------------------------------------------------------

const REASON_TEXT: Record<string, string> = {
  quota_shortfall: 'I came up short on quota',
  line_rupture: 'the line snapped',
  debt_impoundment: 'Vane impounded the boat',
  abyssal_collapse: 'I stopped hearing my own thoughts',
};

/** Entry #0 for a new run. Reads the previous voyage from MetaProfile.lastRunSummary. */
export function buildEntryZero(lastRun: LastRunSummary | null, originId: RodId): CaptainLogEntry {
  const base = { id: ENTRY_ZERO_ID, tide: 0, trigger: 'memory' };
  if (!lastRun) {
    return {
      ...base,
      clearText: 'Entry #0. No previous captain. The first page was blank when I bought the book.',
      dreadText: 'Entry #0. The first page was blank. It is not blank now.',
      recordedAtDread: 0,
    };
  }
  const rodNote = lastRun.rodId !== originId ? ' Different rod this time.' : '';
  if (lastRun.won) {
    const title = ENDINGS[lastRun.endingId ?? 'paid_in_full'].title;
    return {
      ...base,
      clearText: `Entry #0. Last voyage I settled the account: ${title}. So why am I back?${rodNote}`,
      dreadText: `Entry #0. I settled it. ${title}. The book reopened itself.`,
      marginalia: 'Books reopen.',
      recordedAtDread: 0,
    };
  }
  const t = lastRun.endedAtTide;
  if (lastRun.killerBossId) {
    const killer = BOSS_NAMES[lastRun.killerBossId];
    return {
      ...base,
      clearText: `Entry #0. Last voyage ended at Tide ${t}. ${cap(killer)} took the line. Not this time.${rodNote}`,
      dreadText: `Entry #0. Tide ${t}. ${cap(killer)} still has my line. It tugs at night.`,
      marginalia: 'I kept your last page. It is still wet.',
      recordedAtDread: 0,
    };
  }
  const why = (lastRun.reason && REASON_TEXT[lastRun.reason]) || 'the sea took the rest';
  return {
    ...base,
    clearText: `Entry #0. Last voyage ended at Tide ${t}; ${why}. Starting over.${rodNote}`,
    dreadText: `Entry #0. Tide ${t}. ${cap(why)}. I remember the water closing.`,
    marginalia: 'Short entry. I underlined it.',
    recordedAtDread: 0,
  };
}

export function buildEntryZeroFromProfile(profile: Pick<V2MetaProfile, 'lastRunSummary'>, originId: RodId): CaptainLogEntry {
  return buildEntryZero(profile.lastRunSummary, originId);
}

/** Starts a run's log with Entry #0. Entry #0 does not count as unread. */
export function seedLog(narrative: NarrativeRunState, lastRun: LastRunSummary | null): NarrativeRunState {
  if (narrative.log.some((e) => e.id === ENTRY_ZERO_ID)) return narrative;
  return { ...narrative, log: [buildEntryZero(lastRun, narrative.originId), ...narrative.log] };
}

// ---------------------------------------------------------------------------
// Ledger status
// ---------------------------------------------------------------------------

const LEDGER_PAGE_FLAGS: readonly StoryFlag[] = ['page_1', 'page_2', 'page_3'];

export interface LedgerStatus {
  pagesFound: number;
  totalPages: number;
  saltMarks: number;
  krakenMarks: number;
  amendments: number;
  factions: Record<FactionId, number>;
}

/** The run's standing with the Ledger, for the Captain's Log tracker. */
export function summarizeLedgerStatus(narrative: NarrativeRunState): LedgerStatus {
  return {
    pagesFound: LEDGER_PAGE_FLAGS.filter((f) => narrative.flags.includes(f)).length,
    totalPages: LEDGER_PAGE_FLAGS.length,
    saltMarks: narrative.saltMarks,
    krakenMarks: narrative.markOfKrakenCount,
    amendments: narrative.amendments.length,
    factions: { ...narrative.factionStanding },
  };
}
