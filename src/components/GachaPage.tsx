import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { GachaPageProps } from '../types/components';
import type { GachaPullResult } from '../types/game';
import { FISH_LIST, RARITY_COLORS, RARITY_ORDER } from '../data/fish';
import {
  CHARM_LIST,
  EPIC_PITY_LIMIT,
  GACHA_PULL_COST_1,
  GACHA_PULL_COST_3,
  GACHA_RATES_TEXT,
  GOLD_PITY_LIMIT,
} from '../game/gacha';
import { PixelSprite } from './PixelSprite';

const POOL_ODDS = [
  { label: 'Fish', pct: '70%' },
  { label: 'Charm', pct: '30%' },
];

const PULL_BUTTON_STYLE: CSSProperties = {
  width: '100%',
  padding: '0.65rem 0.85rem',
  fontSize: '0.8125rem',
  justifyContent: 'space-between',
};

const headingShadow =
  '0 2px 0 #070e16, 0 -1px 0 #070e16, 2px 0 0 #070e16, -2px 0 0 #070e16';

function PullCost({ cost }: { cost: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <PixelSprite id="ui_pearl" size={16} />
      {cost}
    </span>
  );
}

function OddsRow({ label, pct, color }: { label: string; pct: string; color?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, color }}>
      <span style={{ textTransform: 'capitalize' }}>{label}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{pct}</span>
    </div>
  );
}

function PityMeter({
  label,
  value,
  limit,
  color,
}: {
  label: string;
  value: number;
  limit: number;
  color: string;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 8,
          fontSize: '1rem',
          color: 'var(--text-main)',
        }}
      >
        <span>{label}</span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {value}/{limit}
        </span>
      </div>
      <div style={{ height: 6, background: 'var(--border-pixel-dark)' }}>
        <div
          style={{
            width: `${Math.min(100, (value / limit) * 100)}%`,
            height: '100%',
            background: color,
          }}
        />
      </div>
    </div>
  );
}

