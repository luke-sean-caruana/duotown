import { describe, expect, it } from 'vitest';
import { expansionPalette } from '../../../expansion/expansionSprites';
import { V2_ORIGIN_LIST } from '../../content/registry';
import { NPCS } from '../../narrative/npcs';
import { portraits } from '../portraits';

describe('portraits', () => {
  it('covers every angler and everyone who speaks', () => {
    const needed = [
      ...V2_ORIGIN_LIST.map((origin) => `angler_${origin.rodId}`),
      ...Object.values(NPCS).map((npc) => npc.spriteId),
    ];
    expect(Object.keys(portraits).sort()).toEqual(needed.sort());
  });

  it.each(Object.entries(portraits))('%s is a 24x24 drawing in known colours', (_id, rows) => {
    expect(rows).toHaveLength(24);
    expect(rows.filter((row) => row.length !== 24)).toEqual([]);
    expect([...new Set(rows.join(''))].filter((dot) => dot !== '.' && !expansionPalette[dot])).toEqual([]);
  });
});
