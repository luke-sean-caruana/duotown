import { describe, expect, it } from 'vitest';
import { palette } from '../../../art/palette';
import { V2_FISH_BY_ID } from '../../content/fish';
import type { V2FishId } from '../../types/ids';
import { stepFishAct, type FightSigns, type FishAct } from '../fishActing';
import { bossChampions, type ChampionId } from '../fishMatrices';
import { ANGLED_POSES, CHAMPION_POSE_SIZE, getFishPose, POSE_SIZE } from '../fishPoses';

describe('fish poses', () => {
  const ids = [...Object.keys(V2_FISH_BY_ID), ...Object.keys(bossChampions)] as (V2FishId | ChampionId)[];

  it.each(ids)('draws %s from every angle, whole and with a hooked mouth', (id) => {
    const size = Object.hasOwn(bossChampions, id) ? CHAMPION_POSE_SIZE : POSE_SIZE;
    const drawn = new Set<string>();
    for (const pose of ANGLED_POSES) {
      for (const frame of [0, 1] as const) {
        const { matrix, mouth } = getFishPose(id, pose, frame);
        const name = `${pose} ${frame}`;
        expect(matrix, name).toHaveLength(size);
        expect(matrix.every((row) => row.length === size), name).toBe(true);
        expect([...new Set(matrix.join(''))].filter((c) => !Object.hasOwn(palette, c)), name).toEqual([]);
        // Nothing but the outline may touch the edge, or the fish would look cut off.
        const edge = matrix[0] + matrix[size - 1] + matrix.map((row) => row[0] + row[size - 1]).join('');
        expect(edge, name).toMatch(/^[.k]+$/);
        const near = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => matrix[mouth.y + dy]?.[mouth.x + dx]));
        expect(near.some((c) => c && c !== '.'), name).toBe(true);
        drawn.add(matrix.join());
      }
    }
    expect(drawn.size).toBe(ANGLED_POSES.length * 2);
  });
});

describe('how a hooked fish acts', () => {
  const calm: FightSigns = {
    fishDir: 1, pumpSeq: 0, counterPulling: false, progress: 30, fatigue: 0, telegraphing: false, snagged: false,
    lunge: { phase: 'idle' }, move: { shockStunRemaining: 0 },
  };
  function play(signs: Partial<FightSigns>, seconds: number, reduced = false) {
    let act: FishAct | undefined;
    const poses: string[] = [];
    for (let t = 0; t < seconds; t += 1 / 60) {
      act = stepFishAct(act, { ...calm, ...signs }, t, reduced);
      if (poses.at(-1) !== act.pose) poses.push(act.pose);
    }
    return poses;
  }

  it('leaps as the hook goes in, then keeps turning', () => {
    const poses = play({ counterPulling: true }, 6);
    expect(poses[0]).toBe('rise');
    expect(new Set(poses)).toEqual(new Set(['rise', 'side', 'bend', 'belly']));
  });
  it('shows its back while it runs and its belly once it tires', () => {
    expect(play({}, 4)).toContain('back');
    expect(play({ progress: 90 }, 4)).toContain('belly');
  });
  it('faces you as it turns, and dives before a lunge', () => {
    const act = stepFishAct(undefined, calm, 0);
    expect(stepFishAct(act, { ...calm, fishDir: -1 }, 0.1).pose).toBe('front');
    expect(stepFishAct(act, { ...calm, telegraphing: true }, 0.1).pose).toBe('front');
    expect(stepFishAct(act, { ...calm, lunge: { phase: 'windup' } }, 0.1).pose).toBe('dive');
  });
  it('comes up with each pump, but never flickers', () => {
    let act = stepFishAct(undefined, calm, 0);
    act = stepFishAct(act, { ...calm, pumpSeq: 1 }, 0.3);
    expect(act.pose).toBe('belly');
    expect(stepFishAct(act, { ...calm, pumpSeq: 2 }, 0.35).pose).toBe('belly');
  });
  it('does not thrash with reduced motion', () => {
    expect(play({ counterPulling: true }, 6, true)).toEqual(['side']);
  });
});
