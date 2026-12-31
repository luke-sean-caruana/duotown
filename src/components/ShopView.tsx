import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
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

const POOL_ODDS = [
  { label: 'Lure', pct: '45%' },
  { label: 'Fish', pct: '35%' },
  { label: 'Bait', pct: '20%' },
];

const PULL_BUTTON_STYLE: CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  fontSize: '0.8125rem',
  justifyContent: 'space-between',
};

function tabStyle(active: boolean): CSSProperties {
  return {
    padding: '6px 12px',
    fontSize: '0.8125rem',
    color: active ? 'var(--gold)' : 'var(--text-main)',
    borderColor: active ? 'var(--gold)' : undefined,
  };
}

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
      <span>{pct}</span>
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
        <span>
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

  const showMarket = leftTab === 'market' && Boolean(marketNode);
  // Sell All is the primary action while the market still holds unsold fish.
  const nextTideIsPrimary = !showMarket || unsoldFishCount === 0;
  const gearDef = gearOffer
    ? gearOffer.kind === 'hat'
      ? HAT_BY_ID[gearOffer.id]
      : RELIC_ROD_BY_ID[gearOffer.id]
    : null;
  const canBuyGear =
    Boolean(gearOffer) && !gearOfferSold && run.money >= (gearOffer?.price ?? 0);

  return (
    <div
      data-tour="harbor-shop"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: '82rem',
        margin: '0 auto',
        height: '100%',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1.85fr) minmax(0, 1fr)',
        gridTemplateRows: 'minmax(0, 1fr)',
        alignItems: 'start',
        gap: 12,
        minHeight: 0,
      }}
    >
      {/* Tackle Shop and Fish Market */}
      <div
        className="pixel-panel"
        style={{
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          minHeight: 0,
          maxHeight: '100%',
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
          <button
            type="button"
            className="pixel-btn"
            aria-pressed={!showMarket}
            onClick={() => setLeftTab('shop')}
            style={tabStyle(!showMarket)}
          >
            Tackle Shop
          </button>
          {marketNode && (
            <button
              type="button"
              className="pixel-btn"
              aria-pressed={showMarket}
              onClick={() => setLeftTab('market')}
              style={tabStyle(showMarket)}
            >
              Fish Market{unsoldFishCount > 0 ? ` (${unsoldFishCount})` : ''}
            </button>
          )}
        </div>

        {showMarket ? (
          <div style={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            {marketNode}
          </div>
        ) : (
          <div
            className="pixel-scroll"
            style={{
              minHeight: 0,
              padding: 4,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 10,
                flexShrink: 0,
              }}
            >
              {(shop?.items ?? []).map((item) => {
                const isLureFull = item.kind === 'lure' && luresFull;
                const isBaitFull =
                  item.kind === 'bait' && run.baits.length >= run.baitSlots;
                const isFull = isLureFull || isBaitFull;
                const canAfford = run.money >= item.price;
                const disabled = item.sold || isFull || !canAfford;

                return (
                  <div
                    key={item.itemId}
                    className="pixel-surface"
                    style={{
                      padding: 10,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      textAlign: 'center',
                      gap: 6,
                      opacity: item.sold ? 0.5 : 1,
                    }}
                  >
                    <PixelSprite
                      id={resolveShopSpriteId(item)}
                      size={44}
                      edition={item.edition}
                    />
                    <div
                      className="font-display"
                      style={{ fontSize: '0.8125rem', lineHeight: 1.2 }}
                    >
                      {item.name}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexWrap: 'wrap',
                        gap: '2px 6px',
                        fontSize: '1rem',
                        color: RARITY_COLORS[item.rarity] ?? 'var(--rarity-common)',
                      }}
                    >
                      <span>
                        <span style={{ textTransform: 'capitalize' }}>{item.rarity}</span>{' '}
                        {KIND_LABELS[item.kind]}
                      </span>
                      {item.edition && item.edition !== 'standard' && (
                        <span className={`edition-tag edition-${item.edition}`}>
                          {item.edition}
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: '1rem',
                        color: 'var(--text-muted)',
                        lineHeight: 1.15,
                      }}
                    >
                      {item.shortDesc}
                    </div>
                    <button
                      type="button"
                      className="pixel-btn"
                      disabled={disabled}
                      aria-label={
                        item.sold
                          ? `${item.name} sold`
                          : isFull
                            ? `${item.name}, slots full`
                            : `Buy ${item.name} for $${item.price}`
                      }
                      onClick={() => onBuyItem(item.itemId)}
                      style={{
                        width: '100%',
                        marginTop: 'auto',
                        padding: '6px 8px',
                        fontSize: '0.75rem',
                        color: disabled ? undefined : 'var(--gold)',
                      }}
                    >
                      {item.sold ? 'Sold' : isFull ? 'Slots full' : `Buy $${item.price}`}
                    </button>
                  </div>
                );
              })}
            </div>

            {gearOffer && gearDef && onBuyGearOffer && (
              <div
                className="pixel-surface"
                style={{
                  padding: '8px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flexShrink: 0,
                  opacity: gearOfferSold ? 0.6 : 1,
                }}
              >
                <ExpansionSprite id={gearOffer.id} size={36} />
                <div style={{ flex: 1, minWidth: 0, fontSize: '1rem' }}>
                  <div
                    className="font-display"
                    style={{ fontSize: '0.8125rem', marginBottom: 2 }}
                  >
                    {gearDef.name}
                  </div>
                  <div style={{ color: 'var(--emerald)' }}>{gearDef.upside}</div>
                  <div style={{ color: '#ff9aa4' }}>{gearDef.tradeoff}</div>
                </div>
                <button
                  type="button"
                  className="pixel-btn"
                  disabled={!canBuyGear}
                  title={
                    gearOffer.kind === 'hat'
                      ? 'Replaces your current hat'
                      : 'Replaces your current rod'
                  }
                  onClick={onBuyGearOffer}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.75rem',
                    flexShrink: 0,
                    color: canBuyGear ? 'var(--gold)' : undefined,
                  }}
                >
                  {gearOfferSold ? 'Equipped' : `Swap $${gearOffer.price}`}
                </button>
              </div>
            )}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
            gap: 10,
            flexShrink: 0,
          }}
        >
          {!showMarket && (
            <button
              type="button"
              className="pixel-btn"
              disabled={!canReroll}
              onClick={onReroll}
              style={{ marginRight: 'auto', fontSize: '0.8125rem' }}
            >
              {shop && shop.freeRerolls > 0
                ? `Reroll (${shop.freeRerolls} free)`
                : `Reroll $${shop?.rerollCost ?? 0}`}
            </button>
          )}
          <button
            type="button"
            className={`pixel-btn ${nextTideIsPrimary ? 'pixel-btn-primary' : ''}`}
            onClick={onNextTide}
            style={{ minWidth: '11rem', fontSize: '0.875rem' }}
          >
            Next Tide
          </button>
        </div>
      </div>

      {/* Capsule Machine */}
      <div
        className="pixel-panel-warm pixel-scroll"
        style={{
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-start',
          gap: 12,
          minHeight: 0,
          maxHeight: '100%',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <h2
            className="font-display"
            style={{ fontSize: '0.9375rem', color: 'var(--gold)' }}
          >
            Capsule Machine
          </h2>
          <span
            className="font-display"
            aria-label={`${run.pearls} Pearls`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: '0.9375rem',
              color: 'var(--text-main)',
            }}
          >
            <PixelSprite id="ui_pearl" size={18} />
            {run.pearls}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <PixelSprite id="ui_capsule_mythic" size={56} />
          {hasGoldenCapsule && (
            <span
              className="font-display"
              style={{ fontSize: '0.8125rem', color: 'var(--gold)' }}
            >
              Golden Capsule Ready
            </span>
          )}
          {shop?.nextCapsuleEdition && (
            <span className={`edition-tag edition-${shop.nextCapsuleEdition}`}>
              Next pull: {shop.nextCapsuleEdition}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            className="pixel-btn"
            disabled={!canPull1}
            aria-label={`Pull one capsule for ${GACHA_PULL_COST_1} Pearls`}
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
            aria-label={`Frenzy, pull three capsules for ${GACHA_PULL_COST_3} Pearls`}
            onClick={() => handlePull(3)}
            style={PULL_BUTTON_STYLE}
          >
            Frenzy ×3
            <PullCost cost={GACHA_PULL_COST_3} />
          </button>
          <div style={{ fontSize: '1rem', color: '#f4e6d4', textAlign: 'center' }}>
            Frenzy guarantees a Rare or better
          </div>
          {luresFull && (
            <div style={{ fontSize: '1rem', color: 'var(--gold)', textAlign: 'center' }}>
              Lure slots full. New lures are sold.
            </div>
          )}
        </div>

        <div
          className="pixel-surface"
          style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}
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
            gap: 20,
            fontSize: '1rem',
            color: '#f4e6d4',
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

      {/* Capsule reveal, contained in the shop stage */}
      {pullResults && (
        <div
          className="pixel-scroll"
          onClick={handleOverlayAdvance}
          role="dialog"
          aria-label="Capsule pull results"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 40,
            background: 'rgba(7, 14, 22, 0.92)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'safe center',
            gap: 16,
            padding: 20,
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
                gap: 14,
              }}
            >
              <PixelSprite id="ui_capsule_mythic" size={96} />
              <div
                className="font-display"
                style={{ fontSize: '1rem', color: crackAccent }}
              >
                Opening capsule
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
                  gap: 14,
                  maxWidth: '100%',
                }}
              >
                {pullResults.map((res, idx) => (
                  <div
                    key={`${res.itemId}-${idx}`}
                    className={`pixel-panel anim-step-pop rarity-${res.rarity}`}
                    style={{
                      width: '13rem',
                      padding: '14px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      textAlign: 'center',
                      gap: 8,
                      boxShadow: `inset 0 0 0 2px ${RARITY_COLORS[res.rarity] ?? 'var(--rarity-common)'}`,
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
                    </div>
                    <PixelSprite
                      id={res.itemId as ArtSpriteId}
                      size={68}
                      animate={res.kind === 'specimen'}
                      edition={res.edition}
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

export default ShopView;
