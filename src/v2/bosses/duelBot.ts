// Plays boss duels for the balance simulator and the tests.
import {
  armStage, CHOIR_PADS, DUEL_DIRS, IDLE_DUEL_INPUT, KRAKEN_LANES, nextKnot, shouldSeize, SUN, wraithAt,
  type DuelActor, type DuelInput, type DuelState,
} from './duels';

export interface DuelBotSkill {
  reactionMs: number;
  /** Zero to one. Lower values pick the wrong target or answer more often. */
  accuracy: number;
}

export function createDuelBot({ reactionMs, accuracy }: DuelBotSkill, rng: () => number) {
  const choices = new Map<string, { readyAt: number; wrong: boolean }>();
  const slip = (1 - accuracy) * 0.3;
  let shake = { x: 0, y: 0, until: 0 };

  /** One decision per key: noticed after a human delay, sometimes wrongly. */
  function decide(d: DuelState, key: string, extra = 0) {
    let c = choices.get(key);
    if (!c) {
      choices.set(key, c = {
        readyAt: d.elapsed + (reactionMs / 1000) * (0.75 + rng() * 0.5) + extra, wrong: rng() < slip,
      });
    }
    return { ready: d.elapsed >= c.readyAt, wrong: c.wrong };
  }
  const soonest = (d: DuelState) => [...d.actors].sort((a, b) => a.life - a.t - (b.life - b.t))[0];
  const near = (d: DuelState, list: DuelActor[]) =>
    [...list].sort((a, b) => Math.hypot(a.x - d.aimX, a.y - d.aimY) - Math.hypot(b.x - d.aimX, b.y - d.aimY))[0];
  const aim = (d: DuelState, p: { x: number; y: number }, more: Partial<DuelInput> = {}): DuelInput => {
    if (d.elapsed >= shake.until) {
      const spread = (1 - accuracy) * 0.16;
      shake = { x: (rng() - 0.5) * spread, y: (rng() - 0.5) * spread, until: d.elapsed + 0.35 };
    }
    return { ...IDLE_DUEL_INPUT, aimX: p.x + shake.x, aimY: p.y + shake.y, ...more };
  };

  return function play(d: DuelState): DuelInput {
    if (d.elapsed < 0.1) choices.clear();
    const still = { ...IDLE_DUEL_INPUT };
    switch (d.bossId) {
      case 'snag': {
        const want = nextKnot(d);
        if (!want) return still;
        // Finding a number and moving the knife there takes a moment.
        const c = decide(d, `knot${want.id}:${d.mistakes}`, 0.35);
        const target = c.wrong && d.actors.length > 1 ? d.actors.find((a) => a !== want)! : want;
        return aim(d, target, { press: c.ready });
      }
      case 'murk': {
        const lit = d.actors.filter((a) => Math.hypot(a.x - d.aimX, a.y - d.aimY) < d.vars.lamp);
        const gold = lit.find((a) => a.n);
        if (gold && decide(d, `gold${gold.id}`).ready) return aim(d, gold);
        const seen = d.actors.filter((a) => !choices.has(`red${a.id}:${Math.round(a.x * 50)}`));
        for (const a of lit) {
          const key = `red${a.id}:${Math.round(a.x * 50)}`;
          if (!a.n && decide(d, `look${key}`).ready) decide(d, key);
        }
        const next = near(d, seen);
        if (!next) {
          choices.clear();
          return still;
        }
        // Approach only until the lamp shows its colour.
        const gap = Math.hypot(next.x - d.aimX, next.y - d.aimY);
        const stop = Math.max(0, gap - d.vars.lamp * 0.8) / Math.max(0.001, gap);
        return aim(d, { x: d.aimX + (next.x - d.aimX) * stop, y: d.aimY + (next.y - d.aimY) * stop });
      }
      case 'undertow': {
        const gate = soonest(d);
        if (!gate) return still;
        const c = decide(d, `gate${gate.id}`);
        if (!c.ready) return still;
        const ahead = gate.x + gate.vx * (gate.life - gate.t) + (c.wrong ? 0.2 : 0);
        const off = ahead - (d.vars.boat + d.vars.vel * 0.3);
        return { ...still, steerX: Math.abs(off) < 0.02 ? 0 : off < 0 ? -1 : 1 };
      }
      case 'famine': {
        const fish = [...d.actors].filter((a) => a.n).sort((a, b) => b.t - a.t)[0];
        const bone = [...d.actors].filter((a) => !a.n).sort((a, b) => b.t - a.t)[0];
        const dodge = bone && decide(d, `bone${bone.id}`, 0.25).ready;
        if (fish && decide(d, `fish${fish.id}`, 0.25).ready) {
          // A bone landing first on the same spot has to be let past.
          if (dodge && bone.t > fish.t && Math.abs(bone.x - fish.x) < 0.14) {
            return aim(d, { x: bone.x > 0.5 ? bone.x - 0.18 : bone.x + 0.18, y: 0.8 });
          }
          return aim(d, { x: fish.x + (decide(d, `fish${fish.id}`).wrong ? 0.2 : 0), y: 0.8 });
        }
        if (dodge && Math.abs(bone.x - d.aimX) < 0.14) {
          return aim(d, { x: bone.x > 0.5 ? bone.x - 0.25 : bone.x + 0.25, y: 0.8 });
        }
        return aim(d, { x: d.aimX, y: 0.8 });
      }
      case 'kraken_tax': {
        const gold = d.actors.find((a) => armStage(a) === 'gold');
        if (gold) {
          const c = decide(d, `arm${gold.id}`);
          return aim(d, { x: KRAKEN_LANES[gold.n], y: 0.5 }, { press: c.ready });
        }
        const arm = soonest(d);
        if (!arm) return still;
        const early = decide(d, `early${arm.id}`, 0.2);
        return aim(d, { x: KRAKEN_LANES[arm.n], y: 0.5 }, { press: early.ready && early.wrong });
      }
      case 'heavy_swell': {
        const wave = soonest(d);
        const left = wave ? wave.life - wave.t : 9;
        const c = wave ? decide(d, `wave${wave.id}`) : { wrong: false };
        const lean = d.vars.tilt + d.vars.vel * 0.45 * accuracy;
        return {
          ...still, steerX: Math.abs(lean) < 0.05 ? 0 : lean > 0 ? -1 : 1,
          hold: left < 0.15 + (reactionMs / 1000) * 0.5 && !c.wrong,
        };
      }
      case 'rust_hook': {
        const hook = soonest(d);
        if (!hook) return still;
        const c = decide(d, `hook${hook.id}:${hook.n}`);
        if (!c.ready) return still;
        return { ...still, tap: DUEL_DIRS[c.wrong ? (hook.n + 1) % 4 : hook.n] };
      }
      case 'leviathan': {
        if (d.vars.mode !== 1) return still;
        const i = d.vars.step;
        const c = decide(d, `note${d.verse.join('')}:${d.hitSeq}:${d.hurtSeq}:${i}`);
        // Longer verses are harder to hold in the head.
        const fumble = c.wrong && rng() < d.verse.length / 8;
        const pad = d.verse[d.phase === 2 ? d.verse.length - 1 - i : i];
        const at = CHOIR_PADS[fumble ? (pad + 1) % 4 : pad];
        return { ...still, aimX: at.x, aimY: at.y, press: c.ready };
      }
      case 'ledger_audit': {
        const card = d.actors[0];
        if (!card) return still;
        const c = decide(d, `card${card.id}`, 0.55);
        if (!c.ready) return still;
        return { ...still, tap: shouldSeize(d, card) !== c.wrong ? 'left' : 'right' };
      }
      case 'last_light': {
        const close = soonest(d);
        if (!close) return still;
        const c = decide(d, `wraith${close.id}`);
        const at = wraithAt(d, close);
        const on = Math.abs(at.x - d.aimX) < 0.09 && Math.abs(at.y - d.aimY) < 0.15;
        return c.ready ? aim(d, at, { hold: on && d.vars.oil > (d.vars.beam ? 0.06 : 0.25) }) : still;
      }
      case 'abyssal_angler': {
        if (d.vars.mode !== SUN.dark) {
          const c = decide(d, `sun${d.hurtSeq}:${Math.round((d.elapsed - 1.3 + d.vars.timer) * 2)}`);
          if (d.vars.mode === SUN.flare || c.ready) return c.wrong ? aim(d, { x: 0.5, y: 0.5 }) : still;
        }
        const eye = near(d, d.actors.filter((a) => a.n));
        return eye ? aim(d, eye) : still;
      }
    }
  };
}
