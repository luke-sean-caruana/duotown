// The run is kept between visits. A fish on the line is not.
import { DAYS, type RunState } from './run';

export const SAVE_KEY = 'baitroo_run_v3';

export function loadRun(): RunState | null {
  try {
    const run = JSON.parse(window.localStorage.getItem(SAVE_KEY) ?? 'null') as RunState | null;
    const sound =
      run && run.day >= 1 && run.day <= DAYS && run.game.cash >= 0 && run.game.baits >= 0 &&
      Array.isArray(run.tackle) && Array.isArray(run.caught) && Array.isArray(run.game.pond) && run.phase.kind !== 'over';
    return sound ? run : null;
  } catch {
    return null;
  }
}

export function saveRun(run: RunState): void {
  try {
    if (run.phase.kind === 'over') window.localStorage.removeItem(SAVE_KEY);
    else window.localStorage.setItem(SAVE_KEY, JSON.stringify({ ...run, game: { ...run.game, stage: { kind: 'idle' } } }));
  } catch {
    // Storage may be full or turned off. The game still plays.
  }
}
