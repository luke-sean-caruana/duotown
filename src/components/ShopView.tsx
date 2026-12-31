import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ShopViewProps } from '../types/components';
import type { ArtSpriteId, GachaPullResult, ShopItem } from '../types/game';
import type { HatId, RelicRodId } from '../expansion/types';
import { TIDE_CHART_BY_ID } from '../data/catalog';
import { RARITY_COLORS, RARITY_ORDER } from '../data/fish';
import { HAT_BY_ID, RELIC_ROD_BY_ID } from '../expansion/bossUnlocks';
import {
  EPIC_PITY_LIMIT,
  GACHA_PULL_COST_1,
  GACHA_PULL_COST_3,
  GACHA_RATES_TEXT,
  GOLD_PITY_LIMIT,
} from '../game/gacha';
import { ExpansionSprite } from './ExpansionSprite';
import { PixelSprite } from './PixelSprite';

export type UnlockedGearOffer =
  | { kind: 'hat'; id: HatId; price: number }
  | { kind: 'relic_rod'; id: RelicRodId; price: number };

export interface ExtendedShopViewProps extends ShopViewProps {
  marketNode?: ReactNode;
  unsoldFishCount?: number;
  gearOffer?: UnlockedGearOffer | null;
  gearOfferSold?: boolean;
  onBuyGearOffer?: () => void;
}

function resolveShopSpriteId(item: ShopItem): ArtSpriteId {
  if (item.kind === 'chart') {
    return TIDE_CHART_BY_ID[item.refId]?.spriteId ?? 'ui_chart_shoreline';
  }
  return item.refId as ArtSpriteId;
}

const KIND_LABELS: Record<ShopItem['kind'], string> = {
  lure: 'Lure',
  bait: 'Bait',
  chart: 'Tide Chart',
};

