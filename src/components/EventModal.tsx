import type { HarborEventDef } from '../systems/types';
import type { RunState } from '../types/game';
import { PixelSprite } from './PixelSprite';

export interface EventModalProps {
  event: HarborEventDef;
  run: RunState;
  onChoose: (choiceId: string) => void;
  outcomeText?: string | null;
  onContinue: () => void;
}

export function EventModal({
  event,
  run,
  onChoose,
  outcomeText,
  onContinue,
}: EventModalProps) {
  const hasOutcome = Boolean(outcomeText);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={event.title}
    >
      <div
        className="pixel-panel pixel-scroll anim-banner-in"
        style={{
          width: 'min(34rem, 94vw)',
          maxHeight: '90vh',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <div style={{ flexShrink: 0, lineHeight: 0 }}>
            <PixelSprite id={event.spriteId} size={64} />
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.35rem',
              minWidth: 0,
            }}
          >
            <h2
              className="font-display"
              style={{
                fontSize: '1.125rem',
                color: 'var(--text-main)',
                lineHeight: 1.25,
              }}
            >
              {event.title}
            </h2>
            <p
              aria-live="polite"
              style={{
                fontSize: '1.25rem',
                color: hasOutcome ? 'var(--text-main)' : 'var(--text-muted)',
                lineHeight: 1.25,
              }}
            >
              {hasOutcome ? outcomeText : event.prompt}
            </p>
          </div>
        </div>

        {hasOutcome ? (
          <button
            type="button"
            className="pixel-btn pixel-btn-primary"
            onClick={onContinue}
            style={{
              flexShrink: 0,
              alignSelf: 'flex-end',
              fontSize: '0.875rem',
            }}
          >
            Continue
          </button>
        ) : (
          event.choices.map((choice) => {
            const affordable = choice.canAfford(run);
            return (
              <button
                key={choice.id}
                type="button"
                disabled={!affordable}
                onClick={() => onChoose(choice.id)}
                className="pixel-btn"
                style={{
                  flexShrink: 0,
                  width: '100%',
                  padding: '0.75rem 0.875rem',
                  flexDirection: 'column',
                  alignItems: 'stretch',
                  gap: '0.4rem',
                  textAlign: 'left',
                }}
              >
                <span style={{ fontSize: '0.875rem' }}>{choice.label}</span>

                <span
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.15rem 1.25rem',
                    fontFamily: 'var(--font-body)',
                    fontSize: '1.1875rem',
                    letterSpacing: 0,
                    lineHeight: 1.2,
                  }}
                >
                  {choice.costText && (
                    <span style={{ color: 'var(--gold)' }}>
                      Cost: {choice.costText}
                    </span>
                  )}
                  {choice.riskText && (
                    <span style={{ color: '#ff9aa4' }}>
                      Risk: {choice.riskText}
                    </span>
                  )}
                  <span style={{ color: 'var(--emerald)' }}>
                    Reward: {choice.rewardText}
                  </span>
                  {!affordable && (
                    <span style={{ flexBasis: '100%', color: 'var(--text-main)' }}>
                      Requirements not met
                    </span>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export default EventModal;
