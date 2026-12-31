// Progressive fishing mechanic unlocks by Tide for BAITRO v2.

import type { ReelMechanicUnlocks } from '../types/state';

export type ReelMechanicKey = keyof ReelMechanicUnlocks;

export const MECHANIC_UNLOCK_TIDE: Record<ReelMechanicKey, number> = {
  jigging: 1,
  depthAndSnags: 2,
  heatAndSlack: 3,
  currentsAndAnchor: 4,
  lungeParryAndSonar: 5,
  shockMove: 6,
  inkAndHarpoon: 7,
  mimicMove: 8,
  riptideAndOverdrive: 9,
};

export const MECHANIC_UNLOCK_ORDER: readonly ReelMechanicKey[] = [
  'jigging',
  'depthAndSnags',
  'heatAndSlack',
  'currentsAndAnchor',
  'lungeParryAndSonar',
  'shockMove',
  'inkAndHarpoon',
  'mimicMove',
  'riptideAndOverdrive',
];

export const MECHANIC_REVEAL_CAPTIONS: Record<ReelMechanicKey, string> = {
  jigging:
    'Tide 1 — Ripple Jigging: Tap on the water ripple while waiting to hook faster, tire the fish early, and boost catch luck.',
  depthAndSnags:
    'Tide 2 — 2D Depth & Snag Bands: Steer with W/S or pointer to stay aligned with the fish and dodge thorny Snag Bands.',
  heatAndSlack:
    'Tide 3 — Line Heat & Drag Brake: Pumping heats the line; hold Brake to cool it and slow the run. Ride the Hot Drag sweet-spot (60–90%) for stronger pumps, but hit 100% and the line overheats.',
  currentsAndAnchor:
    'Tide 4 — Weather Currents & Anchor: Drift currents push fish and line; trigger Anchor [Q] to hold your ground and lock progress.',
  lungeParryAndSonar:
    'Tide 5 — Predator Lunges & Sonar: Parry windups [F/Right-Click] to stun the fish for huge progress, and pulse Sonar [E] to expose hidden threats and fake reversals.',
  shockMove:
    'Tide 6 — Electric Shock: Release tension (neutral pull) or parry when the fish charges an electric pulse to avoid line stun.',
  inkAndHarpoon:
    'Tide 7 — Ink Cloud & Harpoon: Ink clouds the lane: wiggle A/D to wipe it faster or clear it with Sonar. Fire Harpoon [R] to pin the fish and burst progress.',
  mimicMove:
    'Tide 8 — Mimic Feints: Watch out for phantom decoy markers and fake reversal telegraphs—hold your counter-pull through feints, or pulse Sonar [E] to expose them.',
  riptideAndOverdrive:
    'Tide 9 — Riptide & Steam Parry: Anticipate surging riptide cycles and Parry a lunge or an overheat surge at high Heat (65%+) to vent steam into Overdrive.',
};

/** Returns the cumulative mechanic unlock flags active at `tide`. */
export function unlockedMechanicsForTide(tide: number): ReelMechanicUnlocks {
  const t = Number.isFinite(tide) ? Math.floor(tide) : 0;
  return {
    jigging: t >= MECHANIC_UNLOCK_TIDE.jigging,
    depthAndSnags: t >= MECHANIC_UNLOCK_TIDE.depthAndSnags,
    heatAndSlack: t >= MECHANIC_UNLOCK_TIDE.heatAndSlack,
    currentsAndAnchor: t >= MECHANIC_UNLOCK_TIDE.currentsAndAnchor,
    lungeParryAndSonar: t >= MECHANIC_UNLOCK_TIDE.lungeParryAndSonar,
    shockMove: t >= MECHANIC_UNLOCK_TIDE.shockMove,
    inkAndHarpoon: t >= MECHANIC_UNLOCK_TIDE.inkAndHarpoon,
    mimicMove: t >= MECHANIC_UNLOCK_TIDE.mimicMove,
    riptideAndOverdrive: t >= MECHANIC_UNLOCK_TIDE.riptideAndOverdrive,
  };
}

/** Returns the mechanic keys that unlock on `tide` specifically. */
export function getNewlyUnlockedMechanicsForTide(tide: number): ReelMechanicKey[] {
  const t = Number.isFinite(tide) ? Math.floor(tide) : 0;
  return MECHANIC_UNLOCK_ORDER.filter((key) => MECHANIC_UNLOCK_TIDE[key] === t);
}

/** Returns the reveal caption for a specific mechanic key or for the mechanic newly unlocked at `tide`. */
export function getMechanicRevealCaption(mechanic: ReelMechanicKey): string;
export function getMechanicRevealCaption(tide: number): string | null;
export function getMechanicRevealCaption(target: ReelMechanicKey | number): string | null {
  if (typeof target === 'number') {
    const newly = getNewlyUnlockedMechanicsForTide(target);
    if (newly.length === 0) return null;
    return MECHANIC_REVEAL_CAPTIONS[newly[0]];
  }
  return MECHANIC_REVEAL_CAPTIONS[target];
}
