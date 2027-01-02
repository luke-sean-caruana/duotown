// The fight: pull against the fish, pump to bring it in, and keep up with its turns.
// Some waters add depth and snags, or line heat and a brake. Deterministic for a given `rng`.

export type ReelBehavior =
  | 'calm' | 'heavy' | 'darting' | 'thrashing' | 'erratic'
  | 'burst' | 'pendulum' | 'phase_shift' | 'surging' | 'sinking';

export type Pull = -1 | 0 | 1;

export const START_PROGRESS = 22;
export const MAX_STEP = 0.1;
/** What a perfect hook adds to that. */
export const PERFECT_HEAD_START = 8;
/** Gentle enough that a fight lasts through several of the fish's moves. */
export const COUNTER_DRAIN_BASE = 4.5;
export const COUNTER_DRAIN_PER_LEVEL = 0.6;
export const PUMP_GAIN = 3.2;
/** The hook going in startles it, so nothing is lost while it first breaks the surface. */
export const HOOK_SET_TIME = 1;
export const MIN_X = 0.08;
export const MAX_X = 0.92;
export const MIN_Y = 0.12;
export const MAX_Y = 0.88;
/** How long a fish signals before it turns. Nothing may shorten this. */
export const TELEGRAPH_TIME = 0.18;
export const PUMP_COOLDOWN = 0.12;
export const HOLD_PUMP_COOLDOWN = 0.2;
/** Just after a turn, pulling the old way is forgiven. */
export const REVERSAL_GRACE_TIME = 0.35;
export const PUMP_BUFFER_TIME = 0.1;
export const PUMP_FATIGUE = 0.025;
export const WRONG_PUMP_SLIP = 0.6;
export const FATIGUE_GAIN = 0.155;
export const FATIGUE_DECAY = 0.02;
/** A line this hot, short of overheating, reels better. */
export const HOT_DRAG_MIN = 0.6;
export const HOT_DRAG_MAX = 0.9;
export const HOT_DRAG_PUMP_MULT = 1.15;
export const HOT_DRAG_FATIGUE_MULT = 1.2;
export const PUMP_HEAT = 0.045;
export const SNAG_PUMP_HEAT = 0.03;
export const WRONG_PUMP_HEAT = 0.1;
export const BRAKE_COOL_RATE = 0.52;
export const BRAKE_DRAIN_MULT = 0.65;
export const OVERHEAT_DURATION = 1.4;

const DEPTH_STEER_SPEED = 0.62;
const POINTER_SLEW_SPEED = 1.4;

/** What tackle does to a fight. */
export interface ReelGear {
  /** Multiply the line a fish takes back, the line a pump brings in, and the speed it swims. */
  drain: number;
  pump: number;
  speed: number;
  /** Seconds added to the warning before a turn. */
  warning: number;
  snagProof: boolean;
}

export interface ReelConfig {
  difficulty: number;
  behavior: ReelBehavior;
  /** Follow the fish up and down, and avoid snags. */
  depth: boolean;
  /** The line heats up, and can be braked. */
  heat: boolean;
  startFatigue: number;
  /** Set on the instant, for a head start. */
  perfectHook: boolean;
  gear?: ReelGear;
}

export interface SnagBand {
  id: number;
  x: number;
  y: number;
  rx: number;
  ry: number;
  vx: number;
  vy: number;
  phase: 'telegraph' | 'active';
  timer: number;
}

export interface ReelState {
  outcome: 'active' | 'caught' | 'snapped';
  elapsed: number;
  /** 0 snaps the line, 100 lands the fish. */
  progress: number;
  /** 0 is fresh, 1 is worn out. */
  fatigue: number;

  fishDir: -1 | 1;
  fishX: number;
  fishY: number;
  fishTargetY: number;
  /** How deep the player holds the line. */
  lineY: number;
  switchTimer: number;
  telegraphRemaining: number;
  reversalGraceRemaining: number;

  /** Counts good pumps, for sounds and animation. */
  pumpSeq: number;
  wrongPumps: number;
  lastPumpElapsed: number;
  bufferedPumpRemaining: number;
  /** Whether the waiting pump came from a held key. */
  bufferedHold: boolean;

