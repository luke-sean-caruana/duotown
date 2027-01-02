import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubLocalStorage } from '../../test/helpers';
import { Rng } from '../../fishing/rng';
import { EVENTS, rollEvent, type EventId } from '../events';
import { createRun, DAILY_BAIT, DAYS, debtLeft, dueTomorrow, dueTonight, PAYMENTS, playRun, type RunCommand, type RunState } from '../run';
import { loadRun, SAVE_KEY, saveRun } from '../save';
import { getBeat, type Beat } from '../story';
import { NO_PERKS, perksOf, rollTackle, TACKLE, type TackleId } from '../tackle';

/** Plays commands that must all be legal, and returns where they lead. */
function go(run: RunState, ...commands: RunCommand[]): RunState {
  for (const command of commands) {
    const result = playRun(run, command);
    if (!result) throw new Error(`${command.type} refused during ${run.phase.kind}`);
    run = result.state;
  }
  return run;
}
const at = (day: number, phase: RunState['phase'], cash = 0, changes: Partial<RunState> = {}): RunState => {
  const run = createRun(7);
  return { ...run, day, phase, ...changes, game: { ...run.game, cash } };
};
const skip: RunCommand = { type: 'skip_story' };
const dusk = { kind: 'dusk' } as const;
const shop = (...shelf: TackleId[]) => ({ kind: 'shop', shelf }) as const;

describe('a run', () => {
  it('goes from the shack to sea to dusk to shop, and home to bed', () => {
    let run = go(createRun(1), { type: 'wake' });
    expect(run.phase).toEqual({ kind: 'shack', night: false });
    expect(playRun(run, { type: 'sleep' })).toBeNull();
    run = go(run, { type: 'set_sail' }, { type: 'next_line' });
    expect(run.phase).toEqual({ kind: 'story', beat: 'open', line: 1 });
    run = go(run, skip, { type: 'visit', waterId: 'freshwater_creek' }, { type: 'head_in' });
    expect(run.phase.kind).toBe('dusk');
    run = go({ ...run, game: { ...run.game, cash: 50 } }, { type: 'pay' }, skip);
    expect(run.game.cash).toBe(50 - PAYMENTS[0]);
    expect(run.phase.kind).toBe('shop');
    expect(playRun(run, { type: 'sleep' })).toBeNull();
    run = go(run, { type: 'go_home' });
    expect(run.phase).toEqual({ kind: 'shack', night: true });
    expect(playRun(run, { type: 'set_sail' })).toBeNull();
    run = go(run, { type: 'sleep' });
    expect([run.day, run.phase.kind, run.game.baits]).toEqual([2, 'dawn', DAILY_BAIT]);
    expect(playRun(run, skip)).toBeNull();
    expect(go(run, { type: 'wake' }, { type: 'set_sail' }).phase).toEqual({ kind: 'story', beat: 'open', line: 0 });
    expect(playRun(go(run, { type: 'wake' }), { type: 'wake' })).toBeNull();
  });

  it('clears the debt by paying every night', () => {
    let run = createRun(3);
    while (run.phase.kind !== 'over') {
      const { kind } = run.phase;
      const step: RunCommand =
        kind === 'dawn' ? { type: 'wake' }
          : kind === 'shack' ? { type: run.phase.night ? 'sleep' : 'set_sail' }
          : kind === 'story' ? skip
          : kind === 'chart' ? { type: 'visit', waterId: 'freshwater_creek' }
            : kind === 'sea' ? { type: 'head_in' }
              : kind === 'dusk' ? { type: 'pay' }
                : kind === 'shop' ? { type: 'go_home' }
                  : run.phase.outcome ? { type: 'event_done' } : { type: 'choose', choice: 1 };
      if (kind === 'dusk') run = { ...run, game: { ...run.game, cash: 1000 } };
      run = go(run, step);
    }
    expect(run.phase.won).toBe(true);
    expect(run.day).toBe(DAYS);
    expect(new Set(run.seenEvents).size).toBe(3);
  });

  it('carries one missed payment over with a fee, and takes the boat after the second', () => {
    const due = PAYMENTS[1];
    let run = go(at(2, dusk, due - 8), { type: 'pay' });
    expect(run).toMatchObject({ missed: true, extraDue: 10, phase: { beat: 'late' }, game: { cash: 0 } });
    expect(dueTomorrow(run)).toBe(PAYMENTS[2] + 10);
    run = { ...run, day: 3, phase: dusk };
    expect(dueTonight(run)).toBe(PAYMENTS[2] + 10);
    const paid = { ...run, game: { ...run.game, cash: 500 } };
    expect(go(paid, { type: 'pay' }).extraDue).toBe(0);
    const owed = debtLeft(run);
    run = go({ ...run, game: { ...run.game, cash: 5 } }, { type: 'pay' });
    expect(debtLeft(run)).toBe(owed - 5);
    expect(go(run, skip).phase).toEqual({ kind: 'over', won: false });
    expect(go(at(DAYS, dusk, 1), { type: 'pay' }).phase).toMatchObject({ beat: 'lost' });
  });

  it('keeps waters shut until their day, and the chart shut while fishing', () => {
    const visit: RunCommand = { type: 'visit', waterId: 'midnight_trench' };
    expect(playRun(at(5, { kind: 'chart' }), visit)).toBeNull();
    const run = go(at(6, { kind: 'chart' }), visit);
    expect(playRun(run, { type: 'leave' })).toBeNull();
    expect(playRun(run, visit)).toBeNull();
  });

  it('stops casting when the bait is gone', () => {
    const run = go(at(1, { kind: 'chart' }), { type: 'visit', waterId: 'freshwater_creek' });
    const cast: RunCommand = { type: 'cast', x: 0.5, y: 0.5 };
    expect(playRun(run, cast)).not.toBeNull();
    expect(playRun({ ...run, game: { ...run.game, baits: 0 } }, cast)).toBeNull();
  });
});

