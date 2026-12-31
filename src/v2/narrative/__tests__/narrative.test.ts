import { describe, expect, it } from 'vitest';
import { V2_ORIGIN_BY_ID } from '../../content/relicsAndCurses';
import type { DreadTier, FactionId, HatId, NpcId, RodId, StoryFlag, V2EventId } from '../../types/ids';
import type { LastRunSummary, NarrativeRunState, V2RunState } from '../../types/state';
import {
  BOSS_ARCHETYPES,
  BOSS_NAMES,
  collectBarks,
  debtBandFor,
  DEBT_BARKS,
  DREAD_BARKS,
  dreadTierFor,
  getNpcBark,
  HAT_BARKS,
  hashText,
  isRivalBoss,
  MEMORY_BARKS,
  mutateByDread,
  NPC_IDS,
  NPCS,
  ORIGIN_BARKS,
  ORIGIN_TITLE_BY_ROD,
  pickNpcBark,
  wordCount,
  type BarkTopic,
  type NpcBarkContext,
} from '../npcs';
import {
  ACTS,
  actForTide,
  allCampaignLines,
  ENDING_PRIORITY,
  ENDINGS,
  getEndingBeat,
  getTideBeat,
  MAX_BEAT_LINE_WORDS,
  MAX_WHISPER_WORDS,
  ORIGIN_OPENERS,
  pickWhisper,
  resolveEnding,
  SMUGGLER_COUP_LINES,
  WHISPER_LINES,
  type EndingContext,
} from '../campaign';
import {
  applyOutcomeToNarrative,
  buildActiveEventState,
  eventContextFromRun,
  pickV2Event,
  pickV2EventWithSource,
  resolveV2EventChoice,
  V2_EVENT_BY_ID,
  V2_EVENT_LIST,
  visibleChoices,
  type V2EventContext,
  type V2EventOutcome,
} from '../events';
import {
  appendLogEntry,
  buildEntryZero,
  buildEntryZeroFromProfile,
  createLogEntry,
  displayLogEntry,
  ENTRY_ZERO_ID,
  EVENT_MARGINALIA,
  LOG_TEMPLATES,
  markLogRead,
  MAX_EVENT_LOG_WORDS,
  MAX_LOG_WORDS,
  seedLog,
  summarizeLedgerStatus,
  type LogInput,
  type LogTrigger,
} from '../journal';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const RODS: RodId[] = ['bamboo', 'deep_carbon', 'gacha_angler', 'high_roller'];
const HATS: HatId[] = [
  'rusty_cap',
  'lantern_beanie',
  'storm_souwester',
  'straw_sunhat',
  'gilded_tricorne',
  'diving_helm',
  'tinfoil_bucket',
  'choog_crown',
];
const TIERS: DreadTier[] = [0, 1, 2, 3];
const ALL_EVENT_IDS: V2EventId[] = [
  'shady_smuggler',
  'driftwood_bottle',
  'old_mans_wager',
  'wishing_well',
  'sunken_crate',
  'bio_bloom',
  'harbor_inspector',
  'barnacle_shrine',
  'tide_cartographer',
  'golden_pelican',
  'deep_peddler',
  'ghost_wreck',
  'tagged_catch',
  'three_lanterns',
  'marrows_back_drawer',
  'the_counterweight',
  'mouth_of_the_trench',
  'ledgers_margin_offer',
  'finch_vault_map',
  'salt_chapel_tithe',
];
const V1_EVENT_IDS = ALL_EVENT_IDS.slice(0, 12);
const ALL_PAGES: StoryFlag[] = ['page_1', 'page_2', 'page_3', 'angler_clues_seen', 'smuggler_debt'];

const fixedRng = (v: number) => (): number => v;

function seqRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const factions = (s = 0, m = 0, c = 0): Record<FactionId, number> => ({ syndicate: s, smugglers: m, choir: c });

function ctx(over: Partial<V2EventContext> = {}): V2EventContext {
  return {
    tide: 5,
    originId: 'bamboo',
    money: 50,
    pearls: 5,
    dread: 0,
    debtPrincipal: 0,
    lineDurability: 100,
    lureCount: 1,
    lureSlots: 5,
    baitCount: 0,
    baitSlots: 2,
    curseCount: 0,
    hasNextCastPoly: false,
    flags: [],
    factionStanding: factions(),
    seenEventIds: [],
    queuedFollowupEventIds: [],
    ...over,
  };
}

/** Every gate open for the given origin. */
const openCtx = (originId: RodId): V2EventContext =>
  ctx({ originId, dread: 90, debtPrincipal: 100, flags: [...ALL_PAGES], factionStanding: factions(1, 1, 1), tide: 10 });

/** Broke, full pockets: only free choices should be affordable. */
const brokeCtx = (): V2EventContext => ctx({ money: 0, lureCount: 5, lureSlots: 5, baitCount: 2, baitSlots: 2, lineDurability: 10 });

function narrative(over: Partial<NarrativeRunState> = {}): NarrativeRunState {
  return {
    originId: 'bamboo',
    dread: 0,
    dreadTier: 0,
    saltMarks: 0,
    markOfKrakenCount: 0,
    amendments: [],
    flags: [],
    factionStanding: factions(),
    seenEventIds: [],
    queuedFollowupEventIds: [],
    log: [],
    unreadLogCount: 0,
    pendingBeat: null,
    chosenEndingId: null,
    ...over,
  };
}

const barkCtx = (over: Partial<NpcBarkContext> = {}): NpcBarkContext => ({
  originId: 'bamboo',
  hatId: null,
  dread: 0,
  debtOwed: 0,
  lastRun: null,
  ...over,
});

const endingCtx = (over: Partial<EndingContext> = {}): EndingContext => ({
  flags: [],
  dread: 0,
  debtPrincipal: 0,
  factionStanding: factions(),
  ...over,
});

