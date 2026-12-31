import { useState } from 'react';
import type { TitleScreenProps } from '../types/components';
import type { RodId } from '../types/game';
import type { HatId } from '../expansion/types';
import { ROD_LIST } from '../data/catalog';
import { FISH_LIST } from '../data/fish';
import { LURE_BY_ID } from '../data/lures';
import { HAT_BY_ID } from '../expansion/bossUnlocks';
import { AquariumCanvas } from './AquariumCanvas';
import { ExpansionSprite } from './ExpansionSprite';
import { PixelSprite } from './PixelSprite';

interface RodPerkLine {
  text: string;
  tone?: 'normal' | 'good' | 'tradeoff' | 'muted';
}

interface RodCardMeta {
  playstyle: string;
  perks: RodPerkLine[];
}

const ROD_CARD_META: Record<RodId, RodCardMeta> = {
  bamboo: {
    playstyle: 'All-rounder',
    perks: [
      { text: 'Chum: 2', tone: 'normal' },
      { text: 'Reel power: +2%', tone: 'good' },
    ],
  },
  gacha_angler: {
    playstyle: 'Capsule hunter',
    perks: [
      { text: 'Chum: 2', tone: 'normal' },
      { text: 'Rare+ luck: +15%', tone: 'good' },
    ],
  },
  deep_carbon: {
    playstyle: 'Steady reeling',
    perks: [
      { text: 'Chum: 2', tone: 'normal' },
      { text: 'Rare+ luck: +5%', tone: 'good' },
      { text: 'Reel power: +7%', tone: 'good' },
      { text: 'Stronger Space pumps, faster fatigue', tone: 'muted' },
    ],
  },
  high_roller: {
    playstyle: 'High-risk economy',
    perks: [
      { text: 'Chum: 3', tone: 'normal' },
      { text: 'Rare+ luck: +25%', tone: 'good' },
      { text: 'Cast Bets: ×2 Free, ×3 $2', tone: 'good' },
      { text: 'Trade-off: 1 fewer cast', tone: 'tradeoff' },
    ],
  },
};

export interface ExtendedTitleScreenProps extends TitleScreenProps {
  dailyTitle?: string;
  onStartDaily?: () => void;
  onOpenHandbook?: () => void;
  onOpenLocker?: () => void;
  onOpenBadges?: () => void;
  onOpenHotkeys?: () => void;
  equippedStartHatId?: HatId | null;
  unlockedHatsCount?: number;
  unlockedBadgesCount?: number;
}

const headingShadow =
  '0 2px 0 #070e16, 0 -1px 0 #070e16, 2px 0 0 #070e16, -2px 0 0 #070e16';

