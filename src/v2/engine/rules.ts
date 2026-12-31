import { getLure, getTackleMod, getCrew, getRelic, getAmendment, getCurse } from '../content/registry';
import { MINI_BOSS_BY_ID, V2_BOSS_BY_ID } from '../bosses/bosses';
import type { ModifierRule, PassiveKey, V2RunState } from '../types/state';
export interface Source {
  id: string;
  name: string;
  rules: ModifierRule[];
  bond?: number;
}
export function sources(r: V2RunState): Source[] {
  const fight = r.bossFight;
  return [
    ...r.activeEffects,
    ...r.lures
      .slice(0, Math.max(0, r.lureSlots - r.debt.lockedLureSlots))
      .flatMap((l) => [getLure(l.id), ...l.sockets.map(getTackleMod)]),
    ...r.crew.map((c) => {
      const d = getCrew(c.id);
      return {
        id: c.id,
        name: d.name,
        bond: c.bondLevel,
        rules: [...d.passiveRules, ...(r.crew.some((x) => x.id === d.pairWithId) ? d.pairRules : [])],
      };
    }),
    ...r.relics.map(getRelic),
    ...r.narrative.amendments.map(getAmendment),
    ...r.curses.map(getCurse),
    ...(fight ? [fight.miniBossId ? MINI_BOSS_BY_ID[fight.miniBossId] : V2_BOSS_BY_ID[fight.bossId]] : []),
  ];
}
export function passive(r: V2RunState, key: PassiveKey, base = 0) {
  for (const s of sources(r))
    for (const rule of s.rules)
      if (rule.when.kind === 'always')
        for (const op of rule.ops)
          if (op.op === 'passive_mod' && op.key === key)
            base = op.mode === 'mult' ? base * op.delta : base + op.delta;
  return base;
}
export function refreshSlots(r: V2RunState) {
  r.lureSlots = passive(r, 'lureSlots', r.rodId === 'high_roller' ? 6 : 5);
  r.baitSlots = passive(r, 'baitSlots', 3);
  r.crewSlots = passive(r, 'crewSlots', 2);
  r.iceHoldSlots = Math.min(5, passive(r, 'iceHoldSlots', 4));
}
