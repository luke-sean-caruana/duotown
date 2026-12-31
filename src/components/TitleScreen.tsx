import type { TitleScreenProps } from '../types/components';
import type { HatId } from '../expansion/types';
import { ROD_LIST } from '../data/catalog';
import { FISH_LIST } from '../data/fish';
import { LURE_BY_ID } from '../data/lures';
import { HAT_BY_ID } from '../expansion/bossUnlocks';
import { AquariumCanvas } from './AquariumCanvas';
import { ExpansionSprite } from './ExpansionSprite';
import { PixelSprite } from './PixelSprite';

export interface ExtendedTitleScreenProps extends TitleScreenProps {
  dailyTitle?: string;
  onStartDaily?: () => void;
  onOpenHandbook?: () => void;
  onOpenLocker?: () => void;
  onOpenBadges?: () => void;
  equippedStartHatId?: HatId | null;
  unlockedHatsCount?: number;
  unlockedBadgesCount?: number;
}

const headingShadow = '0 2px 0 #070e16, 0 -1px 0 #070e16, 2px 0 0 #070e16, -2px 0 0 #070e16';

export function TitleScreen({
  selectedRodId,
  hasSavedRun,
  meta,
  onSelectRod,
  onStartNewRun,
  onContinueRun,
  onOpenAquarium,
  dailyTitle,
  onStartDaily,
  onOpenHandbook,
  onOpenLocker,
  onOpenBadges,
  equippedStartHatId,
  unlockedHatsCount = 0,
  unlockedBadgesCount = 0,
}: ExtendedTitleScreenProps) {
  const caughtCount = Object.keys(meta.collection).length;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px 28px',
        gap: 18,
        overflow: 'hidden',
      }}
    >
      {/* Hero Header with Flanking Trophy Fish */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 28,
        }}
      >
        <div className="anim-float">
          <PixelSprite id="choogfish" size={76} animate />
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <h1
            className="font-display"
            style={{
              fontSize: 64,
              letterSpacing: '0.08em',
              color: 'var(--gold)',
              lineHeight: 1,
              textShadow:
                '0 5px 0 #b37d00, 0 9px 0 #070e16, 4px 0 0 #070e16, -4px 0 0 #070e16',
            }}
          >
            BAITRO
          </h1>
          <div
            className="font-display"
            style={{
              fontSize: 14,
              letterSpacing: '0.16em',
              color: 'var(--text-muted)',
              textShadow: headingShadow,
            }}
          >
            Fishing Roguelike
          </div>
        </div>

        <div className="anim-float" style={{ animationDelay: '0.6s' }}>
          <PixelSprite id="crimson_koi" size={76} animate />
        </div>
      </div>

      {/* Compact Live Aquarium Peek */}
      <div
        className="pixel-panel-deep"
        style={{
          padding: 4,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#081726',
        }}
      >
        <AquariumCanvas
          compact
          fishIds={meta.aquariumSlots}
          width={400}
          height={96}
        />
      </div>

      {/* Starter Rod Selector */}
      <div
        style={{
          width: 'min(1080px, 96%)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div
          className="font-display"
          style={{
            fontSize: 13,
            color: 'var(--text-muted)',
            textAlign: 'center',
            letterSpacing: '0.08em',
            textShadow: headingShadow,
          }}
        >
          Choose Your Rod
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 12,
          }}
        >
          {ROD_LIST.map((rod) => {
            const isSelected = rod.id === selectedRodId;
            return (
              <button
                key={rod.id}
                type="button"
                onClick={() => onSelectRod(rod.id)}
                className="pixel-panel"
                style={{
                  padding: '14px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  textAlign: 'center',
                  cursor: 'pointer',
                  color: 'var(--text-main)',
                  background: isSelected
                    ? 'var(--bg-panel-elevated)'
                    : 'var(--bg-panel)',
                  boxShadow: isSelected
                    ? 'inset 0 0 0 3px var(--gold), 0 6px 0 rgba(0,0,0,0.55)'
                    : undefined,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <PixelSprite id={rod.spriteId} size={44} />
                  <div
                    className="font-display"
                    style={{
                      fontSize: 13,
                      color: isSelected ? 'var(--gold)' : 'var(--text-main)',
                    }}
                  >
                    {rod.name}
                  </div>
                  <div
                    style={{
                      fontSize: 17,
                      color: 'var(--text-muted)',
                      lineHeight: 1.15,
                    }}
                  >
                    {rod.shortDesc}
                  </div>
                </div>

                {/* Compact Stat Row + Starting Lures */}
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    paddingTop: 6,
                    borderTop: '2px solid var(--border-pixel-dark)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'center',
                      gap: 10,
                      fontSize: 16,
                      color: 'var(--text-main)',
                    }}
                  >
                    <span style={{ color: 'var(--gold)' }}>
                      ${rod.startingMoney}
                    </span>
                    <span>{rod.startingCasts} casts</span>
                    <span>{rod.lureSlots} lures</span>
                  </div>

                  <div
                    style={{
                      height: 32,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    {rod.id === 'gacha_angler' && (
                      <>
                        <PixelSprite id="ui_pearl" size={20} />
                        +{rod.startingPearls} Pearls
                      </>
                    )}
                    {rod.startingLureIds.map((lureId) => {
                      const lure = LURE_BY_ID[lureId];
                      return (
                        <div
                          key={lureId}
                          title={
                            lure ? `${lure.name}: ${lure.shortDesc}` : lureId
                          }
                          className="pixel-panel-deep"
                          style={{
                            padding: 3,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <PixelSprite id={lureId} size={24} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Actions */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          className="pixel-btn pixel-btn-primary"
          onClick={onStartNewRun}
          style={{ padding: '14px 32px', fontSize: 16 }}
        >
          <PixelSprite id="ui_hook" size={20} />
          Cast Off
        </button>

        {hasSavedRun && (
          <button
            type="button"
            className="pixel-btn pixel-btn-gold"
            onClick={onContinueRun}
            style={{ padding: '14px 24px', fontSize: 15 }}
          >
            Continue Run
          </button>
        )}

        {onStartDaily && (
          <button
            type="button"
            className="pixel-btn pixel-btn-blue"
            onClick={onStartDaily}
            title={dailyTitle}
            style={{ padding: '14px 20px', fontSize: 13 }}
          >
            <PixelSprite id="ui_star" size={16} />
            Daily Challenge
          </button>
        )}

        <button
          type="button"
          className="pixel-btn"
          onClick={onOpenAquarium}
          style={{ padding: '14px 18px', fontSize: 13 }}
        >
          <PixelSprite id="ui_trophy" size={18} />
          Aquarium ({caughtCount}/{FISH_LIST.length})
        </button>

        {onOpenLocker && (
          <button
            type="button"
            className="pixel-btn"
            onClick={onOpenLocker}
            style={{ padding: '14px 18px', fontSize: 13 }}
          >
            {equippedStartHatId ? (
              <ExpansionSprite id={equippedStartHatId} size={18} />
            ) : (
              <PixelSprite id="ui_bobber" size={16} />
            )}
            {equippedStartHatId
              ? HAT_BY_ID[equippedStartHatId].name
              : `Locker (${unlockedHatsCount}/8)`}
          </button>
        )}

        {onOpenHandbook && (
          <button
            type="button"
            className="pixel-btn"
            onClick={onOpenHandbook}
            style={{ padding: '14px 18px', fontSize: 13 }}
          >
            Guide
          </button>
        )}

        {onOpenBadges && (
          <button
            type="button"
            className="pixel-btn"
            onClick={onOpenBadges}
            style={{ padding: '14px 18px', fontSize: 13 }}
          >
            Badges ({unlockedBadgesCount}/18)
          </button>
        )}
      </div>
    </div>
  );
}

export default TitleScreen;
