// A run: one week to pay off an inherited debt. Fish by day, pay at dusk, spend what is left.
import type { FishId } from '../fishing/fish';
import { createGame, play, type Command, type Cue, type GameState } from '../fishing/game';
import { Rng } from '../fishing/rng';
import { WATER_BY_ID } from '../fishing/waters';
import { EVENTS, rollEvent, type EventId, type Outcome } from './events';
import { getBeat, type Beat } from './story';
import { perksOf, rollTackle, TACKLE, type TackleId } from './tackle';

/** What Vane wants at each dusk, Monday to Sunday. */
export const PAYMENTS = [12, 24, 42, 68, 100, 140, 200] as const;
export const DAYS = PAYMENTS.length;
export const DAILY_BAIT = 5;
/** What a shortfall grows by overnight. */
const LATE_FEE = 1.25;
const SHELF_SIZE = 3;

export type Phase =
  /** The title card each morning. */
  | { kind: 'dawn' }
  /** At home: before sailing, or before bed. */
  | { kind: 'shack'; night: boolean }
  | { kind: 'story'; beat: Beat; line: number }
  | { kind: 'chart' }
  | { kind: 'sea' }
  | { kind: 'dusk' }
  | { kind: 'event'; id: EventId; outcome: { summary: string; gained: TackleId | null } | null }
  /** Sold pieces leave a gap. */
  | { kind: 'shop'; shelf: (TackleId | null)[] }
  | { kind: 'over'; won: boolean };

export interface RunState {
  /** 1 is Monday. */
  day: number;
  /** Owed tonight on top of the day's payment. Negative takes some off. */
  extraDue: number;
  /** One missed payment is carried over. The next ends the run. */
  missed: boolean;
  tackle: TackleId[];
  /** Bait signed away for good. */
  baitLost: number;
  /** Extra bait for the next day only. */
  baitGift: number;
  seenEvents: EventId[];
  /** Every kind of fish landed so far. */
  caught: FishId[];
  phase: Phase;
  game: GameState;
}

export type RunCommand =
  | Command
  | { type: 'wake' }
  | { type: 'set_sail' }
  | { type: 'next_line' }
  | { type: 'skip_story' }
  /** Ends the day's fishing. */
  | { type: 'head_in' }
  | { type: 'pay' }
  | { type: 'choose'; choice: number }
  | { type: 'event_done' }
  | { type: 'buy'; slot: number }
  | { type: 'go_home' }
  | { type: 'sleep' };

export const baitTomorrow = (run: RunState) =>
  Math.max(1, DAILY_BAIT + perksOf(run.tackle).bait - run.baitLost + run.baitGift);
export const dueTonight = (run: RunState) => Math.max(0, PAYMENTS[run.day - 1] + run.extraDue);
/** What a night's sleep leads to, once tonight is settled. */
export const dueTomorrow = (run: RunState) => Math.max(0, (PAYMENTS[run.day] ?? 0) + run.extraDue);
/** What missing tonight's payment adds to tomorrow's. */
export const lateDue = (run: RunState) => Math.ceil((dueTonight(run) - run.game.cash) * LATE_FEE);
/** Everything still to pay, tonight included. */
export const debtLeft = (run: RunState) => dueTonight(run) + PAYMENTS.slice(run.day).reduce((sum, due) => sum + due, 0);
export const interestTonight = (run: RunState) => Math.min(perksOf(run.tackle).interest, Math.floor(run.game.cash / 5));

export function createRun(seed: number): RunState {
  return {
    day: 1, extraDue: 0, missed: false, tackle: [], baitLost: 0, baitGift: 0, seenEvents: [], caught: [],
    phase: { kind: 'dawn' },
    game: createGame(seed, 0, DAILY_BAIT),
  };
}

