import type { BlindSelectViewProps } from '../types/components';
import type { BlindType, TideTagId } from '../types/game';
import { BOSS_RULE_BY_ID, TIDE_TAG_BY_ID } from '../data/catalog';
import { PixelSprite } from './PixelSprite';

const BLIND_ACCENTS: Record<BlindType, string> = {
  calm: '#3b9cff',
  choppy: '#ffae26',
  boss: '#ff4757',
};

const BLIND_LABELS: Record<BlindType, string> = {
  calm: 'Calm Waters',
  choppy: 'Choppy Waters',
  boss: 'Boss Contest',
};

export function BlindSelectView({
  tide,
  blinds,
  activeTags,
  onPlayBlind,
  onSkipBlind,
}: BlindSelectViewProps) {
  const activeIdx = blinds.findIndex((b) => !b.cleared && !b.skipped);

  return (
    <div
      className="pixel-scroll"
      style={{
        width: '100%',
        height: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        padding: '0.5rem 0.25rem',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '68rem',
          margin: 'auto',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: '0.75rem',
        }}
      >
        {/* Header Row */}
        <div
          className="pixel-panel"
          style={{
            padding: '0.6rem 0.95rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <PixelSprite id="ui_bobber" size={24} />
            <h2
              className="font-display"
              style={{ fontSize: '1.1rem', color: 'var(--text-main)' }}
            >
              {tide > 8 ? `Endless Tide ${tide}` : `Tide ${tide}`}
            </h2>
          </div>

          {/* Active Pending Tide Tags */}
          {activeTags.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ color: 'var(--text-muted)', fontSize: '1.02rem' }}>
                Active Tags
              </span>
              {activeTags.map((rawId, idx) => {
                const tag = TIDE_TAG_BY_ID[rawId as TideTagId];
                return (
                  <div
                    key={`${rawId}-${idx}`}
                    className="pixel-surface"
                    title={tag?.shortDesc}
                    style={{
                      padding: '0.18rem 0.5rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      fontSize: '0.98rem',
                      color: 'var(--gold)',
                    }}
                  >
                    {tag && <PixelSprite id={tag.spriteId} size={18} />}
                    <span>{tag ? tag.name : rawId}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 3-Column Water Selector (tightly sized to content) */}
        <div
          data-tour="blind-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '0.85rem',
            alignItems: 'stretch',
          }}
        >
          {blinds.map((blind) => {
            const isActive = blind.index === activeIdx;
            const isDone = blind.cleared || blind.skipped;
            const accent = BLIND_ACCENTS[blind.type];
            const bossRule = blind.bossRuleId
              ? BOSS_RULE_BY_ID[blind.bossRuleId]
              : null;
            const skipTag = blind.skipTagId
              ? TIDE_TAG_BY_ID[blind.skipTagId]
              : null;

            return (
              <div
                key={blind.index}
                className="pixel-panel"
                style={{
                  padding: '0.9rem 0.9rem 0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem',
                  boxShadow: isActive
                    ? `inset 0 0 0 3px ${accent}, 0 6px 0 rgba(0,0,0,0.55)`
                    : undefined,
                  background: isActive
                    ? 'var(--bg-panel-elevated)'
                    : isDone
                      ? 'var(--bg-panel-deep)'
                      : 'var(--bg-panel)',
                }}
              >
                {/* Top Identity */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                    }}
                  >
                    <span
                      className="rarity-badge"
                      style={{
                        background: accent,
                        color: blind.type === 'boss' ? '#fff' : '#07111c',
                        fontSize: '0.64rem',
                        textTransform: 'none',
                      }}
                    >
                      {BLIND_LABELS[blind.type]}
                    </span>
                  </div>

                  <div
                    className="font-display"
                    style={{
                      fontSize: '1.02rem',
                      color: isDone ? 'var(--text-muted)' : 'var(--text-main)',
                      lineHeight: 1.25,
                    }}
                  >
                    {blind.name}
                  </div>

                  {/* Target Score */}
                  <div
                    className="pixel-surface"
                    style={{
                      padding: '0.6rem 0.6rem',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.96rem' }}>
                      Score at least
                    </span>
                    <div
                      className="score-chip"
                      style={{
                        padding: '0.35rem 0.8rem',
                        fontSize: '1.18rem',
                        width: '100%',
                        textAlign: 'center',
                      }}
                    >
                      {blind.targetScore.toLocaleString()}
                    </div>
                  </div>

                  {/* Reward Strip */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '1rem',
                      padding: '0.15rem 0',
                    }}
                  >
                    <span
                      className="font-display"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        fontSize: '0.85rem',
                        color: 'var(--gold)',
                      }}
                    >
                      <PixelSprite id="ui_coin" size={18} />
                      ${blind.moneyReward}
                    </span>

                    {blind.pearlReward > 0 && (
                      <span
                        className="font-display"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          fontSize: '0.85rem',
                          color: 'var(--pearl)',
                        }}
                      >
                        <PixelSprite id="ui_pearl" size={18} />
                        {blind.pearlReward}
                      </span>
                    )}
                  </div>

                  {/* Boss Rule OR Skip Tag Preview */}
                  {bossRule ? (
                    <div
                      className="pixel-surface"
                      style={{
                        padding: '0.55rem 0.65rem',
                        borderColor: bossRule.badgeColor,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.2rem',
                      }}
                    >
                      <span
                        className="font-display"
                        style={{ fontSize: '0.72rem', color: bossRule.badgeColor }}
                      >
                        {bossRule.name}
                      </span>
                      <span style={{ fontSize: '1.02rem', color: 'var(--text-main)' }}>
                        {bossRule.shortDesc}
                      </span>
                    </div>
                  ) : skipTag ? (
                    <div
                      className="pixel-surface"
                      style={{
                        padding: '0.55rem 0.65rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.55rem',
                      }}
                    >
                      <PixelSprite id={skipTag.spriteId} size={24} />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.12rem' }}>
                        <span
                          className="font-display"
                          style={{ fontSize: '0.68rem', color: 'var(--gold)' }}
                        >
                          Skip: {skipTag.name}
                        </span>
                        <span style={{ fontSize: '0.96rem', color: 'var(--text-muted)' }}>
                          {skipTag.shortDesc}
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Action Buttons */}
                <div
                  style={{
                    marginTop: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  {isActive ? (
                    <>
                      <button
                        type="button"
                        className="pixel-btn pixel-btn-primary"
                        onClick={() => onPlayBlind(blind.index)}
                        style={{
                          width: '100%',
                          padding: '0.68rem 0.85rem',
                          fontSize: '0.9rem',
                          textTransform: 'none',
                        }}
                      >
                        <PixelSprite id="ui_hook" size={18} />
                        Fish
                      </button>
                      {blind.type !== 'boss' && (
                        <button
                          type="button"
                          className="pixel-btn"
                          onClick={() => onSkipBlind(blind.index)}
                          style={{
                            width: '100%',
                            padding: '0.48rem 0.75rem',
                            fontSize: '0.75rem',
                            textTransform: 'none',
                          }}
                        >
                          Skip for Tag
                        </button>
                      )}
                    </>
                  ) : (
                    <div
                      className="font-display"
                      style={{
                        textAlign: 'center',
                        fontSize: '0.75rem',
                        color: blind.cleared
                          ? 'var(--emerald)'
                          : 'var(--text-muted)',
                        padding: '0.55rem 0',
                      }}
                    >
                      {blind.cleared
                        ? 'Cleared'
                        : blind.skipped
                          ? 'Skipped'
                          : 'Upcoming'}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default BlindSelectView;
