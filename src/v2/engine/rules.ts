import { getLure, getTackleMod, getCrew, getRelic, getAmendment, getCurse } from '../content/registry';
import { MINI_BOSS_BY_ID, V2_BOSS_BY_ID } from '../bosses/bosses';
import type { ModifierRule, PassiveKey, V2RunState } from '../types/state';
export interface Source {
  id: string;
  name: string;
  rules: ModifierRule[];
  bond?: number;
  type?: 'crew' | 'relic' | 'bait' | 'curse' | 'boss' | 'mod';
}
export const lureLimit = (r: V2RunState) => Math.max(0, r.lureSlots - r.debt.lockedLureSlots);
export const activeLures = (r: V2RunState) => r.lures.slice(0, lureLimit(r)).filter((l) => !l.rusted);

export function sources(r: V2RunState): Source[] {
  const fight = r.bossFight;
  return [
    ...r.activeEffects.map((x) => ({ ...x, type: 'bait' as const })),
    ...activeLures(r).flatMap((l) => [
      getLure(l.id),
      ...l.sockets.map((id) => ({ ...getTackleMod(id), type: 'mod' as const })),
    ]),
    ...r.crew.map((c) => {
      const d = getCrew(c.id);
      return {
        id: c.id,
        name: d.name,
        type: 'crew' as const,
        bond: c.bondLevel,
        rules: [...d.passiveRules, ...(r.crew.some((x) => x.id === d.pairWithId) ? d.pairRules : [])],
      };
    }),
    ...r.relics.map((id) => ({ ...getRelic(id), type: 'relic' as const })),
    ...r.narrative.amendments.map(getAmendment),
    ...r.curses.map((id) => ({ ...getCurse(id), type: 'curse' as const })),
    ...(fight
      ? [
          { ...V2_BOSS_BY_ID[fight.bossId], type: 'boss' as const },
          ...(fight.miniBossId ? [{ ...MINI_BOSS_BY_ID[fight.miniBossId], type: 'boss' as const }] : []),
        ]
      : []),
  ];
}
export function passive(r: V2RunState, key: PassiveKey, base = 0) {
  const all = sources(r);
  const scale = key !== 'curseDampenPct' && r.curses.length ? Math.max(0, 1 - passive(r, 'curseDampenPct')) : 1;
  for (const s of all)
    for (const rule of s.rules)
      if ((rule.phase === 'run_passive' || rule.phase === 'spawn_roll') && rule.when.kind === 'always')
        for (const op of rule.ops)
          if (op.op === 'passive_mod' && op.key === key) {
            const power = s.type === 'curse' ? scale : 1;
            base = op.mode === 'mult' ? base * (1 + (op.delta - 1) * power) : base + op.delta * power;
          }
  if (key === 'shopDiscountPct') {
    if (r.narrative.flags.includes('syndicate_voucher')) base += 0.1;
    return Math.min(0.35, base);
  }
  if (r.activeRelicRodId === 'bog_witch_reed') {
    if (key === 'startingChum') return base + 2;
    if (key === 'lureSlots') return base - 1;
  }
  return base;
}
export function refreshSlots(r: V2RunState) {
  r.lureSlots = passive(r, 'lureSlots', r.rodId === 'high_roller' ? 6 : 5);
  r.baitSlots = passive(r, 'baitSlots', 3);
  r.crewSlots = passive(r, 'crewSlots', 2);
  // Market baits initially expire at shop exit. Ice Packs upgrade the hold for the voyage.
  for (const buff of r.activeEffects) if (buff.id === 'ice_pack') buff.expires = 'run';
  r.iceHoldSlots = Math.min(6, passive(r, 'iceHoldSlots', 4));
}