export function ShopView({
  run,
  meta,
  onBuyItem,
  onReroll,
  onPullGacha,
  onNextTide,
  marketNode,
  unsoldFishCount = 0,
  gearOffer,
  gearOfferSold = false,
  onBuyGearOffer,
}: ExtendedShopViewProps) {
  const [pullResults, setPullResults] = useState<GachaPullResult[] | null>(null);
  const [revealStage, setRevealStage] = useState<'cracking' | 'revealed'>('revealed');
  const revealedAtRef = useRef<number>(0);
  const [leftTab, setLeftTab] = useState<'shop' | 'market'>(
    unsoldFishCount > 0 && marketNode ? 'market' : 'shop',
  );
  const shop = run.shop;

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
    if (!pullResults) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        handleOverlayAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pullResults, handleOverlayAdvance]);

  const handlePull = (count: 1 | 3) => {
    const res = onPullGacha(count);
    if (res && res.length > 0) {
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
    }
  };

  const canReroll =
    shop !== null && (shop.freeRerolls > 0 || run.money >= shop.rerollCost);
  const canPull1 = run.pearls >= GACHA_PULL_COST_1;
  const canPull3 = run.pearls >= GACHA_PULL_COST_3;
  const epicPct = Math.min(100, (meta.epicPity / EPIC_PITY_LIMIT) * 100);
  const goldPct = Math.min(100, (meta.goldPity / GOLD_PITY_LIMIT) * 100);
  const hasGoldenCapsule = run.pendingTags.includes('mythic_capsule');
  const luresFull = run.lures.length >= run.lureSlots;

  const topPullRarity = pullResults
    ? pullResults.reduce((best, r) =>
        RARITY_ORDER.indexOf(r.rarity) > RARITY_ORDER.indexOf(best)
          ? r.rarity
          : best,
      pullResults[0].rarity)
    : 'common';
  const crackAccent = RARITY_COLORS[topPullRarity] ?? 'var(--gold)';

  return (
    <div
      data-tour="harbor-shop"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: 1480,
        margin: '0 auto',
        height: '100%',
        display: 'grid',
        gridTemplateColumns: '1.85fr 1fr',
        gap: 12,
        minHeight: 0,
      }}
    >
      {/* LEFT (~65%): Harbor Tackle Shop */}
      <div
        className="pixel-panel"
        style={{
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          minHeight: 0,
        }}
      >
        {/* Shop / Fish Market Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className={`pixel-btn ${leftTab === 'shop' ? 'pixel-btn-blue' : ''}`}
            onClick={() => setLeftTab('shop')}
            style={{ padding: '6px 12px', fontSize: 12, textTransform: 'none' }}
          >
            <PixelSprite id="ui_coin" size={16} />
            Tackle Shop
          </button>
          {marketNode && (
            <button
              type="button"
              className={`pixel-btn ${leftTab === 'market' ? 'pixel-btn-gold' : ''}`}
              onClick={() => setLeftTab('market')}
              style={{ padding: '6px 12px', fontSize: 12, textTransform: 'none' }}
            >
              <PixelSprite id="bass" size={16} />
              Fish Market {unsoldFishCount > 0 ? `(${unsoldFishCount})` : ''}
            </button>
          )}
        </div>

        {/* Left Main Area: Fish Market OR Tackle Shop Grid */}
        {leftTab === 'market' && marketNode ? (
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {marketNode}
          </div>
        ) : (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gridAutoRows: '1fr',
            gap: 10,
          }}
        >
          {(shop?.items ?? []).map((item) => {
            const isLureFull =
              item.kind === 'lure' && run.lures.length >= run.lureSlots;
            const isBaitFull =
              item.kind === 'bait' && run.baits.length >= run.baitSlots;
            const isFull = isLureFull || isBaitFull;
            const canAfford = run.money >= item.price;
            const disabled = item.sold || isFull || !canAfford;
            const rarityColor =
              RARITY_COLORS[item.rarity] ?? 'var(--rarity-common)';

            return (
              <div
                key={item.itemId}
                className={`pixel-panel-deep rarity-${item.rarity}`}
                style={{
                  padding: '10px 10px 8px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 6,
                  opacity: item.sold ? 0.45 : 1,
                  boxShadow: item.sold
                    ? undefined
                    : `inset 0 0 0 2px ${rarityColor}88`,
                }}
              >
                {/* Top row: kind + rarity/edition */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 4,
                  }}
                >
                  <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>
                    {KIND_LABELS[item.kind]}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {item.edition && item.edition !== 'standard' && (
                      <span className={`edition-tag edition-${item.edition}`}>
                        {item.edition}
                      </span>
                    )}
                    <span className="rarity-badge">{item.rarity}</span>
                  </div>
                </div>

                {/* Sprite + Name + 1-line Desc */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    textAlign: 'center',
                    gap: 4,
                  }}
                >
                  <PixelSprite
                    id={resolveShopSpriteId(item)}
                    size={44}
                    edition={item.edition}
                  />
                  <div
                    className="font-display"
                    style={{
                      fontSize: 12,
                      color: 'var(--text-main)',
                      lineHeight: 1.2,
                    }}
                  >
                    {item.name}
                  </div>
                  <div
                    style={{
                      fontSize: 16,
                      color: 'var(--text-muted)',
                      lineHeight: 1.12,
                    }}
                  >
                    {item.shortDesc}
                  </div>
                </div>

                {/* Buy Button */}
                <button
                  type="button"
                  className={`pixel-btn ${!disabled ? 'pixel-btn-gold' : ''}`}
                  disabled={disabled}
                  onClick={() => onBuyItem(item.itemId)}
                  style={{
                    width: '100%',
                    padding: '6px 8px',
                    fontSize: 12,
                    textTransform: 'none',
                  }}
                >
                  {item.sold ? (
                    'Sold'
                  ) : isFull ? (
                    'Full'
                  ) : (
                    <>
                      <PixelSprite id="ui_coin" size={14} />${item.price}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Random Unlocked Boss Gear Trade-Off Offer */}
        {gearOffer && onBuyGearOffer && (() => {
          const def =
            gearOffer.kind === 'hat'
              ? HAT_BY_ID[gearOffer.id]
              : RELIC_ROD_BY_ID[gearOffer.id];
          const canBuyGear = !gearOfferSold && run.money >= gearOffer.price;
          return (
            <div
              className="pixel-panel-deep"
              style={{
                padding: '8px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                boxShadow: 'inset 0 0 0 2px var(--gold)',
                opacity: gearOfferSold ? 0.5 : 1,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <ExpansionSprite id={gearOffer.id} size={36} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="rarity-badge" style={{ background: 'var(--gold)', color: '#1e1200' }}>
                      {gearOffer.kind === 'hat' ? 'Boss Hat' : 'Relic Rod'}
                    </span>
                    <span className="font-display" style={{ fontSize: 12 }}>{def.name}</span>
                  </div>
                  <div style={{ fontSize: 15, color: 'var(--emerald)' }}>
                    + {def.upside}
                  </div>
                  <div style={{ fontSize: 15, color: '#ff9aa4' }}>
                    - {def.tradeoff}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={`pixel-btn ${canBuyGear ? 'pixel-btn-gold' : ''}`}
                disabled={!canBuyGear}
                onClick={onBuyGearOffer}
                style={{ padding: '6px 12px', fontSize: 11, flexShrink: 0, textTransform: 'none' }}
              >
                {gearOfferSold ? 'Equipped' : `Swap $${gearOffer.price}`}
              </button>
            </div>
          );
        })()}
        </div>
        )}

        {/* Bottom Action Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: leftTab === 'market' ? 'flex-end' : 'space-between',
            gap: 10,
            paddingTop: 4,
            borderTop: '2px solid var(--border-pixel-dark)',
          }}
        >
          {leftTab !== 'market' && (
            <button
              type="button"
              className="pixel-btn pixel-btn-blue"
              disabled={!canReroll}
              onClick={onReroll}
              style={{ minWidth: 164, textTransform: 'none' }}
            >
              {shop && shop.freeRerolls > 0
                ? `Reroll (Free ×${shop.freeRerolls})`
                : `Reroll ($${shop?.rerollCost ?? 0})`}
            </button>
          )}

          <button
            type="button"
            className="pixel-btn pixel-btn-primary"
            onClick={onNextTide}
            style={{ minWidth: 184, fontSize: 14, textTransform: 'none' }}
          >
            Next Tide →
          </button>
        </div>
      </div>

      {/* RIGHT (~35%): Gacha Capsule Dispenser */}
      <div
        className="pixel-panel-warm"
        style={{
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          minHeight: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <h2
            className="font-display"
            style={{ fontSize: 14, color: 'var(--gold)' }}
          >
            Capsule Machine
          </h2>
          <span
            className="font-display"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 14,
              color: 'var(--pearl)',
            }}
          >
            <PixelSprite id="ui_pearl" size={18} />
            {run.pearls}
          </span>
        </div>

        {/* Capsule Showcase */}
        <div
          className="pixel-panel-deep"
          style={{
            padding: '14px 10px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            background: '#1c120d',
            boxShadow: 'inset 0 0 0 2px #5c3a21',
          }}
        >
          <div className="anim-float">
            <PixelSprite id="ui_capsule_mythic" size={64} />
          </div>

          {hasGoldenCapsule && (
            <span
              className="rarity-badge"
              style={{
                background: 'var(--gold)',
                color: '#1e1200',
                textTransform: 'none',
              }}
            >
              Golden Capsule Ready
            </span>
          )}

          {shop?.nextCapsuleEdition && (
            <span className={`edition-tag edition-${shop.nextCapsuleEdition}`}>
              Next Pull: {shop.nextCapsuleEdition}
            </span>
          )}

          {/* Pool Info Strip */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              flexWrap: 'wrap',
              gap: '4px 12px',
              fontSize: 15,
              color: '#f4e6d4',
            }}
          >
            <span>Lure 45%</span>
            <span>Fish 35%</span>
            <span>Bait 20%</span>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '4px 10px',
              fontSize: 14,
              color: '#e6d3bd',
              textAlign: 'center',
              lineHeight: 1.2,
            }}
          >
            {GACHA_RATES_TEXT.map((entry) => (
              <span key={entry.rarity} style={{ color: RARITY_COLORS[entry.rarity] }}>
                {entry.rarity.slice(0, 3).toUpperCase()} {entry.pct}
              </span>
            ))}
          </div>
        </div>

        {/* Hard Pity Meters */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 16,
                color: '#f4e6d4',
              }}
            >
              <span>Epic+ Pity</span>
              <span className="font-display" style={{ fontSize: 11, color: 'var(--rarity-epic)' }}>
                {meta.epicPity}/{EPIC_PITY_LIMIT}
              </span>
            </div>
            <div
              style={{
                height: 10,
                background: '#160d08',
                border: '2px solid #070e16',
              }}
            >
              <div
                style={{
                  width: `${epicPct}%`,
                  height: '100%',
                  background: 'var(--rarity-epic)',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 16,
                color: '#f4e6d4',
              }}
            >
              <span>Gold+ Pity</span>
              <span className="font-display" style={{ fontSize: 11, color: 'var(--gold)' }}>
                {meta.goldPity}/{GOLD_PITY_LIMIT}
              </span>
            </div>
            <div
              style={{
                height: 10,
                background: '#160d08',
                border: '2px solid #070e16',
              }}
            >
              <div
                style={{
                  width: `${goldPct}%`,
                  height: '100%',
                  background: 'var(--gold)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Pull Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            className="pixel-btn pixel-btn-pearl"
            disabled={!canPull1}
            onClick={() => handlePull(1)}
            style={{ width: '100%', padding: '10px 12px', textTransform: 'none' }}
          >
            <span>Pull ×1</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <PixelSprite id="ui_pearl" size={15} />
              {GACHA_PULL_COST_1}
            </span>
          </button>

          <button
            type="button"
            className="pixel-btn pixel-btn-gold"
            disabled={!canPull3}
            onClick={() => handlePull(3)}
            style={{ width: '100%', padding: '10px 12px', textTransform: 'none' }}
          >
            <span>Frenzy ×3</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <PixelSprite id="ui_pearl" size={15} />
              {GACHA_PULL_COST_3}
            </span>
          </button>

          <div
            style={{
              textAlign: 'center',
              fontSize: 15,
              color: '#e6d3bd',
              lineHeight: 1.2,
            }}
          >
            Frenzy ×3: Rare+ guaranteed
          </div>

          {luresFull && (
            <div
              style={{
                textAlign: 'center',
                fontSize: 15,
                color: 'var(--gold)',
                lineHeight: 1.2,
              }}
            >
              Lure slots full (excess sells)
            </div>
          )}
        </div>
      </div>

      {/* Inline Capsule Crack Reveal Overlay (contained in Shop stage) */}
      {pullResults && (
        <div
          onClick={handleOverlayAdvance}
          role="dialog"
          aria-label="Capsule pull results"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 40,
            background: 'rgba(7, 14, 22, 0.88)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            padding: 20,
            cursor: 'pointer',
          }}
        >
          {revealStage === 'cracking' ? (
            <div
              className="pixel-panel anim-shake"
              style={{
                padding: '26px 34px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 14,
                boxShadow: `inset 0 0 0 3px ${crackAccent}, 0 8px 0 rgba(0,0,0,0.65)`,
              }}
            >
              <PixelSprite id="ui_capsule_mythic" size={96} />
              <div
                className="font-display"
                style={{ fontSize: 16, color: crackAccent }}
              >
                Cracking capsule...
              </div>
              <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>
                Click or press Space to skip
              </span>
            </div>
          ) : (
            <>
              <div
                className="font-display"
                style={{
                  fontSize: 20,
                  color: 'var(--gold)',
                  textShadow: '0 3px 0 rgba(0,0,0,0.6)',
                }}
              >
                Capsule Opened
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'stretch',
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                  gap: 14,
                  maxWidth: '100%',
                }}
              >
                {pullResults.map((res, idx) => {
                  const rColor = RARITY_COLORS[res.rarity] ?? 'var(--rarity-common)';
                  return (
                    <div
                      key={`${res.itemId}-${idx}`}
                      className={`pixel-panel anim-step-pop rarity-${res.rarity}`}
                      style={{
                        width: 210,
                        padding: '14px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        textAlign: 'center',
                        gap: 8,
                        boxShadow: `inset 0 0 0 3px ${rColor}, 0 6px 0 rgba(0,0,0,0.6)`,
                        animationDelay: `${idx * 150}ms`,
                        animationFillMode: 'backwards',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
                        <span className="rarity-badge">{res.rarity}</span>
                        {res.edition && res.edition !== 'standard' && (
                          <span className={`edition-tag edition-${res.edition}`}>
                            {res.edition}
                          </span>
                        )}
                        {res.isNew && (
                          <span
                            className="rarity-badge"
                            style={{ background: 'var(--gold)', color: '#1b1100', textTransform: 'none' }}
                          >
                            New
                          </span>
                        )}
                        {res.newStarRank !== undefined && (
                          <span
                            className="rarity-badge"
                            style={{ background: 'var(--emerald)', color: '#052112', textTransform: 'none' }}
                          >
                            ★{res.newStarRank} Up
                          </span>
                        )}
                      </div>

                      <PixelSprite
                        id={res.itemId as ArtSpriteId}
                        size={68}
                        animate={res.kind === 'specimen'}
                        edition={res.edition}
                      />

                      <div
                        className="font-display"
                        style={{ fontSize: 13, color: 'var(--text-main)' }}
                      >
                        {res.title}
                      </div>
                      <div style={{ fontSize: 16, color: 'var(--text-muted)' }}>
                        {res.subtitle}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOverlayAdvance();
                }}
                style={{ minWidth: 160, textTransform: 'none' }}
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

export default ShopView;
