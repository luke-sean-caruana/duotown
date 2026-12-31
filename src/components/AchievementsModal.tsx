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
        className="pixel-panel"
        style={{
          width: 'min(52rem, 94vw)',
          maxHeight: '90vh',
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <h2 className="font-display" style={{ fontSize: '1.125rem' }}>
            Daily Challenge and Badges
          </h2>
          <button
            type="button"
            className="pixel-btn"
            onClick={onClose}
            aria-label="Close badges"
            style={{ padding: '6px 12px', fontSize: '0.75rem' }}
          >
            X
          </button>
        </div>

        <div
          className="pixel-scroll"
          style={{
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            paddingRight: 4,
          }}
        >
          {/* Daily challenge */}
          <div
            className="pixel-surface"
            style={{
              padding: '12px 14px',
              marginBottom: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px 16px',
              flexWrap: 'wrap',
              flexShrink: 0,
              fontSize: '1.0625rem',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 14rem', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px 12px', flexWrap: 'wrap' }}>
                <span className="font-display" style={{ fontSize: '0.9375rem', color: 'var(--gold)' }}>
                  {dailyChallenge.title}
                </span>
                <code
                  title="Seed"
                  style={{ fontFamily: 'monospace', fontSize: '0.8125rem', color: 'var(--text-muted)' }}
                >
                  {seedCode}
                </code>
              </div>
              <p style={{ lineHeight: 1.2 }}>{dailyChallenge.ruleDesc}</p>
              {dailyRod && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <PixelSprite id={dailyRod.spriteId} size={18} />
                  {dailyRod.name}
                </div>
              )}
            </div>

            {onStartDaily && (
              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                onClick={onStartDaily}
                style={{ flexShrink: 0, fontSize: '0.875rem', margin: 4 }}
              >
                Play Daily
              </button>
            )}
          </div>

          <h3
            className="font-display"
            style={{ fontSize: '0.875rem', fontWeight: 400, flexShrink: 0 }}
          >
            Badges ({unlockedCount}/{totalCount})
          </h3>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 15rem), 1fr))',
              gap: 8,
              flexShrink: 0,
            }}
          >
            {ACHIEVEMENT_LIST.map((badge: AchievementDef) => {
              const unlocked = unlockedSet.has(badge.id);
              return (
                <div
                  key={badge.id}
                  className="pixel-surface"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 10px',
                    background: unlocked ? 'var(--bg-panel-elevated)' : undefined,
                  }}
                >
                  <div
                    style={{
                      flexShrink: 0,
                      filter: unlocked ? undefined : 'brightness(0) invert(0.55)',
                    }}
                  >
                    <PixelSprite
                      id={badge.spriteId}
                      size={40}
                      alt={unlocked ? 'Unlocked' : 'Locked'}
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
                          fontSize: '0.75rem',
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
                          fontSize: '0.75rem',
                          flexShrink: 0,
                        }}
                      >
                        +{badge.rewardPearls}
                        <PixelSprite id="ui_pearl" size={14} alt="Pearls" />
                      </span>
                    </div>
                    <span style={{ fontSize: '1rem', color: 'var(--text-muted)', lineHeight: 1.15 }}>
                      {badge.desc}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AchievementsModal;