function allOutcomes(): Array<{ eventId: V2EventId; choiceId: string; outcome: V2EventOutcome }> {
  const out: Array<{ eventId: V2EventId; choiceId: string; outcome: V2EventOutcome }> = [];
  for (const def of V2_EVENT_LIST) {
    for (const ch of def.choices) {
      for (const rod of RODS) {
        const c = openCtx(rod);
        if (ch.visible && !ch.visible(c)) continue;
        for (const r of [0.05, 0.95]) out.push({ eventId: def.id, choiceId: ch.id, outcome: ch.resolve(c, fixedRng(r)) });
        break;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// NPCs & Dread
// ---------------------------------------------------------------------------

describe('NPC cast', () => {
  it('defines all six NPCs with names and voices', () => {
    expect(NPC_IDS).toEqual(['vane', 'marrow', 'oona', 'finch', 'mags', 'the_ink']);
    for (const id of NPC_IDS) {
      expect(NPCS[id].id).toBe(id);
      expect(NPCS[id].name.length).toBeGreaterThan(0);
      expect(NPCS[id].voice.length).toBeGreaterThan(0);
    }
  });

  it('names and classifies every boss rule as rival or abyssal beast', () => {
    expect(Object.keys(BOSS_NAMES)).toHaveLength(11);
    expect(Object.keys(BOSS_ARCHETYPES)).toHaveLength(11);
    expect(isRivalBoss('snag')).toBe(true);
    expect(isRivalBoss('ledger_audit')).toBe(true);
    expect(isRivalBoss('kraken_tax')).toBe(false);
    expect(isRivalBoss('abyssal_angler')).toBe(false);
  });
});

describe('Dread tiers', () => {
  it.each([
    [0, 0],
    [24, 0],
    [25, 1],
    [49, 1],
    [50, 2],
    [74, 2],
    [75, 3],
    [100, 3],
    [140, 3],
    [-10, 0],
    [Number.NaN, 0],
  ])('dread %s is tier %s', (dread, tier) => {
    expect(dreadTierFor(dread)).toBe(tier);
  });

  it('tier 0 leaves text untouched', () => {
    const t = 'The water is quiet and the ledger smiles at the harbor.';
    expect(mutateByDread(t, 0)).toBe(t);
  });

  it('each tier warps the text further and stays deterministic', () => {
    const t = 'The water is quiet. Your friend counts coins by the harbor. The ledger waits for morning.';
    const outs = TIERS.map((tier) => mutateByDread(t, tier, 7));
    expect(new Set(outs).size).toBe(4);
    expect(outs[1]).toContain('black water');
    expect(outs[2]).toContain('teeth');
    expect(outs[3]).toContain('LEDGER');
    for (const tier of TIERS) expect(mutateByDread(t, tier, 7)).toBe(outs[tier]);
  });

  it('tier 3 redacts at least one long word across a paragraph', () => {
    const t = 'Marrow sells lanterns. Finch sells charts. Vane sells forgiveness. Oona sells absolution. Mags sells whiskey.';
    expect(mutateByDread(t, 3, 1)).toContain('▓');
  });

  it('never alters an Act header', () => {
    const body = 'The Counterweight. Vane bolts a brass scale to the pier.';
    for (const tier of [2, 3] as const) {
      for (let salt = 0; salt < 20; salt++) {
        const out = mutateByDread(`Act III: ${body}`, tier, salt);
        expect(out.startsWith('Act III: '), out).toBe(true);
        expect(out.slice('Act III: '.length)).toBe(mutateByDread(body, tier, salt));
      }
    }
  });
});

describe('NPC barks', () => {
  it('every NPC reacts to every origin rod', () => {
    for (const npc of NPC_IDS) {
      for (const rod of RODS) {
        const b = getNpcBark(npc, barkCtx({ originId: rod }), 'origin');
        expect(b?.text).toBe(ORIGIN_BARKS[npc][rod]);
      }
    }
  });

  it('every hat gets remarked on by at least one NPC', () => {
    for (const hat of HATS) {
      const remarkers = NPC_IDS.filter((n) => HAT_BARKS[n][hat]);
      expect(remarkers.length, hat).toBeGreaterThanOrEqual(1);
    }
  });

  it('returns null for unremarked hats and no hat', () => {
    expect(getNpcBark('vane', barkCtx({ hatId: 'choog_crown' }), 'hat')).toBeNull();
    expect(getNpcBark('oona', barkCtx({ hatId: 'choog_crown' }), 'hat')?.text).toContain('Crown');
    expect(getNpcBark('mags', barkCtx(), 'hat')).toBeNull();
  });

  it('dread barks follow the tier and are mutated except for the Ink', () => {
    for (const tier of TIERS) {
      const dread = [0, 30, 60, 90][tier];
      const ink = getNpcBark('the_ink', barkCtx({ dread }), 'dread');
      expect(ink?.text).toBe(DREAD_BARKS.the_ink[tier]);
      expect(ink?.isInk).toBe(true);
      const vane = getNpcBark('vane', barkCtx({ dread }), 'dread');
      expect(vane?.text).toBe(mutateByDread(DREAD_BARKS.vane[tier], tier, hashText('vane')));
      expect(vane?.isInk).toBe(false);
    }
  });

  it('debt bands select clear, owing and drowning lines', () => {
    expect(debtBandFor(0)).toBe('clear');
    expect(debtBandFor(50, 20, 100)).toBe('owing');
    expect(debtBandFor(50, 20, 5)).toBe('drowning');
    expect(getNpcBark('vane', barkCtx({ debtOwed: 0 }), 'debt')?.text).toBe(DEBT_BARKS.vane.clear);
    expect(getNpcBark('vane', barkCtx({ debtOwed: 80, debtDue: 30, money: 2 }), 'debt')?.text).toBe(DEBT_BARKS.vane.drowning);
  });

  it('remembers the previous run with tide and killer filled in', () => {
    const lost: LastRunSummary = { endedAtTide: 7, won: false, killerBossId: 'abyssal_angler', rodId: 'bamboo' };
    const finch = getNpcBark('finch', barkCtx({ lastRun: lost }), 'memory');
    expect(finch?.text).toBe('The Abyssal Angler got you at Tide 7. I sold your boat. Sorry.');
    expect(getNpcBark('vane', barkCtx(), 'memory')?.text).toBe(MEMORY_BARKS.vane.first_voyage);
    const won = getNpcBark('mags', barkCtx({ lastRun: { endedAtTide: 10, won: true, rodId: 'bamboo' } }), 'memory');
    expect(won?.text).toBe(MEMORY_BARKS.mags.won);
    const early = getNpcBark('vane', barkCtx({ lastRun: { endedAtTide: 2, won: false, rodId: 'bamboo' } }), 'memory');
    expect(early?.text).toContain('Tide 2');
    for (const npc of NPC_IDS) {
      for (const lr of [lost, null, { endedAtTide: 3, won: false, rodId: 'high_roller' as RodId }]) {
        expect(getNpcBark(npc, barkCtx({ lastRun: lr }), 'memory')?.text).not.toMatch(/[{}]/);
      }
    }
  });

  it('weighted pick is deterministic and favors dread when haunted', () => {
    const c = barkCtx({ dread: 80, hatId: null });
    expect(pickNpcBark('mags', c, fixedRng(0.3))).toEqual(pickNpcBark('mags', c, fixedRng(0.3)));
    const rng = seqRng(42);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 400; i++) {
      const t = pickNpcBark('mags', c, rng).topic;
      counts[t] = (counts[t] ?? 0) + 1;
    }
    expect(counts.dread).toBeGreaterThan(counts.origin);
    expect(collectBarks('mags', barkCtx({ hatId: 'straw_sunhat' })).some((b) => b.bark.topic === 'hat')).toBe(true);
  });

  it('every NPC rotates through all five topics without back-to-back repeats', () => {
    const lastRun: LastRunSummary = { endedAtTide: 6, won: false, killerBossId: 'snag', rodId: 'bamboo' };
    for (const npc of NPC_IDS) {
      const hatId = HATS.find((h) => HAT_BARKS[npc][h])!;
      const c = barkCtx({ hatId, lastRun, dread: 80, debtOwed: 40 });
      const rng = seqRng(11);
      const seen = new Set<string>();
      let last: BarkTopic | undefined;
      for (let i = 0; i < 100; i++) {
        const topic = pickNpcBark(npc, c, rng, last).topic;
        expect(topic).not.toBe(last);
        seen.add(topic);
        last = topic;
      }
      expect([...seen].sort(), npc).toEqual(['debt', 'dread', 'hat', 'memory', 'origin']);
    }
  });

  it('uses the same origin titles as the title screen', () => {
    for (const rod of RODS) expect(ORIGIN_TITLE_BY_ROD[rod]).toBe(V2_ORIGIN_BY_ID[rod].title);
  });
});

// ---------------------------------------------------------------------------
// Campaign
// ---------------------------------------------------------------------------

describe('Campaign spine', () => {
  it('maps 10 tides onto 5 acts, two each', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(actForTide)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(actForTide(14)).toBe(5);
    for (const act of [1, 2, 3, 4, 5] as const) expect(ACTS[act].tides.map(actForTide)).toEqual([act, act]);
  });

  it('has an opening and closing beat for every campaign tide', () => {
    for (let t = 1; t <= 10; t++) {
      for (const kind of ['open', 'clear'] as const) {
        const beat = getTideBeat(t, kind, { originId: 'bamboo', dread: 0 });
        expect(beat?.lines.length, `${t}-${kind}`).toBeGreaterThan(0);
        expect(beat?.id).toBe(`tide-${t}-${kind}`);
      }
    }
    expect(getTideBeat(11, 'open', { originId: 'bamboo', dread: 0 })).toBeNull();
  });

  it('tide 1 opens with the origin backstory', () => {
    for (const rod of RODS) {
      const beat = getTideBeat(1, 'open', { originId: rod, dread: 0 });
      expect(beat?.lines[1].text).toBe(ORIGIN_OPENERS[rod]);
    }
  });

  it('Tide 10 names the Abyssal Angler only on the secret route', () => {
    const narration = (flags: StoryFlag[]): string => getTideBeat(10, 'open', { originId: 'bamboo', dread: 0, flags })!.lines[0].text;
    for (const flags of [[], ['page_1', 'page_2', 'page_3']] as StoryFlag[][]) {
      expect(narration(flags)).toContain('The Drowned Ledger');
      expect(narration(flags)).toContain('Last Light');
      expect(narration(flags)).not.toContain('Abyssal Angler');
    }
    expect(narration(['page_1', 'page_2', 'page_3', 'tagged_fish_burned'])).toContain('Abyssal Angler');
  });

  it('keeps Act headers intact in haunted tide beats', () => {
    for (const [tide, header] of [[1, 'Act I: '], [3, 'Act II: '], [5, 'Act III: '], [7, 'Act IV: '], [9, 'Act V: ']] as const) {
      const beat = getTideBeat(tide, 'open', { originId: 'bamboo', dread: 80 })!;
      expect(beat.lines[0].text.startsWith(header), beat.lines[0].text).toBe(true);
    }
  });

  it('the Ink interrupts and text warps at high dread', () => {
    const calm = getTideBeat(3, 'open', { originId: 'bamboo', dread: 0 })!;
    const haunted = getTideBeat(3, 'open', { originId: 'bamboo', dread: 80 })!;
    expect(haunted.lines.length).toBe(calm.lines.length + 1);
    expect(haunted.lines[haunted.lines.length - 1].isInk).toBe(true);
    expect(calm.lines.some((l) => l.isInk)).toBe(false);
  });
});

describe('Endings', () => {
  it('requires a clear account for Paid in Full', () => {
    expect(resolveEnding(endingCtx({ debtPrincipal: 1 })).endingId).toBeNull();
    expect(resolveEnding(endingCtx({ bloodLienActive: true })).endingId).toBeNull();
    expect(resolveEnding(endingCtx()).endingId).toBe('paid_in_full');
  });

  it('salt marks never block a debt-free Tide 10 clear', () => {
    for (const saltMarks of [1, 2, 3]) {
      expect(resolveEnding(endingCtx({ saltMarks, debtPrincipal: 0, bloodLienActive: false })).endingId).toBe('paid_in_full');
    }
  });

  it('tells a smuggler coup differently from a Syndicate handover', () => {
    const coup = getEndingBeat('new_harbormaster', { flags: ['vane_insulted'], factionStanding: factions(0, 3) });
    expect(coup.lines).toEqual(SMUGGLER_COUP_LINES);
    expect(coup.lines.some((l) => l.speaker === 'finch')).toBe(true);
    const handover = getEndingBeat('new_harbormaster', { flags: [], factionStanding: factions(3, 3) });
    expect(handover.lines).toEqual(ENDINGS.new_harbormaster.lines);
  });

  it('priority order is burn > choir > harbormaster > paid', () => {
    expect(ENDING_PRIORITY).toEqual(['burn_the_ledger', 'choog_choir', 'new_harbormaster', 'paid_in_full']);
    const everything = endingCtx({
      flags: ['page_1', 'page_2', 'page_3', 'tagged_fish_burned', 'choir_blessed'],
      dread: 90,
      debtPrincipal: 0,
      factionStanding: factions(4, 0, 4),
    });
    const r = resolveEnding(everything);
    expect(r.endingId).toBe('burn_the_ledger');
    expect(r.secret).toBe(true);
    expect(r.qualified).toEqual(['burn_the_ledger', 'choog_choir', 'new_harbormaster', 'paid_in_full']);
  });

  it('Burn the Ledger needs all three pages and the burned tag', () => {
    expect(resolveEnding(endingCtx({ flags: ['page_1', 'page_2', 'page_3'] })).endingId).toBe('paid_in_full');
    expect(resolveEnding(endingCtx({ flags: ['page_1', 'page_2', 'tagged_fish_burned'] })).endingId).toBe('paid_in_full');
  });

  it('Choog Choir needs the blessing plus dread or choir standing', () => {
    expect(resolveEnding(endingCtx({ flags: ['choir_blessed'], dread: 60 })).endingId).toBe('paid_in_full');
    expect(resolveEnding(endingCtx({ flags: ['choir_blessed'], dread: 75 })).endingId).toBe('choog_choir');
    expect(resolveEnding(endingCtx({ flags: ['choir_blessed'], factionStanding: factions(0, 0, 3) })).endingId).toBe(
      'choog_choir',
    );
    expect(resolveEnding(endingCtx({ dread: 100, factionStanding: factions(0, 0, 5) })).endingId).toBe('paid_in_full');
  });

  it('New Harbormaster needs zero debt and a faction behind you', () => {
    expect(resolveEnding(endingCtx({ debtPrincipal: 10, factionStanding: factions(5) })).endingId).toBeNull();
    expect(resolveEnding(endingCtx({ debtPrincipal: 0, factionStanding: factions(3) })).endingId).toBe('new_harbormaster');
    expect(
      resolveEnding(endingCtx({ debtPrincipal: 0, factionStanding: factions(3), flags: ['vane_insulted'] })).endingId,
    ).toBe('paid_in_full');
    expect(
      resolveEnding(endingCtx({ debtPrincipal: 0, factionStanding: factions(0, 3), flags: ['vane_insulted'] })).endingId,
    ).toBe('new_harbormaster');
  });

  it('every ending has a beat and only Burn the Ledger is secret', () => {
    for (const id of ENDING_PRIORITY) {
      expect(getEndingBeat(id).lines.length).toBeGreaterThan(0);
      expect(ENDINGS[id].secret).toBe(id === 'burn_the_ledger');
    }
  });
});

describe('Whispers', () => {
  it('has ambient harbor whispers at tier 0', () => {
    for (const r of [0, 0.5, 0.999, 1]) {
      expect(WHISPER_LINES[0]).toContain(pickWhisper(0, fixedRng(r)).text);
    }
  });

  it('pick from the current tier with the right tone', () => {
    expect(pickWhisper(0, fixedRng(0)).tone).toBe('blue');
    expect(pickWhisper(30, fixedRng(0)).tone).toBe('gold');
    expect(pickWhisper(90, fixedRng(0.99)).tone).toBe('red');
    expect(WHISPER_LINES[3]).toContain(pickWhisper(90, fixedRng(0.5)).text);
  });
});

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

describe('Event catalog', () => {
  it('has exactly the 20 frozen V2EventIds, once each', () => {
    expect(V2_EVENT_LIST.map((e) => e.id).sort()).toEqual([...ALL_EVENT_IDS].sort());
    for (const id of ALL_EVENT_IDS) expect(V2_EVENT_BY_ID[id].id).toBe(id);
  });

  it('keeps the 12 v1 events as harbor events and adds 4 anchors and 4 dynamic events', () => {
    for (const id of V1_EVENT_IDS) expect(V2_EVENT_BY_ID[id].kind).toBe('harbor');
    expect(V2_EVENT_LIST.filter((e) => e.kind === 'anchor').map((e) => e.anchorTide)).toEqual([2, 3, 5, 7]);
    expect(V2_EVENT_LIST.filter((e) => e.kind === 'dynamic')).toHaveLength(4);
  });

  it('gives every upgraded v1 event at least one gated choice', () => {
    for (const id of V1_EVENT_IDS) {
      expect(V2_EVENT_BY_ID[id].choices.some((c) => c.badge && c.visible), id).toBe(true);
    }
  });

  it('uses all four badge kinds', () => {
    const badges = new Set(V2_EVENT_LIST.flatMap((e) => e.choices.map((c) => c.badge)).filter(Boolean));
    expect([...badges].sort()).toEqual(['DEBT', 'DREAD', 'ORIGIN', 'TRUTH']);
  });

  describe.each(ALL_EVENT_IDS)('%s', (id) => {
    const def = V2_EVENT_BY_ID[id];

    it('always offers a free way through, even broke with full slots', () => {
      const c = brokeCtx();
      const vis = visibleChoices(def, c);
      expect(vis.length).toBeGreaterThanOrEqual(2);
      expect(vis.some((ch) => ch.canAfford(c))).toBe(true);
    });

    it('hides gated choices in a neutral context', () => {
      const c = ctx({ originId: 'bamboo' });
      for (const ch of def.choices) {
        if (!ch.badge || !ch.visible) continue;
        const neutral = ch.badge === 'ORIGIN' ? RODS.filter((r) => ch.visible!(ctx({ originId: r }))).length : ch.visible(c) ? 1 : 0;
        if (ch.badge === 'ORIGIN') expect(neutral, ch.id).toBe(1);
        else expect(neutral, ch.id).toBe(0);
      }
    });

    it('every choice is reachable and resolves to a concise summary', () => {
      for (const ch of def.choices) {
        const c = RODS.map(openCtx).find((x) => (ch.visible ? ch.visible(x) : true));
        expect(c, `${id}.${ch.id} unreachable`).toBeDefined();
        for (const r of [0.05, 0.5, 0.95]) {
          const o = ch.resolve(c!, fixedRng(r));
          expect(o.summary.length).toBeGreaterThan(0);
          expect(wordCount(o.summary), o.summary).toBeLessThanOrEqual(18);
        }
        expect(wordCount(ch.label), ch.label).toBeLessThanOrEqual(6);
      }
    });

    it('prompt fits the word budget and warps with dread', () => {
      expect(wordCount(def.prompt)).toBeLessThanOrEqual(24);
      const calm = buildActiveEventState(def, ctx({ dread: 0 }));
      expect(calm.prompt).toBe(def.prompt);
      expect(calm.speakerName).toBe(NPCS[def.speakerNpc].name);
      expect(calm.outcomeSummary).toBeNull();
    });
  });

  it('outcomes cover every narrative delta and all four amendments', () => {
    const outs = allOutcomes().map((o) => o.outcome);
    expect(outs.some((o) => (o.dreadDelta ?? 0) > 0)).toBe(true);
    expect(outs.some((o) => (o.dreadDelta ?? 0) < 0)).toBe(true);
    expect(outs.some((o) => (o.debtDelta ?? 0) < 0)).toBe(true);
    expect(outs.some((o) => (o.debtDelta ?? 0) > 0)).toBe(true);
    expect(outs.some((o) => (o.addFlags ?? []).length > 0)).toBe(true);
    for (const f of ['syndicate', 'smugglers', 'choir'] as FactionId[]) {
      expect(outs.some((o) => (o.factionDelta?.[f] ?? 0) > 0), f).toBe(true);
    }
    const amendments = new Set(outs.map((o) => o.grantAmendment).filter(Boolean));
    expect([...amendments].sort()).toEqual(['ink_in_veins', 'mortgage_tank', 'pawn_slot', 'short_the_tide']);
    const followups = outs.map((o) => o.queueFollowupEventId).filter(Boolean) as V2EventId[];
    expect(followups.length).toBeGreaterThan(0);
    for (const f of followups) expect(ALL_EVENT_IDS).toContain(f);
  });

  it('every story flag except engine-owned ones can be earned from events', () => {
    const earned = new Set(allOutcomes().flatMap((o) => o.outcome.addFlags ?? []));
    const expected: StoryFlag[] = [
      'page_1',
      'page_2',
      'page_3',
      'tagged_fish_kept',
      'tagged_fish_burned',
      'choir_blessed',
      'syndicate_voucher',
      'smuggler_debt',
      'marrow_cursed_unlocked',
      'vane_insulted',
      'angler_clues_seen',
    ];
    for (const f of expected) expect(earned.has(f), f).toBe(true);
  });

  it("Marrow's false bottom also unlocks cursed stock", () => {
    const o = resolveV2EventChoice('marrows_back_drawer', 'bottom', ctx({ flags: ['page_1'] }), fixedRng(0));
    expect(o?.addFlags).toEqual(['page_2', 'marrow_cursed_unlocked']);
  });

  it('origin choices appear only for their rod', () => {
    const sunken = V2_EVENT_BY_ID.sunken_crate;
    expect(visibleChoices(sunken, ctx({ originId: 'deep_carbon' })).map((c) => c.id)).toContain('dive');
    expect(visibleChoices(sunken, ctx({ originId: 'bamboo' })).map((c) => c.id)).not.toContain('dive');
  });

  it('dread, debt and truth choices unlock on state', () => {
    const bottle = V2_EVENT_BY_ID.driftwood_bottle;
    expect(visibleChoices(bottle, ctx({ dread: 10 })).map((c) => c.id)).not.toContain('margins');
    expect(visibleChoices(bottle, ctx({ dread: 30 })).map((c) => c.id)).toContain('margins');
    const inspector = V2_EVENT_BY_ID.harbor_inspector;
    expect(visibleChoices(inspector, ctx({ debtPrincipal: 0 })).map((c) => c.id)).not.toContain('pawn');
    expect(visibleChoices(inspector, ctx({ debtPrincipal: 40 })).map((c) => c.id)).toContain('pawn');
    const trench = V2_EVENT_BY_ID.mouth_of_the_trench;
    expect(visibleChoices(trench, ctx()).map((c) => c.id)).not.toContain('teeth');
    expect(visibleChoices(trench, ctx({ flags: ['page_2'] })).map((c) => c.id)).toContain('teeth');
  });

  it('resolveV2EventChoice rejects unknown, hidden and unaffordable choices', () => {
    expect(resolveV2EventChoice('driftwood_bottle', 'nope', ctx(), fixedRng(0))).toBeNull();
    expect(resolveV2EventChoice('driftwood_bottle', 'margins', ctx({ dread: 0 }), fixedRng(0))).toBeNull();
    expect(resolveV2EventChoice('old_mans_wager', 'bet', ctx({ money: 2 }), fixedRng(0))).toBeNull();
    expect(resolveV2EventChoice('old_mans_wager', 'bet', ctx({ money: 6 }), fixedRng(0.1))?.moneyDelta).toBe(9);
    expect(resolveV2EventChoice('old_mans_wager', 'bet', ctx({ money: 6 }), fixedRng(0.9))?.moneyDelta).toBe(-6);
  });

  it('the high-dread event view warps prompts but leaves the Ink alone', () => {
    const vane = buildActiveEventState(V2_EVENT_BY_ID.harbor_inspector, ctx({ dread: 95 }));
    expect(vane.prompt).not.toBe(V2_EVENT_BY_ID.harbor_inspector.prompt);
    const ink = buildActiveEventState(V2_EVENT_BY_ID.ledgers_margin_offer, ctx({ dread: 95 }));
    expect(ink.prompt).toBe(V2_EVENT_BY_ID.ledgers_margin_offer.prompt);
    expect(ink.choices.map((c) => c.id)).toContain('sign');
  });

  it.each(RODS)('the secret route is reachable from the anchor events for %s', (originId) => {
    let n = narrative({ dread: 30, dreadTier: 1 });
    const step = (eventId: V2EventId, choiceId: string, over: Partial<V2EventContext> = {}): void => {
      const c = ctx({ originId, dread: n.dread, flags: n.flags, factionStanding: n.factionStanding, ...over });
      const o = resolveV2EventChoice(eventId, choiceId, c, fixedRng(0.1));
      expect(o, `${eventId}.${choiceId}`).not.toBeNull();
      n = applyOutcomeToNarrative(n, eventId, o!);
    };
    step('tagged_catch', 'burn');
    step('marrows_back_drawer', 'bottom');
    step('mouth_of_the_trench', 'teeth');
    const r = resolveEnding({ flags: n.flags, dread: n.dread, debtPrincipal: 50, factionStanding: n.factionStanding });
    expect(r.endingId).toBe('burn_the_ledger');
  });
});

describe('applyOutcomeToNarrative', () => {
  it('clamps dread, dedupes and removes flags, clamps factions', () => {
    const n = narrative({ dread: 95, flags: ['page_1', 'smuggler_debt'], factionStanding: factions(4, 0, -4) });
    const out = applyOutcomeToNarrative(n, 'finch_vault_map', {
      summary: 'x',
      dreadDelta: 20,
      addFlags: ['page_1', 'page_2'],
      removeFlags: ['smuggler_debt'],
      factionDelta: { syndicate: 3, choir: -3 },
    });
    expect(out.dread).toBe(100);
    expect(out.dreadTier).toBe(3);
    expect(out.flags).toEqual(['page_1', 'page_2']);
    expect(out.factionStanding).toEqual(factions(5, 0, -5));
    expect(out.seenEventIds).toEqual(['finch_vault_map']);
    expect(n.flags).toEqual(['page_1', 'smuggler_debt']);
  });

  it('dequeues the resolved follow-up and queues the next one once', () => {
    const n = narrative({ queuedFollowupEventIds: ['harbor_inspector'] });
    const a = applyOutcomeToNarrative(n, 'harbor_inspector', { summary: 'x', queueFollowupEventId: 'ghost_wreck' });
    expect(a.queuedFollowupEventIds).toEqual(['ghost_wreck']);
    const b = applyOutcomeToNarrative(a, 'bio_bloom', { summary: 'x', queueFollowupEventId: 'ghost_wreck' });
    expect(b.queuedFollowupEventIds).toEqual(['ghost_wreck']);
  });

  it('records amendments once and lowers dread toward zero', () => {
    const n = narrative({ dread: 10, amendments: ['pawn_slot'] });
    const out = applyOutcomeToNarrative(n, 'harbor_inspector', { summary: 'x', grantAmendment: 'pawn_slot', dreadDelta: -40 });
    expect(out.amendments).toEqual(['pawn_slot']);
    expect(out.dread).toBe(0);
    expect(out.dreadTier).toBe(0);
  });
});

describe('pickV2Event', () => {
  it('serves queued follow-ups first', () => {
    const p = pickV2EventWithSource(ctx({ queuedFollowupEventIds: ['finch_vault_map'] }), fixedRng(0));
    expect(p.def.id).toBe('finch_vault_map');
    expect(p.source).toBe('followup');
  });

  it('fires overdue anchors in tide order', () => {
    expect(pickV2Event(ctx({ tide: 1 }), fixedRng(0.99)).kind).toBe('harbor');
    expect(pickV2Event(ctx({ tide: 2 }), fixedRng(0.99)).id).toBe('tagged_catch');
    expect(pickV2Event(ctx({ tide: 6, seenEventIds: ['tagged_catch'] }), fixedRng(0.99)).id).toBe('marrows_back_drawer');
    const seenAnchors: V2EventId[] = ['tagged_catch', 'marrows_back_drawer', 'the_counterweight', 'mouth_of_the_trench'];
    expect(pickV2Event(ctx({ tide: 9, seenEventIds: seenAnchors }), fixedRng(0.99)).kind).toBe('harbor');
  });

  it('rolls eligible dynamic events and skips ineligible ones', () => {
    const seen: V2EventId[] = ['tagged_catch', 'marrows_back_drawer'];
    const haunted = ctx({ tide: 4, dread: 60, seenEventIds: seen });
    const p = pickV2EventWithSource(haunted, fixedRng(0.1));
    expect(p.source).toBe('dynamic');
    const calm = ctx({ tide: 4, dread: 0, seenEventIds: seen });
    // three_lanterns has no trigger, so it is the only dynamic option when calm.
    expect(pickV2Event(calm, fixedRng(0.1)).id).toBe('three_lanterns');
    expect(pickV2EventWithSource(calm, fixedRng(0.9)).source).toBe('harbor');
    const lanternsSeen = ctx({ tide: 4, seenEventIds: [...seen, 'three_lanterns'] });
    expect(pickV2EventWithSource(lanternsSeen, fixedRng(0.1)).source).toBe('harbor');
  });

  it('cycles all 12 harbor events before repeating', () => {
    const rng = seqRng(7);
    const seen: V2EventId[] = ['tagged_catch', 'marrows_back_drawer', 'the_counterweight', 'mouth_of_the_trench', 'three_lanterns'];
    const picks: V2EventId[] = [];
    for (let i = 0; i < 12; i++) {
      const p = pickV2EventWithSource(ctx({ tide: 9, seenEventIds: [...seen, ...picks] }), rng);
      expect(p.source).toBe('harbor');
      picks.push(p.def.id);
    }
    expect(new Set(picks).size).toBe(12);
  });

  it('holds Tide 2+ harbor events back on Tide 1', () => {
    for (let s = 0; s < 40; s++) {
      const id = pickV2Event(ctx({ tide: 1 }), seqRng(s));
      expect(['shady_smuggler', 'ghost_wreck']).not.toContain(id);
    }
  });

  it('is deterministic for a seeded rng', () => {
    const c = ctx({ tide: 4, dread: 55, seenEventIds: ['tagged_catch', 'marrows_back_drawer'] });
    expect(pickV2Event(c, seqRng(3)).id).toBe(pickV2Event(c, seqRng(3)).id);
  });
});

describe('eventContextFromRun', () => {
  it('projects the run state the events need', () => {
    const run = {
      tide: 4,
      money: 12,
      pearls: 3,
      lures: [{}, {}],
      lureSlots: 5,
      baits: ['glow_paste'],
      baitSlots: 2,
      curses: ['cur_tax_hex'],
      activeEffects: [{ id: 'next_cast_poly' }],
      debt: { principal: 77, lockedLureSlots: 1, bloodLienActive: true },
      line: { durability: 64 },
      narrative: narrative({ originId: 'high_roller', dread: 41, flags: ['page_1'] }),
    } as unknown as V2RunState;
    const c = eventContextFromRun(run);
    expect(c).toMatchObject({
      tide: 4,
      originId: 'high_roller',
      money: 12,
      dread: 41,
      debtPrincipal: 77,
      lineDurability: 64,
      lureCount: 2,
      lureSlots: 4,
      baitCount: 1,
      curseCount: 1,
      hasNextCastPoly: true,
      flags: ['page_1'],
    });
  });
});

// ---------------------------------------------------------------------------
// Captain's Log
// ---------------------------------------------------------------------------

describe("Captain's Log Entry #0", () => {
  it('first voyage gets a blank-page entry', () => {
    const e = buildEntryZero(null, 'bamboo');
    expect(e.id).toBe(ENTRY_ZERO_ID);
    expect(e.tide).toBe(0);
    expect(e.trigger).toBe('memory');
    expect(e.clearText).toMatch(/^Entry #0\./);
    expect(e.marginalia).toBeUndefined();
  });

  it('remembers who killed you and where', () => {
    const e = buildEntryZero({ endedAtTide: 6, won: false, killerBossId: 'kraken_tax', rodId: 'bamboo' }, 'bamboo');
    expect(e.clearText).toBe('Entry #0. Last voyage ended at Tide 6. Baron Tentacle took the line. Not this time.');
    expect(e.dreadText).toContain('Baron Tentacle');
    expect(e.marginalia).toBeDefined();
  });

  it('remembers a won ending and a rod change', () => {
    const e = buildEntryZero({ endedAtTide: 10, won: true, endingId: 'choog_choir', rodId: 'bamboo' }, 'high_roller');
    expect(e.clearText).toContain('The Choog Choir');
    expect(e.clearText).toContain('Different rod this time.');
  });

  it('falls back to the loss reason without a killer', () => {
    const e = buildEntryZero({ endedAtTide: 3, won: false, reason: 'debt_impoundment', rodId: 'gacha_angler' }, 'gacha_angler');
    expect(e.clearText).toContain('Vane impounded the boat');
    const unknown = buildEntryZero({ endedAtTide: 3, won: false, reason: 'weird', rodId: 'gacha_angler' }, 'gacha_angler');
    expect(unknown.clearText).toContain('the sea took the rest');
  });

  it('reads from the meta profile and seeds the log once', () => {
    const lr: LastRunSummary = { endedAtTide: 5, won: false, killerBossId: 'snag', rodId: 'bamboo' };
    expect(buildEntryZeroFromProfile({ lastRunSummary: lr }, 'bamboo').clearText).toContain('Barnacle Pete');
    const seeded = seedLog(narrative(), lr);
    expect(seeded.log[0].id).toBe(ENTRY_ZERO_ID);
    expect(seeded.unreadLogCount).toBe(0);
    expect(seedLog(seeded, lr)).toBe(seeded);
  });
});

describe("Captain's Log entries", () => {
  const base = (over: Partial<LogInput> = {}): LogInput => ({ trigger: 'tide_clear', tide: 3, dread: 10, originId: 'bamboo', ...over });

  it('appends with stable ids and unread counts', () => {
    const a = appendLogEntry(narrative(), base());
    expect(a.entry.id).toBe('log-3-0');
    expect(a.narrative.unreadLogCount).toBe(1);
    const b = appendLogEntry(a.narrative, base({ trigger: 'debt_paid', amount: 40, tide: 4 }));
    expect(b.entry.id).toBe('log-4-1');
    expect(b.entry.clearText).toContain('$40');
    expect(markLogRead(b.narrative).unreadLogCount).toBe(0);
  });

  it('writes crimson marginalia when recorded haunted or for signature moments', () => {
    expect(createLogEntry(base({ dread: 10 }), 0).marginalia).toBeUndefined();
    expect(createLogEntry(base({ dread: 60 }), 0).marginalia).toBeDefined();
    expect(createLogEntry(base({ trigger: 'page_found', pageNumber: 2, dread: 0 }), 0).marginalia).toBeDefined();
    const ev = createLogEntry(base({ trigger: 'event', eventId: 'tagged_catch', eventSummary: 'You burned it.', dread: 80 }), 0);
    expect(ev.trigger).toBe('event:tagged_catch');
    expect(ev.marginalia).toBe('That fish was mine before it was his.');
  });

  it('rereads differently as dread rises', () => {
    const e = createLogEntry(base({ trigger: 'boss_defeated', bossId: 'murk', dread: 0 }), 0);
    const calm = displayLogEntry(e, 0);
    expect(calm.text).toBe(e.clearText);
    expect(calm.altered).toBe(false);
    expect(calm.marginalia).toBeNull();
    const haunted = displayLogEntry(e, 80);
    expect(haunted.text).toBe(e.dreadText);
    expect(haunted.altered).toBe(true);
    const marked = createLogEntry(base({ dread: 60 }), 1);
    expect(displayLogEntry(marked, 0).crimson).toBe(true);
    expect(displayLogEntry(marked, 0).marginalia).toBe(marked.marginalia);
  });

  it('distinguishes rival fishermen from abyssal sea monsters in boss logs', () => {
    const rival = createLogEntry(base({ trigger: 'boss_defeated', bossId: 'undertow', dread: 70 }), 0);
    expect(rival.clearText).toContain('Outfished Riptide Rita');
    expect(rival.dreadText).toContain('They grinned');
    expect(rival.marginalia).toBe('They let you win. Ask why.');

    const beast = createLogEntry(base({ trigger: 'boss_defeated', bossId: 'leviathan', dread: 70 }), 1);
    expect(beast.clearText).toContain('Drove back the Choog Sovereign');
    expect(beast.dreadText).toContain('rose smiling from the deep');
    expect(beast.marginalia).toBe('It let you win. Ask why.');

    const rivalFled = createLogEntry(base({ trigger: 'limp_home', bossId: 'snag', dread: 70 }), 2);
    expect(rivalFled.dreadText).toContain('Their lantern trailed');
    const beastFled = createLogEntry(base({ trigger: 'limp_home', bossId: 'abyssal_angler', dread: 70 }), 3);
    expect(beastFled.dreadText).toContain('It followed my wake');
  });

  it('every template stays within the word budget', () => {
    const triggers = Object.keys(LOG_TEMPLATES) as LogTrigger[];
    for (const trigger of triggers) {
      if (trigger === 'event') continue;
      for (const rod of RODS) {
        const e = createLogEntry(
          base({ trigger, originId: rod, bossId: 'abyssal_angler', amendmentId: 'mortgage_tank', amount: 120, pageNumber: 3, endingId: 'burn_the_ledger', dread: 90 }),
          0,
        );
        expect(wordCount(e.clearText), e.clearText).toBeLessThanOrEqual(MAX_LOG_WORDS);
        expect(wordCount(e.dreadText), e.dreadText).toBeLessThanOrEqual(MAX_LOG_WORDS);
      }
    }
    for (const { eventId, outcome } of allOutcomes()) {
      const e = createLogEntry(base({ trigger: 'event', eventId, eventSummary: outcome.summary, dread: 90 }), 0);
      expect(wordCount(e.clearText), e.clearText).toBeLessThanOrEqual(MAX_EVENT_LOG_WORDS);
    }
    const lrs: Array<LastRunSummary | null> = [
      null,
      { endedAtTide: 10, won: true, endingId: 'new_harbormaster', rodId: 'bamboo' },
      { endedAtTide: 8, won: false, killerBossId: 'heavy_swell', rodId: 'bamboo' },
      { endedAtTide: 2, won: false, reason: 'abyssal_collapse', rodId: 'bamboo' },
    ];
    for (const lr of lrs) {
      const e = buildEntryZero(lr, 'high_roller');
      expect(wordCount(e.clearText), e.clearText).toBeLessThanOrEqual(MAX_LOG_WORDS);
    }
  });
});

describe('summarizeLedgerStatus', () => {
  it('counts pages, marks and amendments and copies faction standing', () => {
    const n = narrative({
      flags: ['page_1', 'page_3', 'angler_clues_seen'],
      saltMarks: 2,
      markOfKrakenCount: 1,
      amendments: ['pawn_slot', 'ink_in_veins'],
      factionStanding: factions(2, -1, 3),
    });
    const status = summarizeLedgerStatus(n);
    expect(status).toEqual({
      pagesFound: 2,
      totalPages: 3,
      saltMarks: 2,
      krakenMarks: 1,
      amendments: 2,
      factions: factions(2, -1, 3),
    });
    expect(status.factions).not.toBe(n.factionStanding);
  });
});

// ---------------------------------------------------------------------------
// Word budgets
// ---------------------------------------------------------------------------

describe('Word budgets', () => {
  it(`every story beat line is <= ${MAX_BEAT_LINE_WORDS} words`, () => {
    for (const line of allCampaignLines()) {
      expect(wordCount(line.text), line.text).toBeLessThanOrEqual(MAX_BEAT_LINE_WORDS);
    }
  });

  it(`every bark is <= ${MAX_BEAT_LINE_WORDS} words`, () => {
    const pools: Array<Record<NpcId, Record<string, string> | Partial<Record<string, string>>>> = [
      ORIGIN_BARKS,
      HAT_BARKS,
      DREAD_BARKS,
      DEBT_BARKS,
      MEMORY_BARKS,
    ];
    for (const pool of pools) {
      for (const npc of NPC_IDS) {
        for (const text of Object.values(pool[npc])) {
          expect(wordCount(text as string), text).toBeLessThanOrEqual(MAX_BEAT_LINE_WORDS);
        }
      }
    }
  });

  it(`every whisper is <= ${MAX_WHISPER_WORDS} words`, () => {
    for (const tier of TIERS) for (const w of WHISPER_LINES[tier]) expect(wordCount(w), w).toBeLessThanOrEqual(MAX_WHISPER_WORDS);
  });

  it('keeps narrative prose free of poker and gambling jargon', () => {
    const forbidden = /\b(blind|blinds|chips|mult|ante|antes|bet|bets|poker|gambler|gamblers|wager|odds|joker|casino|spin-to-win|gacha|jackpot|bluff|blackjack)\b/i;
    const prose: string[] = [
      ...Object.values(ACTS).flatMap((a) => [a.title, a.logline]),
      ...allCampaignLines().map((l) => l.text),
      ...Object.values(ENDINGS).flatMap((e) => [e.title, e.epitaph, e.hint]),
      ...TIERS.flatMap((t) => WHISPER_LINES[t]),
      ...NPC_IDS.flatMap((id) => [
        NPCS[id].name,
        NPCS[id].title,
        NPCS[id].voice,
        ...Object.values(ORIGIN_BARKS[id]),
        ...Object.values(HAT_BARKS[id]).filter((s): s is string => typeof s === 'string'),
        ...Object.values(DREAD_BARKS[id]),
        ...Object.values(DEBT_BARKS[id]),
        ...Object.values(MEMORY_BARKS[id]),
      ]),
      ...V2_EVENT_LIST.flatMap((e) => [
        e.title,
        e.prompt,
        ...e.choices.flatMap((c) => [c.label, c.costText ?? '', c.riskText ?? '', c.rewardText]),
      ]),
      ...Object.values(EVENT_MARGINALIA).filter((s): s is string => typeof s === 'string'),
      ...allOutcomes().map((o) => o.outcome.summary),
    ];
    for (const trigger of Object.keys(LOG_TEMPLATES) as LogTrigger[]) {
      if (trigger === 'event') continue;
      const entry = createLogEntry(
        {
          trigger,
          tide: 5,
          dread: 80,
          originId: 'bamboo',
          bossId: 'abyssal_angler',
          amendmentId: 'short_the_tide',
          endingId: 'paid_in_full',
          amount: 20,
          pageNumber: 1,
        },
        0,
      );
      prose.push(entry.clearText, entry.dreadText, entry.marginalia ?? '');
    }
    for (const lr of [
      null,
      { endedAtTide: 10, won: true, endingId: 'paid_in_full' as const, rodId: 'bamboo' as const },
      { endedAtTide: 6, won: false, killerBossId: 'snag' as const, rodId: 'bamboo' as const },
      { endedAtTide: 3, won: false, reason: 'quota_shortfall', rodId: 'bamboo' as const },
    ]) {
      const e0 = buildEntryZero(lr, 'high_roller');
      prose.push(e0.clearText, e0.dreadText, e0.marginalia ?? '');
    }
    for (const bossId of Object.keys(BOSS_NAMES) as Array<keyof typeof BOSS_NAMES>) {
      for (const trigger of ['boss_defeated', 'limp_home'] as const) {
        const entry = createLogEntry({ trigger, tide: 5, dread: 80, originId: 'bamboo', bossId }, 0);
        prose.push(entry.clearText, entry.dreadText, entry.marginalia ?? '');
        expect(wordCount(entry.clearText), entry.clearText).toBeLessThanOrEqual(MAX_LOG_WORDS);
        expect(wordCount(entry.dreadText), entry.dreadText).toBeLessThanOrEqual(MAX_LOG_WORDS);
      }
    }
    for (const line of prose) {
      expect(line, `Found forbidden poker/gambling term in: "${line}"`).not.toMatch(forbidden);
    }
  });
});
