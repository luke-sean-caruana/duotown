// The people of Duotown, drawn twice each: by low morning sun, and by moonlight with one small flame of their own.
// Everyone looks to the right, toward the words, on a 72x72 grid.
import finchDay from './cast/finch-day.png';
import finchNight from './cast/finch-night.png';
import magsDay from './cast/mags-day.png';
import magsNight from './cast/mags-night.png';
import marrowDay from './cast/marrow-day.png';
import marrowNight from './cast/marrow-night.png';
import oonaDay from './cast/oona-day.png';
import oonaHappyDay from './cast/oona-happy-day.png';
import oonaHappyNight from './cast/oona-happy-night.png';
import oonaNight from './cast/oona-night.png';
import pelicanDay from './cast/pelican-day.png';
import pelicanNight from './cast/pelican-night.png';
import vaneDay from './cast/vane-day.png';
import vaneNight from './cast/vane-night.png';

export const CAST_GRID = 72;

/** `happy` is for pleasant and funny lines. */
export type Face = 'usual' | 'happy';
interface Look { day: string; night: string }

const CAST = {
  vane: { usual: { day: vaneDay, night: vaneNight } },
  marrow: { usual: { day: marrowDay, night: marrowNight } },
  oona: { usual: { day: oonaDay, night: oonaNight }, happy: { day: oonaHappyDay, night: oonaHappyNight } },
  finch: { usual: { day: finchDay, night: finchNight } },
  mags: { usual: { day: magsDay, night: magsNight } },
  pelican: { usual: { day: pelicanDay, night: pelicanNight } },
} satisfies Record<string, { usual: Look; happy?: Look }>;

export type CastId = keyof typeof CAST;

/** Anyone without the face asked for keeps their usual one. */
export function castPortrait(id: CastId, night: boolean, face: Face = 'usual'): string {
  const faces: { usual: Look; happy?: Look } = CAST[id];
  return (faces[face] ?? faces.usual)[night ? 'night' : 'day'];
}
