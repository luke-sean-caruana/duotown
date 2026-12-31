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
  crtEnabled,
  sfxMuted,
  bgmMuted,
  unlockedBadgesCount,
  collectionCount,
  interestCap,
  onOpenAquarium,
  onOpenLocker,
  onOpenHandbook,
  onOpenAchievements,
  onOpenHotkeys,
  onToggleCrt,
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
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* Header: Tide / Endless + Location */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 6,
          }}
        >
          <span
            className="font-display"
            style={{
              fontSize: 15,
              color: run.endless ? 'var(--pearl)' : 'var(--gold)',
              letterSpacing: '0.02em',
            }}
          >
            {run.endless ? `Endless ${run.tide}` : `Tide ${run.tide}`}
          </span>
          {activeBlind && (
            <span
              style={{
                fontSize: 16,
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
            gap: 6,
          }}
        >
          <span
            style={{
              fontSize: 19,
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
                fontSize: 14,
                padding: '1px 6px',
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

      {/* Active Rival Boss card */}
      {boss && bossRule && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 8px',
            background: 'rgba(166, 30, 43, 0.22)',
            border: '2px solid var(--mult-red-dark)',
          }}
        >
          <div style={{ flexShrink: 0, lineHeight: 0 }}>
            <ExpansionSprite id={boss.portraitId} size={44} alt={boss.name} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              className="font-display"
              style={{
                fontSize: 11,
                color: '#ff9aa4',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {boss.name}
            </div>
            <div style={{ fontSize: 15, color: 'var(--text-main)', lineHeight: 1.1 }}>
              {bossRule.name}
            </div>
            <div style={{ fontSize: 14, color: '#ffd0d4', lineHeight: 1.1, marginTop: 1 }}>
              {bossRule.shortDesc}
            </div>
          </div>
        </div>
      )}

      {/* Target Goal & Round Score */}
      <div
        style={{
          borderTop: '1px solid rgba(52, 78, 105, 0.55)',
          paddingTop: 7,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>Goal</span>
          <span
            className="font-display"
            style={{ fontSize: 14, color: 'var(--gold)', fontVariantNumeric: 'tabular-nums' }}
          >
            {run.targetScore.toLocaleString()}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>Round score</span>
          <span
            className="font-display"
            style={{
              fontSize: 15,
              color: goalCleared ? 'var(--emerald)' : 'var(--text-main)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {run.roundScore.toLocaleString()}
          </span>
        </div>

        <div
          aria-label={`Round progress ${progressPct}%`}
          style={{
            height: 10,
            background: 'var(--bg-panel-deep)',
            border: '2px solid var(--border-pixel-dark)',
            overflow: 'hidden',
            marginTop: 2,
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
          gap: 6,
        }}
      >
        <div
          className="score-chip"
          style={{
            flex: 1,
            minWidth: 0,
            padding: '5px 6px',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 9, opacity: 0.92, letterSpacing: '0.04em' }}>Score</div>
          <div
            style={{
              fontSize: 15,
              marginTop: 2,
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
          style={{ fontSize: 15, color: 'var(--text-muted)', flexShrink: 0 }}
        >
          ×
        </span>

        <div
          className="mult-chip"
          style={{
            flex: 1,
            minWidth: 0,
            padding: '5px 6px',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 9, opacity: 0.92, letterSpacing: '0.04em' }}>Mult</div>
          <div
            style={{
              fontSize: 15,
              marginTop: 2,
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
          gap: 6,
        }}
      >
        <div
          style={{
            background: 'rgba(11, 22, 34, 0.68)',
            padding: '6px 8px',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>Casts</span>
          <span
            className="font-display"
            style={{
              fontSize: 15,
              color: run.castsRemaining <= 1 ? 'var(--mult-red)' : 'var(--score-blue)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {run.castsRemaining}/{run.maxCasts}
          </span>
        </div>

        <div
          style={{
            background: 'rgba(11, 22, 34, 0.68)',
            padding: '6px 8px',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>Chum</span>
          <span
            className="font-display"
            style={{
              fontSize: 15,
              color: run.chumRemaining > 0 ? 'var(--emerald)' : 'var(--text-dim)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {run.chumRemaining}/{run.maxChum}
          </span>
        </div>

        <div
          style={{
            background: 'rgba(11, 22, 34, 0.68)',
            padding: '6px 8px',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>Cash</span>
            <span
              style={{
                fontSize: 13,
                color: nextInterest > 0 ? '#e8c468' : 'var(--text-muted)',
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
              fontSize: 15,
              color: 'var(--gold)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            ${run.money}
          </span>
        </div>

        <div
          style={{
            background: 'rgba(11, 22, 34, 0.68)',
            padding: '6px 8px',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>Pearls</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <PixelSprite id="ui_pearl" size={16} />
            <span
              className="font-display"
              style={{
                fontSize: 15,
                color: 'var(--pearl)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.pearls}
            </span>
          </div>
        </div>
      </div>

      {/* Active Gear: Rod & Hat */}
      <div
        style={{
          borderTop: '1px solid rgba(52, 78, 105, 0.55)',
          paddingTop: 6,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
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
            gap: 6,
            cursor: 'default',
          }}
        >
          {relicRod ? (
            <ExpansionSprite id={relicRod.id} size={20} alt={relicRod.name} />
          ) : (
            <PixelSprite id={baseRod.spriteId} size={20} alt={baseRod.name} />
          )}
          <span style={{ fontSize: 14, color: 'var(--text-muted)', flexShrink: 0 }}>Rod</span>
          <span
            style={{
              fontSize: 17,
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
              gap: 6,
              cursor: 'default',
            }}
          >
            <ExpansionSprite id={hat.id} size={20} alt={hat.name} />
            <span style={{ fontSize: 14, color: 'var(--text-muted)', flexShrink: 0 }}>Hat</span>
            <span
              style={{
                fontSize: 17,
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
              bottom: 'calc(100% + 4px)',
              padding: '7px 9px',
              zIndex: 60,
              pointerEvents: 'none',
            }}
          >
            <div className="font-display" style={{ fontSize: 11, color: 'var(--gold)' }}>
              {relicRod ? relicRod.name : baseRod.name}
            </div>
            {relicRod ? (
              <>
                <div style={{ fontSize: 15, color: 'var(--emerald)', marginTop: 2 }}>
                  {relicRod.upside}
                </div>
                <div style={{ fontSize: 15, color: '#ff9aa4', marginTop: 1 }}>
                  {relicRod.tradeoff}
                </div>
              </>
            ) : (
              <div style={{ fontSize: 15, color: 'var(--text-muted)', marginTop: 2 }}>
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
              bottom: 'calc(100% + 4px)',
              padding: '7px 9px',
              zIndex: 60,
              pointerEvents: 'none',
            }}
          >
            <div className="font-display" style={{ fontSize: 11, color: 'var(--text-main)' }}>
              {hat.name}
            </div>
            <div style={{ fontSize: 15, color: 'var(--emerald)', marginTop: 2 }}>
              {hat.upside}
            </div>
            <div style={{ fontSize: 15, color: '#ff9aa4', marginTop: 1 }}>
              {hat.tradeoff}
            </div>
          </div>
        )}
      </div>

      {/* Livewell mini row (up to 6 catches) */}
      <div
        style={{
          borderTop: '1px solid rgba(52, 78, 105, 0.55)',
          paddingTop: 6,
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>Livewell</span>
          <span
            style={{
              fontSize: 14,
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
            gap: 4,
          }}
        >
          {Array.from({ length: 6 }).map((_, idx) => {
            const fish = recentLivewell[idx];
            return (
              <div
                key={fish ? fish.uid : `empty-${idx}`}
                title={
                  fish
                    ? `${fish.name} (${fish.weightKg.toFixed(1)} kg, ${fish.scoreValue.toLocaleString()} pts)`
                    : 'Empty livewell slot'
                }
                style={{
                  height: 36,
                  background: 'rgba(11, 22, 34, 0.72)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                {fish ? (
                  <PixelSprite
                    id={fish.speciesId}
                    size={30}
                    edition={fish.edition}
                    alt={fish.name}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom compact buttons & toggles */}
      <div
        style={{
          marginTop: 'auto',
          borderTop: '1px solid rgba(52, 78, 105, 0.55)',
          paddingTop: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 6,
          }}
        >
          <button
            type="button"
            className="pixel-btn"
            onClick={onOpenAquarium}
            style={{
              padding: '6px 6px',
              fontSize: 10,
              textTransform: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Aquarium ({collectionCount}/30)
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={onOpenLocker}
            style={{
              padding: '6px 6px',
              fontSize: 10,
              textTransform: 'none',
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
              padding: '6px 6px',
              fontSize: 10,
              textTransform: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Guide
          </button>
          <button
            type="button"
            className="pixel-btn"
            onClick={onOpenAchievements}
            style={{
              padding: '6px 6px',
              fontSize: 10,
              textTransform: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Badges ({unlockedBadgesCount}/18)
          </button>
        </div>

        {onOpenHotkeys && (
          <button
            type="button"
            className="pixel-btn"
            onClick={onOpenHotkeys}
            style={{
              width: '100%',
              padding: '5px 6px',
              fontSize: 10,
              textTransform: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Hotkeys
          </button>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 4,
          }}
        >
          <button
            type="button"
            className="pixel-btn"
            aria-pressed={crtEnabled}
            title="Toggle CRT scanline filter"
            onClick={onToggleCrt}
            style={{
              padding: '5px 4px',
              fontSize: 10,
              color: crtEnabled ? 'var(--emerald)' : 'var(--text-muted)',
            }}
          >
            CRT
          </button>
          <button
            type="button"
            className="pixel-btn"
            aria-pressed={!sfxMuted}
            title="Toggle sound effects"
            onClick={onToggleSfx}
            style={{
              padding: '5px 4px',
              fontSize: 10,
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
              padding: '5px 4px',
              fontSize: 10,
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
              padding: '5px 4px',
              fontSize: 10,
              textTransform: 'none',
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
