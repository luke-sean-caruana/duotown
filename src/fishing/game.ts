// A day on the water: cast, tempt, hook, reel, sell. `run/run.ts` strings the days together.
import { readLanding } from './casting';
import { FISH, FISH_LIST, rarityRank, sellValue, type Fish, type FishId } from './fish';
import { HEAVY_KG, NO_PERKS, type Perks } from '../run/tackle';
import { createReel, MAX_STEP, stepReel, type ReelConfig, type ReelInput, type ReelState } from './reelPhysics';
import { Rng } from './rng';
import { sizeForWeight, swim, type PondFish } from './swimming';
import {
  biteWindowMs, createTempt, PERFECT_HOOK_MS, pondAfterTempt, stepTempt, temptFatigue, yankBait,
  type BaitInput, type TemptState,
} from './tempt';
import { WATER_BY_ID, type WaterId } from './waters';

export const POND_SIZE = 6;
/** Each step up in rarity turns up this much less often. */
const RARITY_FALLOFF = 0.4;
/** How long a fish stays before it swims away, in seconds. */
const STAY_MIN = 15;
const STAY_SPREAD = 20;

export interface Catch {
  fishId: FishId;
  weightKg: number;
  value: number;
}

/** `hooked` is the fish that has taken the bait. */
export type Stage =
  | { kind: 'idle' }
  | { kind: 'waiting'; tempt: TemptState }
  | { kind: 'bite'; tempt: TemptState; hooked: PondFish; windowMs: number; remainingMs: number }
  | { kind: 'reeling'; bait: { x: number; y: number }; hooked: PondFish; config: ReelConfig; reel: ReelState }
  | { kind: 'caught'; hooked: PondFish; catch: Catch };

export interface GameState {
  cash: number;
  /** Each bite takes one, landed or not. */
  baits: number;
  perks: Perks;
  /** Null while looking at the chart. */
  waterId: WaterId | null;
  /** Every fish in the water, except while a cast is out, when `stage.tempt` has them. */
  pond: PondFish[];
  stage: Stage;
  nextId: number;
  rngCursor: number;
}

export type Command =
  | { type: 'visit'; waterId: WaterId }
  | { type: 'leave' }
  /** Lets the fish swim on. While a cast is out, `wait` does that instead. */
  | { type: 'swim'; dtSec: number }
  /** The bait lands. `quick` casts aim themselves, so they earn nothing for finding a snout. */
  | { type: 'cast'; x: number; y: number; quick?: boolean }
  | { type: 'wait'; dtMs: number; bait?: BaitInput }
  /** Sets the hook in a fish that has bitten. Any sooner only scares it. */
  | { type: 'strike' }
  | { type: 'reel_in' }
  | { type: 'reel'; dtSec: number; input: ReelInput }
  | { type: 'cut_line' }
  | { type: 'sell' };

export type Cue = 'plop' | 'notice' | 'nibble' | 'yank' | 'bite' | 'catch' | 'snap' | 'snag' | 'sale' | 'bell';

export function createGame(seed: number, cash: number, baits: number, perks = NO_PERKS): GameState {
  return { cash, baits, perks, waterId: null, pond: [], stage: { kind: 'idle' }, nextId: 1, rngCursor: seed >>> 0 };
}

export function rollFish(waterId: WaterId, rng: () => number, luck = 0): Fish {
  const { families } = WATER_BY_ID[waterId];
  const pool = FISH_LIST.filter((fish) => families.includes(fish.family)).map((fish) => ({
    fish,
    weight: fish.commonness * (RARITY_FALLOFF + luck) ** rarityRank(fish.rarity),
  }));
  let left = rng() * pool.reduce((sum, { weight }) => sum + weight, 0);
  return (pool.find(({ weight }) => (left -= weight) < 0) ?? pool[pool.length - 1]).fish;
}

/** Most fish are on the small side of their range. */
export function rollWeight(fish: Fish, rng: () => number): number {
  return Math.round((fish.minKg + (fish.maxKg - fish.minKg) * rng() ** 1.8) * 100) / 100;
}

/** What a catch fetches: farther waters pay better, and some tackle adds to it. */
export function priceOf(fish: Fish, weightKg: number, waterId: WaterId, perks: Perks): number {
  const base = sellValue(fish, weightKg) * WATER_BY_ID[waterId].price * perks.sale;
  return Math.round(base) + (fish.rarity === 'common' ? 0 : perks.uncommonBonus) + (weightKg >= HEAVY_KG ? perks.heavyBonus : 0);
}

function spawn(waterId: WaterId, id: number, rng: () => number, luck: number, arriving = false): PondFish {
  const fish = rollFish(waterId, rng, luck);
  const weightKg = rollWeight(fish, rng);
  const dir = rng() < 0.5 ? 1 : -1;
  return {
    id,
    fishId: fish.id,
    weightKg,
    // A newcomer swims in from the side it is heading away from.
    x: arriving ? (dir === 1 ? -0.08 : 1.08) : 0.1 + rng() * 0.8,
    // Clear of the horizon, where a cast can reach.
    y: 0.32 + rng() * 0.53,
    dir,
    size: sizeForWeight(weightKg),
    phase: rng() * Math.PI * 2,
    ageSec: rng() * 4,
    leavesAtSec: STAY_MIN + rng() * STAY_SPREAD,
  };
}

