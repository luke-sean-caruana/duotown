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
        className="pixel-panel anim-banner-in"
        style={{
          width: 'min(560px, 92vw)',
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
            gap: 16,
          }}
        >
          <div
            style={{
              width: 72,
              height: 72,
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'var(--bg-panel-deep)',
            }}
          >
            <PixelSprite id={event.spriteId} size={64} alt={event.title} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <h2
              className="font-display"
              style={{ fontSize: 18, color: 'var(--text-main)', lineHeight: 1.25 }}
            >
              {event.title}
            </h2>
            <p style={{ fontSize: 20, color: 'var(--text-muted)', lineHeight: 1.25 }}>
              {event.prompt}
            </p>
          </div>
        </div>

        {/* Body: Outcome or Choices */}
        {hasOutcome ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              style={{
                background: 'var(--bg-panel-deep)',
                padding: '14px 16px',
                fontSize: 21,
                color: 'var(--text-main)',
                lineHeight: 1.3,
              }}
            >
              {outcomeText}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                onClick={onContinue}
                style={{ minWidth: 140 }}
              >
                Continue
              </button>
            </div>
          </div>
        ) : (
          <div
            className="pixel-scroll"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              paddingRight: 2,
            }}
          >
            {event.choices.map((choice) => {
              const affordable = choice.canAfford(run);
              return (
                <button
                  key={choice.id}
                  type="button"
                  disabled={!affordable}
                  onClick={() => onChoose(choice.id)}
                  className="pixel-btn"
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    gap: 8,
                    textAlign: 'left',
                    textTransform: 'none',
                  }}
                >
                  <span
                    className="font-display"
                    style={{
                      fontSize: 13,
                      color: 'var(--text-main)',
                      letterSpacing: '0.02em',
                    }}
                  >
                    {choice.label}
                  </span>

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 10,
                      fontFamily: 'var(--font-body)',
                      fontSize: 19,
                      lineHeight: 1.15,
                    }}
                  >
                    {choice.costText && (
                      <span
                        style={{
                          padding: '2px 7px',
                          background: 'rgba(255, 195, 18, 0.14)',
                          color: 'var(--gold)',
                        }}
                      >
                        Cost: {choice.costText}
                      </span>
                    )}

                    {choice.riskText && (
                      <span
                        style={{
                          padding: '2px 7px',
                          background: 'rgba(255, 71, 87, 0.16)',
                          color: '#ff8a95',
                        }}
                      >
                        Risk: {choice.riskText}
                      </span>
                    )}

                    <span
                      style={{
                        padding: '2px 7px',
                        background: 'rgba(46, 213, 115, 0.14)',
                        color: 'var(--emerald)',
                      }}
                    >
                      Reward: {choice.rewardText}
                    </span>
                  </div>

                  {!affordable && (
                    <span
                      style={{
                        fontFamily: 'var(--font-body)',
                        fontSize: 16,
                        color: 'var(--text-muted)',
                      }}
                    >
                      Requires more cash or free slot
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default EventModal;
