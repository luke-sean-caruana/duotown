import type { LocationDef, LocationId, MarketFishOffer } from '../expansion/types';
import { LOCATION_BY_ID } from '../expansion/locations';
import { FAMILY_COLORS, FAMILY_LABELS } from '../data/fish';
import { PixelSprite } from './PixelSprite';

export interface FishMarketPanelProps {
  offers: MarketFishOffer[];
  locationId: LocationId;
  onSellFish: (uid: string) => void;
  onSellAll: () => void;
  onReleaseForPearls: (uid: string) => void;
  onGutForChum: (uid: string) => void;
}

export function FishMarketPanel({
  offers,
  locationId,
  onSellFish,
  onSellAll,
  onReleaseForPearls,
  onGutForChum,
}: FishMarketPanelProps) {
  const loc: LocationDef | undefined = LOCATION_BY_ID[locationId];
  const unsoldOffers = offers.filter(
    (offer) => !offer.sold && !offer.keptForTank && !offer.guttedForBait,
  );
  const totalUnsoldValue = unsoldOffers.reduce(
    (sum, offer) => sum + offer.sellPrice,
    0,
  );

  return (
    <div
      className="pixel-panel"
      style={{
        padding: '12px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        width: '100%',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <PixelSprite id="ui_coin" size={22} />
          <h3
            className="font-display"
            style={{ fontSize: 15, color: 'var(--text-main)' }}
          >
            Harbor Fish Market
          </h3>
          {loc && (
            <span
              className="pixel-panel-deep"
              style={{
                padding: '3px 9px',
                fontSize: 17,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <span style={{ color: FAMILY_COLORS[loc.marketDemandFamily] }}>
                {FAMILY_LABELS[loc.marketDemandFamily]}
              </span>
              <span className="font-display" style={{ fontSize: 11, color: 'var(--gold)' }}>
                ×{loc.marketPriceMult.toFixed(2)}
              </span>
            </span>
          )}
        </div>

        <button
          type="button"
          className="pixel-btn pixel-btn-gold"
          disabled={unsoldOffers.length === 0}
          onClick={onSellAll}
          style={{ padding: '7px 14px', fontSize: 12 }}
        >
          SELL ALL (${totalUnsoldValue})
        </button>
      </div>

      {/* Offer Rows */}
      {offers.length === 0 ? (
        <div
          className="pixel-panel-deep"
          style={{
            padding: '14px 12px',
            color: 'var(--text-muted)',
            fontSize: 18,
            textAlign: 'center',
          }}
        >
          No catches in the cooler from this blind.
        </div>
      ) : (
        <div
          className="pixel-scroll"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            maxHeight: 248,
            paddingRight: 2,
          }}
        >
          {offers.map((offer) => {
            const resolvedLabel = offer.sold
              ? 'SOLD'
              : offer.keptForTank
                ? 'RELEASED'
                : offer.guttedForBait
                  ? 'GUTTED'
                  : null;

            const resolvedColor = offer.sold
              ? 'var(--gold)'
              : offer.keptForTank
                ? 'var(--pearl)'
                : 'var(--text-muted)';

            const isResolved = resolvedLabel !== null;

            return (
              <div
                key={offer.caughtUid}
                className="pixel-panel-deep"
                style={{
                  padding: '6px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  opacity: isResolved ? 0.68 : 1,
                }}
              >
                {/* Fish Sprite + Metadata */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    minWidth: 0,
                    flex: 1,
                  }}
                >
                  <PixelSprite
                    id={offer.speciesId}
                    size={36}
                    edition={offer.edition}
                    alt={offer.name}
                  />

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 7,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        className="font-display"
                        style={{ fontSize: 12, color: 'var(--text-main)' }}
                      >
                        {offer.name}
                      </span>
                      <span className={`rarity-badge rarity-${offer.rarity}`}>
                        {offer.rarity}
                      </span>
                      {offer.edition !== 'standard' && (
                        <span className={`edition-tag edition-${offer.edition}`}>
                          {offer.edition}
                        </span>
                      )}
                      {offer.demandBoosted && (
                        <span
                          className="font-display"
                          style={{
                            fontSize: 9,
                            padding: '1px 5px',
                            background: 'var(--gold)',
                            color: '#291800',
                            border: '2px solid #070e16',
                          }}
                        >
                          DEMAND
                        </span>
                      )}
                    </div>

                    <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>
                      {offer.weightKg.toFixed(1)} kg
                    </span>
                  </div>
                </div>

                {/* Tactical Buttons or Resolved Status */}
                {isResolved ? (
                  <span
                    className="font-display"
                    style={{
                      fontSize: 11,
                      padding: '5px 12px',
                      color: resolvedColor,
                      border: '2px solid var(--border-pixel)',
                      background: 'var(--bg-panel)',
                      letterSpacing: '0.06em',
                    }}
                  >
                    {resolvedLabel}
                  </span>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-gold"
                      onClick={() => onSellFish(offer.caughtUid)}
                      style={{ padding: '6px 10px', fontSize: 11 }}
                    >
                      Sell ${offer.sellPrice}
                    </button>

                    <button
                      type="button"
                      className="pixel-btn pixel-btn-pearl"
                      disabled={offer.pearlValue <= 0}
                      onClick={() => onReleaseForPearls(offer.caughtUid)}
                      style={{ padding: '6px 10px', fontSize: 11 }}
                    >
                      {offer.pearlValue > 0 ? (
                        <>
                          <span>Release +{offer.pearlValue}</span>
                          <PixelSprite id="ui_pearl" size={14} />
                        </>
                      ) : (
                        <span>0 Pearls</span>
                      )}
                    </button>

                    <button
                      type="button"
                      className="pixel-btn"
                      onClick={() => onGutForChum(offer.caughtUid)}
                      style={{
                        padding: '6px 10px',
                        fontSize: 11,
                        background: '#223b56',
                        color: '#d8e8f8',
                      }}
                    >
                      <span>Gut +Chum</span>
                      <PixelSprite id="ui_chum" size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default FishMarketPanel;