/** Applies a command, or returns null if it makes no sense right now. Never changes `state`. */
export function play(state: GameState, command: Command): { state: GameState; cue?: Cue } | null {
  const rng = new Rng(state.rngCursor);
  const { stage, waterId, perks } = state;
  const pondSize = POND_SIZE + perks.pond;
  const done = (changes: Partial<GameState>, cue?: Cue) => ({
    state: { ...state, ...changes, rngCursor: rng.cursor },
    cue,
  });

  if (command.type === 'visit') {
    const pond = Array.from({ length: pondSize }, (_, i) => spawn(command.waterId, state.nextId + i, rng.next, perks.luck));
    return done({ waterId: command.waterId, pond, stage: { kind: 'idle' }, nextId: state.nextId + pondSize });
  }
  if (!waterId) return null;
  const water = WATER_BY_ID[waterId];

  /** Moves the pond on, letting newcomers in until it is full again. */
  const swimOn = (pond: PondFish[], dtSec: number) => {
    let { nextId } = state;
    const fish = pond.map((f) => swim(f, dtSec)).filter((f) => f !== null);
    while (fish.length < pondSize) fish.push(spawn(waterId, nextId++, rng.next, perks.luck, true));
    return { pond: fish, nextId };
  };

  /** Back to an idle rod. The fish on the line is gone. */
  const finish = (hooked: PondFish, changes: Partial<GameState> = {}, cue?: Cue) =>
    done({ ...changes, ...swimOn(state.pond.filter((fish) => fish.id !== hooked.id), 0), stage: { kind: 'idle' } }, cue);

  switch (command.type) {
    case 'leave':
      if (stage.kind !== 'idle') return null;
      return done({ waterId: null, pond: [] });

    case 'swim':
      if (stage.kind === 'waiting' || stage.kind === 'bite') return null;
      return done(swimOn(state.pond, command.dtSec));

    case 'cast': {
      if (stage.kind !== 'idle' || state.baits < 1) return null;
      const { x, y } = command;
      const { fish, onSnout } = readLanding(x, y, state.pond);
      const beside = fish && { id: fish.id, onSnout: onSnout && !command.quick };
      return done({ stage: { kind: 'waiting', tempt: createTempt(x, y, state.pond, beside, rng.next) } }, 'plop');
    }

    case 'wait': {
      if (stage.kind === 'bite') {
        const remainingMs = stage.remainingMs - command.dtMs;
        return remainingMs > 0 ? done({ stage: { ...stage, remainingMs } }) : finish(stage.hooked);
      }
      if (stage.kind !== 'waiting') return null;
      const { state: tempt, biter } = stepTempt(stage.tempt, command.dtMs, command.bait ?? {}, rng.next);
      if (biter) {
        const windowMs = biteWindowMs(biter.fishId);
        const pond = pondAfterTempt(tempt);
        const hooked = pond.find((fish) => fish.id === biter.id)!;
        return done({ pond, baits: state.baits - 1, stage: { kind: 'bite', tempt, hooked, windowMs, remainingMs: windowMs } }, 'bite');
      }
      const cue = tempt.nibbled > stage.tempt.nibbled ? 'nibble' : tempt.noticed > stage.tempt.noticed ? 'notice' : undefined;
      return done({ stage: { kind: 'waiting', tempt } }, cue);
    }

    case 'strike': {
      if (stage.kind === 'waiting') return done({ stage: { kind: 'waiting', tempt: yankBait(stage.tempt) } }, 'yank');
      if (stage.kind !== 'bite') return null;
      const { tempt, hooked } = stage;
      const fish = FISH[hooked.fishId];
      const config: ReelConfig = {
        difficulty: fish.difficulty,
        behavior: fish.behavior,
        depth: water.depth,
        heat: water.heat,
        startFatigue: temptFatigue(tempt),
        perfectHook: stage.windowMs - stage.remainingMs <= PERFECT_HOOK_MS,
        gear: perks.reel,
      };
      const bait = { x: tempt.x, y: tempt.y };
      return done({
        // It is on the line now, not loose in the water.
        pond: state.pond.filter((other) => other.id !== hooked.id),
        stage: { kind: 'reeling', bait, hooked, config, reel: createReel(config, rng.next) },
      });
    }

    case 'reel_in':
      if (stage.kind !== 'waiting') return null;
      return done({ stage: { kind: 'idle' }, pond: pondAfterTempt(stage.tempt) });

    case 'reel': {
      if (stage.kind !== 'reeling') return null;
      const { input } = command;
      let { reel } = stage;
      for (let left = command.dtSec; left > 1e-8 && reel.outcome === 'active'; left -= MAX_STEP) {
        // One tap is one pump, however long the frame was.
        const pumpPressed = input.pumpPressed && (left === command.dtSec || input.holdToPump);
        reel = stepReel(reel, Math.min(left, MAX_STEP), { ...input, pumpPressed }, stage.config, rng.next);
      }
      if (reel.outcome === 'snapped') return finish(stage.hooked, {}, 'snap');
      if (reel.outcome === 'caught') {
        const { fishId, weightKg } = stage.hooked;
        const landed: Catch = { fishId, weightKg, value: priceOf(FISH[fishId], weightKg, waterId, perks) };
        return done({ stage: { kind: 'caught', hooked: stage.hooked, catch: landed } }, 'catch');
      }
      const snagged = reel.inSnagZone && !stage.reel.inSnagZone;
      return done({ stage: { ...stage, reel } }, snagged ? 'snag' : undefined);
    }

    case 'cut_line':
      if (stage.kind !== 'reeling') return null;
      return finish(stage.hooked);

    case 'sell':
      if (stage.kind !== 'caught') return null;
      return finish(stage.hooked, { cash: state.cash + stage.catch.value }, 'sale');
  }
}