describe('tackle', () => {
  it('is bought once, if there is cash for it, and works from the next day', () => {
    const { price } = TACKLE.deep_winch;
    expect(playRun(at(1, shop('deep_winch'), price - 1), { type: 'buy', slot: 0 })).toBeNull();
    const run = go(at(1, shop('deep_winch'), price), { type: 'buy', slot: 0 });
    expect(run).toMatchObject({ tackle: ['deep_winch'], game: { cash: 0 } });
    expect(playRun(run, { type: 'buy', slot: 0 })).toBeNull();
    expect(go(run, { type: 'go_home' }, { type: 'sleep' }).game).toMatchObject({ baits: DAILY_BAIT + 1, perks: { bait: 1 } });
  });

  it('pays interest overnight, up to a limit', () => {
    const tackle: TackleId[] = ['gilded_cleat'];
    expect(go(at(1, shop(), 23, { tackle }), { type: 'go_home' }, { type: 'sleep' }).game.cash).toBe(27);
    expect(go(at(1, shop(), 500, { tackle }), { type: 'go_home' }, { type: 'sleep' }).game.cash).toBe(515);
  });

  it('always does something, and is never stocked twice', () => {
    const ids = Object.keys(TACKLE) as TackleId[];
    for (const id of ids) expect(perksOf([id]), id).not.toEqual(NO_PERKS);
    const rng = new Rng(4);
    const shelf = rollTackle(ids.slice(0, 4), 9, 99, rng.next);
    expect([...shelf].sort()).toEqual(ids.slice(4).sort());
    expect(rollTackle(ids, 9, 3, rng.next)).toEqual([]);
  });
});

describe('dock events', () => {
  it.each(Object.keys(EVENTS) as EventId[])('%s does what each choice says', (id) => {
    for (const [i, choice] of EVENTS[id].choices.entries()) {
      const start = at(5, { kind: 'event', id, outcome: null }, 100);
      const run = go(start, { type: 'choose', choice: i });
      expect(playRun(run, { type: 'choose', choice: i }), 'a second go').toBeNull();
      expect(run.game.cash).toBeGreaterThanOrEqual(100 - (choice.cost ?? 0));
      const due = /omorrow costs \$(\d+) less/.exec(choice.effect);
      if (due) expect(run.extraDue).toBe(-due[1]);
      if (choice.cost) expect(playRun(at(5, start.phase, choice.cost - 1), { type: 'choose', choice: i })).toBeNull();
      expect(go(run, { type: 'event_done' }).phase.kind).toBe('shop');
    }
  });
});

it('has words for every morning and night', () => {
  for (let day = 1; day <= DAYS; day++) {
    for (const beat of ['open', 'clear', 'late', 'won', 'lost'] as Beat[]) expect(getBeat(day, beat).lines.length).toBeGreaterThan(0);
  }
});

it('keeps the Ink out of the first week', () => {
  for (let day = 1; day <= DAYS; day++) {
    for (const beat of ['open', 'clear', 'late', 'won', 'lost'] as Beat[]) {
      expect(getBeat(day, beat).lines.some((line) => line.speaker === 'the_ink')).toBe(false);
    }
  }
  const others = (Object.keys(EVENTS) as EventId[]).filter((id) => EVENTS[id].speaker !== 'the_ink');
  expect(rollEvent(others, DAYS, () => 0)).toBeNull();
});

describe('saving', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps a run until it ends, without the fish on the line', () => {
    const store = stubLocalStorage();
    expect(loadRun()).toBeNull();
    const run = go(at(3, { kind: 'chart' }, 40), { type: 'visit', waterId: 'coral_atoll' }, { type: 'cast', x: 0.5, y: 0.5 });
    saveRun(run);
    expect(loadRun()).toEqual({ ...run, game: { ...run.game, stage: { kind: 'idle' } } });
    saveRun({ ...run, phase: { kind: 'over', won: true } });
    expect(store.has(SAVE_KEY)).toBe(false);
    for (const broken of ['{oops', 'null', '{"day":99}', '{"day":2}']) {
      store.set(SAVE_KEY, broken);
      expect(loadRun(), broken).toBeNull();
    }
  });

  it('plays on without storage', () => {
    vi.stubGlobal('window', {});
    expect(loadRun()).toBeNull();
    expect(() => saveRun(createRun(1))).not.toThrow();
  });
});
