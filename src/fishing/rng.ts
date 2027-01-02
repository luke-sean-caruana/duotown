/** Mulberry32. Carries its state in `cursor`, so a saved number picks up where it left off. */
export class Rng {
  cursor: number;

  constructor(seed: number) {
    this.cursor = seed >>> 0;
  }

  next = (): number => {
    this.cursor = (this.cursor + 0x6d2b79f5) >>> 0;
    let t = this.cursor;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
