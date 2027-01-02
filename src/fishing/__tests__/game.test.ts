import { describe, expect, it } from 'vitest';
import { readLanding } from '../casting';
import { FISH, sellValue } from '../fish';
import { NO_PERKS } from '../../run/tackle';
import { createGame, play, POND_SIZE, priceOf, rollFish, type Command, type Cue, type GameState } from '../game';
import { Rng } from '../rng';
import { WATER_BY_ID, WATERS, type WaterId } from '../waters';

/** Plays commands that must all be legal, and returns where they lead. */
function run(state: GameState, ...commands: Command[]): GameState {
  for (const command of commands) {
    const result = play(state, command);
    if (!result) throw new Error(`${command.type} refused during ${state.stage.kind}`);
    state = result.state;
  }
  return state;
}
const atWater = (waterId: WaterId = 'freshwater_creek', seed = 1, cash = 0) => run(createGame(seed, cash, 5), { type: 'visit', waterId });
const cast: Command = { type: 'cast', x: 0.5, y: 0.5 };
const untilBite: Command = { type: 'wait', dtMs: 60_000 };
const strike: Command = { type: 'strike' };

/** Fights with perfect reactions until the fish is landed or lost. */
function fight(state: GameState) {
  const cues: Cue[] = [];
  while (state.stage.kind === 'reeling') {
    const { reel } = state.stage;
    const input = { pull: -reel.fishDir as 1 | -1, pointerDepthY: reel.fishY, pumpPressed: true, brakeHeld: reel.lineHeat > 0.8 };
    const result = play(state, { type: 'reel', dtSec: 1 / 60, input })!;
    state = result.state;
    if (result.cue) cues.push(result.cue);
  }
  return { state, cues };
}

describe('a day out', () => {
  it.each(WATERS.map((water) => water.id))('goes from cast to cash at %s', (waterId) => {
    const idle = atWater(waterId, 3, 10);
    expect(idle.pond).toHaveLength(POND_SIZE);
    const { state, cues } = fight(run(idle, cast, untilBite, strike));
    if (state.stage.kind !== 'caught') throw new Error(`ended ${state.stage.kind}`);
    expect(cues).toContain('catch');

    const { fishId, weightKg, value } = state.stage.catch;
    const fish = FISH[fishId];
    expect(WATER_BY_ID[waterId].families).toContain(fish.family);
    expect(weightKg).toBeGreaterThanOrEqual(fish.minKg);
    expect(weightKg).toBeLessThanOrEqual(fish.maxKg);
    expect(value).toBe(Math.round(sellValue(fish, weightKg) * WATER_BY_ID[waterId].price));
    expect(state.baits).toBe(4);
    expect(state.stage.catch).toEqual({ fishId, weightKg, value });

    const sold = run(state, { type: 'sell' });
    expect(sold.cash).toBe(10 + value);
    expect(sold.stage.kind).toBe('idle');
    expect(run(sold, { type: 'leave' }).waterId).toBeNull();
  });

  it('costs nothing to lose a fish', () => {
    const bite = run(atWater('freshwater_creek', 1, 50), cast, untilBite);
    const missed = run(bite, { type: 'wait', dtMs: 2000 });
    const cut = run(bite, strike, { type: 'cut_line' });
    const reeledIn = run(atWater('freshwater_creek', 1, 50), cast, { type: 'reel_in' });
    let snapped = run(bite, strike);
    while (snapped.stage.kind === 'reeling') snapped = run(snapped, { type: 'reel', dtSec: 0.05, input: { pull: 0 } });
    for (const state of [missed, cut, reeledIn, snapped]) {
      expect(state.stage.kind).toBe('idle');
      expect(state.cash).toBe(50);
    }
  });

  it('refuses commands that make no sense', () => {
    expect(play(createGame(1, 0, 5), cast)).toBeNull();
    const idle = atWater();
    for (const type of ['strike', 'reel_in', 'cut_line', 'sell'] as const) expect(play(idle, { type }), type).toBeNull();
    const waiting = run(idle, cast);
    expect(play(waiting, cast)).toBeNull();
    expect(play(waiting, { type: 'leave' })).toBeNull();
  });

  it('never changes the state it is given, and repeats itself for the same seed', () => {
    const before = atWater('midnight_trench', 9);
    const copy = structuredClone(before);
    const one = fight(run(before, cast, untilBite, strike));
    expect(before).toEqual(copy);
    expect(fight(run(copy, cast, untilBite, strike))).toEqual(one);
  });
});

