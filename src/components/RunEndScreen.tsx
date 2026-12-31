import { useEffect, useState } from 'react';
import type { RunState } from '../types/game';
import { FISH_BY_ID, RARITY_COLORS } from '../data/fish';
import { PixelSprite } from './PixelSprite';

export interface RunEndScreenProps {
  mode: 'victory' | 'gameover';
  run: RunState;
  seedCode: string;
  defeatedBossCount: number;
  onEnterEndless?: () => void;
  onNewRun: () => void;
  onBackToTitle: () => void;
}

export function RunEndScreen({
  mode,
  run,
  seedCode,
  defeatedBossCount,
  onEnterEndless,
  onNewRun,
  onBackToTitle,
}: RunEndScreenProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const isVictory = mode === 'victory';
  const bestSpecies = run.bestCatchSpeciesId ? FISH_BY_ID[run.bestCatchSpeciesId] : null;
  const canEnterEndless = isVictory && typeof onEnterEndless === 'function';

  async function handleCopySeed() {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(seedCode);
        setCopied(true);
        return;
      }
    } catch {
      // Fall through to execCommand fallback
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = seedCode;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) setCopied(true);
    } catch {
      // Clipboard unavailable in this environment
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? 'Victory' : 'Line Broke'}
    >
      <div
        className="pixel-panel anim-banner-in"
        style={{
          width: 'min(520px, 94vw)',
          padding: '24px 28px',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        {/* Outcome Header */}
        <div style={{ textAlign: 'center' }}>
          <div style={{ marginBottom: 8 }}>
            <PixelSprite
              id={isVictory ? 'ui_trophy' : 'ui_hook'}
              size={48}
              alt={isVictory ? 'Trophy' : 'Broken hook'}
            />
          </div>
          <h1
            className="font-display"
            style={{
              fontSize: 26,
              color: isVictory ? 'var(--gold)' : 'var(--mult-red)',
              letterSpacing: '0.03em',
            }}
          >
            {isVictory ? 'Victory' : 'Line Broke'}
          </h1>
          <div style={{ fontSize: 19, color: 'var(--text-muted)', marginTop: 4 }}>
            {isVictory ? 'Tide 8 cleared' : `Run ended on Tide ${run.tide}`}
          </div>
        </div>

        {/* Best Catch Highlight */}
        {bestSpecies && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              background: 'rgba(11, 22, 34, 0.72)',
              padding: '10px 14px',
            }}
          >
            <div style={{ flexShrink: 0, lineHeight: 0 }}>
              <PixelSprite
                id={bestSpecies.id}
                size={56}
                animate
                alt={bestSpecies.name}
              />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, color: 'var(--text-muted)' }}>Best catch</div>
              <div
                className="font-display"
                style={{
                  fontSize: 14,
                  color: RARITY_COLORS[bestSpecies.rarity],
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {bestSpecies.name}
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 15, color: 'var(--text-muted)' }}>Score</div>
              <div
                className="font-display"
                style={{
                  fontSize: 17,
                  color: 'var(--gold)',
                  fontVariantNumeric: 'tabular-nums',
                  marginTop: 2,
                }}
              >
                {run.bestCatchScore.toLocaleString()}
              </div>
            </div>
          </div>
        )}

        {/* Run Summary Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 8,
          }}
        >
          <div
            style={{
              background: 'rgba(11, 22, 34, 0.65)',
              padding: '8px 10px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>Tide</div>
            <div
              className="font-display"
              style={{
                fontSize: 17,
                color: 'var(--text-main)',
                marginTop: 3,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.tide}
            </div>
          </div>

          <div
            style={{
              background: 'rgba(11, 22, 34, 0.65)',
              padding: '8px 10px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>Fish caught</div>
            <div
              className="font-display"
              style={{
                fontSize: 17,
                color: 'var(--text-main)',
                marginTop: 3,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.totalFishCaught}
            </div>
          </div>

          <div
            style={{
              background: 'rgba(11, 22, 34, 0.65)',
              padding: '8px 10px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>Cash earned</div>
            <div
              className="font-display"
              style={{
                fontSize: 17,
                color: 'var(--gold)',
                marginTop: 3,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              ${run.totalMoneyEarned}
            </div>
          </div>

          <div
            style={{
              background: 'rgba(11, 22, 34, 0.65)',
              padding: '8px 10px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>Bosses beaten</div>
            <div
              className="font-display"
              style={{
                fontSize: 17,
                color: 'var(--emerald)',
                marginTop: 3,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {defeatedBossCount}
            </div>
          </div>
        </div>

        {/* Shareable Seed Code */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            background: 'rgba(11, 22, 34, 0.72)',
            padding: '8px 12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, minWidth: 0 }}>
            <span style={{ fontSize: 16, color: 'var(--text-muted)', flexShrink: 0 }}>Seed</span>
            <code
              style={{
                fontFamily: 'monospace',
                fontSize: 16,
                color: 'var(--text-main)',
                letterSpacing: '0.08em',
                userSelect: 'text',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {seedCode}
            </code>
          </div>
          <button
            type="button"
            className="pixel-btn"
            onClick={handleCopySeed}
            style={{
              padding: '6px 12px',
              fontSize: 11,
              textTransform: 'none',
              minWidth: 102,
              flexShrink: 0,
              color: copied ? 'var(--emerald)' : 'var(--text-main)',
            }}
          >
            {copied ? 'Copied' : 'Copy Seed'}
          </button>
        </div>

        {/* Action Buttons: Single filled primary + secondary actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {canEnterEndless ? (
            <button
              type="button"
              className="pixel-btn pixel-btn-gold"
              onClick={onEnterEndless}
              style={{
                width: '100%',
                padding: '12px 16px',
                fontSize: 14,
                textTransform: 'none',
              }}
            >
              Enter Endless
            </button>
          ) : (
            <button
              type="button"
              className="pixel-btn pixel-btn-primary"
              onClick={onNewRun}
              style={{
                width: '100%',
                padding: '12px 16px',
                fontSize: 14,
                textTransform: 'none',
              }}
            >
              Play Again
            </button>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: canEnterEndless ? '1fr 1fr' : '1fr',
              gap: 10,
            }}
          >
            {canEnterEndless && (
              <button
                type="button"
                className="pixel-btn"
                onClick={onNewRun}
                style={{
                  padding: '9px 14px',
                  fontSize: 12,
                  textTransform: 'none',
                }}
              >
                New Run
              </button>
            )}
            <button
              type="button"
              className="pixel-btn"
              onClick={onBackToTitle}
              style={{
                padding: '9px 14px',
                fontSize: 12,
                textTransform: 'none',
              }}
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default RunEndScreen;
