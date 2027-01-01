import { describe, expect, it } from 'vitest';
import { createV2Game, dispatchV2, legalV2Actions, validateV2State } from '..';
import { createBossFightState } from '../../bosses/bosses';
import { createDuelBot } from '../../bosses/duelBot';
import { IDLE_DUEL_INPUT, type DuelState } from '../../bosses/duels';
import { lure } from '../economy';
import { makeLocalRng } from '../../core/rng';
import type { V2BossRuleId, CrewId } from '../../types/ids';
import type { V2Command, V2GameState } from '../../types/state';

function step(state: V2GameState, c: V2Command) {
  const result = dispatchV2(state, c);
  expect(result.ok, result.reason).toBe(true);
  return result.state;
}
function atBoss(bossId: V2BossRuleId, edit?: (g: V2GameState) => void) {
  const g = step(createV2Game(), { type: 'run.start', seed: 77, rodId: 'bamboo' });
  const nodes = g.session!.run.chart.nodes;
  const boss = nodes.find((n) => n.kind === 'tide_boss')!;
  for (const n of nodes) n.state = n === boss ? 'reachable' : 'locked';
  const entered = step(g, { type: 'chart.enter_node', nodeId: boss.id });
  const run = entered.session!.run;
  run.money = 10;
  run.bossFight = createBossFightState({ bossId, maxResolve: run.targetScore, rng: () => 0.5 });
  edit?.(entered);
  return entered;
}
const startDuel = (g: V2GameState) => step(g, { type: 'fishing.start_duel', tier: 1 });
function stage(g: V2GameState) {
  const phase = g.session!.phase;
  if (phase.kind !== 'fishing') throw Error('Expected fishing, got ' + phase.kind);
  return phase.stage;
}
function duel(g: V2GameState): DuelState {
  const st = stage(g);
  if (st.kind !== 'duel') throw Error('Expected a duel, got ' + st.kind);
  return st.duel;
}
const idle = (g: V2GameState, dtSec = 1 / 60) => step(g, { type: 'fishing.tick_duel', dtSec, input: IDLE_DUEL_INPUT });
/** Ignores the boss until `until` says stop or the round ends. */
function ignore(g: V2GameState, until: (d: DuelState) => boolean = () => false) {
  for (let i = 0; i < 5000 && stage(g).kind === 'duel' && !until(duel(g)); i++) g = idle(g);
  return g;
}

describe('Tide Boss duels in the engine', () => {
  it('refuses normal casts at a Tide Boss and duels anywhere else', () => {
    const boss = atBoss('snag');
    const cast = { type: 'fishing.start_cast', tier: 1, bobberX: 0.5, bobberY: 0.5, spotBonus: false, headSweetSpot: false } as const;
    expect(dispatchV2(boss, cast).ok).toBe(false);
    expect(legalV2Actions(boss).some((type) => type === 'fishing.start_cast')).toBe(false);
    expect(legalV2Actions(boss).some((type) => type === 'fishing.start_duel')).toBe(true);

    boss.session!.run.bossFight!.miniBossId = 'mb_gull_gang';
    expect(dispatchV2(boss, { type: 'fishing.start_duel', tier: 1 }).ok).toBe(false);
    expect(dispatchV2(boss, cast).ok).toBe(true);
  });

  it('lands a catch with the round bonus when won', () => {
    const before = atBoss('snag');
    let g = startDuel(before);
    expect(g.session!.run.castsRemaining).toBe(before.session!.run.castsRemaining - 1);
    const bot = createDuelBot({ reactionMs: 180, accuracy: 1 }, makeLocalRng(4));
    while (stage(g).kind === 'duel') g = step(g, { type: 'fishing.tick_duel', dtSec: 1 / 60, input: bot(duel(g)) });
    expect(validateV2State(g)).toEqual([]);
    const st = stage(g);
    if (st.kind !== 'reveal') throw Error('Expected a catch');
    expect(st.breakdown.steps.some((s) => s.sourceId === 'duel')).toBe(true);
    expect(st.breakdown.cappedPoints).toBeGreaterThan(0);
    expect(g.session!.run.castsRemaining).toBe(before.session!.run.castsRemaining - 1);
  });

  it('costs the cast and line, but no score, when lost or conceded', () => {
    const before = atBoss('rust_hook');
    const lost = ignore(startDuel(before));
    expect(stage(lost).kind).toBe('idle');
    expect(lost.session!.run).toMatchObject({ roundScore: 0, snapCount: 1, castsRemaining: before.session!.run.castsRemaining - 1 });
    expect(lost.session!.run.line.durability).toBeLessThan(before.session!.run.line.durability);

    const quit = step(startDuel(before), { type: 'fishing.bail_cast' });
    expect(stage(quit).kind).toBe('idle');
    expect(quit.session!.run).toMatchObject({ roundScore: 0, snapCount: 0, castsRemaining: before.session!.run.castsRemaining - 1 });
    expect(quit.session!.run.line.durability).toBe(before.session!.run.line.durability - 5);
  });

  it('charges $1 for each of Baron Tentacle\'s slams, never below $0', () => {
    const rich = ignore(startDuel(atBoss('kraken_tax')));
    expect(rich.session!.run.money).toBe(7);
    expect(rich.session!.run.bossFight!.taxPaidThisBlind).toBe(3);
    const poor = ignore(startDuel(atBoss('kraken_tax', (g) => void (g.session!.run.money = 1))));
    expect(poor.session!.run.money).toBe(0);
  });

  it('lets Snap Insurance save one round', () => {
    const g = startDuel(atBoss('rust_hook', (x) => void x.session!.run.lures.push(lure('ins', 'snap_insurance'))));
    const saved = ignore(g, (d) => d.mistakes === 2);
    let after = idle(saved);
    while (duel(after).mistakes === 2 && !after.session!.run.activeEffects.some((e) => e.id === 'insurance_used')) after = idle(after);
    expect(duel(after)).toMatchObject({ outcome: 'active', mistakes: 2 });
    expect(stage(ignore(after)).kind).toBe('idle');
  });

  it('gives crew skills a real effect inside a duel', () => {
    const withCrew = (bossId: V2BossRuleId, id: CrewId) =>
      startDuel(atBoss(bossId, (g) => void (g.session!.run.crew = [{ id, activeUsedThisBlind: false, bondLevel: 1, blindsSurvived: 0 }])));
    const use = { type: 'fishing.use_crew', crewIdx: 0 } as const;

    const tomas = withCrew('snag', 'deck_tomas');
    expect(duel(step(tomas, use)).done).toBe(Math.ceil(duel(tomas).goal / 4));

    const kora = withCrew('rust_hook', 'deck_kora');
    expect(dispatchV2(kora, use).ok).toBe(false);
    expect(duel(step(ignore(kora, (d) => d.mistakes === 1), use)).mistakes).toBe(0);

    const nix = withCrew('murk', 'deck_nix');
    expect(duel(step(nix, use)).vars.lamp).toBeGreaterThan(duel(nix).vars.lamp);
  });

  it('resumes the same round after a save', () => {
    const g = ignore(startDuel(atBoss('heavy_swell')), (d) => d.elapsed > 2);
    expect(ignore(JSON.parse(JSON.stringify(g)))).toEqual(ignore(g));
  });
});