describe('striking', () => {
  it('hooks the fish that bit, and takes it out of the water', () => {
    const bite = run(atWater('coral_atoll', 4), cast, untilBite);
    if (bite.stage.kind !== 'bite') throw new Error(bite.stage.kind);
    const { hooked } = bite.stage;
    expect(bite.pond).toContainEqual(hooked);
    const { state } = fight(run(bite, strike));
    expect(state.stage).toMatchObject({ kind: 'caught', catch: { fishId: hooked.fishId } });
    const sold = run(state, { type: 'sell' });
    expect(sold.pond.some((fish) => fish.id === hooked.id)).toBe(false);
    expect(sold.pond.length).toBeGreaterThanOrEqual(POND_SIZE);
    expect(new Set(sold.pond.map((fish) => fish.id)).size).toBe(sold.pond.length);
  });

  it('rewards quick reactions, and does nothing but scare fish before the bite', () => {
    const waiting = run(atWater(), cast);
    expect(run(waiting, strike).stage.kind).toBe('waiting');
    const progress = (...delay: Command[]) => {
      const { stage } = run(waiting, untilBite, ...delay, strike);
      return stage.kind === 'reeling' ? stage.reel.progress : 0;
    };
    expect(progress()).toBeGreaterThan(progress({ type: 'wait', dtMs: 500 }));
  });
});

describe('the fish you see', () => {
  it.each(WATERS.map((water) => water.id))('is the one you hook, at the weight its shadow showed, at %s', (waterId) => {
    let landed = 0;
    for (let seed = 0; seed < 40; seed++) {
      const start = atWater(waterId, seed);
      const { x, y } = start.pond[0];
      // Close enough to count, but not on its snout.
      const target = readLanding(x, y + 0.04, start.pond).fish!;
      const bite = run(start, { type: 'cast', x, y: y + 0.04 }, untilBite);
      if (bite.stage.kind !== 'bite') throw new Error(bite.stage.kind);
      const { id, fishId, weightKg, size } = target;
      expect(bite.stage.hooked).toMatchObject({ id, fishId, weightKg, size });
      const { stage } = fight(run(bite, strike)).state;
      if (stage.kind !== 'caught') continue;
      landed++;
      expect(stage.catch).toEqual({ fishId, weightKg, value: priceOf(FISH[fishId], weightKg, waterId, NO_PERKS) });
    }
    expect(landed).toBeGreaterThan(0);
  });

  it('is as big as its weight, whatever its rarity', () => {
    const fish = Array.from({ length: 200 }, (_, seed) => atWater('freshwater_creek', seed).pond).flat()
      .sort((a, b) => a.weightKg - b.weightKg);
    for (let i = 1; i < fish.length; i++) expect(fish[i].size).toBeGreaterThanOrEqual(fish[i - 1].size);
  });

  it('swims about, leaves in time, and is replaced from the edges', () => {
    let state = atWater();
    const first = state.pond;
    state = run(state, { type: 'swim', dtSec: 0.5 });
    expect(state.pond.some((fish, i) => fish.x !== first[i].x)).toBe(true);
    for (let i = 0; i < 60 * 120; i++) {
      const before = new Set(state.pond.map((fish) => fish.id));
      state = run(state, { type: 'swim', dtSec: 1 / 60 });
      expect(state.pond).toHaveLength(POND_SIZE);
      for (const fish of state.pond) if (!before.has(fish.id)) expect(Math.abs(fish.x - 0.5)).toBeGreaterThan(0.5);
    }
    expect(state.pond.some((fish) => first.some(({ id }) => id === fish.id))).toBe(false);
  });
});

it('stocks each water mostly with its commoner fish', () => {
  const rng = new Rng(5);
  const tally = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0, mythic: 0 };
  for (let i = 0; i < 4000; i++) tally[rollFish('freshwater_creek', rng.next).rarity]++;
  expect(tally.common).toBeGreaterThan(tally.rare);
  expect(tally.rare).toBeGreaterThan(tally.epic);
});
