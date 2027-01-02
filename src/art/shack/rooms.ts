// The shack's rooms and the ways between them. The pictures and areas.json are painted by scripts/paint-shack.
import areas from './areas.json';

export const ROOM_W = 640;
export const ROOM_H = 360;
export const ROOM_FRAMES = 4;

export type RoomId = 'loft' | 'main' | 'main-open' | 'workshop' | 'jetty' | 'cellar';
export type ShackHour = 'morning' | 'evening';

export interface Exit {
  id: string;
  label: string;
  /** Another room, the boat or the bed. */
  to: RoomId | 'sail' | 'sleep';
}

const fromFrontRoom: Exit[] = [
  { id: 'door', label: 'Out to the jetty', to: 'jetty' },
  { id: 'loft', label: 'Up to the loft', to: 'loft' },
  { id: 'workshop', label: 'Into the workshop', to: 'workshop' },
];

/** Later exits lie on top of earlier ones. */
export const ROOMS: Record<RoomId, { name: string; exits: readonly Exit[] }> = {
  loft: { name: 'The Loft', exits: [{ id: 'bed', label: 'Bed', to: 'sleep' }, { id: 'main', label: 'Down the ladder', to: 'main' }] },
  main: { name: 'The Front Room', exits: [{ id: 'rug', label: 'An old rug', to: 'main-open' }, ...fromFrontRoom] },
  /** The front room with its rug rolled back. */
  'main-open': {
    name: 'The Front Room',
    exits: [{ id: 'rug', label: 'Put the rug back', to: 'main' }, ...fromFrontRoom, { id: 'cellar', label: 'Down the hatch', to: 'cellar' }],
  },
  workshop: { name: 'The Workshop', exits: [{ id: 'main', label: 'Back to the front room', to: 'main' }] },
  cellar: { name: 'The Cellar', exits: [{ id: 'main', label: 'Back up the ladder', to: 'main-open' }] },
  jetty: { name: 'The Jetty', exits: [{ id: 'main', label: 'Inside', to: 'main' }, { id: 'sail', label: 'Your boat', to: 'sail' }] },
};

/** Where an exit lies in the picture: left, top, right, bottom. */
export const areaOf = (room: RoomId, exit: string): readonly number[] =>
  (areas as Record<string, Record<string, readonly number[]>>)[room][exit];

const pictures = import.meta.glob<string>('./*.png', { eager: true, query: '?url', import: 'default' });
export const frameUrl = (room: RoomId, hour: ShackHour, frame: number) => pictures[`./${room}-${hour}-${frame}.png`];
export const outlineUrl = (room: RoomId, exit: string) => pictures[`./${room}-to-${exit}.png`];
