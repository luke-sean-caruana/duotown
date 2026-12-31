import type { BlindClearSummary } from '../types/game';
import { PixelSprite } from './PixelSprite';

export interface BlindClearModalProps {
  summary: BlindClearSummary;
  hasBossReward: boolean;
  onContinue: () => void;
}

const HAIRLINE = '1px solid rgba(52, 78, 105, 0.45)';

const ROW_STYLE = {
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: '1rem',
  padding: '0.4rem 0',
} as const;

export function BlindClearModal({
  summary,
  hasBossReward,
  onContinue,
}: BlindClearModalProps) {
  const cashRows = [
    { label: 'Base reward', amount: summary.baseReward },
    { label: 'Interest', amount: summary.interestEarned },
    { label: 'Unused casts', amount: summary.unusedCastBonus },
  ].filter((row) => row.amount !== 0);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${summary.blindName} cleared`}
    >
      <div
        className="pixel-panel pixel-scroll anim-banner-in"
        style={{
          width: 'min(24rem, 94vw)',
          maxHeight: '90vh',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div style={{ flexShrink: 0 }}>
          <h2
            className="font-display"
            style={{
              fontSize: '1.375rem',
              color: 'var(--text-main)',
              lineHeight: 1.2,
            }}
          >
            {summary.blindName} cleared
          </h2>
          <p
            style={{
              marginTop: '0.3rem',
              fontSize: '1.25rem',
              color: 'var(--text-muted)',
            }}
          >
            Scored {summary.achievedScore.toLocaleString()} of{' '}
            {summary.targetScore.toLocaleString()}
          </p>
        </div>

        <dl
          style={{
            flexShrink: 0,
            fontSize: '1.25rem',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {cashRows.map((row) => (
            <div key={row.label} style={{ ...ROW_STYLE, borderBottom: HAIRLINE }}>
              <dt style={{ color: 'var(--text-muted)' }}>{row.label}</dt>
              <dd className="font-display" style={{ fontSize: '1rem' }}>
                +${row.amount}
              </dd>
            </div>
          ))}

          <div style={{ ...ROW_STYLE, alignItems: 'center', paddingTop: '0.6rem' }}>
            <dt>Cash earned</dt>
            <dd
              className="font-display anim-step-pop"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '1.625rem',
                color: 'var(--gold)',
              }}
            >
              <PixelSprite id="ui_coin" size={20} />
              +${summary.totalMoneyEarned}
            </dd>
          </div>

          {summary.pearlsEarned > 0 && (
            <div style={{ ...ROW_STYLE, alignItems: 'center' }}>
              <dt>Pearls earned</dt>
              <dd
                className="font-display"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '1.125rem',
                  color: 'var(--pearl)',
                }}
              >
                <PixelSprite id="ui_pearl" size={16} />+{summary.pearlsEarned}
              </dd>
            </div>
          )}
        </dl>

        <button
          type="button"
          className="pixel-btn pixel-btn-primary"
          onClick={onContinue}
          style={{ flexShrink: 0, width: '100%', fontSize: '0.875rem' }}
        >
          {hasBossReward ? 'Choose Boss Reward' : 'Visit Harbor Dock'}
        </button>
      </div>
    </div>
  );
}

export default BlindClearModal;
