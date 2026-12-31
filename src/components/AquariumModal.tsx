import { useEffect, useState } from 'react';
import type { AquariumModalProps } from '../types/components';
import type { FishFamily, FishSpeciesId, Rarity } from '../types/game';
import {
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
  if (rank >= 5) return null;
  const isScarce =
    rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic';
  const nextNeed = (isScarce ? SCARCE_THRESHOLDS : STD_THRESHOLDS)[rank] ?? 15;
  return `${count}/${nextNeed} caught for star ${rank + 1}`;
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

  const auraTotals = [
    auras.scoreFlat > 0 && `+${Number(auras.scoreFlat.toFixed(2))} Score`,
    auras.multFlat > 0 && `+${Number(auras.multFlat.toFixed(2))} Mult`,
    auras.multX > 1 && `×${Number(auras.multX.toFixed(3))} Mult`,
    auras.rarityLuck > 0 && `+${Number((auras.rarityLuck * 100).toFixed(2))}% Luck`,
  ].filter((label): label is string => Boolean(label));

  const filters: { id: FishFamily | 'all' | 'caught'; label: string }[] = [
    { id: 'all', label: 'All' },
    ...(caughtCount > 0 ? [{ id: 'caught' as const, label: 'Caught' }] : []),
    ...FAMILIES.map((fam) => ({ id: fam, label: FAMILY_LABELS[fam] })),
  ];

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Aquarium and Fish Index"
    >
      <div
        className="pixel-panel-warm"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(61rem, 95vw)',
          maxHeight: '90vh',
          padding: '14px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <h2
            className="font-display"
            style={{ fontSize: '1.125rem', color: 'var(--gold)' }}
          >
            Aquarium
          </h2>
          <span style={{ color: '#f4e6d4', fontSize: '1.125rem' }}>
            {caughtCount}/{FISH_LIST.length} species
          </span>
          <button
            type="button"
            className="pixel-btn"
            onClick={onClose}
            aria-label="Close aquarium"
            style={{ marginLeft: 'auto', padding: '6px 12px', fontSize: '0.75rem' }}
          >
            X
          </button>
        </div>

        <div
          className="pixel-scroll"
          style={{
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            paddingRight: 4,
          }}
        >
          {/* Tank and active bonuses */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 634px) minmax(12rem, 1fr)',
              gap: 14,
              flexShrink: 0,
            }}
          >
            <div style={{ alignSelf: 'start' }}>
              <AquariumCanvas fishIds={meta.aquariumSlots} width={634} height={198} />
            </div>

            {/* Absolute body: a long bonus list scrolls instead of stretching past the tank */}
            <div style={{ position: 'relative' }}>
              <div
                className="pixel-scroll"
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: '1rem',
                  color: '#f4e6d4',
                }}
              >
                <h3
                  className="font-display"
                  style={{ fontSize: '0.8125rem', fontWeight: 400, color: 'var(--gold)' }}
                >
                  Tank bonuses
                </h3>
                {auras.activeLabels.length === 0 ? (
                  <p style={{ lineHeight: 1.25 }}>
                    Fish in the tank give permanent bonuses on every run.
                  </p>
                ) : (
                  <>
                    {auraTotals.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px', color: 'var(--gold)' }}>
                        {auraTotals.map((label) => (
                          <span key={label}>{label}</span>
                        ))}
                      </div>
                    )}
                    {auras.activeLabels.map((item, idx) => (
                      <div
                        key={`${item.speciesId}-${idx}`}
                        style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                      >
                        <PixelSprite id={item.speciesId} size={22} />
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Slots and filters stay visible while the species list scrolls */}
          <div
            style={{
              position: 'sticky',
              top: 0,
              zIndex: 2,
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              padding: '4px 4px 8px',
              background: '#2b1d14',
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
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
                    aria-pressed={isSelected}
                    onClick={() => setSelectedSlot(idx)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.code === 'Enter' || e.code === 'Space') {
                        e.preventDefault();
                        setSelectedSlot(idx);
                      }
                    }}
                    className="pixel-surface"
                    style={{
                      position: 'relative',
                      minHeight: 'calc(46px + 1.25rem)',
                      padding: '4px 6px',
                      borderColor: isSelected ? 'var(--gold)' : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 2,
                      cursor: 'pointer',
                      fontSize: '1rem',
                      color: isSelected ? 'var(--gold)' : '#f4e6d4',
                    }}
                  >
                    {species ? (
                      <>
                        <PixelSprite id={species.id} size={34} animate />
                        <span
                          title={species.name}
                          style={{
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
                            top: 0,
                            right: 0,
                            background: 'transparent',
                            border: 'none',
                            color: '#f4e6d4',
                            fontFamily: 'var(--font-display)',
                            fontSize: '0.8125rem',
                            cursor: 'pointer',
                            padding: '4px 7px',
                          }}
                        >
                          ×
                        </button>
                      </>
                    ) : (
                      <span>Slot {idx + 1}</span>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {filters.map((filter) => {
                const active = familyFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    className="pixel-btn"
                    aria-pressed={active}
                    onClick={() => setFamilyFilter(filter.id)}
                    style={{
                      padding: '5px 10px',
                      fontSize: '0.75rem',
                      color: active ? 'var(--gold)' : 'var(--text-main)',
                      borderColor: active ? 'var(--gold)' : undefined,
                    }}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>

            {caughtCount > 0 && (
              <span style={{ fontSize: '1rem', color: '#f4e6d4' }}>
                Click a caught fish to put it in slot {selectedSlot + 1}
              </span>
            )}
          </div>

          {/* Species list */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(12.5rem, 1fr))',
              gap: 8,
              padding: '0 4px 4px',
              alignContent: 'start',
              flexShrink: 0,
            }}
          >
            {filteredFish.map((sp) => {
              const entry = meta.collection[sp.id];
              const inTank = meta.aquariumSlots.includes(sp.id);
              const progress = entry
                ? rankProgress(entry.caughtCount, entry.starRank, sp.rarity)
                : null;

              return (
                <button
                  key={sp.id}
                  type="button"
                  disabled={!entry}
                  onClick={() => entry && handleAssignFish(sp.id)}
                  className="pixel-surface font-body"
                  style={{
                    padding: 8,
                    borderColor: inTank ? 'var(--gold)' : undefined,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    cursor: entry ? 'pointer' : 'default',
                    color: 'var(--text-main)',
                    textAlign: 'center',
                    fontSize: '1rem',
                  }}
                >
                  <div style={entry ? undefined : { filter: 'brightness(0) invert(0.55)' }}>
                    <PixelSprite id={sp.id} size={42} animate={Boolean(entry)} />
                  </div>
                  <span className="font-display" style={{ fontSize: '0.75rem', lineHeight: 1.2 }}>
                    {entry ? sp.name : 'Not caught'}
                  </span>
                  <span style={{ color: RARITY_COLORS[sp.rarity], textTransform: 'capitalize' }}>
                    {sp.rarity}
                  </span>
                  {entry && (
                    <>
                      <div
                        role="img"
                        aria-label={`Star rank ${entry.starRank}`}
                        style={{ display: 'flex', gap: 2 }}
                      >
                        {Array.from({ length: entry.starRank }, (_, i) => (
                          <PixelSprite key={i} id="ui_star" size={12} />
                        ))}
                      </div>
                      <span>{sp.aquariumBuff.label}</span>
                      {progress && <span style={{ color: 'var(--text-muted)' }}>{progress}</span>}
                      <span style={{ color: 'var(--text-muted)' }}>
                        Best {entry.bestWeightKg.toFixed(1)} kg
                      </span>
                      {inTank && <span style={{ color: 'var(--gold)' }}>In tank</span>}
                    </>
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
