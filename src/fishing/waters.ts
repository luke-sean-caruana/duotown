// The places to fish. Each one asks for a little more at the reel than the last.
import type { FishFamily, FishId } from './fish';

export type WaterId = 'freshwater_creek' | 'coral_atoll' | 'tradewind_blue' | 'misty_bayou' | 'midnight_trench';

export interface Water {
  id: WaterId;
  name: string;
  desc: string;
  families: readonly FishFamily[];
  /** The line must follow the fish up and down, clear of snags. */
  depth: boolean;
  /** Reeling heats the line, and the brake cools it. */
  heat: boolean;
  /** The day it opens (1 is Monday), and how its prices compare with the creek's. */
  fromDay: number;
  price: number;
  /** Where it lies on the chart, as shares of the width and height, and the fish that marks it. */
  spot: { x: number; y: number };
  icon: FishId;
}

export const WATERS: readonly Water[] = [
  {
    id: 'freshwater_creek',
    name: 'Freshwater Creek',
    desc: 'Calm shallows and small fish. The best place to learn.',
    families: ['shoreline'],
    depth: false,
    heat: false,
    fromDay: 1,
    price: 1,
    spot: { x: 0.2, y: 0.24 },
    icon: 'bass',
  },
  {
    id: 'coral_atoll',
    name: 'Coral Atoll',
    desc: 'Bright reef fish that nibble first. Keep your line level with the fish and clear of snags.',
    families: ['reef'],
    depth: true,
    heat: false,
    fromDay: 2,
    price: 1.3,
    spot: { x: 0.36, y: 0.62 },
    icon: 'clown_tang',
  },
  {
    id: 'tradewind_blue',
    name: 'Tradewind Blue',
    desc: 'Fast ocean fish that heat up your line. Brake before it overheats.',
    families: ['pelagic'],
    depth: false,
    heat: true,
    fromDay: 3,
    price: 1.7,
    spot: { x: 0.5, y: 0.27 },
    icon: 'skipjack_runner',
  },
  {
    id: 'misty_bayou',
    name: 'Misty Bayou',
    desc: 'Odd bog fish and pale things in the fog. Watch your depth and the snags.',
    families: ['bog', 'phantom'],
    depth: true,
    heat: false,
    fromDay: 4,
    price: 2,
    spot: { x: 0.62, y: 0.66 },
    icon: 'frogfish',
  },
  {
    id: 'midnight_trench',
    name: 'Midnight Trench',
    desc: 'The biggest fish and the hardest fights. Mind your depth, the snags and the heat.',
    families: ['deepwater'],
    depth: true,
    heat: true,
    fromDay: 6,
    price: 1.9,
    spot: { x: 0.79, y: 0.45 },
    icon: 'lantern_angler',
  },
];

export const WATER_BY_ID = Object.fromEntries(WATERS.map((water) => [water.id, water])) as Record<WaterId, Water>;
