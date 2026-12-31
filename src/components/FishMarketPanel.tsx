import type { LocationDef, LocationId, MarketFishOffer } from '../expansion/types';
import { LOCATION_BY_ID } from '../expansion/locations';
import { FAMILY_COLORS, FAMILY_LABELS, RARITY_COLORS } from '../data/fish';
import { PixelSprite } from './PixelSprite';

export interface FishMarketPanelProps {
  offers: MarketFishOffer[];
  locationId: LocationId;
  onSellFish: (uid: string) => void;
  onSellAll: () => void;
  onReleaseForPearls: (uid: string) => void;
  onGutForChum: (uid: string) => void;
}

const ROW_BUTTON_STYLE = { padding: '6px 10px', fontSize: '0.75rem' };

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
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        width: '100%',
        minHeight: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          flexShrink: 0,
        }}
      >
        {loc && (
          <span style={{ fontSize: '1.125rem', color: 'var(--text-main)' }}>
            <span style={{ color: FAMILY_COLORS[loc.marketDemandFamily] }}>
              {FAMILY_LABELS[loc.marketDemandFamily]}
            </span>{' '}
            fish sell for ×{loc.marketPriceMult.toFixed(2)}
          </span>
        )}
        <button
          type="button"
          className="pixel-btn pixel-btn-gold"
          disabled={unsoldOffers.length === 0}
          onClick={onSellAll}
          style={{ marginLeft: 'auto', padding: '7px 14px', fontSize: '0.8125rem' }}
        >
          Sell All{unsoldOffers.length > 0 ? ` $${totalUnsoldValue}` : ''}
        </button>
      </div>

      {offers.length === 0 ? (
        <p style={{ fontSize: '1.125rem', color: 'var(--text-muted)' }}>
          You caught no fish in this round.
        </p>
      ) : (
        <div
          className="pixel-scroll"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            minHeight: 0,
            padding: 4,
          }}
        >
          {offers.map((offer) => {
            const resolvedLabel = offer.sold
              ? 'Sold'
              : offer.keptForTank
                ? 'Released'
                : offer.guttedForBait
                  ? 'Gutted'
                  : null;

            return (
              <div
                key={offer.caughtUid}
                className="pixel-surface"
                style={{
                  padding: '6px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '6px 10px',
                  flexShrink: 0,
                  opacity: resolvedLabel ? 0.7 : 1,
                }}
              >
                <PixelSprite
                  id={offer.speciesId}
                  size={36}
                  edition={offer.edition}
                  alt={offer.name}
                />

                <div style={{ flex: '1 1 9rem', minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '2px 7px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span className="font-display" style={{ fontSize: '0.8125rem' }}>
                      {offer.name}
                    </span>
                    {offer.edition !== 'standard' && (
                      <span className={`edition-tag edition-${offer.edition}`}>
                        {offer.edition}
                      </span>
                    )}
                    {offer.demandBoosted && (
                      <span
                        style={{ fontSize: '1rem', color: 'var(--gold)' }}
                        title={loc ? `Sells for ×${loc.marketPriceMult.toFixed(2)} here` : undefined}
                      >
                        In demand
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      gap: 10,
                      fontSize: '1rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span style={{ color: RARITY_COLORS[offer.rarity], textTransform: 'capitalize' }}>
                      {offer.rarity}
                    </span>
                    <span>{offer.weightKg.toFixed(1)} kg</span>
                  </div>
                </div>

                {resolvedLabel ? (
                  <span style={{ fontSize: '1.125rem', color: 'var(--text-main)' }}>
                    {resolvedLabel}
                  </span>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="pixel-btn"
                      onClick={() => onSellFish(offer.caughtUid)}
                      style={{ ...ROW_BUTTON_STYLE, color: 'var(--gold)' }}
                    >
                      Sell ${offer.sellPrice}
                    </button>
                    <button
                      type="button"
                      className="pixel-btn"
                      disabled={offer.pearlValue <= 0}
                      title={offer.pearlValue <= 0 ? 'This fish gives no Pearls' : undefined}
                      aria-label={
                        offer.pearlValue > 0
                          ? `Release ${offer.name} for ${offer.pearlValue} Pearls`
                          : `Release ${offer.name}, gives no Pearls`
                      }
                      onClick={() => onReleaseForPearls(offer.caughtUid)}
                      style={ROW_BUTTON_STYLE}
                    >
                      Release +{offer.pearlValue}
                      <PixelSprite id="ui_pearl" size={14} />
                    </button>
                    <button
                      type="button"
                      className="pixel-btn"
                      aria-label={`Gut ${offer.name} for Chum`}
                      title="Gut for Chum"
                      onClick={() => onGutForChum(offer.caughtUid)}
                      style={ROW_BUTTON_STYLE}
                    >
                      Gut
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
