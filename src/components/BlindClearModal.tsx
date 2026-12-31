import type { BlindClearSummary } from '../types/game';
import { PixelSprite } from './PixelSprite';

export interface BlindClearModalProps {
  summary: BlindClearSummary;
  hasBossReward: boolean;
  onContinue: () => void;
}

export function BlindClearModal({
  summary,
  hasBossReward,
  onContinue,
}: BlindClearModalProps) {
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Water Cleared"
    >
      <div
        className="pixel-panel anim-banner-in"
        style={{
          width: 'min(440px, 94vw)',
          padding: '22px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {/* Header */}
        <div style={{ textAlign: 'center' }}>
          <h2
            className="font-display"
            style={{
              fontSize: 22,
              color: 'var(--emerald)',
              letterSpacing: '0.03em',
            }}
          >
            Water Cleared
          </h2>
          <div style={{ fontSize: 19, color: 'var(--text-muted)', marginTop: 4 }}>
            {summary.blindName}
          </div>
        </div>

        {/* Target vs Achieved score */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 12,
            background: 'rgba(11, 22, 34, 0.72)',
            padding: '10px 14px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>Target score</span>
            <span
              className="font-display"
              style={{
                fontSize: 16,
                color: 'var(--gold)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {summary.targetScore.toLocaleString()}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              textAlign: 'right',
            }}
          >
            <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>Your score</span>
            <span
              className="font-display anim-step-pop"
              style={{
                fontSize: 20,
                color: 'var(--emerald)',
                textShadow: '0 2px 0 rgba(0,0,0,0.55)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {summary.achievedScore.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Cash-Out Ledger */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              paddingBottom: 6,
              borderBottom: '1px solid rgba(52, 78, 105, 0.45)',
            }}
          >
            <span style={{ fontSize: 19, color: 'var(--text-muted)' }}>Base reward</span>
            <span
              className="font-display"
              style={{
                fontSize: 15,
                color: 'var(--gold)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              +${summary.baseReward}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              paddingBottom: 6,
              borderBottom: '1px solid rgba(52, 78, 105, 0.45)',
            }}
          >
            <span style={{ fontSize: 19, color: 'var(--text-muted)' }}>Interest earned</span>
            <span
              className="font-display"
              style={{
                fontSize: 15,
                color: summary.interestEarned > 0 ? 'var(--gold)' : 'var(--text-dim)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              +${summary.interestEarned}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              paddingBottom: 6,
              borderBottom: '1px solid rgba(52, 78, 105, 0.45)',
            }}
          >
            <span style={{ fontSize: 19, color: 'var(--text-muted)' }}>Unused cast bonus</span>
            <span
              className="font-display"
              style={{
                fontSize: 15,
                color: summary.unusedCastBonus > 0 ? 'var(--gold)' : 'var(--text-dim)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              +${summary.unusedCastBonus}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingBottom: 8,
              borderBottom: '2px solid rgba(52, 78, 105, 0.7)',
            }}
          >
            <span style={{ fontSize: 19, color: 'var(--text-muted)' }}>Pearls earned</span>
            <span
              className="font-display"
              style={{
                fontSize: 15,
                color: summary.pearlsEarned > 0 ? 'var(--pearl)' : 'var(--text-dim)',
                fontVariantNumeric: 'tabular-nums',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <PixelSprite id="ui_pearl" size={16} />+{summary.pearlsEarned}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '8px 10px',
              background: 'rgba(255, 195, 18, 0.12)',
              border: '2px solid rgba(255, 195, 18, 0.45)',
            }}
          >
            <span className="font-display" style={{ fontSize: 14, color: 'var(--text-main)' }}>
              Total cash earned
            </span>
            <span
              className="font-display anim-step-pop"
              style={{
                fontSize: 24,
                color: 'var(--gold)',
                textShadow: '0 3px 0 rgba(0,0,0,0.55)',
                fontVariantNumeric: 'tabular-nums',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <PixelSprite id="ui_coin" size={20} />
              +${summary.totalMoneyEarned}
            </span>
          </div>
        </div>

        {/* Single primary CTA */}
        <button
          type="button"
          className={`pixel-btn ${hasBossReward ? 'pixel-btn-gold' : 'pixel-btn-primary'}`}
          onClick={onContinue}
          style={{
            width: '100%',
            padding: '12px 16px',
            fontSize: 14,
            textTransform: 'none',
          }}
        >
          {hasBossReward ? 'Claim Boss Trophy' : 'Visit Harbor Dock'}
        </button>
      </div>
    </div>
  );
}

export default BlindClearModal;
