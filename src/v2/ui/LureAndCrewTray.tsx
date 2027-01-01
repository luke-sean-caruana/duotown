import { useEffect, useState } from 'react';
import {
  V2_BAIT_BY_ID,
  V2_CREW_BY_ID,
  V2_LURE_BY_ID,
  V2_TACKLE_MOD_BY_ID,
} from '../content/registry';
import type { CrewId, V2BaitId } from '../types/ids';
import type { V2RunState } from '../types/state';
import { toNauticalCopy } from './nauticalCopy';
import { V2Sprite } from './V2Sprite';

const LURE_TARGET_BAITS = new Set<V2BaitId>(['polishing_cloth', 'forge_spark', 'corrupt_ichor']);

export interface LureAndCrewTrayProps {
  run: V2RunState;
  selectedLureId?: string | null;
  onSelectLure?: (instanceId: string | null) => void;
  canUseBait: boolean | ((baitId: V2BaitId) => boolean);
  canUseCrew: boolean | ((crewId: CrewId) => boolean);
  canManageLures: boolean;
  onUseBait: (slotIdx: number, targetInstanceId?: string) => void;
  onUseCrew: (crewIdx: number) => void;
  onReorderLures: (fromIdx: number, toIdx: number) => void;
  onSellLure: (instanceId: string) => void;
}

