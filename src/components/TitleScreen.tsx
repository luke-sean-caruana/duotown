import { useState } from 'react';
import type { TitleScreenProps } from '../types/components';
import type { RodId } from '../types/game';
import type { HatId } from '../expansion/types';
import { ROD_LIST } from '../data/catalog';
import { LURE_BY_ID } from '../data/lures';
import { HAT_BY_ID } from '../expansion/bossUnlocks';
import { GACHA_PULL_COST_1 } from '../game/gacha';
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
    playstyle: 'Pearl hunter',
    perks: [
      { text: 'Chum: 2', tone: 'normal' },
      { text: 'Rare+ luck: +20%', tone: 'good' },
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
      { text: 'Cast Tiers: ×2 Free, ×3 $2', tone: 'good' },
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
  onOpenGacha?: () => void;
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
  onOpenGacha,
  equippedStartHatId,
}: ExtendedTitleScreenProps) {
  const [view, setView] = useState<'home' | 'rod_select'>('home');

  if (view === 'rod_select') {
    return (
      <div
        className="pixel-scroll"
        style={{
          width: '100%',
          height: '100%',
          maxHeight: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '1rem 1.5rem',
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            width: 'min(78rem, 94%)',
            margin: 'auto 0',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.9rem',
          }}
        >
          {/* Header Row: Back + Centered Title & Subtitle + Spacer */}
          <div
            style={{
              width: '100%',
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
                onClick={() => setView('home')}
                style={{ padding: '0.55rem 1.05rem', fontSize: '0.78rem' }}
              >
                Back
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <h2
                className="font-display"
                style={{
                  fontSize: '1.45rem',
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
                  fontSize: '1.1rem',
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
              width: '100%',
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: '0.8rem',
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
                    padding: '0.85rem 0.8rem 0.75rem',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    gap: '0.65rem',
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
                      gap: '0.3rem',
                    }}
                  >
                    <PixelSprite id={rod.spriteId} size={44} />
                    <div
                      className="font-display"
                      style={{
                        fontSize: '0.85rem',
                        color: isSelected ? 'var(--gold)' : 'var(--text-main)',
                        lineHeight: 1.2,
                      }}
                    >
                      {rod.name}
                    </div>
                    <div
                      style={{
                        fontSize: '1rem',
                        color: 'var(--text-muted)',
                        lineHeight: 1.1,
                      }}
                    >
                      {metaInfo.playstyle}
                    </div>
                  </div>

                  {/* 2. Explicit Starting Loadout Table */}
                  <div
                    className="pixel-surface"
                    style={{
                      padding: '0.45rem 0.6rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.28rem',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        gap: '0.5rem',
                      }}
                    >
                      <span style={{ fontSize: '0.98rem', color: 'var(--text-muted)' }}>
                        Start Cash
                      </span>
                      <span
                        className="font-display"
                        style={{
                          fontSize: '0.78rem',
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
                        gap: '0.5rem',
                      }}
                    >
                      <span style={{ fontSize: '0.98rem', color: 'var(--text-muted)' }}>
                        Casts / Water
                      </span>
                      <span
                        className="font-display"
                        style={{
                          fontSize: '0.78rem',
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
                        gap: '0.5rem',
                      }}
                    >
                      <span style={{ fontSize: '0.98rem', color: 'var(--text-muted)' }}>
                        Lure Slots
                      </span>
                      <span
                        className="font-display"
                        style={{
                          fontSize: '0.78rem',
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
                      gap: '0.25rem',
                      padding: '0 0.15rem',
                    }}
                  >
                    {metaInfo.perks.map((perk) => (
                      <div
                        key={perk.text}
                        style={{
                          fontSize: perk.tone === 'muted' ? '0.92rem' : '1.02rem',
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
                      borderTop: '1px solid rgba(52, 78, 105, 0.45)',
                      paddingTop: '0.55rem',
                      minHeight: '4.1rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.55rem',
                    }}
                  >
                    {startLure ? (
                      <>
                        <div
                          className="pixel-surface"
                          style={{
                            flexShrink: 0,
                            width: '2.25rem',
                            height: '2.25rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <PixelSprite id={startLure.id} size={28} />
                        </div>
                        <div
                          style={{
                            minWidth: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.12rem',
                          }}
                        >
                          <div
                            className="font-display"
                            style={{
                              fontSize: '0.68rem',
                              color: 'var(--text-main)',
                              lineHeight: 1.2,
                            }}
                          >
                            {startLure.name}
                          </div>
                          <div
                            style={{
                              fontSize: '0.92rem',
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
                          fontSize: '0.98rem',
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
              style={{ padding: '0.8rem 2.15rem', fontSize: '0.95rem' }}
            >
              <PixelSprite id="ui_hook" size={20} />
              Cast Off
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="pixel-scroll"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '1.25rem 1.5rem',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          margin: 'auto 0',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1.65rem',
        }}
      >
        {/* Hero Header with Flanking Trophy Fish */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1.85rem',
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
              gap: '0.45rem',
            }}
          >
            <h1
              className="font-display"
              style={{
                fontSize: '4.35rem',
                letterSpacing: '0.08em',
                color: 'var(--gold)',
                lineHeight: 1,
                textShadow:
                  '0 5px 0 #b37d00, 0 9px 0 #070e16, 4px 0 0 #070e16, -4px 0 0 #070e16',
              }}
            >
              BAITROO
            </h1>
            <div
              className="font-display"
              style={{
                fontSize: '0.875rem',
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
            padding: '0.35rem',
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
            gap: '0.85rem',
          }}
        >
          {/* Primary Home Actions (single filled emerald primary: Play) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.7rem',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              className="pixel-btn pixel-btn-primary"
              onClick={() => setView('rod_select')}
              style={{ padding: '0.82rem 2.15rem', fontSize: '0.98rem' }}
            >
              <PixelSprite id="ui_hook" size={20} />
              Play
            </button>

            {hasSavedRun && (
              <button
                type="button"
                className="pixel-btn"
                onClick={onContinueRun}
                style={{
                  padding: '0.82rem 1.45rem',
                  fontSize: '0.9rem',
                  color: 'var(--gold)',
                  boxShadow:
                    'inset 0 0 0 2px var(--gold), inset 0 -4px 0 0 rgba(0, 0, 0, 0.45), 0 4px 0 0 rgba(0, 0, 0, 0.5)',
                }}
              >
                Continue Run
              </button>
            )}

            {onStartTutorial && (
              <button
                type="button"
                className="pixel-btn"
                onClick={onStartTutorial}
                style={{ padding: '0.82rem 1.45rem', fontSize: '0.9rem' }}
              >
                <PixelSprite id="ui_star" size={18} />
                Tutorial
              </button>
            )}

            {onStartDaily && (
              <button
                type="button"
                className="pixel-btn"
                onClick={onStartDaily}
                title={dailyTitle}
                style={{ padding: '0.82rem 1.35rem', fontSize: '0.88rem' }}
              >
                Daily Challenge
              </button>
            )}

            {onOpenGacha && (
              <button
                type="button"
                className="pixel-btn"
                onClick={onOpenGacha}
                title={`${meta.pearls} Pearls banked`}
                style={{
                  padding: '0.82rem 1.35rem',
                  fontSize: '0.88rem',
                  color:
                    meta.pearls >= GACHA_PULL_COST_1 || meta.goldenTickets > 0
                      ? 'var(--gold)'
                      : 'var(--text-main)',
                  boxShadow:
                    meta.pearls >= GACHA_PULL_COST_1 || meta.goldenTickets > 0
                      ? 'inset 0 0 0 2px var(--gold), inset 0 -4px 0 0 rgba(0, 0, 0, 0.45), 0 4px 0 0 rgba(0, 0, 0, 0.5)'
                      : undefined,
                }}
              >
                <PixelSprite id="ui_pearl" size={18} />
                Gacha
              </button>
            )}
          </div>

          {/* Utility Strip (plain literal labels, no cramped counts) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.6rem',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              className="pixel-btn"
              onClick={onOpenAquarium}
              style={{ padding: '0.58rem 0.95rem', fontSize: '0.75rem' }}
            >
              <PixelSprite id="ui_trophy" size={16} />
              Aquarium
            </button>

            {onOpenLocker && (
              <button
                type="button"
                className="pixel-btn"
                onClick={onOpenLocker}
                title={
                  equippedStartHatId
                    ? `Equipped: ${HAT_BY_ID[equippedStartHatId].name}`
                    : undefined
                }
                style={{ padding: '0.58rem 0.95rem', fontSize: '0.75rem' }}
              >
                {equippedStartHatId ? (
                  <ExpansionSprite id={equippedStartHatId} size={16} />
                ) : (
                  <PixelSprite id="ui_bobber" size={16} />
                )}
                Locker
              </button>
            )}

            {onOpenHandbook && (
              <button
                type="button"
                className="pixel-btn"
                onClick={onOpenHandbook}
                style={{ padding: '0.58rem 0.95rem', fontSize: '0.75rem' }}
              >
                Guide
              </button>
            )}

            {onOpenBadges && (
              <button
                type="button"
                className="pixel-btn"
                onClick={onOpenBadges}
                style={{ padding: '0.58rem 0.95rem', fontSize: '0.75rem' }}
              >
                Badges
              </button>
            )}

            {onOpenHotkeys && (
              <button
                type="button"
                className="pixel-btn"
                onClick={onOpenHotkeys}
                style={{ padding: '0.58rem 0.95rem', fontSize: '0.75rem' }}
              >
                Settings
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default TitleScreen;
