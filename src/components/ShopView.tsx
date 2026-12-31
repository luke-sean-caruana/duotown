import type { ReactNode } from 'react';
import type { ShopViewProps } from '../types/components';
import type { ArtSpriteId, ShopItem } from '../types/game';
import type { HatId, RelicRodId } from '../expansion/types';
import { TIDE_CHART_BY_ID } from '../data/catalog';
import { RARITY_COLORS } from '../data/fish';
import { HAT_BY_ID, RELIC_ROD_BY_ID } from '../expansion/bossUnlocks';
import { ExpansionSprite } from './ExpansionSprite';
import { PixelSprite } from './PixelSprite';

export type UnlockedGearOffer =
  | { kind: 'hat'; id: HatId; price: number }
  | { kind: 'relic_rod'; id: RelicRodId; price: number };

export interface ExtendedShopViewProps extends ShopViewProps {
  marketNode?: ReactNode;
  hasMarketOffers?: boolean;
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
  onBuyItem,
  onReroll,
  onNextTide,
  marketNode,
  hasMarketOffers = Boolean(marketNode),
  unsoldFishCount = 0,
  gearOffer,
  gearOfferSold = false,
  onBuyGearOffer,
}: ExtendedShopViewProps) {
  const shop = run.shop;
  const canReroll =
    shop !== null && (shop.freeRerolls > 0 || run.money >= shop.rerollCost);
  const luresFull = run.lures.length >= run.lureSlots;
  const showMarket = Boolean(marketNode) && hasMarketOffers;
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
        maxWidth: showMarket ? '82rem' : '58rem',
        margin: '0 auto',
        height: '100%',
        display: 'grid',
        gridTemplateColumns: showMarket
          ? 'minmax(0, 1.45fr) minmax(0, 1fr)'
          : 'minmax(0, 1fr)',
        gridTemplateRows: 'minmax(0, 1fr)',
        alignItems: 'start',
        gap: 12,
        minHeight: 0,
      }}
    >
      {/* Tackle Shop */}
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
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <h2
            className="font-display"
            style={{ fontSize: '0.95rem', color: 'var(--text-main)' }}
          >
            Tackle Shop
          </h2>
        </div>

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

      {/* Fish Market */}
      {showMarket && (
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
          <h2
            className="font-display"
            style={{
              fontSize: '0.95rem',
              color: 'var(--text-main)',
              flexShrink: 0,
            }}
          >
            Fish Market{unsoldFishCount > 0 ? ` (${unsoldFishCount})` : ''}
          </h2>
          <div style={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            {marketNode}
          </div>
        </div>
      )}
    </div>
  );
}

export default ShopView;
