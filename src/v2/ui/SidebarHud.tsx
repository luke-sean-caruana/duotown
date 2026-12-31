import { ROD_BY_ID } from '../../data/catalog';
import { HAT_BY_ID, RELIC_ROD_BY_ID } from '../../expansion/bossUnlocks';
import {
  V2_LOCATION_BY_ID,
  V2_WATER_TYPE_LABELS,
} from '../content/registry';
import { ACTS, actForTide } from '../narrative/campaign';
import { DREAD_TIER_NAMES } from '../narrative/npcs';
import type { V2Phase, V2RunState } from '../types/state';
import { V2Sprite } from './V2Sprite';

export interface SidebarHudProps {
  run: V2RunState;
  phaseKind?: V2Phase['kind'];
  displayScore: number;
  displayMult: number;
  canUseChum: boolean;
  onUseChum: () => void;
  onOpenLibrary: () => void;
  onOpenMenu: () => void;
}

export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1e15) return `${sign}${abs.toExponential(2).replace('+', '')}`;
  if (abs >= 1_000_000_000_000) return `${sign}${(abs / 1_000_000_000_000).toFixed(2)}T`;
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${sign}${(abs / 1_000).toFixed(1)}k`;
  return Math.round(n).toLocaleString();
}

export function SidebarHud({
  run,
  phaseKind,
  displayScore,
  displayMult,
  canUseChum,
  onUseChum,
  onOpenLibrary,
  onOpenMenu,
}: SidebarHudProps) {
  const act = actForTide(run.tide);
  const actDef = ACTS[act];
  const loc = V2_LOCATION_BY_ID[run.chart.selectedLocationId];
  const rod = ROD_BY_ID[run.rodId];
  const relicRod = run.activeRelicRodId ? RELIC_ROD_BY_ID[run.activeRelicRodId] : null;
  const hat = run.equippedHatId ? HAT_BY_ID[run.equippedHatId] : null;

  const progressPct =
    run.targetScore > 0
      ? Math.max(0, Math.min(100, Math.round((run.roundScore / run.targetScore) * 100)))
      : 0;

  const filledDreadPips = Math.max(0, Math.min(5, Math.ceil(run.narrative.dread / 20)));
  const lineRatio = run.line.maxDurability > 0 ? run.line.durability / run.line.maxDurability : 1;

  return (
    <aside className="v2-panel v2-sidebar" aria-label="Run status" data-testid="v2-sidebar-hud">
      {/* 1. Tide & Water Header */}
      <div className="v2-hud-header">
        <div className="v2-hud-tide-row">
          <span className="v2-hud-tide">
            {run.endless ? `Endless Tide ${run.tide}` : `Tide ${run.tide} / 10`}
          </span>
          {run.heat > 0 && (
            <span className="v2-tag v2-tag-cursed" title={`Heat ${run.heat} active`}>
              Heat {run.heat}
            </span>
          )}
        </div>
        <div className="v2-hud-water">
          <span title={`Act ${act}: ${actDef.title}`}>{loc.name}</span>
          <span className="v2-teal">{V2_WATER_TYPE_LABELS[loc.waterType]}</span>
        </div>
      </div>

      {/* 2. Single Quota Progress Row (Charting status when on Sea Chart / no active target) */}
      {phaseKind === 'chart' || run.targetScore <= 0 ? (
        <div className="v2-well v2-progress-row">
          <div className="v2-progress-meta">
            <span className="v2-dim">Course</span>
            <span className="v2-display v2-teal" style={{ fontSize: '0.98rem' }}>
              {phaseKind === 'shop'
                ? 'Harbor Market'
                : phaseKind === 'drydock'
                  ? 'Harbor Drydock'
                  : `Charting Tide ${run.tide}`}
            </span>
          </div>
        </div>
      ) : (
        <div className="v2-well v2-progress-row">
          <div className="v2-progress-meta">
            <span className="v2-dim">Quota</span>
            <span className="v2-display" style={{ fontSize: '1rem' }}>
              {formatCompact(run.roundScore)} / {formatCompact(run.targetScore)}
            </span>
          </div>
          <div
            className="v2-bar-track"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="v2-bar-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}

      {/* 3. Balatro Score x Mult Readout */}
      <div className="v2-score-mult" aria-label="Catch score multiplier">
        <div className="v2-chip v2-chip-score" title="Score">
          {formatCompact(displayScore)}
        </div>
        <span className="v2-chip-x">×</span>
        <div className="v2-chip v2-chip-mult" title="Multiplier">
          {Number.isInteger(displayMult) ? displayMult : displayMult.toFixed(1)}
        </div>
      </div>

      {/* 4. 2x2 Resources Grid */}
      <div className="v2-res-grid">
        <div className="v2-res-cell" title="Remaining casts in this blind">
          <span className="v2-res-label">Casts</span>
          <span className={`v2-res-val ${run.castsRemaining <= 1 ? 'v2-crimson' : ''}`}>
            {run.castsRemaining} / {run.maxCasts}
          </span>
        </div>

        <div
          className="v2-res-cell"
          title={
            run.line.temperedBuffer > 0
              ? `Line durability (+${run.line.temperedBuffer} tempered shield)`
              : 'Line durability'
          }
        >
          <span className="v2-res-label">Line</span>
          <span className={`v2-res-val ${lineRatio <= 0.3 ? 'v2-crimson' : 'v2-teal'}`}>
            {Math.round(run.line.durability)} / {run.line.maxDurability}
          </span>
        </div>

        <div className="v2-res-cell" title="Cash on hand">
          <span className="v2-res-label">Cash</span>
          <span className="v2-res-val v2-gold">${run.money}</span>
        </div>

        <button
          type="button"
          className="v2-res-cell v2-res-cell-btn"
          onClick={onUseChum}
          disabled={!canUseChum || run.chumRemaining <= 0}
          title={
            canUseChum && run.chumRemaining > 0
              ? 'Throw Chum to refresh the pond and boost Rare+ fish [C]'
              : 'Chum available while fishing'
          }
        >
          <span className="v2-res-label">Chum</span>
          <span className="v2-res-val v2-emerald">
            {run.chumRemaining} / {run.maxChum}
          </span>
        </button>
      </div>

      {/* 5. Debt & Dread 5-Pip Row */}
      <div className="v2-well v2-debt-dread">
        <div
          title={`Syndicate principal: $${run.debt.principal}. Due this tide: $${run.debt.currentTideDue}. Paid: $${run.debt.paidThisTide}.`}
        >
          <div className="v2-res-label">Debt Due</div>
          <div className={`v2-res-val ${run.debt.bloodLienActive ? 'v2-crimson' : 'v2-gold'}`}>
            ${Math.max(0, run.debt.currentTideDue - run.debt.paidThisTide)} / ${run.debt.principal}
          </div>
        </div>

        <div
          title={`Dread ${run.narrative.dread}/100 (${DREAD_TIER_NAMES[run.narrative.dreadTier]})`}
        >
          <div className="v2-res-label">
            Dread {run.narrative.dreadTier > 0 ? DREAD_TIER_NAMES[run.narrative.dreadTier] : ''}
          </div>
          <div className="v2-dread-pips" aria-label={`Dread ${run.narrative.dread} of 100`}>
            {[0, 1, 2, 3, 4].map((pip) => (
              <span
                key={pip}
                className={`v2-dread-pip ${pip < filledDreadPips ? 'filled' : ''}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 6. Equipped Rod & Hat */}
      <div className="v2-well v2-gear-row">
        <div className="v2-gear-item" title={relicRod ? relicRod.shortDesc : rod.shortDesc}>
          <V2Sprite id={relicRod ? relicRod.id : rod.spriteId} size={22} />
          <span className="v2-gear-name">{relicRod ? relicRod.name : rod.name}</span>
        </div>
        {hat && (
          <div className="v2-gear-item">
            <V2Sprite id={hat.id} size={20} title={`${hat.name}: ${hat.upside}`} />
          </div>
        )}
      </div>

      {/* 7. Livewell Sprites */}
      <div className="v2-well v2-livewell-row">
        <div className="v2-progress-meta">
          <span className="v2-dim">Livewell</span>
          <span className="v2-muted">{run.livewell.length}</span>
        </div>
        <div className="v2-livewell-sprites" aria-label={`Livewell catches: ${run.livewell.length}`}>
          {run.livewell.slice(-8).map((fish) => (
            <V2Sprite
              key={fish.uid}
              id={fish.speciesId}
              size={22}
              edition={fish.edition}
              title={`${fish.name} (${fish.weightKg.toFixed(1)} kg, ${fish.scoreValue.toLocaleString()} pts)`}
            />
          ))}
        </div>
      </div>

      {/* 8. Ice Hold & Pearls */}
      <div className="v2-well v2-hold-row">
        <span className="v2-muted" title="Packed fish waiting to sell at the Fish Market">
          Ice Hold {run.iceHold.length}/{run.iceHoldSlots}
        </span>
        <span className="v2-pearl" title="Pearls for Tackle Bench merges and Gacha">
          {run.pearls} {run.pearls === 1 ? 'Pearl' : 'Pearls'}
        </span>
      </div>

      {/* 9. Library & Menu Buttons */}
      <div className="v2-hud-footer">
        <button type="button" className="v2-btn v2-btn-sm" onClick={onOpenLibrary}>
          Library{run.narrative.unreadLogCount > 0 ? ` (${run.narrative.unreadLogCount})` : ''}
        </button>
        <button type="button" className="v2-btn v2-btn-sm" onClick={onOpenMenu}>
          Menu
        </button>
      </div>
    </aside>
  );
}
