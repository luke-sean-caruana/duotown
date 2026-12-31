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
      style={{
        width: '100%',
        maxWidth: 1480,
        margin: '0 auto',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: '4px 2px',
        minHeight: 0,
      }}
    >
      {/* Header Row */}
      <div
        className="pixel-panel"
        style={{
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <PixelSprite id="ui_bobber" size={24} />
          <h2
            className="font-display"
            style={{ fontSize: 18, color: 'var(--text-main)' }}
          >
            {tide > 8 ? `Endless Tide ${tide}` : `Tide ${tide}`}
          </h2>
        </div>

        {/* Active Pending Tide Tags */}
        {activeTags.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: 17 }}>
              Active Tags:
            </span>
            {activeTags.map((rawId, idx) => {
              const tag = TIDE_TAG_BY_ID[rawId as TideTagId];
              return (
                <div
                  key={`${rawId}-${idx}`}
                  className="pixel-panel-deep"
                  title={tag?.shortDesc}
                  style={{
                    padding: '3px 8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 16,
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

      {/* 3-Column Water Selector */}
      <div
        data-tour="blind-grid"
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 14,
          alignItems: 'start',
          alignContent: 'center',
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
                padding: '16px 16px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                opacity: isDone ? 0.56 : isActive ? 1 : 0.78,
                boxShadow: isActive
                  ? `inset 0 0 0 3px ${accent}, 0 6px 0 rgba(0,0,0,0.55)`
                  : undefined,
                background: isActive
                  ? 'var(--bg-panel-elevated)'
                  : 'var(--bg-panel)',
              }}
            >
              {/* Top Identity */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span
                    className="rarity-badge"
                    style={{
                      background: accent,
                      color: blind.type === 'boss' ? '#fff' : '#07111c',
                      textTransform: 'none',
                    }}
                  >
                    {BLIND_LABELS[blind.type]}
                  </span>

                  {blind.cleared && (
                    <span
                      className="rarity-badge"
                      style={{
                        background: 'var(--emerald)',
                        color: '#052112',
                        textTransform: 'none',
                      }}
                    >
                      Cleared
                    </span>
                  )}
                  {blind.skipped && (
                    <span
                      className="rarity-badge"
                      style={{
                        background: 'var(--border-pixel)',
                        color: '#fff',
                        textTransform: 'none',
                      }}
                    >
                      Skipped
                    </span>
                  )}
                </div>

                <div
                  className="font-display"
                  style={{
                    fontSize: 17,
                    color: 'var(--text-main)',
                    lineHeight: 1.25,
                  }}
                >
                  {blind.name}
                </div>

                {/* Target Score */}
                <div
                  className="pixel-panel-deep"
                  style={{
                    padding: '12px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span style={{ color: 'var(--text-muted)', fontSize: 16 }}>
                    Score at least
                  </span>
                  <div
                    className="score-chip"
                    style={{
                      padding: '6px 14px',
                      fontSize: 20,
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
                    gap: 16,
                    padding: '4px 0',
                  }}
                >
                  <span
                    className="font-display"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: 14,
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
                        gap: 5,
                        fontSize: 14,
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
                    className="pixel-panel-deep"
                    style={{
                      padding: '10px 12px',
                      boxShadow: `inset 0 0 0 2px ${bossRule.badgeColor}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <span
                      className="font-display"
                      style={{ fontSize: 12, color: bossRule.badgeColor }}
                    >
                      {bossRule.name}
                    </span>
                    <span style={{ fontSize: 17, color: 'var(--text-main)' }}>
                      {bossRule.shortDesc}
                    </span>
                  </div>
                ) : skipTag ? (
                  <div
                    className="pixel-panel-deep"
                    style={{
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <PixelSprite id={skipTag.spriteId} size={26} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span
                        className="font-display"
                        style={{ fontSize: 11, color: 'var(--gold)' }}
                      >
                        Skip: {skipTag.name}
                      </span>
                      <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>
                        {skipTag.shortDesc}
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {isActive ? (
                  <>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-primary"
                      onClick={() => onPlayBlind(blind.index)}
                      style={{
                        width: '100%',
                        padding: '12px 14px',
                        fontSize: 15,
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
                          padding: '8px 12px',
                          fontSize: 12,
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
                      fontSize: 12,
                      color: 'var(--text-dim)',
                      padding: '10px 0',
                    }}
                  >
                    {blind.cleared
                      ? 'Completed'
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
  );
}

export default BlindSelectView;
