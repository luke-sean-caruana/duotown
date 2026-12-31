import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CatchBannerProps } from '../types/components';
import type { Rarity } from '../types/game';
import { RARITY_COLORS } from '../data/fish';
import { matchesHotkey, type HotkeyBinding } from '../systems/hotkeys';
import { PixelSprite } from './PixelSprite';

const CONFETTI_RARITIES: Set<Rarity> = new Set([
  'rare',
  'epic',
  'legendary',
  'mythic',
]);

const CONFETTI_PALETTE = [
  '#ffc312',
  '#2ed573',
  '#2d8cff',
  '#ff4757',
  '#c56cf0',
  '#f4f7fb',
];

export interface ExtendedCatchBannerProps extends CatchBannerProps {
  onFastForward?: (finalScore: number, finalMult: number) => void;
  advanceBinding?: HotkeyBinding;
}

export function CatchBanner({
  caught,
  breakdown,
  lures,
  skipHint,
  paused = false,
  advanceBinding,
  onActiveLureHighlight,
  onScoreStep,
  onFastForward,
  onCollect,
}: ExtendedCatchBannerProps) {
  const totalSteps = breakdown.steps.length;
  const [visibleCount, setVisibleCount] = useState(0);
  const [isComplete, setIsComplete] = useState(totalSteps === 0);
  const mountedAtRef = useRef<number>(Date.now());

  const callbacksRef = useRef({
    onActiveLureHighlight,
    onScoreStep,
    onFastForward,
    onCollect,
  });
  callbacksRef.current = {
    onActiveLureHighlight,
    onScoreStep,
    onFastForward,
    onCollect,
  };

  // Pre-generate deterministic confetti pieces for rare+ catches
  const confettiPieces = useMemo(() => {
    if (!CONFETTI_RARITIES.has(caught.rarity)) return [];
    const count =
      caught.rarity === 'mythic'
        ? 26
        : caught.rarity === 'legendary'
          ? 20
          : 14;
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      leftPct: ((i * 37 + 11) % 94) + 3,
      delayMs: (i * 95) % 650,
      durationMs: 1650 + ((i * 173) % 900),
      size: i % 3 === 0 ? 10 : 7,
      color: CONFETTI_PALETTE[i % CONFETTI_PALETTE.length],
    }));
  }, [caught.rarity]);

  // Fast-forward or collect (guarded against accidental held-Space dismissal)
  const handleAdvance = useCallback(() => {
    if (paused) return;
    if (Date.now() - mountedAtRef.current < 380) return;

    if (!isComplete) {
      setVisibleCount(totalSteps);
      setIsComplete(true);
      callbacksRef.current.onActiveLureHighlight(null);
      callbacksRef.current.onFastForward?.(
        breakdown.finalScore,
        breakdown.finalMult,
      );
    } else {
      callbacksRef.current.onActiveLureHighlight(null);
      callbacksRef.current.onCollect();
    }
  }, [paused, isComplete, totalSteps, breakdown.finalScore, breakdown.finalMult]);

  // Sequential Balatro scoring cascade with crescendo pacing
  useEffect(() => {
    if (isComplete) {
      callbacksRef.current.onActiveLureHighlight(null);
      return;
    }

    if (visibleCount >= totalSteps) {
      setIsComplete(true);
      callbacksRef.current.onActiveLureHighlight(null);
      return;
    }

    const upcomingStep = breakdown.steps[visibleCount];
    const upcomingIsMultX = Boolean(
      upcomingStep?.multFactor && upcomingStep.multFactor > 1,
    );
    const delayMs =
      visibleCount === 0
        ? 180
        : upcomingIsMultX
          ? 360
          : totalSteps > 10
            ? 175
            : 210;

    const timer = window.setTimeout(() => {
      const step = breakdown.steps[visibleCount];
      const isMultX = Boolean(step.multFactor && step.multFactor > 1);

      if (step.sourceType === 'lure') {
        const matched = lures.find(
          (l) => l.instanceId === step.sourceId || l.id === step.sourceId,
        );
        callbacksRef.current.onActiveLureHighlight(
          matched ? matched.instanceId : step.sourceId,
        );
      } else {
        callbacksRef.current.onActiveLureHighlight(null);
      }

      callbacksRef.current.onScoreStep?.(visibleCount, totalSteps, isMultX);

      const nextCount = visibleCount + 1;
      setVisibleCount(nextCount);
      if (nextCount >= totalSteps) {
        setIsComplete(true);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [visibleCount, totalSteps, isComplete, breakdown.steps, lures]);

  // Clear lure highlight on unmount
  useEffect(() => {
    return () => {
      callbacksRef.current.onActiveLureHighlight(null);
    };
  }, []);

  // Space / Enter / custom Cast key shortcut (ignore key repeat and when paused)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused || e.repeat) return;
      if (
        e.code === 'Space' ||
        e.code === 'Enter' ||
        (advanceBinding && matchesHotkey(e.code, advanceBinding))
      ) {
        e.preventDefault();
        handleAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paused, advanceBinding, handleAdvance]);

  const rarityColor = RARITY_COLORS[caught.rarity] ?? 'var(--rarity-common)';
  const shownSteps = breakdown.steps.slice(0, visibleCount);
  const currentStep =
    visibleCount > 0 ? breakdown.steps[visibleCount - 1] : null;
  const displayScore = isComplete
    ? breakdown.finalScore
    : (currentStep?.runningScore ?? 0);
  const displayMult = isComplete
    ? breakdown.finalMult
    : (currentStep?.runningMult ?? 1);
  const displayTotal = isComplete
    ? breakdown.totalPoints
    : Math.round(displayScore * displayMult);

  const topPct = Math.max(1, 100 - caught.percentile);

  return (
    <div
      onClick={handleAdvance}
      role="dialog"
      aria-label={`Caught ${caught.name}`}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 60,
        background: 'rgba(6, 13, 22, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        cursor: 'pointer',
        overflow: 'hidden',
      }}
    >
      {/* Confetti burst for rare+ catches */}
      {confettiPieces.map((p) => (
        <div
          key={p.id}
          style={{
            position: 'absolute',
            top: -16,
            left: `${p.leftPct}%`,
            width: p.size,
            height: p.size,
            background: p.color,
            border: '1px solid #070e16',
            pointerEvents: 'none',
            animation: `confetti-fall ${p.durationMs}ms linear ${p.delayMs}ms 1 forwards`,
          }}
        />
      ))}

      {/* Main Diagonal-Split Catch Card */}
      <div
        data-tour="catch-banner"
        className={`pixel-panel anim-banner-in rarity-${caught.rarity}`}
        style={{
          position: 'relative',
          width: 'min(740px, 96%)',
          maxHeight: '94%',
          overflow: 'hidden',
          borderColor: 'var(--border-pixel-dark)',
          boxShadow: `inset 0 0 0 3px ${rarityColor}, 0 8px 0 rgba(0,0,0,0.65)`,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Diagonal Rarity Hero Header */}
        <div
          style={{
            position: 'relative',
            padding: '18px 22px 16px',
            background: `linear-gradient(125deg, ${rarityColor}33 0%, ${rarityColor}18 46%, #101e2d 46.5%, #0e1926 100%)`,
            borderBottom: '3px solid var(--border-pixel-dark)',
            display: 'grid',
            gridTemplateColumns: '156px 1fr',
            gap: 18,
            alignItems: 'center',
          }}
        >
          {/* Subtle stepped diagonal pixel stripes */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `repeating-linear-gradient(-35deg, ${rarityColor}14 0 10px, transparent 10px 22px)`,
              pointerEvents: 'none',
            }}
          />

          {/* Large Animated Fish Sprite */}
          <div
            className="pixel-panel-deep"
            style={{
              position: 'relative',
              zIndex: 1,
              width: 152,
              height: 152,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(8, 17, 28, 0.85)',
              boxShadow: `inset 0 0 0 2px ${rarityColor}`,
            }}
          >
            <PixelSprite
              id={caught.speciesId}
              size={136}
              animate
              edition={caught.edition}
            />
          </div>

          {/* Fish Identity & Records */}
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              minWidth: 0,
            }}
          >
            {/* Exception Ribbon Pills */}
            {(caught.isNewSpecies ||
              caught.isNewWeightRecord ||
              caught.isNewScoreRecord ||
              caught.percentile >= 80) && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {caught.isNewSpecies && (
                  <span
                    className="rarity-badge"
                    style={{
                      background: 'var(--gold)',
                      color: '#1f1300',
                      textTransform: 'none',
                    }}
                  >
                    New Species
                  </span>
                )}
                {!caught.isNewSpecies &&
                  (caught.isNewWeightRecord || caught.isNewScoreRecord) && (
                    <span
                      className="rarity-badge"
                      style={{
                        background: 'var(--emerald)',
                        color: '#052112',
                        textTransform: 'none',
                      }}
                    >
                      New Record
                    </span>
                  )}
                {caught.percentile >= 80 && (
                  <span
                    className="rarity-badge"
                    style={{
                      background: 'var(--score-blue)',
                      color: '#fff',
                      textTransform: 'none',
                    }}
                  >
                    Top {topPct}%
                  </span>
                )}
              </div>
            )}

            <div
              className="font-display"
              style={{
                fontSize: 22,
                color: 'var(--text-main)',
                textShadow: '0 3px 0 rgba(0,0,0,0.55)',
                lineHeight: 1.15,
              }}
            >
              {caught.name}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <span className="rarity-badge">{caught.rarity}</span>
              {caught.edition !== 'standard' && (
                <span className={`edition-tag edition-${caught.edition}`}>
                  {caught.edition}
                </span>
              )}
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 2,
                }}
                aria-label={`${caught.starRank} stars`}
              >
                {Array.from({ length: caught.starRank }, (_, i) => (
                  <PixelSprite key={i} id="ui_star" size={16} />
                ))}
              </span>
            </div>

            {/* Weight + Payouts */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16,
                marginTop: 2,
              }}
            >
              <span
                className="font-display"
                style={{ fontSize: 15, color: 'var(--text-main)' }}
              >
                {caught.weightKg.toFixed(2)} kg
              </span>

              {breakdown.moneyEarned !== 0 && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    color: breakdown.moneyEarned < 0 ? 'var(--mult-red)' : 'var(--gold)',
                    fontFamily: 'var(--font-display)',
                    fontSize: 14,
                  }}
                >
                  <PixelSprite id="ui_coin" size={18} />
                  {breakdown.moneyEarned > 0
                    ? `+$${breakdown.moneyEarned}`
                    : `-$${Math.abs(breakdown.moneyEarned)}`}
                </span>
              )}

              {breakdown.pearlsEarned > 0 && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    color: 'var(--pearl)',
                    fontFamily: 'var(--font-display)',
                    fontSize: 14,
                  }}
                >
                  <PixelSprite id="ui_pearl" size={18} />
                  +{breakdown.pearlsEarned}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Balatro Scoring Cascade Body */}
        <div
          style={{
            padding: '14px 20px 16px',
            background: 'var(--bg-panel)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {/* Giant SCORE x MULT = TOTAL Readout */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div
              className="score-chip"
              style={{
                padding: '8px 14px',
                fontSize: 22,
                minWidth: 112,
                textAlign: 'center',
              }}
            >
              {Math.round(displayScore).toLocaleString()}
            </div>
            <span
              className="font-display"
              style={{ fontSize: 20, color: 'var(--mult-red)' }}
            >
              ×
            </span>
            <div
              className="mult-chip"
              style={{
                padding: '8px 14px',
                fontSize: 22,
                minWidth: 92,
                textAlign: 'center',
              }}
            >
              {Number.isInteger(displayMult)
                ? displayMult
                : displayMult.toFixed(1)}
            </div>
            <span
              className="font-display"
              style={{ fontSize: 20, color: 'var(--text-muted)' }}
            >
              =
            </span>
            <div
              className="font-display"
              style={{
                padding: '8px 14px',
                fontSize: 24,
                color: isComplete ? 'var(--gold)' : 'var(--text-main)',
                textShadow: '0 3px 0 rgba(0,0,0,0.5)',
                minWidth: 130,
                textAlign: 'center',
              }}
            >
              {displayTotal.toLocaleString()}
            </div>
          </div>

          {/* Cascading Step Chips */}
          <div
            className="pixel-panel-deep"
            style={{
              minHeight: 74,
              maxHeight: 118,
              overflowY: 'auto',
              padding: '8px 10px',
              display: 'flex',
              flexWrap: 'wrap',
              alignContent: 'flex-start',
              gap: 6,
            }}
          >
            {shownSteps.map((step, idx) => {
              const isMultX = Boolean(step.multFactor && step.multFactor !== 1);
              const isMultBoost = Boolean(step.multFactor && step.multFactor > 1);
              const isMultAdd = Boolean(step.multDelta && step.multDelta !== 0);
              const isScoreAdd = Boolean(
                step.scoreDelta && step.scoreDelta !== 0,
              );
              const isMoney = Boolean(step.moneyDelta && step.moneyDelta !== 0);
              const isPearl = Boolean(step.pearlDelta && step.pearlDelta !== 0);

              let bg = 'var(--bg-panel-elevated)';
              let fg = 'var(--text-main)';

              if (isMultX) {
                bg = isMultBoost ? 'var(--mult-red)' : '#552432';
                fg = isMultBoost ? '#fff7c2' : '#ffb8c2';
              } else if (isMultAdd) {
                bg = step.multDelta! > 0 ? 'var(--mult-red)' : '#4d222b';
                fg = '#ffffff';
              } else if (isScoreAdd) {
                bg = step.scoreDelta! > 0 ? 'var(--score-blue)' : '#253954';
                fg = '#ffffff';
              } else if (isMoney) {
                bg = step.moneyDelta! > 0 ? 'var(--gold)' : '#63282c';
                fg = step.moneyDelta! > 0 ? '#1e1200' : '#ffd5d8';
              } else if (isPearl) {
                bg = 'var(--pearl)';
                fg = '#190524';
              }

              const deltas: string[] = [];
              if (isScoreAdd) {
                deltas.push(
                  `${step.scoreDelta! > 0 ? '+' : ''}${step.scoreDelta}`,
                );
              }
              if (isMultAdd) {
                deltas.push(
                  `${step.multDelta! > 0 ? '+' : ''}${step.multDelta} Mult`,
                );
              }
              if (isMultX) {
                deltas.push(`×${Number(step.multFactor!.toFixed(2))}`);
              }
              if (isMoney) {
                deltas.push(
                  step.moneyDelta! > 0
                    ? `+$${step.moneyDelta}`
                    : `-$${Math.abs(step.moneyDelta!)}`,
                );
              }
              if (isPearl) {
                const absP = Math.abs(step.pearlDelta!);
                deltas.push(
                  `${step.pearlDelta! > 0 ? '+' : ''}${step.pearlDelta} ${absP === 1 ? 'Pearl' : 'Pearls'}`,
                );
              }

              return (
                <div
                  key={`${step.sourceId}-${idx}`}
                  className="anim-step-pop"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                    padding: '3px 8px',
                    background: bg,
                    color: fg,
                    border: `2px solid ${isMultBoost ? 'var(--gold)' : '#070e16'}`,
                    fontSize: 16,
                    lineHeight: 1.1,
                  }}
                >
                  <span>{step.label}</span>
                  {deltas.map((d, dIdx) => (
                    <span
                      key={dIdx}
                      className="font-display"
                      style={{
                        fontSize: 11,
                        padding: '1px 4px',
                        background: 'rgba(7, 14, 22, 0.28)',
                      }}
                    >
                      {d}
                    </span>
                  ))}
                </div>
              );
            })}
          </div>

          {/* Footer CTA */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <span style={{ color: 'var(--text-muted)', fontSize: 17 }}>
              {isComplete
                ? 'Press Space or click to collect'
                : skipHint
                  ? 'Click or press Space to fast-forward'
                  : 'Scoring cascade...'}
            </span>

            <button
              type="button"
              className={`pixel-btn ${isComplete ? 'pixel-btn-primary' : 'pixel-btn-gold'}`}
              onClick={(e) => {
                e.stopPropagation();
                handleAdvance();
              }}
              style={{ minWidth: 148, textTransform: 'none' }}
            >
              {isComplete ? 'Collect' : 'Fast-Forward'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CatchBanner;
