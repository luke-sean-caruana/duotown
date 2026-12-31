// Deterministic multi-stream PRNG (Mulberry32) and deterministic entity IDs.

export type RngStreamKey = 'chart' | 'fishing' | 'scoring' | 'shop' | 'narrative' | 'meta';

export type RngStreamCursors = Record<RngStreamKey, number>;

export interface RngState {
  seed: number;
  cursors: RngStreamCursors;
}

/** Pure Mulberry32 step from an integer state cursor. Returns [value in [0,1), nextCursor]. */
export function stepMulberry32(cursor: number): [number, number] {
  const nextCursor = (cursor + 0x6d2b79f5) >>> 0;
  let t = nextCursor;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, nextCursor];
}

const STREAM_OFFSETS: Record<RngStreamKey, number> = {
  chart: 0x1010101,
  fishing: 0x2020202,
  scoring: 0x3030303,
  shop: 0x4040404,
  narrative: 0x5050505,
  meta: 0x6060606,
};

export function createRngState(seed: number): RngState {
  const s = seed >>> 0;
  return {
    seed: s,
    cursors: {
      chart: (s ^ STREAM_OFFSETS.chart) >>> 0,
      fishing: (s ^ STREAM_OFFSETS.fishing) >>> 0,
      scoring: (s ^ STREAM_OFFSETS.scoring) >>> 0,
      shop: (s ^ STREAM_OFFSETS.shop) >>> 0,
      narrative: (s ^ STREAM_OFFSETS.narrative) >>> 0,
      meta: (s ^ STREAM_OFFSETS.meta) >>> 0,
    },
  };
}

/** Mutable stateful helper bound to a specific stream inside an engine transition. */
export class StreamRng {
  private cursor: number;

  constructor(initialCursor: number) {
    this.cursor = initialCursor >>> 0;
  }

  getCursor(): number {
    return this.cursor;
  }

  next = (): number => {
    const [val, nextCursor] = stepMulberry32(this.cursor);
    this.cursor = nextCursor;
    return val;
  };
}

export function createStreamRng(rngState: RngState, key: RngStreamKey): StreamRng {
  return new StreamRng(rngState.cursors[key]);
}

export function commitStreamRng(rngState: RngState, key: RngStreamKey, stream: StreamRng): RngState {
  return {
    ...rngState,
    cursors: {
      ...rngState.cursors,
      [key]: stream.getCursor(),
    },
  };
}

/** Creates an isolated local RNG function for pure previews / non-mutating rolls. */
export function makeLocalRng(seed: number): () => number {
  const stream = new StreamRng(seed >>> 0);
  return stream.next;
}
