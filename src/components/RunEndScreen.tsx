import { useEffect, useState } from 'react';
import type { RunState } from '../types/game';
import { FISH_BY_ID, RARITY_COLORS } from '../data/fish';
import { GACHA_PULL_COST_1 } from '../game/gacha';
import { PixelSprite } from './PixelSprite';

const HAIRLINE = '1px solid rgba(52, 78, 105, 0.45)';

export interface RunEndScreenProps {
  mode: 'victory' | 'gameover';
  run: RunState;
  seedCode: string;
  defeatedBossCount: number;
  bankedPearls: number;
  onEnterEndless?: () => void;
  onOpenGacha?: () => void;
  onNewRun: () => void;
  onBackToTitle: () => void;
}

export function RunEndScreen({
  mode,
  run,
  seedCode,
  defeatedBossCount,
  bankedPearls,
  onEnterEndless,
  onOpenGacha,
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

  const stats = [
    { label: 'Fish caught', value: run.totalFishCaught.toLocaleString() },
    { label: 'Cash earned', value: `$${run.totalMoneyEarned.toLocaleString()}` },
    { label: 'Pearls earned', value: `+${run.pearls.toLocaleString()}` },
    { label: 'Pearl bank', value: bankedPearls.toLocaleString() },
    // The count comes from the saved profile, so it spans every run
    { label: 'All-time bosses', value: defeatedBossCount.toLocaleString() },
  ];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? 'Victory' : 'Line Broke'}
    >
      <div
        className="pixel-panel pixel-scroll anim-banner-in"
        style={{
          width: 'min(32rem, 94vw)',
          maxHeight: '90vh',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div style={{ flexShrink: 0, textAlign: 'center' }}>
          <PixelSprite id={isVictory ? 'ui_trophy' : 'ui_hook'} size={48} />
          <h1
            className="font-display"
            style={{
              marginTop: '0.5rem',
              fontSize: '1.625rem',
              color: isVictory ? 'var(--gold)' : '#ff7583',
            }}
          >
            {isVictory ? 'Victory' : 'Line Broke'}
          </h1>
          <div style={{ fontSize: '1.25rem', color: 'var(--text-muted)' }}>
            {isVictory ? 'Tide 8 cleared' : `Run ended on Tide ${run.tide}`}
          </div>
        </div>

        {bestSpecies && (
          <div
            className="pixel-surface"
            style={{
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '0.875rem',
              padding: '0.6rem 0.875rem',
            }}
          >
            <div style={{ flexShrink: 0, lineHeight: 0 }}>
              <PixelSprite id={bestSpecies.id} size={56} animate />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '1.125rem', color: 'var(--text-muted)' }}>
                Best catch
              </div>
              <div
                className="font-display"
                style={{
                  fontSize: '0.9375rem',
                  color: RARITY_COLORS[bestSpecies.rarity],
                  overflowWrap: 'anywhere',
                }}
              >
                {bestSpecies.name}
              </div>
            </div>
            <div
              className="font-display"
              aria-label={`Score ${run.bestCatchScore.toLocaleString()}`}
              style={{
                flexShrink: 0,
                fontSize: '1.125rem',
                color: 'var(--gold)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {run.bestCatchScore.toLocaleString()}
            </div>
          </div>
        )}

        <dl style={{ flexShrink: 0 }}>
          {stats.map((stat, idx) => (
            <div
              key={stat.label}
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: '1rem',
                padding: '0.35rem 0',
                borderTop: idx > 0 ? HAIRLINE : undefined,
              }}
            >
              <dt style={{ fontSize: '1.1875rem', color: 'var(--text-muted)' }}>
                {stat.label}
              </dt>
              <dd
                className="font-display"
                style={{
                  fontSize: '1rem',
                  color: 'var(--text-main)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {stat.value}
              </dd>
            </div>
          ))}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              paddingTop: '0.5rem',
              borderTop: HAIRLINE,
            }}
          >
            <dt style={{ fontSize: '1.1875rem', color: 'var(--text-muted)' }}>
              Seed
            </dt>
            <dd
              style={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '0.75rem',
              }}
            >
              <code
                style={{
                  minWidth: 0,
                  fontFamily: 'monospace',
                  fontSize: '1rem',
                  color: 'var(--text-main)',
                  userSelect: 'text',
                  overflowWrap: 'anywhere',
                }}
              >
                {seedCode}
              </code>
              <button
                type="button"
                className="pixel-btn"
                onClick={handleCopySeed}
                style={{
                  flexShrink: 0,
                  minWidth: '7rem',
                  padding: '0.4rem 0.6rem',
                  fontSize: '0.75rem',
                }}
              >
                {copied ? 'Copied' : 'Copy Seed'}
              </button>
            </dd>
          </div>
        </dl>

        {/* One filled primary; the rest stay neutral */}
        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.6rem',
          }}
        >
          {canEnterEndless && (
            <button
              type="button"
              className="pixel-btn pixel-btn-primary"
              onClick={onEnterEndless}
              style={{ flex: '1 0 100%', fontSize: '0.875rem' }}
            >
              Enter Endless
            </button>
          )}
          <button
            type="button"
            className={`pixel-btn${canEnterEndless ? '' : ' pixel-btn-primary'}`}
            onClick={onNewRun}
            style={{ flex: '1 1 0', fontSize: '0.875rem', whiteSpace: 'nowrap' }}
          >
            New Run
          </button>
          {onOpenGacha && (
            <button
              type="button"
              className="pixel-btn"
              onClick={onOpenGacha}
              style={{
                flex: '1 1 0',
                fontSize: '0.875rem',
                whiteSpace: 'nowrap',
                color:
                  bankedPearls >= GACHA_PULL_COST_1
                    ? 'var(--gold)'
                    : 'var(--text-main)',
                boxShadow:
                  bankedPearls >= GACHA_PULL_COST_1
                    ? 'inset 0 0 0 2px var(--gold), inset 0 -4px 0 0 rgba(0, 0, 0, 0.45), 0 4px 0 0 rgba(0, 0, 0, 0.5)'
                    : undefined,
              }}
            >
              Gacha
            </button>
          )}
          <button
            type="button"
            className="pixel-btn"
            onClick={onBackToTitle}
            style={{ flex: '1 1 0', fontSize: '0.875rem', whiteSpace: 'nowrap' }}
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

export default RunEndScreen;
