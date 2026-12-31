import { describe, expect, it } from 'vitest';
import { BAIT_BY_ID, TIDE_CHART_BY_ID } from '../../data/catalog';
import { FISH_BY_ID } from '../../data/fish';
import { LURE_BY_ID } from '../../data/lures';
import { createRng, makeLure, makeRun } from '../../test/helpers';
import type { RunState } from '../../types/game';
import { HARBOR_EVENT_BY_ID, HARBOR_EVENT_LIST, pickHarborEvent } from '../events';
import type { EventChoiceOutcome, HarborEventId } from '../types';

const EMOJI = /\p{Extended_Pictographic}/u;
const isKnownSprite = (id: string): boolean =>
  id in FISH_BY_ID || id in LURE_BY_ID || id in BAIT_BY_ID || id in TIDE_CHART_BY_ID || id.startsWith('ui_');

const spoon = makeLure('rusty_spoon', 0);
const eventRun = (overrides: Partial<RunState> = {}) => makeRun({ money: 50, lures: [], baits: [], ...overrides });

const getChoice = (eventId: HarborEventId, choiceId: string) => {
  const found = HARBOR_EVENT_BY_ID[eventId].choices.find((c) => c.id === choiceId);
  if (!found) throw new Error(`Missing choice ${eventId}/${choiceId}`);
  return found;
};

const allChoices = HARBOR_EVENT_LIST.flatMap((event) => event.choices.map((choice) => ({ event, choice })));

