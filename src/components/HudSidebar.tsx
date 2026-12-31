import { useState } from 'react';
import type { RunState } from '../types/game';
import type { HatId, LocationId, RelicRodId, WaterType } from '../expansion/types';
import { BOSS_RULE_BY_ID, ROD_BY_ID } from '../data/catalog';
import { LOCATION_BY_ID, WATER_TYPE_LABELS } from '../expansion/locations';
import { HAT_BY_ID, RELIC_ROD_BY_ID, RIVAL_BOSS_BY_RULE } from '../expansion/bossUnlocks';
import { PixelSprite } from './PixelSprite';
import { ExpansionSprite } from './ExpansionSprite';

export interface HudSidebarProps {
  run: RunState;
  locationId: LocationId;
  locationPicked?: boolean;
  equippedHatId: HatId | null;
  activeRelicRodId: RelicRodId | null;
  liveScore: number;
  liveMult: number;
  crtEnabled: boolean;
  sfxMuted: boolean;
  bgmMuted: boolean;
  unlockedBadgesCount: number;
  collectionCount: number;
  bankedPearls: number;
  interestCap: number;
  onOpenAquarium: () => void;
  onOpenLocker: () => void;
  onOpenHandbook: () => void;
  onOpenAchievements: () => void;
  onOpenHotkeys?: () => void;
  onToggleCrt: () => void;
  onToggleSfx: () => void;
  onToggleBgm: () => void;
  onQuitToTitle: () => void;
}

const WATER_COLORS: Record<WaterType, { bg: string; text: string }> = {
  freshwater: { bg: 'rgba(46, 213, 115, 0.18)', text: '#6ff0a3' },
  saltwater: { bg: 'rgba(45, 140, 255, 0.2)', text: '#7ec0ff' },
  brackish: { bg: 'rgba(167, 184, 74, 0.2)', text: '#d2e278' },
  abyssal: { bg: 'rgba(197, 108, 240, 0.2)', text: '#ddb0ff' },
};

const HAIRLINE = '1px solid rgba(52, 78, 105, 0.48)';

function formatMult(mult: number): string {
  if (Number.isInteger(mult)) return String(mult);
  return mult.toFixed(1).replace(/\.0$/, '');
}

