import { useState } from 'react';
import type { Edition, OwnedLure, RunState } from '../types/game';
import type { LocationId } from '../expansion/types';
import { LURE_BY_ID } from '../data/lures';
import { BAIT_BY_ID } from '../data/catalog';
import { LOCATION_BY_ID, isBaitMatchedToLocation } from '../expansion/locations';
import { lureSellValue } from '../game/gacha';
import { resolveLureIndex } from '../game/scoring';
import { PixelSprite } from './PixelSprite';

export interface LureTrayProps {
  run: RunState;
  locationId: LocationId;
  highlightedLureId: string | null;
  canSell: boolean;
  canUseBait: boolean;
  onReorderLure: (fromIdx: number, toIdx: number) => void;
  onSellLure: (instanceId: string) => void;
  onUseBait: (slotIdx: number) => void;
}

const EDITION_LABELS: Record<Edition, string> = {
  standard: 'Standard',
  foil: 'Foil (+50 Score)',
  holo: 'Holo (+10 Mult)',
  polychrome: 'Polychrome (×1.5 Mult)',
};

const EMPTY_SLOT_STYLE = {
  width: 'clamp(68px, 4.9rem, 96px)',
  height: 'clamp(72px, 5.1rem, 98px)',
  flexShrink: 0,
  background: 'rgba(9, 19, 30, 0.38)',
  border: '1px dashed rgba(52, 78, 105, 0.48)',
} as const;

function formatScalingBadge(lure: OwnedLure): string | null {
  if (lure.scalingValue <= 0) return null;
  if (lure.id === 'prism_feather' || lure.id === 'trophy_scale') {
    const formatted = lure.scalingValue.toFixed(2).replace(/\.?0+$/, '');
    return `×${formatted}`;
  }
  if (lure.id === 'bait_hoarder') {
    return `+${lure.scalingValue}M`;
  }
  const def = LURE_BY_ID[lure.id];
  if (def.maxScalable) {
    return `+${lure.scalingValue}`;
  }
  return null;
}

