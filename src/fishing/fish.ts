// Every fish in the game, water by water. The journal has its pages in the same order.
import type { ReelBehavior } from './reelPhysics';

export type FishFamily = 'shoreline' | 'reef' | 'pelagic' | 'bog' | 'phantom' | 'deepwater';

/** From most to least common. Nothing is legendary or mythic yet. Rarer fish fight harder and sell for more; nothing else about them differs. */
export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'] as const;
export type Rarity = (typeof RARITIES)[number];

interface FishData {
  name: string;
  family: FishFamily;
  rarity: Rarity;
  minKg: number;
  maxKg: number;
  /** 1 is an easy fight, 10 the hardest. */
  difficulty: number;
  behavior: ReelBehavior;
  /** How often it turns up compared with others of its rarity. */
  commonness: number;
}

const FISH_DATA = {
  // Freshwater Creek
  bass: { name: 'Largemouth Bass', family: 'shoreline', rarity: 'common', minKg: 0.8, maxKg: 6, difficulty: 1, behavior: 'calm', commonness: 12 },
  sunfish: { name: 'Pocket Sunfish', family: 'shoreline', rarity: 'common', minKg: 0.1, maxKg: 1.2, difficulty: 1, behavior: 'darting', commonness: 12 },
  reed_pike: { name: 'Reed Pike', family: 'shoreline', rarity: 'uncommon', minKg: 1.8, maxKg: 15, difficulty: 3, behavior: 'burst', commonness: 9 },
  crimson_koi: { name: 'Crimson Koi', family: 'shoreline', rarity: 'rare', minKg: 2, maxKg: 16, difficulty: 3, behavior: 'calm', commonness: 10 },
  lantern_dace: { name: 'Lantern Dace', family: 'shoreline', rarity: 'epic', minKg: 0.3, maxKg: 2.4, difficulty: 5, behavior: 'pendulum', commonness: 8 },

  // Coral Atoll
  clown_tang: { name: 'Clown Tang', family: 'reef', rarity: 'common', minKg: 0.2, maxKg: 1.6, difficulty: 2, behavior: 'darting', commonness: 10 },
  striped_reef_bass: { name: 'Striped Reef Bass', family: 'reef', rarity: 'uncommon', minKg: 1.5, maxKg: 11, difficulty: 3, behavior: 'thrashing', commonness: 10 },
  parrotfish: { name: 'Parrotfish', family: 'reef', rarity: 'uncommon', minKg: 2, maxKg: 18, difficulty: 3, behavior: 'calm', commonness: 9 },
  lionfish: { name: 'Lionfish', family: 'reef', rarity: 'rare', minKg: 0.4, maxKg: 2.2, difficulty: 4, behavior: 'thrashing', commonness: 9 },

  // Tradewind Blue
  flying_sardine: { name: 'Flying Sardine', family: 'pelagic', rarity: 'common', minKg: 0.08, maxKg: 0.5, difficulty: 1, behavior: 'burst', commonness: 12 },
  skipjack_runner: { name: 'Skipjack Runner', family: 'pelagic', rarity: 'common', minKg: 1.2, maxKg: 9, difficulty: 2, behavior: 'burst', commonness: 11 },
  gilt_mackerel: { name: 'Gilt Mackerel', family: 'pelagic', rarity: 'uncommon', minKg: 0.8, maxKg: 5.5, difficulty: 3, behavior: 'darting', commonness: 10 },
  azure_barracuda: { name: 'Azure Barracuda', family: 'pelagic', rarity: 'rare', minKg: 8, maxKg: 52, difficulty: 5, behavior: 'burst', commonness: 9 },
  sailfin_comet: { name: 'Sailfin Comet', family: 'pelagic', rarity: 'epic', minKg: 25, maxKg: 150, difficulty: 7, behavior: 'surging', commonness: 8 },

  // Misty Bayou
  mudskipper: { name: 'Mudskipper', family: 'bog', rarity: 'common', minKg: 0.1, maxKg: 0.7, difficulty: 2, behavior: 'erratic', commonness: 10 },
  frogfish: { name: 'Frogfish', family: 'bog', rarity: 'uncommon', minKg: 0.3, maxKg: 2.8, difficulty: 3, behavior: 'heavy', commonness: 9 },
  barreleye: { name: 'Barreleye', family: 'bog', rarity: 'epic', minKg: 0.4, maxKg: 3.8, difficulty: 6, behavior: 'erratic', commonness: 9 },
  eclipse_ray: { name: 'Eclipse Ray', family: 'phantom', rarity: 'rare', minKg: 14, maxKg: 110, difficulty: 6, behavior: 'phase_shift', commonness: 8 },

  // Midnight Trench
  trench_goblin: { name: 'Trench Goblin', family: 'deepwater', rarity: 'uncommon', minKg: 5, maxKg: 48, difficulty: 4, behavior: 'sinking', commonness: 9 },
  lantern_angler: { name: 'Lantern Angler', family: 'deepwater', rarity: 'rare', minKg: 3, maxKg: 32, difficulty: 4, behavior: 'erratic', commonness: 9 },
  swordfish: { name: 'Swordfish', family: 'deepwater', rarity: 'rare', minKg: 60, maxKg: 420, difficulty: 5, behavior: 'darting', commonness: 8 },
  ghost_shark: { name: 'Ghost Shark', family: 'deepwater', rarity: 'epic', minKg: 8, maxKg: 65, difficulty: 7, behavior: 'darting', commonness: 8 },
} as const satisfies Record<string, FishData>;

export type FishId = keyof typeof FISH_DATA;
export interface Fish extends FishData {
  id: FishId;
}

export const FISH_LIST: readonly Fish[] = Object.entries(FISH_DATA).map(([id, data]) => ({ id: id as FishId, ...data }));
export const FISH = Object.fromEntries(FISH_LIST.map((fish) => [fish.id, fish])) as Record<FishId, Fish>;

export const rarityRank = (rarity: Rarity): number => RARITIES.indexOf(rarity);

/** What a typical fish of each rarity sells for, in dollars. */
const PRICE: Record<Rarity, number> = { common: 5, uncommon: 10, rare: 20, epic: 40, legendary: 80, mythic: 160 };

/** A fish at the top of its weight range sells for three times one at the bottom. */
export function sellValue(fish: Fish, weightKg: number): number {
  const size = Math.max(0, Math.min(1, (weightKg - fish.minKg) / (fish.maxKg - fish.minKg)));
  return Math.round(PRICE[fish.rarity] * (0.7 + size * 1.4));
}
