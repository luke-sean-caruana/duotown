import { formatKeyCode, type HotkeyMap } from '../../systems/hotkeys';
import type { V2BossDef } from '../bosses/bosses';
import { DUEL_INTRO_SEC, DUEL_RESULTS, DUEL_TIME_LIMIT_SEC, duelResult, SUN, type DuelState } from '../bosses/duels';
import { getFish, V2_FAMILY_LABELS } from '../content/registry';

/** Fills a boss's control text with the player's own key bindings. */
function keyText(text: string, hotkeys: HotkeyMap): string {
  return text
    .replaceAll('{L}', formatKeyCode(hotkeys.pullLeft.primary))
    .replaceAll('{R}', formatKeyCode(hotkeys.pullRight.primary))
    .replaceAll('{ACT}', formatKeyCode(hotkeys.castHook.primary));
}

/** The rules of a duel, read straight from the boss. Shown before and during every round. */
export function DuelRules({ boss, hotkeys }: { boss: V2BossDef; hotkeys: HotkeyMap }) {
  const { objective, strike, mouse, keys } = boss.duel;
  return (
    <div className="v2-duel-rules" data-testid="v2-duel-rules">
      <div>{objective}</div>
      <div><span className="v2-crimson">Mistake: </span>{strike}.</div>
      <div className="v2-muted">{mouse}. Keys: {keyText(keys, hotkeys)}.</div>
    </div>
  );
}

/** How rounds work, for the panel that starts one. */
export const DUEL_STAKES =
  `Win a round to land a catch that hurts the boss: ×${DUEL_RESULTS[0].factor} Surge if flawless, ` +
  `×${DUEL_RESULTS[1].factor} with one mistake. Three mistakes, or ${DUEL_TIME_LIMIT_SEC} seconds, loses the cast.`;

export function BossDuelPanel({
  duel, boss, hotkeys, onConcede,
}: { duel: DuelState; boss: V2BossDef; hotkeys: HotkeyMap; onConcede: () => void }) {
  const result = duelResult(duel.mistakes);
  return (
    <div className="v2-panel v2-reelbar-frame" data-testid="v2-duel-panel">
      <div className="v2-duel-head">
        <div className="v2-duel-progress">
          <div className="v2-progress-meta">
            <span className="v2-display">{boss.mechanicTitle}</span>
            <span className="v2-teal">{duel.done}/{duel.goal}</span>
          </div>
          <div className="v2-bar-track">
            <div className="v2-bar-fill v2-duel-fill" style={{ width: `${(duel.done / duel.goal) * 100}%` }} />
          </div>
        </div>
        <div className="v2-duel-stat" aria-label={`${duel.mistakes} of ${duel.maxMistakes} mistakes`}>
          <span className="v2-muted">Mistakes</span>
          <span className="v2-duel-pips">
            {Array.from({ length: duel.maxMistakes }, (_, i) => (
              <span key={i} className={`v2-duel-pip ${i < duel.mistakes ? 'spent' : ''}`} />
            ))}
          </span>
        </div>
        <div className="v2-duel-stat">
          <span className="v2-muted">If you win now</span>
          <span className="v2-gold">{result.label.replace(' Round', '')} ×{result.factor}</span>
        </div>
        <div className="v2-duel-stat">
          <span className="v2-muted">Time</span>
          <span className={duel.timeLeft < 10 ? 'v2-crimson' : ''}>{Math.ceil(duel.timeLeft)}s</span>
        </div>
        <button type="button" className="v2-btn v2-btn-sm v2-btn-ghost" onClick={onConcede} title="Give up this round. Costs the cast and 5 Line.">
          Concede
        </button>
      </div>
      <DuelRules boss={boss} hotkeys={hotkeys} />
    </div>
  );
}

function prompt(duel: DuelState): { text: string; urgent?: boolean } | null {
  const v = duel.vars;
  if (duel.elapsed < DUEL_INTRO_SEC) return { text: 'Get ready' };
  switch (duel.bossId) {
    case 'snag':
      return { text: duel.phase === 2 ? 'Highest number first' : 'Lowest number first' };
    case 'undertow':
      return v.turn < 0.9 ? { text: 'The current is turning', urgent: true } : null;
    case 'kraken_tax':
      return duel.phase === 2 ? { text: 'Pale arms are feints' } : null;
    case 'heavy_swell':
      return duel.actors.some((a) => a.life - a.t < 0.6) ? { text: 'Brace!', urgent: true } : null;
    case 'leviathan':
      if (v.mode === 0) return { text: 'Listen' };
      return { text: duel.phase === 2 ? 'Sing it backward' : 'Sing it back' };
    case 'ledger_audit': {
      const names = duel.families.map((f) => V2_FAMILY_LABELS[f]).join(' and ');
      return { text: v.reversed ? `Seize everything except ${names}` : `Seize ${names}` };
    }
    case 'last_light':
      return v.gutter > 0 ? { text: 'Out of oil', urgent: true } : null;
    case 'abyssal_angler':
      if (v.mode === SUN.flare) return { text: 'Freeze!', urgent: true };
      return v.mode === SUN.warning ? { text: 'The sun is waking', urgent: true } : null;
    default:
      return null;
  }
}

/** Words over the scene that change what you should do right now. */
export function DuelOverlay({ duel }: { duel: DuelState }) {
  const line = prompt(duel);
  const card = duel.bossId === 'ledger_audit' ? duel.actors[0] : undefined;
  const fish = card && getFish(card.speciesId!);
  return (
    <div className="v2-duel-overlay" data-testid="v2-duel-overlay">
      {line && <div className={`v2-duel-prompt ${line.urgent ? 'urgent' : ''}`}>{line.text}</div>}
      {duel.bossId === 'ledger_audit' && (
        <>
          <span className="v2-duel-side" style={{ left: '17%' }}>Seize</span>
          <span className="v2-duel-side" style={{ left: '83%' }}>Pass</span>
        </>
      )}
      {fish && (
        <div className="v2-duel-card">
          <strong>{V2_FAMILY_LABELS[fish.family]}</strong>
          <span>{fish.name}</span>
        </div>
      )}
    </div>
  );
}