/** Applies a command, or returns null if it makes no sense right now. Never changes `run`. */
export function playRun(run: RunState, command: RunCommand): { state: RunState; cue?: Cue } | null {
  const { phase, game, day } = run;
  const rng = new Rng(game.rngCursor);
  const done = (changes: Partial<RunState>, gameChanges: Partial<GameState> = {}, cue?: Cue) => ({
    state: { ...run, ...changes, game: { ...game, ...gameChanges, rngCursor: rng.cursor } },
    cue,
  });
  const tell = (beat: Beat): Phase => ({ kind: 'story', beat, line: 0 });
  const openShop = (tackle: readonly TackleId[]): Phase => ({ kind: 'shop', shelf: rollTackle(tackle, day, SHELF_SIZE, rng.next) });

  switch (command.type) {
    case 'wake':
      return phase.kind === 'dawn' ? done({ phase: { kind: 'shack', night: false } }) : null;

    case 'set_sail':
      return phase.kind === 'shack' && !phase.night ? done({ phase: tell('open') }) : null;

    case 'next_line':
    case 'skip_story': {
      if (phase.kind !== 'story') return null;
      const { beat } = phase;
      const line = phase.line + 1;
      if (command.type === 'next_line' && line < getBeat(day, beat).lines.length) return done({ phase: { ...phase, line } });
      if (beat === 'open') return done({ phase: { kind: 'chart' } });
      if (beat === 'won' || beat === 'lost') return done({ phase: { kind: 'over', won: beat === 'won' } });
      if (day === DAYS) return done({ phase: tell('won') });
      const id = day % 2 === 0 ? rollEvent(run.seenEvents, day, rng.next) : null;
      if (!id) return done({ phase: openShop(run.tackle) });
      return done({ phase: { kind: 'event', id, outcome: null }, seenEvents: [...run.seenEvents, id] });
    }

    case 'head_in': {
      if (phase.kind !== 'sea') return null;
      const ashore = play(game, { type: 'leave' });
      return ashore && { state: { ...run, phase: { kind: 'dusk' }, game: ashore.state } };
    }

    case 'pay': {
      if (phase.kind !== 'dusk') return null;
      const due = dueTonight(run);
      if (game.cash >= due) return done({ phase: tell('clear'), extraDue: 0 }, { cash: game.cash - due }, 'sale');
      if (run.missed || day === DAYS) return done({ phase: tell('lost'), extraDue: run.extraDue - game.cash }, { cash: 0 }, 'snap');
      return done(
        { phase: tell('late'), missed: true, extraDue: lateDue(run) }, { cash: 0 }, 'snap',
      );
    }

    case 'choose': {
      if (phase.kind !== 'event' || phase.outcome) return null;
      const choice = EVENTS[phase.id].choices[command.choice];
      const cost = choice?.cost ?? 0;
      if (!choice || cost > game.cash) return null;
      const { summary, cash = 0, due = 0, bait = 0, baitLost = 0, tackle }: Outcome = choice.resolve(rng.next, game.cash);
      const gained = tackle ? rollTackle(run.tackle, day, 1, rng.next)[0] ?? null : null;
      return done({
        phase: { ...phase, outcome: { summary, gained } },
        extraDue: run.extraDue + due,
        baitGift: run.baitGift + bait,
        baitLost: run.baitLost + baitLost,
        tackle: gained ? [...run.tackle, gained] : run.tackle,
      }, { cash: game.cash - cost + cash });
    }

    case 'event_done':
      if (phase.kind !== 'event' || !phase.outcome) return null;
      return done({ phase: openShop(run.tackle) });

    case 'buy': {
      if (phase.kind !== 'shop') return null;
      const id = phase.shelf[command.slot];
      if (!id || TACKLE[id].price > game.cash) return null;
      return done({
        phase: { kind: 'shop', shelf: phase.shelf.map((item, i) => (i === command.slot ? null : item)) },
        tackle: [...run.tackle, id],
      }, { cash: game.cash - TACKLE[id].price }, 'sale');
    }

    case 'go_home':
      return phase.kind === 'shop' ? done({ phase: { kind: 'shack', night: true } }) : null;

    case 'sleep':
      if (phase.kind !== 'shack' || !phase.night) return null;
      return done(
        { phase: { kind: 'dawn' }, day: day + 1, baitGift: 0 },
        { cash: game.cash + interestTonight(run), baits: baitTomorrow(run), perks: perksOf(run.tackle) },
        'bell',
      );

    case 'visit': {
      if (phase.kind !== 'chart' || day < WATER_BY_ID[command.waterId].fromDay) return null;
      const result = play(game, command);
      return result && { state: { ...run, phase: { kind: 'sea' }, game: result.state }, cue: result.cue };
    }

    case 'leave':
      return null;

    default: {
      if (phase.kind !== 'sea') return null;
      const result = play(game, command);
      if (!result) return null;
      const { stage } = result.state;
      const landed = stage.kind === 'caught' && !run.caught.includes(stage.catch.fishId) ? [stage.catch.fishId] : [];
      const caught = landed.length ? [...run.caught, ...landed] : run.caught;
      return { state: { ...run, caught, game: result.state }, cue: result.cue };
    }
  }
}
