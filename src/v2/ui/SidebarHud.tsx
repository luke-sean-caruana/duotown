import { useEffect, useRef, useState } from 'react';
import { ROD_BY_ID } from '../../data/catalog';
import { HAT_BY_ID, RELIC_ROD_BY_ID } from '../../expansion/bossUnlocks';
import {
  V2_LOCATION_BY_ID,
  V2_WATER_TYPE_LABELS,
} from '../content/registry';
import { ACTS, actForTide } from '../narrative/campaign';
import { DREAD_TIER_NAMES } from '../narrative/npcs';
import type { V2Phase, V2RunState } from '../types/state';
import { toNauticalCopy } from './nauticalCopy';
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

  // Reactive animation triggers on score/surge/line/dread changes
  const prevStatsRef = useRef({
    roundScore: run.roundScore,
    displayScore,
    displayMult,
    lineDurability: run.line.durability,
    dread: run.narrative.dread,
  });
  const [pulse, setPulse] = useState<{
    haulSeq: number;
    haulActive: boolean;
    baseSeq: number;
    baseActive: boolean;
    surgeSeq: number;
    surgeActive: boolean;
    lineSeq: number;
    lineDir: 'none' | 'drop' | 'heal';
    dreadSeq: number;
    dreadActive: boolean;
  }>({
    haulSeq: 0,
    haulActive: false,
    baseSeq: 0,
    baseActive: false,
    surgeSeq: 0,
    surgeActive: false,
    lineSeq: 0,
    lineDir: 'none',
    dreadSeq: 0,
    dreadActive: false,
  });
  const timersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    return () => {
      for (const id of Object.values(timersRef.current)) {
        window.clearTimeout(id);
      }
    };
  }, []);

  useEffect(() => {
    const prev = prevStatsRef.current;
    const haulChanged = run.roundScore > prev.roundScore;
    const baseChanged = displayScore !== prev.displayScore && displayScore > 0;
    const surgeChanged = displayMult !== prev.displayMult;
    const lineDiff = run.line.durability - prev.lineDurability;
    const lineChanged = Math.abs(lineDiff) >= 0.5;
    const dreadChanged = run.narrative.dread !== prev.dread;

    prevStatsRef.current = {
      roundScore: run.roundScore,
      displayScore,
      displayMult,
      lineDurability: run.line.durability,
      dread: run.narrative.dread,
    };

    if (!haulChanged && !baseChanged && !surgeChanged && !lineChanged && !dreadChanged) return;

    setPulse((cur) => ({
      haulSeq: haulChanged ? cur.haulSeq + 1 : cur.haulSeq,
      haulActive: haulChanged ? true : cur.haulActive,
      baseSeq: baseChanged ? cur.baseSeq + 1 : cur.baseSeq,
      baseActive: baseChanged ? true : cur.baseActive,
      surgeSeq: surgeChanged ? cur.surgeSeq + 1 : cur.surgeSeq,
      surgeActive: surgeChanged ? true : cur.surgeActive,
      lineSeq: lineChanged ? cur.lineSeq + 1 : cur.lineSeq,
      lineDir: lineChanged ? (lineDiff < 0 ? 'drop' : 'heal') : cur.lineDir,
      dreadSeq: dreadChanged ? cur.dreadSeq + 1 : cur.dreadSeq,
      dreadActive: dreadChanged ? true : cur.dreadActive,
    }));

    const scheduleClear = (key: string, updater: () => void) => {
      if (timersRef.current[key]) window.clearTimeout(timersRef.current[key]);
      timersRef.current[key] = window.setTimeout(() => {
        delete timersRef.current[key];
        updater();
      }, 340);
    };

    if (haulChanged) {
      scheduleClear('haul', () => setPulse((c) => ({ ...c, haulActive: false })));
    }
    if (baseChanged) {
      scheduleClear('base', () => setPulse((c) => ({ ...c, baseActive: false })));
    }
    if (surgeChanged) {
      scheduleClear('surge', () => setPulse((c) => ({ ...c, surgeActive: false })));
    }
    if (lineChanged) {
      scheduleClear('line', () => setPulse((c) => ({ ...c, lineDir: 'none' })));
    }
    if (dreadChanged) {
      scheduleClear('dread', () => setPulse((c) => ({ ...c, dreadActive: false })));
    }
  }, [run.roundScore, displayScore, displayMult, run.line.durability, run.narrative.dread]);

  const haulBarAnim = pulse.haulActive
    ? pulse.haulSeq % 2 === 0
      ? 'v2-bar-flash-a'
      : 'v2-bar-flash-b'
    : '';
  const haulTextAnim = pulse.haulActive
    ? pulse.haulSeq % 2 === 0
      ? 'v2-chip-pop-a'
      : 'v2-chip-pop-b'
    : '';
  const baseChipAnim = pulse.baseActive
    ? pulse.baseSeq % 2 === 0
      ? 'v2-chip-pop-a'
      : 'v2-chip-pop-b'
    : '';
  const surgeChipAnim = pulse.surgeActive
    ? pulse.surgeSeq % 2 === 0
      ? 'v2-chip-pop-a'
      : 'v2-chip-pop-b'
    : '';
  const lineAnim =
    pulse.lineDir === 'drop'
      ? pulse.lineSeq % 2 === 0
        ? 'v2-line-drop-a'
        : 'v2-line-drop-b'
      : pulse.lineDir === 'heal'
        ? pulse.lineSeq % 2 === 0
          ? 'v2-line-heal-a'
          : 'v2-line-heal-b'
        : '';
  const dreadAnim = pulse.dreadActive
    ? pulse.dreadSeq % 2 === 0
      ? 'v2-chip-pop-a'
      : 'v2-chip-pop-b'
    : '';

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

      {/* 2. Single Haul Goal Progress Row (Charting status when on Sea Chart / no active target) */}
      {phaseKind === 'chart' || run.targetScore <= 0 ? (
        <div className="v2-well v2-progress-row">
          <div className="v2-progress-meta">
            <span className="v2-dim">Course</span>
            <span className="v2-display v2-teal" style={{ fontSize: 'var(--fh-s)' }}>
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
            <span className="v2-dim">Haul Goal</span>
            <span className={`v2-display ${haulTextAnim}`} style={{ fontSize: 'var(--fh-s)' }}>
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
            <div
              className={`v2-bar-fill ${haulBarAnim}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* 3. Nautical Base x Surge Readout */}
      <div className="v2-score-mult" aria-label="Catch Base times Surge">
        <div className={`v2-chip v2-chip-score ${baseChipAnim}`} title="Base Haul Points">
          <span className="v2-chip-label">Base</span>
          <span className="v2-chip-value">{formatCompact(displayScore)}</span>
        </div>
        <span className="v2-chip-x">×</span>
        <div className={`v2-chip v2-chip-mult ${surgeChipAnim}`} title="Surge Multiplier">
          <span className="v2-chip-label">Surge</span>
          <span className="v2-chip-value">
            {Number.isInteger(displayMult) ? displayMult : displayMult.toFixed(1)}
          </span>
        </div>
      </div>

      {/* 4. 2x2 Resources Grid */}
      <div className="v2-res-grid">
        <div className="v2-res-cell" title="Remaining casts in these waters">
          <span className="v2-res-label">Casts</span>
          <span className={`v2-res-val ${run.castsRemaining <= 1 ? 'v2-crimson' : ''}`}>
            {run.castsRemaining} / {run.maxCasts}
          </span>
        </div>

        <div
          className={`v2-res-cell ${lineAnim}`}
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
          <div
            className={`v2-dread-pips ${dreadAnim}`}
            aria-label={`Dread ${run.narrative.dread} of 100`}
          >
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
        <div
          className="v2-gear-item"
          title={toNauticalCopy(relicRod ? relicRod.shortDesc : rod.shortDesc)}
        >
          <V2Sprite id={relicRod ? relicRod.id : rod.spriteId} size={32} />
          <span className="v2-gear-name">{relicRod ? relicRod.name : rod.name}</span>
        </div>
        {hat && (
          <div className="v2-gear-item">
            <V2Sprite
              id={hat.id}
              size={32}
              title={toNauticalCopy(`${hat.name}: ${hat.upside}`)}
            />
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
          {run.livewell.slice(-7).map((fish) => (
            <V2Sprite
              key={fish.uid}
              id={fish.speciesId}
              size={32}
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