export function LureAndCrewTray({
  run,
  selectedLureId: controlledSelectedLureId,
  onSelectLure,
  canUseBait,
  canUseCrew,
  canManageLures,
  onUseBait,
  onUseCrew,
  onReorderLures,
  onSellLure,
}: LureAndCrewTrayProps) {
  const [internalSelectedLureId, setInternalSelectedLureId] = useState<string | null>(null);
  const [confirmSellId, setConfirmSellId] = useState<string | null>(null);
  const selectedLureId =
    controlledSelectedLureId !== undefined ? controlledSelectedLureId : internalSelectedLureId;
  const setSelectedLureId = (id: string | null) => {
    setConfirmSellId(null);
    if (onSelectLure) onSelectLure(id);
    else setInternalSelectedLureId(id);
  };

  useEffect(() => {
    setConfirmSellId(null);
  }, [selectedLureId, canManageLures]);

  const selectedIndex = run.lures.findIndex((l) => l.instanceId === selectedLureId);
  const selectedLure = selectedIndex >= 0 ? run.lures[selectedIndex] : null;
  const selectedDef = selectedLure ? V2_LURE_BY_ID[selectedLure.id] : null;

  const usableLureSlots = Math.max(0, run.lureSlots - run.debt.lockedLureSlots);
  const activeLures = run.lures.slice(0, usableLureSlots);
  const activeTargetLure =
    (selectedLure && selectedIndex < usableLureSlots && !selectedLure.rusted
      ? selectedLure
      : activeLures.find((l) => !l.rusted)) ?? null;
  const hasLureTargetBait = run.baits.some((id) => LURE_TARGET_BAITS.has(id));
  const emptyLureCount = Math.max(0, usableLureSlots - run.lures.length);
  const emptyBaitCount = Math.max(0, run.baitSlots - run.baits.length);
  const emptyCrewCount = Math.max(0, run.crewSlots - run.crew.length);
  const recruitedIds = new Set(run.crew.map((c) => c.id));

  return (
    <section className="v2-panel v2-tray" aria-label="Tackle and crew tray" data-testid="v2-lure-crew-tray">
      {/* Lure Slots */}
      <div className="v2-tray-group">
        <div className="v2-tray-head">
          <span>
            Lures {run.lures.length}/{usableLureSlots}
          </span>
          {selectedLure && selectedDef && canManageLures ? (
            <div className="v2-tray-inline-actions">
              <button
                type="button"
                className="v2-btn v2-btn-sm v2-btn-ghost"
                style={{ padding: '0.08rem 0.34rem', fontSize: 'var(--fh-s)' }}
                disabled={selectedIndex <= 0}
                onClick={() => onReorderLures(selectedIndex, selectedIndex - 1)}
                title="Move lure left"
              >
                Left
              </button>
              <button
                type="button"
                className="v2-btn v2-btn-sm v2-btn-ghost"
                style={{ padding: '0.08rem 0.34rem', fontSize: 'var(--fh-s)' }}
                disabled={selectedIndex >= run.lures.length - 1}
                onClick={() => onReorderLures(selectedIndex, selectedIndex + 1)}
                title="Move lure right"
              >
                Right
              </button>
              <button
                type="button"
                className={`v2-btn v2-btn-sm ${
                  confirmSellId === selectedLure.instanceId
                    ? 'v2-btn-danger'
                    : 'v2-btn-ghost-danger'
                }`}
                style={{ padding: '0.08rem 0.34rem', fontSize: 'var(--fh-s)' }}
                onClick={() => {
                  if (confirmSellId !== selectedLure.instanceId) {
                    setConfirmSellId(selectedLure.instanceId);
                    return;
                  }
                  onSellLure(selectedLure.instanceId);
                  setConfirmSellId(null);
                  setSelectedLureId(null);
                }}
                title={
                  confirmSellId === selectedLure.instanceId
                    ? `Click again to confirm selling ${selectedDef.name} for $${selectedDef.sellValue}`
                    : `Sell ${selectedDef.name} for $${selectedDef.sellValue} (click twice to confirm)`
                }
                data-testid="btn-sell-lure"
              >
                {confirmSellId === selectedLure.instanceId
                  ? `Confirm $${selectedDef.sellValue}`
                  : `Sell $${selectedDef.sellValue}`}
              </button>
            </div>
          ) : null}
        </div>

        <div className="v2-tray-slots">
          {run.lures.map((lure) => {
            const def = V2_LURE_BY_ID[lure.id];
            const isSelected = lure.instanceId === selectedLureId;
            const isBaitTarget =
              hasLureTargetBait && activeTargetLure?.instanceId === lure.instanceId;
            const modSummary =
              lure.sockets.length > 0
                ? ` Mods: ${lure.sockets.map((m) => V2_TACKLE_MOD_BY_ID[m].name).join(', ')}`
                : '';
            const tooltip = toNauticalCopy(
              `${def.name}: ${def.shortDesc}${lure.scalingValue > 0 ? ` (Current: +${lure.scalingValue})` : ''}${modSummary}${isBaitTarget ? ' [Active bait target]' : ''}`,
            );
            const badgeText = def.isEvolved
              ? 'Evo'
              : def.isCursed || lure.corrupted
                ? 'Cur'
                : lure.rusted
                  ? 'Rst'
                  : null;
            const badgeTone = def.isEvolved ? 'v2-tag-evolved' : 'v2-tag-cursed';

            return (
              <button
                key={lure.instanceId}
                type="button"
                className={`v2-slot-card ${isSelected ? 'selected' : ''} ${isBaitTarget && !isSelected ? 'target' : ''}`}
                onClick={() => setSelectedLureId(isSelected ? null : lure.instanceId)}
                title={tooltip}
                aria-pressed={isSelected}
              >
                {badgeText && <span className={`v2-slot-corner ${badgeTone}`}>{badgeText}</span>}
                <V2Sprite id={lure.id} size={48} edition={lure.edition} alt={def.name} />
                <span className="v2-slot-name">{def.name}</span>
                {lure.maxSockets > 0 && (
                  <span
                    className="v2-socket-pips"
                    aria-label={`${lure.sockets.length} of ${lure.maxSockets} mods`}
                  >
                    {Array.from({ length: lure.maxSockets }, (_, idx) => (
                      <span
                        key={idx}
                        className={`v2-socket-pip ${idx < lure.sockets.length ? 'filled' : ''}`}
                      />
                    ))}
                  </span>
                )}
              </button>
            );
          })}

          {Array.from({ length: emptyLureCount }, (_, i) => (
            <div key={`empty-lure-${i}`} className="v2-slot-card empty" aria-hidden="true" />
          ))}

          {Array.from({ length: run.debt.lockedLureSlots }, (_, i) => (
            <div
              key={`locked-lure-${i}`}
              className="v2-slot-card locked"
              title="Locked by Syndicate Blood Lien"
            >
              <span className="v2-crimson" style={{ fontSize: 'var(--fs-xs)', margin: 'auto' }}>
                Lien
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Bait Slots */}
      <div className="v2-tray-group">
        <div className="v2-tray-head">
          <span>
            Baits {run.baits.length}/{run.baitSlots}
          </span>
        </div>

        <div className="v2-tray-slots">
          {run.baits.map((baitId, idx) => {
            const bait = V2_BAIT_BY_ID[baitId];
            const baitEnabled =
              typeof canUseBait === 'function' ? canUseBait(baitId) : canUseBait;
            const targetsLure = LURE_TARGET_BAITS.has(baitId);
            const targetName = activeTargetLure
              ? V2_LURE_BY_ID[activeTargetLure.id].name
              : null;
            const tooltip = toNauticalCopy(
              targetsLure && targetName
                ? `${bait.name}: ${bait.shortDesc} (Target: ${targetName} — select a lure first to switch target)`
                : `${bait.name}: ${bait.shortDesc}`,
            );
            return (
              <button
                key={`${baitId}-${idx}`}
                type="button"
                className="v2-slot-card"
                disabled={!baitEnabled}
                onClick={() =>
                  onUseBait(idx, targetsLure ? activeTargetLure?.instanceId : undefined)
                }
                title={tooltip}
              >
                <V2Sprite id={baitId} size={48} alt={bait.name} />
                <span className="v2-slot-name">{bait.name}</span>
              </button>
            );
          })}

          {Array.from({ length: emptyBaitCount }, (_, i) => (
            <div key={`empty-bait-${i}`} className="v2-slot-card empty" aria-hidden="true" />
          ))}
        </div>
      </div>

      {/* Crew Slots */}
      <div className="v2-tray-group">
        <div className="v2-tray-head">
          <span>
            Crew {run.crew.length}/{run.crewSlots}
          </span>
        </div>

        <div className="v2-tray-slots">
          {run.crew.map((member, idx) => {
            const def = V2_CREW_BY_ID[member.id];
            const pairActive = recruitedIds.has(def.pairWithId);
            const allowedByPhase =
              typeof canUseCrew === 'function' ? canUseCrew(member.id) : canUseCrew;
            const activeReady = allowedByPhase && !member.activeUsedThisBlind;
            const tooltip = toNauticalCopy(
              `${def.name} (${def.station}): ${def.shortDesc}. Active (${def.activeName}): ${def.activeDesc}${pairActive ? ` Mate bonus active: ${def.pairBonusDesc}` : ''}`,
            );

            return (
              <div key={member.id} className="v2-crew-slot" title={tooltip}>
                <V2Sprite id={member.id} size={48} alt={def.name} />
                <div className="v2-crew-info">
                  <span className="v2-slot-name" style={{ color: 'var(--v2-ink-main)' }}>
                    {def.name.split(' ')[0]}
                  </span>
                  <div className="v2-bond-row" aria-label={`Bond level ${member.bondLevel} of 3`}>
                    {[1, 2, 3].map((lvl) => (
                      <span
                        key={lvl}
                        className={`v2-bond-pip ${lvl <= member.bondLevel ? 'filled' : ''}`}
                      />
                    ))}
                    {pairActive && (
                      <span className="v2-teal" style={{ fontSize: 'var(--fs-xs)', marginLeft: 3 }}>
                        Mate
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className={`v2-btn v2-btn-sm ${activeReady ? 'v2-btn-blue' : 'v2-btn-ghost'}`}
                    style={{ padding: '0.08rem 0.3rem', fontSize: 'var(--fh-s)' }}
                    disabled={!activeReady}
                    onClick={() => onUseCrew(idx)}
                  >
                    {member.activeUsedThisBlind ? 'Used' : def.activeName.split(' ')[0]}
                  </button>
                </div>
              </div>
            );
          })}

          {Array.from({ length: emptyCrewCount }, (_, i) => (
            <div key={`empty-crew-${i}`} className="v2-slot-card empty" aria-hidden="true" />
          ))}
        </div>
      </div>
    </section>
  );
}