export function LureTray({
  run,
  locationId,
  highlightedLureId,
  canSell,
  canUseBait,
  onReorderLure,
  onSellLure,
  onUseBait,
}: LureTrayProps) {
  const [activeLureId, setActiveLureId] = useState<string | null>(null);
  const [activeBaitIdx, setActiveBaitIdx] = useState<number | null>(null);

  const location = LOCATION_BY_ID[locationId];
  const emptyLureCount = Math.max(0, run.lureSlots - run.lures.length);
  const emptyBaitCount = Math.max(0, run.baitSlots - run.baits.length);

  return (
    <section
      data-tour="lure-tray"
      className="pixel-panel"
      aria-label="Lures and baits"
      style={{
        height: 'auto',
        minHeight: '4.8rem',
        padding: '0.35rem 0.75rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        zIndex: 30,
        overflow: 'visible',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.1rem',
          flexWrap: 'nowrap',
          maxWidth: '100%',
        }}
      >
        {/* Lure Slots */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              minWidth: '2.8rem',
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.12rem',
            }}
          >
            <span
              className="font-display"
              style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}
            >
              Lures
            </span>
            <span
              className="font-display"
              style={{
                fontSize: '0.78rem',
                color: 'var(--text-main)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.lures.length}/{run.lureSlots}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            {run.lures.map((lure, idx) => {
              const def = LURE_BY_ID[lure.id];
              const sellPrice = lureSellValue(lure.id, lure.edition);
              const isHighlighted = highlightedLureId === lure.instanceId;
              const isActive = activeLureId === lure.instanceId;
              const scalingText = formatScalingBadge(lure);
              const canMoveLeft = idx > 0;
              const canMoveRight = idx < run.lures.length - 1;

              let targetHint: string | null = null;
              if (lure.id === 'blueprint_jig') {
                const targetIdx = resolveLureIndex(run.lures, idx);
                const target = targetIdx !== null ? run.lures[targetIdx] : null;
                targetHint = target
                  ? `Copies: ${LURE_BY_ID[target.id].name}`
                  : 'No effect';
              } else if (lure.id === 'echo_lure') {
                const firstIdx = idx > 0 ? resolveLureIndex(run.lures, 0) : null;
                const target =
                  firstIdx !== null && run.lures[firstIdx].id !== 'echo_lure'
                    ? run.lures[firstIdx]
                    : null;
                targetHint = target
                  ? `Retriggers: ${LURE_BY_ID[target.id].name}`
                  : idx === 0
                    ? 'Place after a lure'
                    : 'No effect';
              }

              return (
                <div
                  key={lure.instanceId}
                  tabIndex={0}
                  className={`lure-card rarity-${def.rarity}${
                    isHighlighted ? ' highlighted anim-lure-pop' : ''
                  }`}
                  onMouseEnter={() => setActiveLureId(lure.instanceId)}
                  onMouseLeave={() =>
                    setActiveLureId((prev) =>
                      prev === lure.instanceId ? null : prev,
                    )
                  }
                  onFocus={() => setActiveLureId(lure.instanceId)}
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) {
                      setActiveLureId((prev) =>
                        prev === lure.instanceId ? null : prev,
                      );
                    }
                  }}
                  style={{ flexShrink: 0 }}
                >
                  {/* Reorder arrows on hover/focus */}
                  {isActive && run.lures.length > 1 && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '0.15rem',
                        left: '0.15rem',
                        right: '0.15rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        pointerEvents: 'none',
                        zIndex: 5,
                      }}
                    >
                      <button
                        type="button"
                        aria-label={`Move ${def.name} left`}
                        disabled={!canMoveLeft}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canMoveLeft) onReorderLure(idx, idx - 1);
                        }}
                        style={{
                          pointerEvents: 'auto',
                          width: '1.1rem',
                          height: '1.1rem',
                          background: 'var(--bg-panel-deep)',
                          color: canMoveLeft
                            ? 'var(--text-main)'
                            : 'var(--text-dim)',
                          border: '1px solid var(--border-pixel-dark)',
                          fontFamily: 'var(--font-display)',
                          fontSize: '0.58rem',
                          lineHeight: 1,
                          cursor: canMoveLeft ? 'pointer' : 'default',
                          opacity: canMoveLeft ? 1 : 0.4,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {'<'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${def.name} right`}
                        disabled={!canMoveRight}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canMoveRight) onReorderLure(idx, idx + 1);
                        }}
                        style={{
                          pointerEvents: 'auto',
                          width: '1.1rem',
                          height: '1.1rem',
                          background: 'var(--bg-panel-deep)',
                          color: canMoveRight
                            ? 'var(--text-main)'
                            : 'var(--text-dim)',
                          border: '1px solid var(--border-pixel-dark)',
                          fontFamily: 'var(--font-display)',
                          fontSize: '0.58rem',
                          lineHeight: 1,
                          cursor: canMoveRight ? 'pointer' : 'default',
                          opacity: canMoveRight ? 1 : 0.4,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {'>'}
                      </button>
                    </div>
                  )}

                  {/* Scaling badge */}
                  {scalingText && (
                    <span
                      className="font-display"
                      style={{
                        position: 'absolute',
                        top: '-0.4rem',
                        right: '-0.25rem',
                        fontSize: '0.54rem',
                        padding: '0.06rem 0.25rem',
                        background: 'var(--gold)',
                        color: '#291800',
                        border: '2px solid var(--border-pixel-dark)',
                        zIndex: 4,
                      }}
                    >
                      {scalingText}
                    </span>
                  )}

                  {/* Sprite */}
                  <div style={{ marginTop: '0.08rem', lineHeight: 0 }}>
                    <PixelSprite
                      id={lure.id}
                      size={34}
                      edition={lure.edition}
                      alt={def.name}
                    />
                  </div>

                  {/* Short name */}
                  <div
                    style={{
                      fontSize: '0.82rem',
                      lineHeight: 1.04,
                      textAlign: 'center',
                      color: 'var(--text-main)',
                      width: '100%',
                      overflow: 'hidden',
                      display: '-webkit-box',
                      WebkitLineClamp: canSell || targetHint ? 1 : 2,
                      WebkitBoxOrient: 'vertical',
                    }}
                  >
                    {def.name}
                  </div>

                  {/* Positional micro-label for Jig / Echo */}
                  {targetHint && !canSell && (
                    <div
                      style={{
                        fontSize: '0.66rem',
                        lineHeight: 1.05,
                        textAlign: 'center',
                        color: 'var(--gold)',
                        width: '100%',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {targetHint}
                    </div>
                  )}

                  {/* Sell button when allowed */}
                  {canSell && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSellLure(lure.instanceId);
                      }}
                      style={{
                        width: '100%',
                        padding: '0.12rem 0.2rem',
                        background: 'var(--gold-dark)',
                        color: '#fff8dc',
                        border: '1px solid var(--border-pixel-dark)',
                        fontFamily: 'var(--font-display)',
                        fontSize: '0.52rem',
                        cursor: 'pointer',
                        lineHeight: 1.1,
                      }}
                    >
                      Sell ${sellPrice}
                    </button>
                  )}

                  {/* Hover / focus tooltip */}
                  {isActive && (
                    <div
                      role="tooltip"
                      className="pixel-panel"
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 0.5rem)',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        width: '14rem',
                        padding: '0.5rem 0.65rem',
                        zIndex: 90,
                        pointerEvents: 'none',
                        textAlign: 'left',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.4rem',
                        }}
                      >
                        <span
                          className="font-display"
                          style={{ fontSize: '0.72rem', color: 'var(--text-main)' }}
                        >
                          {def.name}
                        </span>
                        <span className={`rarity-badge rarity-${def.rarity}`}>
                          {def.rarity}
                        </span>
                      </div>

                      {lure.edition !== 'standard' && (
                        <div style={{ marginTop: '0.25rem' }}>
                          <span className={`edition-tag edition-${lure.edition}`}>
                            {EDITION_LABELS[lure.edition]}
                          </span>
                        </div>
                      )}

                      <div
                        style={{
                          fontSize: '0.96rem',
                          color: 'var(--text-muted)',
                          marginTop: '0.3rem',
                          lineHeight: 1.15,
                        }}
                      >
                        {def.shortDesc}
                      </div>

                      {targetHint && (
                        <div
                          style={{
                            fontSize: '0.9rem',
                            color: 'var(--emerald)',
                            marginTop: '0.25rem',
                          }}
                        >
                          {targetHint}
                        </div>
                      )}

                      {scalingText && (
                        <div
                          style={{
                            fontSize: '0.9rem',
                            color: 'var(--gold)',
                            marginTop: '0.25rem',
                          }}
                        >
                          Current bonus: {scalingText}
                        </div>
                      )}

                      <div
                        style={{
                          fontSize: '0.84rem',
                          color: 'var(--text-dim)',
                          marginTop: '0.25rem',
                        }}
                      >
                        Sell value: ${sellPrice}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {Array.from({ length: emptyLureCount }).map((_, idx) => (
              <div
                key={`empty-lure-${idx}`}
                aria-hidden="true"
                style={EMPTY_SLOT_STYLE}
              />
            ))}
          </div>
        </div>

        {/* Hairline vertical divider */}
        <div
          aria-hidden="true"
          style={{
            width: 1,
            alignSelf: 'stretch',
            margin: '0.25rem 0',
            background: 'rgba(52, 78, 105, 0.5)',
            flexShrink: 0,
          }}
        />

        {/* Consumable Bait Slots */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              minWidth: '2.6rem',
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.12rem',
            }}
          >
            <span
              className="font-display"
              style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}
            >
              Baits
            </span>
            <span
              className="font-display"
              style={{
                fontSize: '0.78rem',
                color: 'var(--text-main)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.baits.length}/{run.baitSlots}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            {run.baits.map((baitId, slotIdx) => {
              const bait = BAIT_BY_ID[baitId];
              const matched = isBaitMatchedToLocation(baitId, locationId);
              const isHovered = activeBaitIdx === slotIdx;

              return (
                <div
                  key={`${baitId}-${slotIdx}`}
                  tabIndex={0}
                  className={`lure-card rarity-${bait.rarity}`}
                  onMouseEnter={() => setActiveBaitIdx(slotIdx)}
                  onMouseLeave={() =>
                    setActiveBaitIdx((prev) => (prev === slotIdx ? null : prev))
                  }
                  onFocus={() => setActiveBaitIdx(slotIdx)}
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) {
                      setActiveBaitIdx((prev) =>
                        prev === slotIdx ? null : prev,
                      );
                    }
                  }}
                  onClick={() => {
                    if (canUseBait) onUseBait(slotIdx);
                  }}
                  style={{
                    flexShrink: 0,
                    cursor: canUseBait ? 'pointer' : 'default',
                  }}
                >
                  {matched && (
                    <span
                      className="font-display"
                      style={{
                        position: 'absolute',
                        top: '-0.4rem',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        fontSize: '0.5rem',
                        padding: '0.06rem 0.28rem',
                        background: 'var(--gold)',
                        color: '#291800',
                        border: '2px solid var(--border-pixel-dark)',
                        whiteSpace: 'nowrap',
                        zIndex: 4,
                      }}
                    >
                      Match ×1.5
                    </span>
                  )}

                  <div style={{ marginTop: '0.08rem', lineHeight: 0 }}>
                    <PixelSprite id={baitId} size={32} alt={bait.name} />
                  </div>

                  <div
                    style={{
                      fontSize: '0.82rem',
                      lineHeight: 1.04,
                      textAlign: 'center',
                      color: 'var(--text-main)',
                      width: '100%',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {bait.name}
                  </div>

                  {canUseBait && (
                    <button
                      type="button"
                      className="pixel-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUseBait(slotIdx);
                      }}
                      style={{
                        width: '100%',
                        padding: '0.12rem 0.25rem',
                        fontSize: '0.54rem',
                        lineHeight: 1.1,
                      }}
                    >
                      Use
                    </button>
                  )}

                  {isHovered && (
                    <div
                      role="tooltip"
                      className="pixel-panel"
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 0.5rem)',
                        right: 0,
                        width: '14rem',
                        padding: '0.5rem 0.65rem',
                        zIndex: 90,
                        pointerEvents: 'none',
                        textAlign: 'left',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.4rem',
                        }}
                      >
                        <span
                          className="font-display"
                          style={{ fontSize: '0.72rem', color: 'var(--text-main)' }}
                        >
                          {bait.name}
                        </span>
                        <span className={`rarity-badge rarity-${bait.rarity}`}>
                          {bait.rarity}
                        </span>
                      </div>

                      <div
                        style={{
                          fontSize: '0.96rem',
                          color: 'var(--text-muted)',
                          marginTop: '0.3rem',
                          lineHeight: 1.15,
                        }}
                      >
                        {bait.shortDesc}
                      </div>

                      {matched && (
                        <div
                          style={{
                            fontSize: '0.9rem',
                            color: 'var(--gold)',
                            marginTop: '0.25rem',
                          }}
                        >
                          Matched to {location.name}: ×1.5 effect
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {Array.from({ length: emptyBaitCount }).map((_, idx) => (
              <div
                key={`empty-bait-${idx}`}
                aria-hidden="true"
                style={EMPTY_SLOT_STYLE}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default LureTray;
