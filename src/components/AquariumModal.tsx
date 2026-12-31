import { useEffect, useState } from 'react';
import type { AquariumModalProps } from '../types/components';
import type { FishFamily, FishSpeciesId, Rarity } from '../types/game';
import {
  FAMILY_COLORS,
  FAMILY_LABELS,
  FISH_BY_ID,
  FISH_LIST,
  RARITY_COLORS,
} from '../data/fish';
import { AquariumCanvas } from './AquariumCanvas';
import { PixelSprite } from './PixelSprite';

const FAMILIES: FishFamily[] = [
  'shoreline',
  'reef',
  'crustacean',
  'deepwater',
  'bog',
  'leviathan',
];

const STD_THRESHOLDS = [1, 3, 6, 10, 15];
const SCARCE_THRESHOLDS = [1, 2, 4, 6, 8];

function rankProgress(count: number, rank: number, rarity: Rarity) {
  if (rank >= 5) return 'MAX ★5';
  const isScarce =
    rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic';
  const nextNeed = (isScarce ? SCARCE_THRESHOLDS : STD_THRESHOLDS)[rank] ?? 15;
  return `${count}/${nextNeed} → ★${rank + 1}`;
}

export function AquariumModal({
  meta,
  auras,
  onSetSlot,
  onClose,
}: AquariumModalProps) {
  const firstEmpty = meta.aquariumSlots.findIndex((s) => s === null);
  const [selectedSlot, setSelectedSlot] = useState<number>(
    firstEmpty >= 0 ? firstEmpty : 0,
  );
  const [familyFilter, setFamilyFilter] = useState<FishFamily | 'all' | 'caught'>('all');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const caughtCount = Object.keys(meta.collection).length;
  const filteredFish = FISH_LIST.filter((fish) =>
    familyFilter === 'caught' ? Boolean(meta.collection[fish.id])
      : familyFilter === 'all' || fish.family === familyFilter,
  ).sort((a, b) => Number(Boolean(meta.collection[b.id])) - Number(Boolean(meta.collection[a.id])));

  const handleAssignFish = (speciesId: FishSpeciesId) => {
    const currentInSlot = meta.aquariumSlots[selectedSlot];
    if (currentInSlot === speciesId) {
      onSetSlot(selectedSlot, null);
      return;
    }
    onSetSlot(selectedSlot, speciesId);
    // Advance to next empty slot for quick filling
    const nextEmpty = meta.aquariumSlots.findIndex(
      (s, idx) => idx !== selectedSlot && s === null,
    );
    if (nextEmpty >= 0) {
      setSelectedSlot(nextEmpty);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-label="Aquarium and Fish Index"
    >
      <div
        className="pixel-panel-warm"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(980px, 95vw)',
          height: 'min(820px, 92vh)',
          padding: '14px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <PixelSprite id="ui_trophy" size={24} />
            <h2
              className="font-display"
              style={{ fontSize: 18, color: 'var(--gold)' }}
            >
              Aquarium
            </h2>
            <span style={{ color: '#e6d3bd', fontSize: 18 }}>
              {caughtCount}/{FISH_LIST.length} species
            </span>
          </div>

          <button
            type="button"
            className="pixel-btn pixel-btn-red"
            onClick={onClose}
            aria-label="Close aquarium"
            style={{ padding: '6px 12px', fontSize: 12 }}
          >
            X
          </button>
        </div>

        {/* Top Half: Live Tank + Active Auras */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '640px 1fr',
            gap: 12,
            alignItems: 'stretch',
          }}
        >
          <div
            className="pixel-panel-deep"
            style={{
              width: 640,
              height: 204,
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#081726',
            }}
          >
            <AquariumCanvas
              fishIds={meta.aquariumSlots}
              width={634}
              height={198}
            />
          </div>

          {/* Active Aquarium Auras Summary */}
          <div
            className="pixel-panel-deep pixel-scroll"
            style={{
              height: 204,
              padding: '10px 12px',
              background: '#1c120d',
              boxShadow: 'inset 0 0 0 2px #5c3a21',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div
              className="font-display"
              style={{ fontSize: 12, color: 'var(--gold)' }}
            >
              Active Tank Auras
            </div>

            {auras.activeLabels.length === 0 ? (
              <div style={{ fontSize: 17, color: '#c4ab91', lineHeight: 1.25 }}>
                Place caught fish into display slots below to activate permanent
                bonuses on every run.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', color: 'var(--gold)', fontSize: 16 }}>
                  <span>+{Number(auras.scoreFlat.toFixed(2))} Score</span>
                  <span>+{Number(auras.multFlat.toFixed(2))} Mult</span>
                  <span>×{Number(auras.multX.toFixed(3))} Mult</span>
                  <span>+{Number((auras.rarityLuck * 100).toFixed(2))}% Luck</span>
                </div>
                {auras.activeLabels.map((item, idx) => (
                  <div
                    key={`${item.speciesId}-${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 16,
                      color: '#f4e6d4',
                    }}
                  >
                    <PixelSprite id={item.speciesId} size={22} />
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 6 Clickable Display Tank Slots */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(6, 1fr)',
            gap: 8,
          }}
        >
          {meta.aquariumSlots.map((slotSpeciesId, idx) => {
            const isSelected = idx === selectedSlot;
            const species = slotSpeciesId ? FISH_BY_ID[slotSpeciesId] : null;
            return (
              <div
                key={idx}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedSlot(idx)}
                onKeyDown={(e) => {
                  if (e.code === 'Enter' || e.code === 'Space') {
                    e.preventDefault();
                    setSelectedSlot(idx);
                  }
                }}
                className="pixel-panel-deep"
                style={{
                  position: 'relative',
                  height: 70,
                  padding: '6px 8px',
                  background: isSelected ? '#362316' : '#1b110c',
                  boxShadow: isSelected
                    ? 'inset 0 0 0 2px var(--gold)'
                    : 'inset 0 0 0 2px #4e321d',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 2,
                  cursor: 'pointer',
                }}
              >
                {species ? (
                  <>
                    <PixelSprite id={species.id} size={34} animate />
                    <span
                      style={{
                        fontSize: 14,
                        color: '#f4e6d4',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        maxWidth: '100%',
                      }}
                    >
                      {species.name}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${species.name} from slot ${idx + 1}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetSlot(idx, null);
                      }}
                      style={{
                        position: 'absolute',
                        top: 2,
                        right: 3,
                        background: 'transparent',
                        border: 'none',
                        color: '#e08283',
                        fontFamily: 'var(--font-display)',
                        fontSize: 10,
                        cursor: 'pointer',
                        padding: '1px 3px',
                      }}
                    >
                      ×
                    </button>
                  </>
                ) : (
                  <span
                    className="font-display"
                    style={{
                      fontSize: 10,
                      color: isSelected ? 'var(--gold)' : '#8d725a',
                    }}
                  >
                    + Slot {idx + 1}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Half: Filterable 30-Species Fish Index */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {/* Family Filter Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`pixel-btn ${familyFilter === 'all' ? 'pixel-btn-gold' : ''}`}
                onClick={() => setFamilyFilter('all')}
                style={{ padding: '5px 10px', fontSize: 11 }}
              >
                All ({FISH_LIST.length})
              </button>
              {caughtCount > 0 && (
                <button
                  type="button"
                  className={`pixel-btn ${familyFilter === 'caught' ? 'pixel-btn-gold' : ''}`}
                  onClick={() => setFamilyFilter('caught')}
                  style={{ padding: '5px 10px', fontSize: 11 }}
                >
                  Caught ({caughtCount})
                </button>
              )}
              {FAMILIES.map((fam) => (
                <button
                  key={fam}
                  type="button"
                  className={`pixel-btn ${familyFilter === fam ? 'pixel-btn-gold' : ''}`}
                  onClick={() => setFamilyFilter(fam)}
                  style={{
                    padding: '5px 10px',
                    fontSize: 11,
                    borderColor:
                      familyFilter === fam
                        ? 'var(--border-pixel-dark)'
                        : undefined,
                  }}
                >
                  {FAMILY_LABELS[fam]}
                </button>
              ))}
            </div>

            <span style={{ fontSize: 16, color: '#d8c2ab' }}>
              Click a caught fish to place in Slot {selectedSlot + 1}
            </span>
          </div>

          {/* Species Grid */}
          <div
            className="pixel-scroll"
            style={{
              flex: 1,
              minHeight: 0,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(215px, 1fr))',
              gap: 8,
              paddingRight: 4,
              alignContent: 'start',
            }}
          >
            {filteredFish.map((sp) => {
              const entry = meta.collection[sp.id];
              const isCaught = Boolean(entry);
              const inTank = meta.aquariumSlots.includes(sp.id);
              const rColor = RARITY_COLORS[sp.rarity] ?? 'var(--rarity-common)';
              const famColor = FAMILY_COLORS[sp.family] ?? 'var(--border-pixel)';

              return (
                <button
                  key={sp.id}
                  type="button"
                  disabled={!isCaught}
                  onClick={() => isCaught && handleAssignFish(sp.id)}
                  title={
                    isCaught
                      ? `${sp.name}: ${sp.aquariumBuff.label}`
                      : 'Uncaught species'
                  }
                  className="pixel-panel-deep"
                  style={{
                    padding: '8px 6px',
                    background: isCaught ? '#1d2d3e' : '#121922',
                    boxShadow: isCaught
                      ? `inset 0 0 0 2px ${inTank ? 'var(--gold)' : rColor}`
                      : 'inset 0 0 0 2px #213040',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    cursor: isCaught ? 'pointer' : 'default',
                    color: 'var(--text-main)',
                    textAlign: 'center',
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 13,
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        background: famColor,
                        border: '1px solid #070e16',
                        display: 'inline-block',
                      }}
                    />
                    {inTank && (
                      <span
                        className="font-display"
                        style={{ fontSize: 9, color: 'var(--gold)' }}
                      >
                        In Tank
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      filter: isCaught ? 'none' : 'brightness(0.32) contrast(0.95)',
                      opacity: isCaught ? 1 : 0.78,
                    }}
                  >
                    <PixelSprite id={sp.id} size={42} animate={isCaught} />
                  </div>

                  <div
                    className="font-display"
                    style={{
                      fontSize: 10,
                      color: isCaught ? 'var(--text-main)' : '#9eb8d0',
                      lineHeight: 1.2,
                    }}
                  >
                    {isCaught ? sp.name : '???'}
                  </div>

                  {isCaught && entry ? (
                    <>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 2,
                        }}
                      >
                        {Array.from({ length: entry.starRank }, (_, i) => (
                          <PixelSprite key={i} id="ui_star" size={12} />
                        ))}
                      </div>
                      <div className="font-body" style={{ fontSize: 16, color: 'var(--text-main)' }}>
                        {sp.aquariumBuff.label}
                      </div>
                      <div className="font-body" style={{ fontSize: 16, color: 'var(--gold)' }}>
                        {rankProgress(entry.caughtCount, entry.starRank, sp.rarity)}
                      </div>
                      <div
                        style={{
                          fontSize: 15,
                          color: 'var(--text-muted)',
                        }}
                      >
                        {entry.bestWeightKg.toFixed(1)} kg
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: 14, color: '#9eb8d0' }}>
                      {sp.rarity}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AquariumModal;