  snagTimer: number;
  snagBands: SnagBand[];
  inSnagZone: boolean;

  lineHeat: number;
  overheatRemaining: number;
}

export interface ReelInput {
  pull: Pull;
  depthInput?: Pull;
  /** Depth under the pointer, which wins over `depthInput`. */
  pointerDepthY?: number | null;
  brakeHeld?: boolean;
  pumpPressed?: boolean;
  holdToPump?: boolean;
}

interface BehaviorCurve {
  speed: number;
  switchMin: number;
  switchMax: number;
  verticalFreq: number;
  /** 0.5 keeps to mid-water; more stays deeper. */
  depthBias: number;
}

const BEHAVIORS: Record<ReelBehavior, BehaviorCurve> = {
  calm: { speed: 0.16, switchMin: 1.65, switchMax: 2.35, verticalFreq: 0.6, depthBias: 0.5 },
  heavy: { speed: 0.14, switchMin: 1.4, switchMax: 2.1, verticalFreq: 0.5, depthBias: 0.58 },
  darting: { speed: 0.27, switchMin: 0.9, switchMax: 1.5, verticalFreq: 1.15, depthBias: 0.48 },
  thrashing: { speed: 0.3, switchMin: 0.72, switchMax: 1.28, verticalFreq: 1.45, depthBias: 0.5 },
  erratic: { speed: 0.32, switchMin: 0.65, switchMax: 1.8, verticalFreq: 1.6, depthBias: 0.5 },
  burst: { speed: 0.18, switchMin: 0.95, switchMax: 1.65, verticalFreq: 1.1, depthBias: 0.5 },
  pendulum: { speed: 0.25, switchMin: 1.15, switchMax: 1.45, verticalFreq: 1.25, depthBias: 0.5 },
  phase_shift: { speed: 0.22, switchMin: 0.85, switchMax: 1.55, verticalFreq: 1.8, depthBias: 0.5 },
  surging: { speed: 0.22, switchMin: 0.9, switchMax: 1.5, verticalFreq: 0.95, depthBias: 0.52 },
  sinking: { speed: 0.19, switchMin: 1.2, switchMax: 1.9, verticalFreq: 0.75, depthBias: 0.76 },
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Difficulty above the easiest fish. */
const level = (config: ReelConfig) => Math.max(0, config.difficulty - 1);

function rollSwitchTimer(config: ReelConfig, fatigue: number, rng: () => number): number {
  const { switchMin, switchMax } = BEHAVIORS[config.behavior];
  const interval = switchMin + rng() * (switchMax - switchMin);
  return (interval / (1 + level(config) * 0.045)) * (1 + fatigue * 0.85);
}

function rollTargetY(behavior: ReelBehavior, rng: () => number): number {
  const spread = behavior === 'sinking' ? 0.16 : 0.34;
  return clamp(BEHAVIORS[behavior].depthBias + (rng() * 2 - 1) * spread, MIN_Y, MAX_Y);
}

export function createReel(config: ReelConfig, rng: () => number): ReelState {
  const fatigue = clamp(config.startFatigue, 0, 0.5);
  const startY = BEHAVIORS[config.behavior].depthBias;
  return {
    outcome: 'active',
    elapsed: 0,
    progress: START_PROGRESS + (config.perfectHook ? PERFECT_HEAD_START : 0),
    fatigue,
    fishDir: rng() < 0.5 ? -1 : 1,
    fishX: 0.5,
    fishY: startY,
    fishTargetY: rollTargetY(config.behavior, rng),
    lineY: startY,
    switchTimer: rollSwitchTimer(config, fatigue, rng),
    telegraphRemaining: 0,
    reversalGraceRemaining: 0,
    pumpSeq: 0,
    wrongPumps: 0,
    lastPumpElapsed: -1,
    bufferedPumpRemaining: 0,
    bufferedHold: false,
    snagTimer: 2.3 + rng() * 1.1,
    snagBands: [],
    inSnagZone: false,
    lineHeat: 0,
    overheatRemaining: 0,
  };
}

export const isCounterPulling = (state: ReelState, pull: Pull): boolean => pull === -state.fishDir;

/** 1 when the line is level with the fish, falling to 0 as they drift apart. */
export const depthAlignment = (state: ReelState, config: ReelConfig): number =>
  config.depth ? clamp(1 - Math.abs(state.lineY - state.fishY) / 0.48, 0, 1) : 1;

export const isHotDrag = (state: ReelState, config: ReelConfig): boolean =>
  config.heat && state.overheatRemaining <= 0 && state.lineHeat >= HOT_DRAG_MIN && state.lineHeat <= HOT_DRAG_MAX;

/** Changes speed through a run, so each behavior has its own rhythm. */
function behaviorSpeed(state: ReelState, behavior: ReelBehavior): number {
  switch (behavior) {
    case 'burst':
      return Math.sin(state.elapsed * 2.6) > 0.4 ? 2.35 : 0.85;
    case 'pendulum':
      return clamp(1.38 - Math.abs(state.fishX - 0.5) * 1.45, 0.55, 1.38);
    case 'phase_shift':
      return 0.8 + 0.55 * Math.abs(Math.sin(state.elapsed * 3.1));
    case 'surging':
      return 0.78 + clamp(1 - state.switchTimer / 1.4, 0, 1) * 0.82;
    case 'sinking':
      return 0.92;
    default:
      return 1;
  }
}

function drainPerSecond(state: ReelState, pull: Pull, brakeHeld: boolean, config: ReelConfig): number {
  if (state.elapsed <= HOOK_SET_TIME) return 0;
  let drain: number;
  if (isCounterPulling(state, pull)) {
    drain = (COUNTER_DRAIN_BASE + level(config) * COUNTER_DRAIN_PER_LEVEL) * (1 - state.fatigue * 0.35);
  } else {
    const withFish = pull === state.fishDir && state.reversalGraceRemaining <= 0;
    drain = (withFish ? 16 + level(config) * 1.2 : 11 + level(config)) * (1 - state.fatigue * 0.2);
  }
  drain *= 1 + (1 - depthAlignment(state, config)) * 0.25;
  if (state.inSnagZone) drain += 4.5;
  if (config.heat) {
    if (state.overheatRemaining > 0) drain *= 1.35;
    else if (brakeHeld) drain *= BRAKE_DRAIN_MULT;
  }
  return drain * (config.gear?.drain ?? 1);
}

/** Adds heat; a line that reaches the top overheats and cannot be pumped for a moment. */
function addHeat(next: ReelState, amount: number): void {
  next.lineHeat = clamp(next.lineHeat + amount, 0, 1);
  if (next.lineHeat >= 1) next.overheatRemaining = OVERHEAT_DURATION;
}

export type PumpResult = 'ok' | 'wrong_dir' | 'grace' | 'overheated' | 'cooldown';

/** One pump. Never changes `state`. */
export function pumpReel(
  state: ReelState,
  pull: Pull,
  config: ReelConfig,
  hold = false,
): { nextState: ReelState; result: PumpResult } {
  const refused = (result: PumpResult) => ({ nextState: state, result });
  // Fixed steps can land a fraction of a nanosecond below the cooldown.
  if (
    state.outcome !== 'active' ||
    state.elapsed - state.lastPumpElapsed + 1e-9 < (hold ? HOLD_PUMP_COOLDOWN : PUMP_COOLDOWN)
  ) {
    return refused('cooldown');
  }
  if (state.overheatRemaining > 0) return refused('overheated');

  if (!isCounterPulling(state, pull)) {
    if (state.reversalGraceRemaining > 0 && pull === state.fishDir) return refused('grace');
    // A held pump fires by itself, so it is never punished for bad timing.
    if (hold) return refused('wrong_dir');
    const next = { ...state, wrongPumps: state.wrongPumps + 1, lastPumpElapsed: state.elapsed };
    if (pull === state.fishDir) next.progress = Math.max(0, state.progress - WRONG_PUMP_SLIP);
    if (config.heat) addHeat(next, WRONG_PUMP_HEAT);
    if (next.progress <= 0) next.outcome = 'snapped';
    return { nextState: next, result: 'wrong_dir' };
  }

  const hot = isHotDrag(state, config);
  const gain =
    PUMP_GAIN *
    (1 - level(config) * 0.04) *
    (1 + state.fatigue * 0.22) *
    (0.7 + 0.3 * depthAlignment(state, config)) *
    (state.inSnagZone ? 0.55 : 1) *
    (hot ? HOT_DRAG_PUMP_MULT : 1) *
    (config.gear?.pump ?? 1);
  const next = {
    ...state,
    progress: Math.min(100, state.progress + gain),
    fatigue: clamp(state.fatigue + PUMP_FATIGUE * (hot ? HOT_DRAG_FATIGUE_MULT : 1), 0, 1),
    fishX: clamp(state.fishX + (0.5 - state.fishX) * 0.14, MIN_X, MAX_X),
    pumpSeq: state.pumpSeq + 1,
    lastPumpElapsed: state.elapsed,
    bufferedPumpRemaining: 0,
  };
  if (config.heat) addHeat(next, PUMP_HEAT + (next.inSnagZone ? SNAG_PUMP_HEAT : 0));
  if (next.progress >= 100) next.outcome = 'caught';
  return { nextState: next, result: 'ok' };
}

function isInside(x: number, y: number, band: SnagBand): boolean {
  return band.phase === 'active' && ((x - band.x) / band.rx) ** 2 + ((y - band.y) / band.ry) ** 2 <= 1;
}

function stepSnags(next: ReelState, step: number, rng: () => number): void {
  const bands: SnagBand[] = [];
  for (const band of next.snagBands) {
    const b = { ...band, timer: band.timer - step };
    if (b.phase === 'telegraph') {
      if (b.timer <= 0) {
        b.phase = 'active';
        b.timer = 2.1;
      }
      bands.push(b);
    } else if (b.timer > 0) {
      b.x = clamp(b.x + b.vx * step, MIN_X, MAX_X);
      b.y = clamp(b.y + b.vy * step, MIN_Y, MAX_Y);
      bands.push(b);
    }
  }
  next.snagTimer -= step;
  if (next.snagTimer <= 0 && bands.length < 2) {
    bands.push({
      id: Math.max(0, ...bands.map((b) => b.id)) + 1,
      x: MIN_X + 0.1 + rng() * (MAX_X - MIN_X - 0.2),
      y: MIN_Y + 0.08 + rng() * (MAX_Y - MIN_Y - 0.16),
      rx: 0.16,
      ry: 0.11,
      vx: (rng() - 0.5) * 0.05,
      vy: (rng() - 0.5) * 0.04,
      phase: 'telegraph',
      timer: 0.85,
    });
    next.snagTimer = 2.6 + rng() * 1.4;
  }
  next.snagBands = bands;
  next.inSnagZone = bands.some((b) => isInside(next.fishX, next.lineY, b));
}

function stepHeat(next: ReelState, step: number, pull: Pull, brakeHeld: boolean): void {
  if (next.overheatRemaining > 0) {
    next.overheatRemaining = Math.max(0, next.overheatRemaining - step);
    next.lineHeat = next.overheatRemaining === 0 ? 0.55 : clamp(next.lineHeat - 0.32 * step, 0.55, 1);
    return;
  }
  const rate = brakeHeld ? -BRAKE_COOL_RATE : pull === 0 ? -0.38 : isCounterPulling(next, pull) ? 0.14 : -0.18;
  addHeat(next, (rate + (next.inSnagZone ? 0.08 : 0)) * step);
}

/** Moves the line to follow the player, and the fish toward its chosen depth. */
function stepDepth(next: ReelState, step: number, input: ReelInput, behavior: ReelBehavior, rng: () => number): void {
  if (input.pointerDepthY != null) {
    const away = clamp(input.pointerDepthY, MIN_Y, MAX_Y) - next.lineY;
    next.lineY += Math.sign(away) * Math.min(Math.abs(away), POINTER_SLEW_SPEED * step);
  } else {
    next.lineY = clamp(next.lineY + (input.depthInput ?? 0) * DEPTH_STEER_SPEED * step, MIN_Y, MAX_Y);
  }
  const away = next.fishTargetY - next.fishY;
  if (Math.abs(away) < 0.02) {
    next.fishTargetY = rollTargetY(behavior, rng);
  } else {
    const speed = 0.22 * BEHAVIORS[behavior].verticalFreq * (1 - next.fatigue * 0.4);
    next.fishY = clamp(next.fishY + Math.sign(away) * Math.min(Math.abs(away), speed * step), MIN_Y, MAX_Y);
  }
}

/** Advances the fight by `dt` seconds, at most `MAX_STEP`. Never changes `state`. */
export function stepReel(
  state: ReelState,
  dt: number,
  input: ReelInput,
  config: ReelConfig,
  rng: () => number,
): ReelState {
  if (state.outcome !== 'active' || !(dt > 0) || !Number.isFinite(dt)) return state;

  const step = Math.min(dt, MAX_STEP);
  const { pull } = input;
  const { behavior } = config;
  const brakeHeld = Boolean(input.brakeHeld);
  const next: ReelState = { ...state, elapsed: state.elapsed + step };

  next.reversalGraceRemaining = isCounterPulling(next, pull) ? 0 : Math.max(0, next.reversalGraceRemaining - step);

  if (config.depth) {
    stepDepth(next, step, input, behavior, rng);
    if (!config.gear?.snagProof) stepSnags(next, step, rng);
  }

  // Settle this step against the direction the player can see, before any turn.
  const drain = drainPerSecond(next, pull, brakeHeld, config);
  if (isCounterPulling(next, pull)) {
    const gain = (FATIGUE_GAIN / (0.925 + level(config) * 0.075)) * (isHotDrag(next, config) ? HOT_DRAG_FATIGUE_MULT : 1);
    next.fatigue = clamp(next.fatigue + gain * step, 0, 1);
  } else {
    next.fatigue = Math.max(0, next.fatigue - FATIGUE_DECAY * step);
  }

  if (config.heat) stepHeat(next, step, pull, brakeHeld);

  const speed =
    BEHAVIORS[behavior].speed *
    behaviorSpeed(next, behavior) *
    (config.heat && brakeHeld && next.overheatRemaining <= 0 ? 0.68 : 1) *
    (1 + level(config) * 0.04) *
    (1 - next.fatigue * 0.58) *
    (config.gear?.speed ?? 1);
  next.fishX = clamp(next.fishX + next.fishDir * speed * step, MIN_X, MAX_X);

  if (next.telegraphRemaining > 0) {
    next.telegraphRemaining = Math.max(0, next.telegraphRemaining - step);
    if (next.telegraphRemaining === 0) {
      next.fishDir = next.fishDir === 1 ? -1 : 1;
      next.reversalGraceRemaining = REVERSAL_GRACE_TIME;
      next.switchTimer = rollSwitchTimer(config, next.fatigue, rng);
      if (config.depth && behavior === 'phase_shift') next.fishTargetY = rollTargetY(behavior, rng);
    }
  } else {
    const atWall = next.fishDir === 1 ? next.fishX >= MAX_X : next.fishX <= MIN_X;
    next.switchTimer = atWall ? 0 : Math.max(0, next.switchTimer - step);
    if (next.switchTimer === 0) next.telegraphRemaining = TELEGRAPH_TIME + (config.gear?.warning ?? 0);
  }

  next.progress = clamp(next.progress - drain * step, 0, 100);
  if (next.progress <= 0) {
    next.outcome = 'snapped';
    return next;
  }

  // A pump pressed slightly early waits for the cooldown instead of being lost.
  if (input.pumpPressed) {
    next.bufferedPumpRemaining = PUMP_BUFFER_TIME;
    next.bufferedHold = Boolean(input.holdToPump);
  } else {
    next.bufferedPumpRemaining = Math.max(0, next.bufferedPumpRemaining - step);
  }
  if (next.bufferedPumpRemaining > 0) {
    const { nextState, result } = pumpReel(next, pull, config, next.bufferedHold);
    if (result === 'ok') return nextState;
    if (input.pumpPressed && result === 'wrong_dir') return { ...nextState, bufferedPumpRemaining: 0 };
  }
  return next;
}
