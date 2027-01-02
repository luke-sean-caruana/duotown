// What Marrow sells. Each piece is bought once and works for the rest of the run.
import type { ReelGear } from '../fishing/reelPhysics';

/** Everything tackle can change about a day's fishing. */
export interface Perks {
  /** Extra bait each day. */
  bait: number;
  /** Extra fish in the water at once. */
  pond: number;
  /** Multiplies what every fish sells for. */
  sale: number;
  /** Extra dollars for each fish that is uncommon or better, and for each heavy one. */
  uncommonBonus: number;
  heavyBonus: number;
  /** How much less quickly rarer fish thin out. */
  luck: number;
  /** The most that savings can earn overnight. */
  interest: number;
  reel: ReelGear;
}

export const HEAVY_KG = 8;
export const NO_PERKS: Perks = {
  bait: 0, pond: 0, sale: 1, uncommonBonus: 0, heavyBonus: 0, luck: 0, interest: 0,
  reel: { drain: 1, pump: 1, speed: 1, warning: 0, snagProof: false },
};

interface TackleData {
  name: string;
  desc: string;
  price: number;
  /** Only worth stocking once waters with snags are open. */
  fromDay?: number;
  apply: (perks: Perks) => void;
}

const TACKLE_DATA = {
  deep_winch: { name: 'Deep-Sea Winch', desc: '+1 bait every day.', price: 40, apply: (p) => { p.bait += 1; } },
  chum_engine: { name: 'Chum Engine', desc: 'Two more shadows in the water to choose from.', price: 22, apply: (p) => { p.pond += 2; } },
  gilded_cleat: {
    name: 'Gilded Cleat', desc: 'Each night, earn $1 for every $5 you kept, up to $15.', price: 26, apply: (p) => { p.interest += 15; },
  },
  salted_wax: { name: 'Salted Wax', desc: 'Every fish sells for 15% more.', price: 32, apply: (p) => { p.sale *= 1.15; } },
  gold_eyed_hook: {
    name: 'Gold-Eyed Hook', desc: 'Uncommon or better fish sell for $4 more.', price: 28, apply: (p) => { p.uncommonBonus += 4; },
  },
  drop_lead: {
    name: 'Drop-Lead Sinker', desc: `Fish of ${HEAVY_KG} kg or more sell for $6 more. Look for big shadows.`, price: 26,
    apply: (p) => { p.heavyBonus += 6; },
  },
  scent_oil: { name: 'Scent Oil', desc: 'Rarer fish turn up more often.', price: 30, apply: (p) => { p.luck += 0.1; } },
  buoy_float: { name: 'Buoy Float', desc: 'Fish take line back 20% slower.', price: 24, apply: (p) => { p.reel.drain *= 0.8; } },
  harpoon_tip: { name: 'Harpoon Tip', desc: 'Each turn of the reel brings in 15% more line.', price: 24, apply: (p) => { p.reel.pump *= 1.15; } },
  split_shot: { name: 'Split-Shot Sinker', desc: 'Hooked fish swim 20% slower.', price: 20, apply: (p) => { p.reel.speed *= 0.8; } },
  bell_sinker: { name: 'Bell Sinker', desc: 'Fish give a longer warning before they turn.', price: 20, apply: (p) => { p.reel.warning += 0.15; } },
  tungsten_weight: { name: 'Tungsten Weight', desc: 'Your line never catches on snags.', price: 22, fromDay: 2, apply: (p) => { p.reel.snagProof = true; } },
  cursed_claw: {
    name: 'Cursed Claw', desc: 'Every fish sells for 35% more, but takes line back 30% faster.', price: 24, fromDay: 3,
    apply: (p) => { p.sale *= 1.35; p.reel.drain *= 1.3; },
  },
} satisfies Record<string, TackleData>;

export type TackleId = keyof typeof TACKLE_DATA;
export const TACKLE: Record<TackleId, TackleData> = TACKLE_DATA;

export function perksOf(tackle: readonly TackleId[]): Perks {
  const perks: Perks = { ...NO_PERKS, reel: { ...NO_PERKS.reel } };
  for (const id of tackle) TACKLE[id].apply(perks);
  return perks;
}

/** Up to `count` different pieces the player does not own yet. */
export function rollTackle(owned: readonly TackleId[], day: number, count: number, rng: () => number): TackleId[] {
  const left = (Object.keys(TACKLE) as TackleId[]).filter((id) => !owned.includes(id) && day >= (TACKLE[id].fromDay ?? 1));
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(rng() * left.length), 1)[0]);
}