export function TitleScreen({
  selectedRodId,
  hasSavedRun,
  meta,
  onSelectRod,
  onStartNewRun,
  onStartTutorial,
  onContinueRun,
  onOpenAquarium,
  dailyTitle,
  onStartDaily,
  onOpenHandbook,
  onOpenLocker,
  onOpenBadges,
  onOpenHotkeys,
  equippedStartHatId,
  unlockedHatsCount = 0,
  unlockedBadgesCount = 0,
}: ExtendedTitleScreenProps) {
  const [view, setView] = useState<'home' | 'rod_select'>('home');
  const caughtCount = Object.keys(meta.collection).length;

  if (view === 'rod_select') {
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
        {/* Header Row: Back + Centered Title & Subtitle + Spacer */}
        <div
          style={{
            width: 'min(1260px, 94%)',
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div style={{ justifySelf: 'start' }}>
            <button
              type="button"
              className="pixel-btn"
              onClick={() => setView('home')}
              style={{ padding: '10px 18px', fontSize: 13 }}
            >
              Back
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <h2
              className="font-display"
              style={{
                fontSize: 24,
                color: 'var(--gold)',
                letterSpacing: '0.06em',
                textAlign: 'center',
                textShadow: headingShadow,
              }}
            >
              Choose Your Rod
            </h2>
            <p
              style={{
                fontSize: 19,
                color: 'var(--text-main)',
                textAlign: 'center',
                textShadow: headingShadow,
              }}
            >
              All starter rods are free. Pick your starting loadout and playstyle.
            </p>
          </div>

          <div aria-hidden="true" />
        </div>

        {/* 4-Card Starter Rod Grid */}
        <div
          style={{
            width: 'min(1260px, 94%)',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 14,
            alignItems: 'stretch',
          }}
        >
          {ROD_LIST.map((rod) => {
            const isSelected = rod.id === selectedRodId;
            const metaInfo = ROD_CARD_META[rod.id];
            const startLureId = rod.startingLureIds[0] ?? null;
            const startLure = startLureId ? LURE_BY_ID[startLureId] : null;

            return (
              <button
                key={rod.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectRod(rod.id)}
                className="pixel-panel"
                style={{
                  height: '100%',
                  padding: '16px 14px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'stretch',
                  gap: 12,
                  textAlign: 'left',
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
                {/* 1. Rod Sprite + Name + Playstyle */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    textAlign: 'center',
                    gap: 6,
                  }}
                >
                  <PixelSprite id={rod.spriteId} size={46} />
                  <div
                    className="font-display"
                    style={{
                      fontSize: 14,
                      color: isSelected ? 'var(--gold)' : 'var(--text-main)',
                      lineHeight: 1.2,
                    }}
                  >
                    {rod.name}
                  </div>
                  <div
                    style={{
                      fontSize: 17,
                      color: 'var(--text-muted)',
                      lineHeight: 1.1,
                    }}
                  >
                    {metaInfo.playstyle}
                  </div>
                </div>

                {/* 2. Explicit Starting Loadout Table */}
                <div
                  style={{
                    background: 'rgba(11, 22, 34, 0.62)',
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>
                      Start Cash
                    </span>
                    <span
                      className="font-display"
                      style={{
                        fontSize: 13,
                        color: 'var(--gold)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      ${rod.startingMoney}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>
                      Start Pearls
                    </span>
                    <span
                      className="font-display"
                      style={{
                        fontSize: 13,
                        color:
                          rod.startingPearls > 3
                            ? 'var(--pearl)'
                            : 'var(--text-main)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {rod.startingPearls}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>
                      Casts / Water
                    </span>
                    <span
                      className="font-display"
                      style={{
                        fontSize: 13,
                        color:
                          rod.startingCasts < 5
                            ? '#ff9aa4'
                            : 'var(--text-main)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {rod.startingCasts}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>
                      Lure Slots
                    </span>
                    <span
                      className="font-display"
                      style={{
                        fontSize: 13,
                        color:
                          rod.lureSlots > 5
                            ? 'var(--emerald)'
                            : 'var(--text-main)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {rod.lureSlots}
                    </span>
                  </div>
                </div>

                {/* 3. Mechanical Perks & Trade-Offs */}
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    padding: '0 2px',
                  }}
                >
                  {metaInfo.perks.map((perk) => (
                    <div
                      key={perk.text}
                      style={{
                        fontSize: perk.tone === 'muted' ? 15 : 17,
                        lineHeight: 1.15,
                        color:
                          perk.tone === 'tradeoff'
                            ? '#ff9aa4'
                            : perk.tone === 'good'
                              ? 'var(--emerald)'
                              : perk.tone === 'muted'
                                ? 'var(--text-dim)'
                                : 'var(--text-main)',
                      }}
                    >
                      {perk.text}
                    </div>
                  ))}
                </div>

                {/* 4. Fixed-Height Starting Lure Footer */}
                <div
                  style={{
                    borderTop: '2px solid var(--border-pixel-dark)',
                    paddingTop: 10,
                    minHeight: 74,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  {startLure ? (
                    <>
                      <div
                        style={{
                          flexShrink: 0,
                          width: 38,
                          height: 38,
                          background: 'rgba(11, 22, 34, 0.72)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <PixelSprite id={startLure.id} size={30} />
                      </div>
                      <div
                        style={{
                          minWidth: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 2,
                        }}
                      >
                        <div
                          className="font-display"
                          style={{
                            fontSize: 11,
                            color: 'var(--text-main)',
                            lineHeight: 1.2,
                          }}
                        >
                          {startLure.name}
                        </div>
                        <div
                          style={{
                            fontSize: 15,
                            color: 'var(--text-muted)',
                            lineHeight: 1.12,
                          }}
                        >
                          {startLure.shortDesc}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        fontSize: 16,
                        color: 'var(--text-dim)',
                        textAlign: 'center',
                      }}
                    >
                      No starting Lure
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom Action Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <button
            type="button"
            className="pixel-btn pixel-btn-primary"
            onClick={onStartNewRun}
            style={{ padding: '14px 36px', fontSize: 16 }}
          >
            <PixelSprite id="ui_hook" size={20} />
            Cast Off
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 28px',
        gap: 28,
        overflow: 'hidden',
      }}
    >
      {/* Hero Header with Flanking Trophy Fish */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 32,
        }}
      >
        <div className="anim-float">
          <PixelSprite id="choogfish" size={84} animate />
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <h1
            className="font-display"
            style={{
              fontSize: 72,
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
          <PixelSprite id="crimson_koi" size={84} animate />
        </div>
      </div>

      {/* Compact Live Aquarium Peek */}
      <div
        className="pixel-panel-deep"
        style={{
          padding: 6,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#081726',
        }}
      >
        <AquariumCanvas
          compact
          fishIds={meta.aquariumSlots}
          width={460}
          height={112}
        />
      </div>

      {/* Home Action Group + Utility Strip */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
        }}
      >
        {/* Primary Home Actions */}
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
            onClick={() => setView('rod_select')}
            style={{ padding: '14px 36px', fontSize: 16 }}
          >
            <PixelSprite id="ui_hook" size={20} />
            Play
          </button>

          {onStartTutorial && (
            <button
              type="button"
              className="pixel-btn pixel-btn-gold"
              onClick={onStartTutorial}
              style={{ padding: '14px 26px', fontSize: 15 }}
            >
              <PixelSprite id="ui_star" size={18} />
              Tutorial
            </button>
          )}

          {hasSavedRun && (
            <button
              type="button"
              className="pixel-btn pixel-btn-blue"
              onClick={onContinueRun}
              style={{ padding: '14px 24px', fontSize: 15 }}
            >
              Continue Run
            </button>
          )}

          {onStartDaily && (
            <button
              type="button"
              className="pixel-btn"
              onClick={onStartDaily}
              title={dailyTitle}
              style={{ padding: '14px 22px', fontSize: 14 }}
            >
              Daily Challenge
            </button>
          )}
        </div>

        {/* Utility Strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="pixel-btn"
            onClick={onOpenAquarium}
            style={{ padding: '10px 16px', fontSize: 12 }}
          >
            <PixelSprite id="ui_trophy" size={16} />
            Aquarium ({caughtCount}/{FISH_LIST.length})
          </button>

          {onOpenLocker && (
            <button
              type="button"
              className="pixel-btn"
              onClick={onOpenLocker}
              style={{ padding: '10px 16px', fontSize: 12 }}
            >
              {equippedStartHatId ? (
                <ExpansionSprite id={equippedStartHatId} size={16} />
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
              style={{ padding: '10px 16px', fontSize: 12 }}
            >
              Guide
            </button>
          )}

          {onOpenBadges && (
            <button
              type="button"
              className="pixel-btn"
              onClick={onOpenBadges}
              style={{ padding: '10px 16px', fontSize: 12 }}
            >
              Badges ({unlockedBadgesCount}/18)
            </button>
          )}

          {onOpenHotkeys && (
            <button
              type="button"
              className="pixel-btn"
              onClick={onOpenHotkeys}
              style={{ padding: '10px 16px', fontSize: 12 }}
            >
              Hotkeys
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default TitleScreen;
