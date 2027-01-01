import { describe, expect, it } from 'vitest';
import { makeLocalRng } from '../../core/rng';
import type { V2BossRuleId } from '../../types/ids';
import { V2_BOSS_LIST } from '../bosses';
import { createDuelBot, type DuelBotSkill } from '../duelBot';
import { createDuel, DUEL_STEP_SEC, IDLE_DUEL_INPUT, stepDuel, validateDuel, type DuelState } from '../duels';

const SHARP: DuelBotSkill = { reactionMs: 180, accuracy: 1 };
function play(bossId: V2BossRuleId, phase: number, seed: number, skill: DuelBotSkill | null, speed = 1, ease = 0) {
  const rng = makeLocalRng(seed);
  const bot = skill && createDuelBot(skill, makeLocalRng(seed + 999));
  let d: DuelState = createDuel({ bossId, phase, speed, ease }, rng);
  for (let i = 0; i < 70 / DUEL_STEP_SEC && d.outcome === 'active'; i++) {
    d = stepDuel(d, DUEL_STEP_SEC, bot ? bot(d) : IDLE_DUEL_INPUT, rng);
  }
  return d;
}
const cases = V2_BOSS_LIST.flatMap((b) => b.phases.map((_, phase) => ({ id: b.id, phase })));

describe('boss duels', () => {
  it.each(cases)('$id phase $phase can be won by reading it, and lost by ignoring it', ({ id, phase }) => {
    const seeds = Array.from({ length: 12 }, (_, i) => 11 + i * 97);
    const wins = seeds.map((s) => play(id, phase, s, SHARP)).filter((d) => d.outcome === 'won');
    expect(wins.length).toBeGreaterThanOrEqual(10);
    for (const s of seeds.slice(0, 4)) expect(play(id, phase, s, null).outcome).toBe('lost');
  });

  it('replays identically from the same seed and survives a save', () => {
    for (const { id, phase } of cases) {
      const d = play(id, phase, 5, SHARP);
      expect(play(id, phase, 5, SHARP)).toEqual(d);
      expect(validateDuel(JSON.parse(JSON.stringify(d)))).toBe(true);
    }
  });
});
