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
        height: 126,
        padding: '6px 10px',
        display: 'flex',
        alignItems: 'center',
        position: 'relative',
        zIndex: 30,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 1520,
          height: '100%',
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
      {/* Left: Lure (Joker) Slots */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <div
          style={{
            width: 50,
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <span className="font-display" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
            Lures
          </span>
          <span
            className="font-display"
            style={{
              fontSize: 13,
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
            gap: 8,
            flex: 1,
            minWidth: 0,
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
                  setActiveLureId((prev) => (prev === lure.instanceId ? null : prev))
                }
                onFocus={() => setActiveLureId(lure.instanceId)}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    setActiveLureId((prev) => (prev === lure.instanceId ? null : prev));
                  }
                }}
                style={{
                  flexShrink: 0,
                  padding: '5px 4px',
                }}
              >
                {/* Reorder arrows on hover/focus */}
                {isActive && run.lures.length > 1 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 3,
                      left: 3,
                      right: 3,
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
                        width: 18,
                        height: 18,
                        background: 'var(--bg-panel-deep)',
                        color: canMoveLeft ? 'var(--text-main)' : 'var(--text-dim)',
                        border: '2px solid var(--border-pixel-dark)',
                        fontFamily: 'var(--font-display)',
                        fontSize: 10,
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
                        width: 18,
                        height: 18,
                        background: 'var(--bg-panel-deep)',
                        color: canMoveRight ? 'var(--text-main)' : 'var(--text-dim)',
                        border: '2px solid var(--border-pixel-dark)',
                        fontFamily: 'var(--font-display)',
                        fontSize: 10,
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
                      top: -7,
                      right: -4,
                      fontSize: 9,
                      padding: '1px 4px',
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
                <div style={{ marginTop: 2, lineHeight: 0 }}>
                  <PixelSprite
                    id={lure.id}
                    size={42}
                    edition={lure.edition}
                    alt={def.name}
                  />
                </div>

                {/* Short name */}
                <div
                  style={{
                    fontSize: 14,
                    lineHeight: 1.05,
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
                      fontSize: 11,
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
                      padding: '2px 4px',
                      background: 'var(--gold-dark)',
                      color: '#fff8dc',
                      border: '2px solid var(--border-pixel-dark)',
                      fontFamily: 'var(--font-display)',
                      fontSize: 9,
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
                      top: 'calc(100% + 8px)',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      width: 220,
                      padding: '8px 10px',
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
                        gap: 6,
                      }}
                    >
                      <span className="font-display" style={{ fontSize: 11, color: 'var(--text-main)' }}>
                        {def.name}
                      </span>
                      <span className={`rarity-badge rarity-${def.rarity}`}>{def.rarity}</span>
                    </div>

                    {lure.edition !== 'standard' && (
                      <div style={{ marginTop: 4 }}>
                        <span className={`edition-tag edition-${lure.edition}`}>
                          {EDITION_LABELS[lure.edition]}
                        </span>
                      </div>
                    )}

                    <div
                      style={{
                        fontSize: 16,
                        color: 'var(--text-muted)',
                        marginTop: 5,
                        lineHeight: 1.15,
                      }}
                    >
                      {def.shortDesc}
                    </div>

                    {targetHint && (
                      <div style={{ fontSize: 15, color: 'var(--emerald)', marginTop: 4 }}>
                        {targetHint}
                      </div>
                    )}

                    {scalingText && (
                      <div style={{ fontSize: 15, color: 'var(--gold)', marginTop: 4 }}>
                        Current bonus: {scalingText}
                      </div>
                    )}

                    <div style={{ fontSize: 14, color: 'var(--text-dim)', marginTop: 4 }}>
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
              style={{
                width: 96,
                height: 112,
                flexShrink: 0,
                background: 'rgba(11, 22, 34, 0.55)',
                border: '2px dashed rgba(52, 78, 105, 0.65)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-dim)',
                fontSize: 15,
              }}
            >
              Lure slot
            </div>
          ))}
        </div>
      </div>

      {/* Divider */}
      <div
        aria-hidden="true"
        style={{
          width: 2,
          height: 92,
          background: 'rgba(52, 78, 105, 0.55)',
          flexShrink: 0,
        }}
      />

      {/* Right: Consumable Bait Slots */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: 46,
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <span className="font-display" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
            Baits
          </span>
          <span
            className="font-display"
            style={{
              fontSize: 13,
              color: 'var(--text-main)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {run.baits.length}/{run.baitSlots}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
                    setActiveBaitIdx((prev) => (prev === slotIdx ? null : prev));
                  }
                }}
                onClick={() => {
                  if (canUseBait) onUseBait(slotIdx);
                }}
                style={{
                  flexShrink: 0,
                  padding: '5px 4px',
                  cursor: canUseBait ? 'pointer' : 'default',
                }}
              >
                {matched && (
                  <span
                    className="font-display"
                    style={{
                      position: 'absolute',
                      top: -7,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      fontSize: 8,
                      padding: '1px 5px',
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

                <div style={{ marginTop: 2, lineHeight: 0 }}>
                  <PixelSprite id={baitId} size={38} alt={bait.name} />
                </div>

                <div
                  style={{
                    fontSize: 14,
                    lineHeight: 1.05,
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

                {canUseBait ? (
                  <button
                    type="button"
                    className="pixel-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUseBait(slotIdx);
                    }}
                    style={{
                      width: '100%',
                      padding: '2px 4px',
                      fontSize: 9,
                      lineHeight: 1.1,
                      textTransform: 'none',
                    }}
                  >
                    Use
                  </button>
                ) : (
                  <span style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.1 }}>
                    Ready
                  </span>
                )}

                {isHovered && (
                  <div
                    role="tooltip"
                    className="pixel-panel"
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      right: 0,
                      width: 220,
                      padding: '8px 10px',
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
                        gap: 6,
                      }}
                    >
                      <span className="font-display" style={{ fontSize: 11, color: 'var(--text-main)' }}>
                        {bait.name}
                      </span>
                      <span className={`rarity-badge rarity-${bait.rarity}`}>{bait.rarity}</span>
                    </div>

                    <div
                      style={{
                        fontSize: 16,
                        color: 'var(--text-muted)',
                        marginTop: 5,
                        lineHeight: 1.15,
                      }}
                    >
                      {bait.shortDesc}
                    </div>

                    {matched && (
                      <div style={{ fontSize: 15, color: 'var(--gold)', marginTop: 4 }}>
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
              style={{
                width: 96,
                height: 112,
                flexShrink: 0,
                background: 'rgba(11, 22, 34, 0.55)',
                border: '2px dashed rgba(52, 78, 105, 0.65)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-dim)',
                fontSize: 15,
              }}
            >
              Bait slot
            </div>
          ))}
        </div>
      </div>
      </div>
    </section>
  );
}

export default LureTray;
