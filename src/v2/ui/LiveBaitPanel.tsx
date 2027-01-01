import { RARITY_ORDER } from '../../data/fish';
import { getFish, V2_FAMILY_LABELS } from '../content/registry';
import { BITE_HABITS, keenestFish } from '../fishing/tempt';
import type { V2FishId } from '../types/ids';
import type { FishingStage, TemptState } from '../types/state';
import { V2Sprite } from './V2Sprite';

const baitNote = (species: V2FishId | null) => {
  if (!species) return 'Wins over Common fish easily. Land one to use it as bait.';
  const next = RARITY_ORDER[RARITY_ORDER.indexOf(getFish(species).rarity) + 1];
  return next ? `Wins over fish up to ${next[0].toUpperCase()}${next.slice(1)} easily.` : 'Wins over anything in the water.';
};

/** What is on the hook right now. */
export function HookBaitChip({ species }: { species: V2FishId | null }) {
  return (
    <div className="v2-hook-bait" data-testid="v2-hook-bait" title={baitNote(species)}>
      {species && <V2Sprite id={species} size={30} alt="" />}
      <div>
        <div className="v2-muted">On the hook</div>
        <div className={species ? 'v2-teal' : ''}>{species ? getFish(species).name : 'Bare hook and a worm'}</div>
      </div>
    </div>
  );
}

export function TemptPanel({
  tempt, hookBait, actionKey, onYank,
}: { tempt: TemptState; hookBait: V2FishId | null; actionKey: string; onYank: () => void }) {
  const fish = keenestFish(tempt);
  const species = fish && getFish(fish.speciesId as V2FishId);
  return (
    <div className="v2-panel v2-reelbar-frame" data-testid="v2-tempt-panel">
      <div className="v2-ux-guide" data-testid="v2-ux-guide">
        {species
          ? BITE_HABITS[species.family].tip
          : 'Steer the bait near a fish with the mouse or the pull and depth keys.'}
      </div>
      <div className="v2-tempt-row">
        <HookBaitChip species={hookBait} />
        <div className="v2-tempt-meter">
          <div className="v2-progress-meta">
            <span className="v2-display">{species ? species.name : 'Nothing interested yet'}</span>
            {species && <span className="v2-teal">{V2_FAMILY_LABELS[species.family]}, {species.rarity}</span>}
          </div>
          <div className="v2-bar-track">
            <div className="v2-bar-fill v2-tempt-fill" style={{ width: `${(fish?.want ?? 0) * 100}%` }} />
          </div>
        </div>
        <button
          type="button"
          className="v2-btn v2-btn-gold"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            onYank();
          }}
          onClick={(e) => {
            if (e.detail === 0) onYank();
          }}
          title="Jerk the bait clear of a hunter. It also scares off anything about to bite."
          data-testid="btn-yank"
        >
          Yank [{actionKey}]
        </button>
      </div>
    </div>
  );
}

function prompt(stage: FishingStage): { text: string; urgent?: boolean } | null {
  if (stage.kind === 'bite') return { text: 'Strike!', urgent: true };
  if (stage.kind === 'reeling') {
    return stage.reel.hunter?.phase === 'warning' ? { text: 'Stop reeling!', urgent: true } : null;
  }
  if (stage.kind !== 'waiting') return null;
  const { hunter } = stage.tempt;
  if (hunter?.phase === 'windup' || hunter?.phase === 'lunge') return { text: 'Yank!', urgent: true };
  if (hunter?.phase === 'prowl') return { text: 'Something wants your bait' };
  const fish = keenestFish(stage.tempt);
  if (fish?.mode === 'nibble') return { text: 'Just a nibble. Wait' };
  if (fish?.mode === 'windup' || fish?.mode === 'lunge') return { text: 'Here it comes' };
  return stage.tx.frenzy && stage.tempt.elapsedMs < 1800 ? { text: 'Feeding frenzy!' } : null;
}

/** Words over the water that change what you should do right now. */
export function LiveBaitOverlay({ stage }: { stage: FishingStage }) {
  const line = prompt(stage);
  return line && (
    <div className="v2-duel-overlay" data-testid="v2-live-bait-prompt">
      <div className={`v2-duel-prompt ${line.urgent ? 'urgent' : ''}`}>{line.text}</div>
    </div>
  );
}