describe('harbor events', () => {
  it('defines 12 well-formed events with known sprites and emoji-free copy', () => {
    expect(HARBOR_EVENT_LIST).toHaveLength(12);
    for (const event of HARBOR_EVENT_LIST) {
      expect(HARBOR_EVENT_BY_ID[event.id]).toBe(event);
      expect(event.choices.length).toBeGreaterThanOrEqual(2);
      expect(new Set(event.choices.map((c) => c.id)).size).toBe(event.choices.length);
      expect(isKnownSprite(event.spriteId), event.spriteId).toBe(true);

      const copy = [
        event.title,
        event.prompt,
        ...event.choices.flatMap((c) => [c.label, c.costText, c.riskText, c.rewardText]),
      ].join(' ');
      expect(copy).not.toMatch(EMOJI);
    }
  });

  it('always offers at least one affordable choice and enforces dollar, slot, and buff constraints', () => {
    const brokeFull = eventRun({ money: 0, lures: Array(5).fill(spoon), baits: ['bloodworm', 'bloodworm'] });
    const brokeEmpty = eventRun({ money: 0 });
    for (const run of [brokeFull, brokeEmpty]) {
      for (const event of HARBOR_EVENT_LIST) {
        expect(event.choices.some((c) => c.canAfford(run)), event.id).toBe(true);
      }
    }

    for (const { event, choice } of allChoices.filter(({ choice: c }) => c.costText?.startsWith('$'))) {
      const cost = Number(choice.costText!.slice(1));
      expect(choice.canAfford(eventRun({ money: cost })), `${event.id}/${choice.id}`).toBe(true);
      expect(choice.canAfford(eventRun({ money: cost - 1 })), `${event.id}/${choice.id}`).toBe(false);
    }

    const fullLures = eventRun({ lures: Array(5).fill(spoon) });
    const fullBaits = eventRun({ baits: ['bloodworm', 'bloodworm'] });
    expect(getChoice('shady_smuggler', 'buy').canAfford(fullLures)).toBe(false);
    expect(getChoice('ghost_wreck', 'dive').canAfford(fullLures)).toBe(false);
    expect(getChoice('sunken_crate', 'pry').canAfford(fullLures)).toBe(false);
    expect(getChoice('sunken_crate', 'pry').canAfford(fullBaits)).toBe(false);
    expect(getChoice('shady_smuggler', 'steal').canAfford(fullBaits)).toBe(false);
    expect(getChoice('deep_peddler', 'trade').canAfford(fullBaits)).toBe(false);
    expect(getChoice('harbor_inspector', 'sell').canAfford(eventRun())).toBe(false);
    expect(getChoice('harbor_inspector', 'sell').canAfford(eventRun({ lures: [spoon] }))).toBe(true);

    const polyActive = eventRun();
    polyActive.activeBuffs = { ...polyActive.activeBuffs, nextCastPoly: true };
    expect(getChoice('barnacle_shrine', 'prism').canAfford(polyActive)).toBe(false);
    expect(getChoice('wishing_well', 'toss').resolve(polyActive, () => 0)).toMatchObject({ pearlDelta: 3 });
  });

  it('resolves deterministically without mutating runs or overdrawing money', () => {
    for (const { event, choice } of allChoices) {
      for (const money of [0, 3, 6, 10]) {
        const run = eventRun({ money, lures: [spoon] });
        if (!choice.canAfford(run)) continue;
        const snapshot = structuredClone(run);

        for (let seed = 0; seed < 5; seed++) {
          const outcome = choice.resolve(run, createRng(seed));
          expect(choice.resolve(run, createRng(seed))).toEqual(outcome);
          expect(outcome.summary).toBeTruthy();
          expect(outcome.summary).not.toMatch(EMOJI);
          expect(money + (outcome.moneyDelta ?? 0), `${event.id}/${choice.id}`).toBeGreaterThanOrEqual(0);
        }
        expect(run).toEqual(snapshot);
      }
    }

    for (const { choice } of allChoices.filter(({ choice: c }) => c.id === 'leave')) {
      expect(Object.keys(choice.resolve(eventRun(), () => 0))).toEqual(['summary']);
    }
  });

  it.each<[HarborEventId, string, number, Partial<EventChoiceOutcome>]>([
    ['shady_smuggler', 'buy', 0, { moneyDelta: -9, grantPolychromeLure: true }],
    ['shady_smuggler', 'steal', 0.59, { grantRandomBait: true }],
    ['shady_smuggler', 'steal', 0.6, { moneyDelta: -4 }],
    ['driftwood_bottle', 'map', 0, { upgradeRandomFamilies: 2 }],
    ['driftwood_bottle', 'coins', 0, { moneyDelta: 6 }],
    ['old_mans_wager', 'bet', 0.49, { moneyDelta: 9 }],
    ['old_mans_wager', 'bet', 0.5, { moneyDelta: -6 }],
    ['wishing_well', 'toss', 0.19, { moneyDelta: -3, grantNextCastPoly: true }],
    ['wishing_well', 'toss', 0.2, { moneyDelta: -3, pearlDelta: 3 }],
    ['wishing_well', 'toss', 0.6, { moneyDelta: -3, chumDelta: 3 }],
    ['sunken_crate', 'pry', 0.49, { moneyDelta: -3, grantRandomLure: true }],
    ['sunken_crate', 'pry', 0.5, { moneyDelta: 1, grantRandomBait: true }],
    ['sunken_crate', 'sell', 0, { moneyDelta: 4 }],
    ['bio_bloom', 'study', 0, { upgradeRandomFamilies: 2 }],
    ['bio_bloom', 'scoop', 0, { chumDelta: 3 }],
    ['harbor_inspector', 'sell', 0, { sellLeftmostLureDouble: true }],
    ['harbor_inspector', 'fine', 0, { moneyDelta: -4, pearlDelta: 3 }],
    ['barnacle_shrine', 'prism', 0, { moneyDelta: -5, grantNextCastPoly: true }],
    ['barnacle_shrine', 'capsule', 0, { moneyDelta: -5, freeGachaPulls: 1 }],
    ['tide_cartographer', 'survey', 0, { moneyDelta: -5, upgradeRandomFamilies: 2 }],
    ['tide_cartographer', 'discount', 0, { moneyDelta: -2, upgradeRandomFamilies: 1 }],
    ['golden_pelican', 'grab', 0, { moneyDelta: 8 }],
    ['golden_pelican', 'feed', 0, { pearlDelta: 3 }],
    ['deep_peddler', 'trade', 0, { moneyDelta: -7, pearlDelta: 2, grantRandomBait: true }],
    ['deep_peddler', 'sample', 0, { chumDelta: 2 }],
    ['ghost_wreck', 'dive', 0.59, { moneyDelta: -5, grantPolychromeLure: true }],
    ['ghost_wreck', 'dive', 0.6, { moneyDelta: -5 }],
    ['ghost_wreck', 'salvage', 0, { moneyDelta: 4 }],
  ])('resolves %s/%s at roll %d', (eventId, choiceId, roll, expected) => {
    const outcome = getChoice(eventId, choiceId).resolve(eventRun({ lures: [spoon] }), () => roll);
    expect(outcome).toEqual({ ...expected, summary: outcome.summary });
  });

  it('cycles through all 12 events without repeating and gates Polychrome sellers out of Tide 1', () => {
    for (const tide of [1, 5]) {
      const rng = createRng(tide * 10);
      const seen: HarborEventId[] = [];
      for (let i = 0; i < 24; i++) {
        seen.push(pickHarborEvent(tide, seen, rng).id);
      }
      expect(new Set(seen.slice(0, 12)).size).toBe(12);
      expect(new Set(seen.slice(12, 24)).size).toBe(12);
      for (let i = 1; i < seen.length; i++) {
        expect(seen[i]).not.toBe(seen[i - 1]);
      }
    }

    const seenInput: HarborEventId[] = ['bio_bloom'];
    expect(pickHarborEvent(3, seenInput, createRng(9))).toBe(pickHarborEvent(3, seenInput, createRng(9)));
    expect(seenInput).toEqual(['bio_bloom']);

    const tide1Pool = new Set(Array.from({ length: 100 }, (_, i) => pickHarborEvent(1, [], () => i / 100).id));
    const tide2Pool = new Set(Array.from({ length: 100 }, (_, i) => pickHarborEvent(2, [], () => i / 100).id));
    expect(tide1Pool.size).toBe(10);
    expect(tide1Pool.has('shady_smuggler')).toBe(false);
    expect(tide1Pool.has('ghost_wreck')).toBe(false);
    expect(tide2Pool.size).toBe(12);
  });
});