export function HudSidebar({
  run,
  locationId,
  locationPicked = true,
  equippedHatId,
  activeRelicRodId,
  liveScore,
  liveMult,
  sfxMuted,
  bgmMuted,
  unlockedBadgesCount,
  collectionCount,
  bankedPearls,
  interestCap,
  onOpenAquarium,
  onOpenLocker,
  onOpenHandbook,
  onOpenAchievements,
  onOpenHotkeys,
  onToggleSfx,
  onToggleBgm,
  onQuitToTitle,
}: HudSidebarProps) {
  const [hoveredGear, setHoveredGear] = useState<'rod' | 'hat' | null>(null);

  const location = LOCATION_BY_ID[locationId];
  const waterStyle = WATER_COLORS[location.waterType];
  const boss = run.activeBossRuleId ? RIVAL_BOSS_BY_RULE[run.activeBossRuleId] : null;
  const bossRule = run.activeBossRuleId ? BOSS_RULE_BY_ID[run.activeBossRuleId] : null;

  const baseRod = ROD_BY_ID[run.rodId];
  const relicRod = activeRelicRodId ? RELIC_ROD_BY_ID[activeRelicRodId] : null;
  const hat = equippedHatId ? HAT_BY_ID[equippedHatId] : null;

  const target = Math.max(1, run.targetScore);
  const progressPct = Math.min(100, Math.round((run.roundScore / target) * 100));
  const goalCleared = run.roundScore >= run.targetScore && run.targetScore > 0;
  const nextInterest = Math.min(interestCap, Math.floor(Math.max(0, run.money) / 5));

  const recentLivewell = run.livewell.slice(-6);
  const activeBlind = run.blinds[run.activeBlindIndex];

  return (
    <aside
      data-tour="hud-sidebar"
      className="pixel-panel"
      aria-label="Run status"
      style={{
        width: '100%',
        height: '100%',
        padding: '0.6rem 0.7rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* Header: Tide / Endless + Location */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem', flexShrink: 0 }}>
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
              fontSize: '0.92rem',
              color: run.endless ? 'var(--pearl)' : 'var(--gold)',
              letterSpacing: '0.02em',
            }}
          >
            {run.endless ? `Endless ${run.tide}` : `Tide ${run.tide}`}
          </span>
          {activeBlind && (
            <span
              style={{
                fontSize: '0.95rem',
                color: 'var(--text-muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {activeBlind.name}
            </span>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.35rem',
          }}
        >
          <span
            style={{
              fontSize: '1.12rem',
              color: locationPicked ? 'var(--text-main)' : 'var(--text-muted)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {locationPicked ? location.name : 'Choose water'}
          </span>
          {locationPicked && (
            <span
              style={{
                fontSize: '0.82rem',
                padding: '0.06rem 0.35rem',
                background: waterStyle.bg,
                color: waterStyle.text,
                flexShrink: 0,
              }}
            >
              {WATER_TYPE_LABELS[location.waterType]}
            </span>
          )}
        </div>
      </div>

      {/* Scrollable middle body (only scrolls if needed at XL scale on short screens) */}
      <div
        className="pixel-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
        }}
      >
        {/* Active Rival Boss card */}
        {boss && bossRule && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.38rem 0.48rem',
              background: 'rgba(166, 30, 43, 0.22)',
              border: '1px solid rgba(201, 42, 56, 0.55)',
            }}
          >
            <div style={{ flexShrink: 0, lineHeight: 0 }}>
              <ExpansionSprite id={boss.portraitId} size={40} alt={boss.name} />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                className="font-display"
                style={{
                  fontSize: '0.68rem',
                  color: '#ff9aa4',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {boss.name}
              </div>
              <div style={{ fontSize: '0.92rem', color: 'var(--text-main)', lineHeight: 1.1 }}>
                {bossRule.name}
              </div>
              <div
                style={{
                  fontSize: '0.84rem',
                  color: '#ffd0d4',
                  lineHeight: 1.1,
                  marginTop: '0.08rem',
                }}
              >
                {bossRule.shortDesc}
              </div>
            </div>
          </div>
        )}

        {/* Target Goal & Round Score */}
        <div
          style={{
            borderTop: HAIRLINE,
            paddingTop: '0.42rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.24rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>Goal</span>
            <span
              className="font-display"
              style={{
                fontSize: '0.86rem',
                color: 'var(--gold)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.targetScore.toLocaleString()}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>Round score</span>
            <span
              className="font-display"
              style={{
                fontSize: '0.92rem',
                color: goalCleared ? 'var(--emerald)' : 'var(--text-main)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.roundScore.toLocaleString()}
            </span>
          </div>

          <div
            aria-label={`Round progress ${progressPct}%`}
            className="pixel-surface"
            style={{
              height: '0.55rem',
              overflow: 'hidden',
              marginTop: '0.12rem',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                background: goalCleared ? 'var(--emerald)' : 'var(--score-blue)',
                transition: 'width 180ms ease',
              }}
            />
          </div>
        </div>

        {/* Balatro Score x Mult readout */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
          }}
        >
          <div
            className="score-chip"
            style={{
              flex: 1,
              minWidth: 0,
              padding: '0.32rem 0.35rem',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '0.56rem', opacity: 0.92, letterSpacing: '0.04em' }}>
              Score
            </div>
            <div
              style={{
                fontSize: '0.92rem',
                marginTop: '0.12rem',
                fontVariantNumeric: 'tabular-nums',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {Math.round(liveScore).toLocaleString()}
            </div>
          </div>

          <span
            className="font-display"
            aria-hidden="true"
            style={{ fontSize: '0.9rem', color: 'var(--text-muted)', flexShrink: 0 }}
          >
            ×
          </span>

          <div
            className="mult-chip"
            style={{
              flex: 1,
              minWidth: 0,
              padding: '0.32rem 0.35rem',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '0.56rem', opacity: 0.92, letterSpacing: '0.04em' }}>
              Mult
            </div>
            <div
              style={{
                fontSize: '0.92rem',
                marginTop: '0.12rem',
                fontVariantNumeric: 'tabular-nums',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {formatMult(liveMult)}
            </div>
          </div>
        </div>

        {/* 2x2 Resource grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.35rem',
          }}
        >
          <div
            className="pixel-surface"
            style={{
              padding: '0.34rem 0.48rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.1rem',
            }}
          >
            <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Casts</span>
            <span
              className="font-display"
              style={{
                fontSize: '0.9rem',
                color: run.castsRemaining <= 1 ? 'var(--mult-red)' : 'var(--score-blue)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.castsRemaining}/{run.maxCasts}
            </span>
          </div>

          <div
            className="pixel-surface"
            style={{
              padding: '0.34rem 0.48rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.1rem',
            }}
          >
            <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Chum</span>
            <span
              className="font-display"
              style={{
                fontSize: '0.9rem',
                color: run.chumRemaining > 0 ? 'var(--emerald)' : 'var(--text-dim)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.chumRemaining}/{run.maxChum}
            </span>
          </div>

          <div
            className="pixel-surface"
            style={{
              padding: '0.34rem 0.48rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.1rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Cash</span>
              <span
                style={{
                  fontSize: '0.78rem',
                  color: nextInterest > 0 ? '#e8c468' : 'var(--text-dim)',
                  fontVariantNumeric: 'tabular-nums',
                }}
                title={`Next interest: +$${nextInterest} (cap $${interestCap})`}
              >
                +${nextInterest}
              </span>
            </div>
            <span
              className="font-display"
              style={{
                fontSize: '0.9rem',
                color: 'var(--gold)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              ${run.money}
            </span>
          </div>

          <div
            className="pixel-surface"
            title={`Banked for Harbor Gacha (+${run.pearls} this run)`}
            style={{
              padding: '0.34rem 0.48rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.1rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Pearls</span>
              {run.pearls > 0 && (
                <span
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--pearl)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  +{run.pearls}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <PixelSprite id="ui_pearl" size={16} />
              <span
                className="font-display"
                style={{
                  fontSize: '0.9rem',
                  color: 'var(--pearl)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {bankedPearls}
              </span>
            </div>
          </div>
        </div>

        {/* Active Gear: Rod & Hat */}
        <div
          style={{
            borderTop: HAIRLINE,
            paddingTop: '0.38rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.24rem',
            position: 'relative',
          }}
        >
          <div
            tabIndex={0}
            onMouseEnter={() => setHoveredGear('rod')}
            onMouseLeave={() => setHoveredGear((prev) => (prev === 'rod' ? null : prev))}
            onFocus={() => setHoveredGear('rod')}
            onBlur={() => setHoveredGear((prev) => (prev === 'rod' ? null : prev))}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              cursor: 'default',
            }}
          >
            {relicRod ? (
              <ExpansionSprite id={relicRod.id} size={20} alt={relicRod.name} />
            ) : (
              <PixelSprite id={baseRod.spriteId} size={20} alt={baseRod.name} />
            )}
            <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', flexShrink: 0 }}>
              Rod
            </span>
            <span
              style={{
                fontSize: '1rem',
                color: relicRod ? 'var(--gold)' : 'var(--text-main)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {relicRod ? relicRod.name : baseRod.name}
            </span>
          </div>

          {hat && (
            <div
              tabIndex={0}
              onMouseEnter={() => setHoveredGear('hat')}
              onMouseLeave={() => setHoveredGear((prev) => (prev === 'hat' ? null : prev))}
              onFocus={() => setHoveredGear('hat')}
              onBlur={() => setHoveredGear((prev) => (prev === 'hat' ? null : prev))}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                cursor: 'default',
              }}
            >
              <ExpansionSprite id={hat.id} size={20} alt={hat.name} />
              <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', flexShrink: 0 }}>
                Hat
              </span>
              <span
                style={{
                  fontSize: '1rem',
                  color: 'var(--text-main)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {hat.name}
              </span>
            </div>
          )}

          {hoveredGear === 'rod' && (
            <div
              className="pixel-panel"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 'calc(100% + 0.25rem)',
                padding: '0.45rem 0.55rem',
                zIndex: 60,
                pointerEvents: 'none',
              }}
            >
              <div className="font-display" style={{ fontSize: '0.68rem', color: 'var(--gold)' }}>
                {relicRod ? relicRod.name : baseRod.name}
              </div>
              {relicRod ? (
                <>
                  <div style={{ fontSize: '0.9rem', color: 'var(--emerald)', marginTop: '0.15rem' }}>
                    {relicRod.upside}
                  </div>
                  <div style={{ fontSize: '0.9rem', color: '#ff9aa4', marginTop: '0.1rem' }}>
                    {relicRod.tradeoff}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                  {baseRod.shortDesc}
                </div>
              )}
            </div>
          )}

          {hoveredGear === 'hat' && hat && (
            <div
              className="pixel-panel"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 'calc(100% + 0.25rem)',
                padding: '0.45rem 0.55rem',
                zIndex: 60,
                pointerEvents: 'none',
              }}
            >
              <div className="font-display" style={{ fontSize: '0.68rem', color: 'var(--text-main)' }}>
                {hat.name}
              </div>
              <div style={{ fontSize: '0.9rem', color: 'var(--emerald)', marginTop: '0.15rem' }}>
                {hat.upside}
              </div>
              <div style={{ fontSize: '0.9rem', color: '#ff9aa4', marginTop: '0.1rem' }}>
                {hat.tradeoff}
              </div>
            </div>
          )}
        </div>

        {/* Livewell mini row (up to 6 catches) */}
        <div
          style={{
            borderTop: HAIRLINE,
            paddingTop: '0.38rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.28rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>Livewell</span>
            <span
              style={{
                fontSize: '0.82rem',
                color: 'var(--text-muted)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.livewell.length} caught
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(6, 1fr)',
              gap: '0.25rem',
            }}
          >
            {Array.from({ length: 6 }).map((_, idx) => {
              const fish = recentLivewell[idx];
              return (
                <div
                  key={fish ? fish.uid : `empty-${idx}`}
                  className="pixel-surface"
                  title={
                    fish
                      ? `${fish.name} (${fish.weightKg.toFixed(1)} kg, ${fish.scoreValue.toLocaleString()} pts)`
                      : undefined
                  }
                  style={{
                    height: '2.1rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  {fish ? (
                    <PixelSprite
                      id={fish.speciesId}
                      size={28}
                      edition={fish.edition}
                      alt={fish.name}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom 2-row compact menu (always visible) */}
      <div
        style={{
          flexShrink: 0,
          borderTop: HAIRLINE,
          paddingTop: '0.45rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.32rem',
          }}
        >
          <button
            type="button"
            className="pixel-btn"
            title={`Aquarium (${collectionCount}/30)`}
            onClick={onOpenAquarium}
            style={{
              padding: '0.36rem 0.35rem',
              fontSize: '0.62rem',
              whiteSpace: 'nowrap',
            }}
          >
            Aquarium
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={onOpenLocker}
            style={{
              padding: '0.36rem 0.35rem',
              fontSize: '0.62rem',
              whiteSpace: 'nowrap',
            }}
          >
            Locker
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={onOpenHandbook}
            style={{
              padding: '0.36rem 0.35rem',
              fontSize: '0.62rem',
              whiteSpace: 'nowrap',
            }}
          >
            Guide
          </button>
          <button
            type="button"
            className="pixel-btn"
            title={`Badges (${unlockedBadgesCount}/18)`}
            onClick={onOpenAchievements}
            style={{
              padding: '0.36rem 0.35rem',
              fontSize: '0.62rem',
              whiteSpace: 'nowrap',
            }}
          >
            Badges
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '0.25rem',
          }}
        >
          <button
            type="button"
            className="pixel-btn"
            title="Settings and hotkeys"
            onClick={() => onOpenHotkeys?.()}
            style={{
              padding: '0.34rem 0.2rem',
              fontSize: '0.58rem',
              whiteSpace: 'nowrap',
            }}
          >
            Settings
          </button>
          <button
            type="button"
            className="pixel-btn"
            aria-pressed={!sfxMuted}
            title="Toggle sound effects"
            onClick={onToggleSfx}
            style={{
              padding: '0.34rem 0.2rem',
              fontSize: '0.58rem',
              color: sfxMuted ? 'var(--text-muted)' : 'var(--text-main)',
              textDecoration: sfxMuted ? 'line-through' : 'none',
            }}
          >
            SFX
          </button>
          <button
            type="button"
            className="pixel-btn"
            aria-pressed={!bgmMuted}
            title="Toggle background music"
            onClick={onToggleBgm}
            style={{
              padding: '0.34rem 0.2rem',
              fontSize: '0.58rem',
              color: bgmMuted ? 'var(--text-muted)' : 'var(--text-main)',
              textDecoration: bgmMuted ? 'line-through' : 'none',
            }}
          >
            BGM
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={onQuitToTitle}
            style={{
              padding: '0.34rem 0.2rem',
              fontSize: '0.58rem',
              color: '#ff9aa4',
            }}
          >
            Menu
          </button>
        </div>
      </div>
    </aside>
  );
}

export default HudSidebar;