export function GachaPage({
  meta,
  onPullGacha,
  onOpenAquarium,
  onBack,
}: GachaPageProps) {
  const [pullResults, setPullResults] = useState<GachaPullResult[] | null>(null);
  const [revealStage, setRevealStage] = useState<'cracking' | 'revealed'>('revealed');
  const revealedAtRef = useRef<number>(0);

  const handleOverlayAdvance = useCallback(() => {
    if (revealStage === 'cracking') {
      setRevealStage('revealed');
      revealedAtRef.current = Date.now();
      return;
    }
    const minGuardMs = (pullResults?.length ?? 1) > 1 ? 450 : 250;
    if (Date.now() - revealedAtRef.current < minGuardMs) return;
    setPullResults(null);
  }, [revealStage, pullResults]);

  useEffect(() => {
    if (!pullResults || revealStage !== 'cracking') return;
    const timer = window.setTimeout(() => {
      setRevealStage('revealed');
      revealedAtRef.current = Date.now();
    }, 480);
    return () => window.clearTimeout(timer);
  }, [pullResults, revealStage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (pullResults) {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
          e.preventDefault();
          handleOverlayAdvance();
        }
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pullResults, handleOverlayAdvance, onBack]);

  const handlePull = (count: 1 | 3) => {
    const res = onPullGacha(count);
    if (!res || res.length === 0) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    setPullResults(res);
    if (reducedMotion) {
      setRevealStage('revealed');
      revealedAtRef.current = Date.now();
    } else {
      setRevealStage('cracking');
    }
  };

  const canPull1 = meta.pearls >= GACHA_PULL_COST_1;
  const canPull3 = meta.pearls >= GACHA_PULL_COST_3;
  const caughtCount = Object.keys(meta.collection).length;
  const topPullRarity = pullResults
    ? pullResults.reduce(
        (best, r) =>
          RARITY_ORDER.indexOf(r.rarity) > RARITY_ORDER.indexOf(best)
            ? r.rarity
            : best,
        pullResults[0].rarity,
      )
    : 'common';
  const crackAccent = RARITY_COLORS[topPullRarity] ?? 'var(--gold)';

  return (
    <div
      className="pixel-scroll"
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '1rem 1.5rem',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: 'min(76rem, 94%)',
          margin: 'auto 0',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <div style={{ justifySelf: 'start' }}>
            <button
              type="button"
              className="pixel-btn"
              onClick={onBack}
              style={{ padding: '0.55rem 1.05rem', fontSize: '0.78rem' }}
            >
              Back
            </button>
          </div>

          <h1
            className="font-display"
            style={{
              fontSize: '1.45rem',
              color: 'var(--gold)',
              letterSpacing: '0.06em',
              textAlign: 'center',
              textShadow: headingShadow,
            }}
          >
            Harbor Gacha
          </h1>

          <div
            style={{
              justifySelf: 'end',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
            }}
          >
            <div
              className="pixel-surface"
              aria-label={`${meta.pearls} Pearls banked`}
              style={{
                padding: '0.35rem 0.7rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}
            >
              <PixelSprite id="ui_pearl" size={18} />
              <span
                className="font-display"
                style={{
                  fontSize: '0.9rem',
                  color: 'var(--pearl)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {meta.pearls}
              </span>
            </div>

            <button
              type="button"
              className="pixel-btn"
              onClick={onOpenAquarium}
              style={{ padding: '0.55rem 0.9rem', fontSize: '0.75rem' }}
            >
              Aquarium
            </button>
          </div>
        </div>

        {/* Two-column body */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.05fr) minmax(0, 1.25fr)',
            gap: '0.95rem',
            alignItems: 'start',
          }}
        >
          {/* Left: Pull Station */}
          <div
            className="pixel-panel-warm"
            style={{
              padding: '1rem 1.15rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.45rem',
              }}
            >
              <PixelSprite id="ui_pearl" size={64} />
              {meta.goldenTickets > 0 && (
                <div
                  className="font-display"
                  style={{ fontSize: '0.8125rem', color: 'var(--gold)' }}
                >
                  Golden Pull ready ({meta.goldenTickets})
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                disabled={!canPull1}
                aria-label={`Pull one for ${GACHA_PULL_COST_1} Pearls`}
                onClick={() => handlePull(1)}
                style={PULL_BUTTON_STYLE}
              >
                Pull ×1
                <PullCost cost={GACHA_PULL_COST_1} />
              </button>
              <button
                type="button"
                className="pixel-btn"
                disabled={!canPull3}
                aria-label={`Pull three for ${GACHA_PULL_COST_3} Pearls`}
                onClick={() => handlePull(3)}
                style={PULL_BUTTON_STYLE}
              >
                Pull ×3
                <PullCost cost={GACHA_PULL_COST_3} />
              </button>
              <div style={{ fontSize: '1rem', color: '#f4e6d4', textAlign: 'center' }}>
                Pull ×3 guarantees Rare or better
              </div>
            </div>

            <div
              className="pixel-surface"
              style={{
                padding: '0.65rem 0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
              }}
            >
              <PityMeter
                label="Guaranteed Epic+"
                value={meta.epicPity}
                limit={EPIC_PITY_LIMIT}
                color="var(--rarity-epic)"
              />
              <PityMeter
                label="Guaranteed Legendary+"
                value={meta.goldPity}
                limit={GOLD_PITY_LIMIT}
                color="var(--gold)"
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)',
                gap: '1.1rem',
                fontSize: '1rem',
                color: '#f4e6d4',
                marginTop: 'auto',
              }}
            >
              <div>
                {POOL_ODDS.map((entry) => (
                  <OddsRow key={entry.label} label={entry.label} pct={entry.pct} />
                ))}
              </div>
              <div>
                {GACHA_RATES_TEXT.map((entry) => (
                  <OddsRow
                    key={entry.rarity}
                    label={entry.rarity}
                    pct={entry.pct}
                    color={RARITY_COLORS[entry.rarity]}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right: Harbor Charms */}
          <div
            className="pixel-panel"
            style={{
              padding: '1rem 1.15rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.8rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <h2
                className="font-display"
                style={{ fontSize: '0.95rem', color: 'var(--text-main)' }}
              >
                Harbor Charms
              </h2>
              <span
                style={{
                  fontSize: '1.05rem',
                  color: 'var(--text-muted)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {caughtCount}/{FISH_LIST.length} species
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '0.6rem',
              }}
            >
              {CHARM_LIST.map((charm) => {
                const rank = Math.min(charm.maxRank, Math.max(0, meta.charms?.[charm.id] ?? 0));
                const owned = rank > 0;
                const maxed = rank >= charm.maxRank;
                return (
                  <div
                    key={charm.id}
                    className="pixel-surface"
                    style={{
                      padding: '0.6rem 0.7rem',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.65rem',
                      borderColor: maxed ? 'var(--gold)' : undefined,
                    }}
                  >
                    <div
                      style={{
                        flexShrink: 0,
                        lineHeight: 0,
                        filter: owned ? undefined : 'brightness(0) invert(0.55)',
                      }}
                    >
                      <PixelSprite id={charm.spriteId} size={36} alt={charm.name} />
                    </div>

                    <div
                      style={{
                        minWidth: 0,
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.18rem',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'baseline',
                          justifyContent: 'space-between',
                          gap: '0.35rem',
                        }}
                      >
                        <span
                          className="font-display"
                          style={{
                            fontSize: '0.75rem',
                            color: owned ? 'var(--text-main)' : 'var(--text-muted)',
                            lineHeight: 1.2,
                          }}
                        >
                          {charm.name}
                        </span>
                        <span
                          style={{
                            fontSize: '0.92rem',
                            color: maxed ? 'var(--gold)' : 'var(--text-muted)',
                            flexShrink: 0,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {maxed ? 'Max' : `Rank ${rank}/${charm.maxRank}`}
                        </span>
                      </div>

                      <span
                        style={{
                          fontSize: '0.92rem',
                          color: RARITY_COLORS[charm.rarity],
                          textTransform: 'capitalize',
                        }}
                      >
                        {charm.rarity}
                      </span>

                      <span
                        style={{
                          fontSize: '0.98rem',
                          color: owned ? 'var(--emerald)' : 'var(--text-muted)',
                          lineHeight: 1.15,
                        }}
                      >
                        {owned ? charm.activeDesc(rank) : charm.shortDesc}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Pull reveal overlay */}
      {pullResults && (
        <div
          className="pixel-scroll"
          onClick={handleOverlayAdvance}
          role="dialog"
          aria-modal="true"
          aria-label="Gacha pull results"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 700,
            background: 'rgba(7, 14, 22, 0.92)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'safe center',
            gap: '1rem',
            padding: '1.25rem',
            cursor: 'pointer',
          }}
        >
          {revealStage === 'cracking' ? (
            <div
              className="anim-shake"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.85rem',
              }}
            >
              <PixelSprite id="ui_pearl" size={88} />
              <div
                className="font-display"
                style={{ fontSize: '1rem', color: crackAccent }}
              >
                Opening pull
              </div>
              <span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>
                Click or press Space to skip
              </span>
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'stretch',
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                  gap: '0.9rem',
                  maxWidth: '100%',
                }}
              >
                {pullResults.map((res, idx) => (
                  <div
                    key={`${res.itemId}-${idx}`}
                    className={`pixel-panel anim-step-pop rarity-${res.rarity}`}
                    style={{
                      width: '13.5rem',
                      padding: '0.9rem 0.75rem',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      textAlign: 'center',
                      gap: '0.5rem',
                      boxShadow: `inset 0 0 0 2px ${RARITY_COLORS[res.rarity] ?? 'var(--rarity-common)'}`,
                      animationDelay: `${idx * 150}ms`,
                      animationFillMode: 'backwards',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        gap: '0.3rem',
                        flexWrap: 'wrap',
                        justifyContent: 'center',
                      }}
                    >
                      <span className="rarity-badge">{res.rarity}</span>
                      {res.isNew && (
                        <span
                          className="rarity-badge"
                          style={{ background: 'var(--gold)', color: '#1b1100' }}
                        >
                          New
                        </span>
                      )}
                      {res.newStarRank !== undefined && (
                        <span
                          className="rarity-badge"
                          style={{ background: 'var(--emerald)', color: '#052112' }}
                        >
                          Star {res.newStarRank}
                        </span>
                      )}
                      {res.newCharmRank !== undefined && (
                        <span
                          className="rarity-badge"
                          style={{ background: 'var(--emerald)', color: '#052112' }}
                        >
                          Rank {res.newCharmRank}
                        </span>
                      )}
                      {res.pearlRebate !== undefined && (
                        <span
                          className="rarity-badge"
                          style={{ background: 'var(--pearl)', color: '#190524' }}
                        >
                          +{res.pearlRebate} {res.pearlRebate === 1 ? 'Pearl' : 'Pearls'}
                        </span>
                      )}
                    </div>
                    <PixelSprite
                      id={res.spriteId}
                      size={68}
                      animate={res.kind === 'specimen'}
                    />
                    <div className="font-display" style={{ fontSize: '0.875rem' }}>
                      {res.title}
                    </div>
                    <div style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>
                      {res.subtitle}
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOverlayAdvance();
                }}
                style={{ minWidth: '10rem', fontSize: '0.875rem', flexShrink: 0 }}
              >
                Collect
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default GachaPage;
