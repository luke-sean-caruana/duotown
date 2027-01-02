import { expect, it } from 'vitest';
import { areaOf, frameUrl, outlineUrl, ROOM_FRAMES, ROOM_H, ROOM_W, ROOMS, type RoomId, type ShackHour } from '../rooms';

const ids = Object.keys(ROOMS) as RoomId[];

it.each(ids)('%s is painted for both ends of the day, with every exit on show', (room) => {
  for (const hour of ['morning', 'evening'] as ShackHour[]) {
    for (let i = 0; i < ROOM_FRAMES; i++) expect(frameUrl(room, hour, i), `${hour} ${i}`).toBeTruthy();
  }
  for (const { id } of ROOMS[room].exits) {
    const [left, top, right, bottom] = areaOf(room, id);
    expect(outlineUrl(room, id), id).toBeTruthy();
    expect(left >= 0 && top >= 0 && right < ROOM_W && bottom < ROOM_H, id).toBe(true);
    expect(right - left > 20 && bottom - top > 20, id).toBe(true);
  }
});

it('leads from any room to the bed and the boat', () => {
  for (const start of ids) {
    const seen = new Set<string>([start]);
    for (const at of seen) for (const { to } of ROOMS[at as RoomId]?.exits ?? []) seen.add(to);
    expect([...seen], start).toEqual(expect.arrayContaining(['sail', 'sleep', ...ids]));
  }
});
