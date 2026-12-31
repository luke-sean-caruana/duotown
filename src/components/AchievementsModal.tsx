import { useEffect } from 'react';
import { ROD_BY_ID } from '../data/catalog';
import { ACHIEVEMENT_LIST } from '../systems/achievements';
import { formatSeedCode } from '../systems/seededRng';
import type { AchievementDef, AchievementState, DailyChallengeConfig } from '../systems/types';
import { PixelSprite } from './PixelSprite';

export interface AchievementsModalProps {
  state: AchievementState;
  dailyChallenge: DailyChallengeConfig;
  onStartDaily?: () => void;
  onClose: () => void;
}

export function AchievementsModal({
  state,
  dailyChallenge,
  onStartDaily,
  onClose,
}: AchievementsModalProps) {
  const unlockedSet = new Set(state.unlockedIds);
  const unlockedCount = unlockedSet.size;
  const totalCount = ACHIEVEMENT_LIST.length;
  const seedCode = formatSeedCode(dailyChallenge.seed);
  const dailyRod = ROD_BY_ID[dailyChallenge.rodId];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Challenge and Angler Badges"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="pixel-panel anim-banner-in"
        style={{
          width: 'min(820px, 94vw)',
          maxHeight: '88vh',
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <h2 className="font-display" style={{ fontSize: 18, color: 'var(--text-main)' }}>
            Daily Challenge & Badges
          </h2>
          <button
            type="button"
            className="pixel-btn"
            onClick={onClose}
            aria-label="Close badges"
            style={{ padding: '6px 12px', fontSize: 12 }}
          >
            X
          </button>
        </div>

        {/* Daily Challenge Card */}
        <div
          style={{
            background: 'var(--bg-panel-deep)',
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 220 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="font-display" style={{ fontSize: 15, color: 'var(--gold)' }}>
                {dailyChallenge.title}
              </span>
              <code
                style={{
                  fontFamily: 'monospace',
                  fontSize: 13,
                  padding: '2px 7px',
                  background: 'var(--bg-panel-elevated)',
                  color: 'var(--text-main)',
                }}
              >
                {seedCode}
              </code>
            </div>

            <p style={{ fontSize: 19, color: 'var(--text-muted)', lineHeight: 1.2 }}>
              {dailyChallenge.ruleDesc}
            </p>

            {dailyRod && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 17,
                  color: 'var(--text-main)',
                }}
              >
                <PixelSprite id={dailyRod.spriteId} size={18} alt={dailyRod.name} />
                <span style={{ color: 'var(--text-muted)' }}>Rod:</span>
                <span>{dailyRod.name}</span>
              </div>
            )}
          </div>

          {onStartDaily && (
            <button
              type="button"
              className="pixel-btn pixel-btn-primary"
              onClick={onStartDaily}
              style={{ flexShrink: 0 }}
            >
              Play Daily
            </button>
          )}
        </div>

        {/* Badges Section Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <h3 className="font-display" style={{ fontSize: 14, color: 'var(--text-main)' }}>
            Angler Badges
          </h3>
          <span className="font-display" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {unlockedCount} / {totalCount}
          </span>
        </div>

        {/* Scrollable Grid of 18 Badges */}
        <div
          className="pixel-scroll"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
            gap: 10,
            paddingRight: 4,
          }}
        >
          {ACHIEVEMENT_LIST.map((badge: AchievementDef) => {
            const unlocked = unlockedSet.has(badge.id);

            return (
              <div
                key={badge.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 12px',
                  background: unlocked ? 'var(--bg-panel-elevated)' : 'var(--bg-panel-deep)',
                  opacity: unlocked ? 1 : 0.72,
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    filter: unlocked ? 'none' : 'brightness(0) opacity(0.38)',
                  }}
                >
                  <PixelSprite
                    id={badge.spriteId}
                    size={40}
                    alt={unlocked ? badge.name : 'Locked badge'}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                    }}
                  >
                    <span
                      className="font-display"
                      style={{
                        fontSize: 11,
                        color: unlocked ? 'var(--text-main)' : 'var(--text-muted)',
                        lineHeight: 1.25,
                      }}
                    >
                      {badge.name}
                    </span>

                    <span
                      className="font-display"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        fontSize: 10,
                        color: unlocked ? 'var(--pearl)' : 'rgba(214, 178, 255, 0.72)',
                        flexShrink: 0,
                      }}
                    >
                      +{badge.rewardPearls} {badge.rewardPearls === 1 ? 'Pearl' : 'Pearls'}
                      <PixelSprite id="ui_pearl" size={13} />
                    </span>
                  </div>

                  <span
                    style={{
                      fontSize: 17,
                      color: unlocked ? 'var(--text-muted)' : 'var(--text-dim)',
                      lineHeight: 1.15,
                    }}
                  >
                    {badge.desc}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default AchievementsModal;
