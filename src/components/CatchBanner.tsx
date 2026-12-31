import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CatchBannerProps } from '../types/components';
import type { Rarity, ScoringBreakdown } from '../types/game';
import { RARITY_COLORS } from '../data/fish';
import {
  isMouseCode,
  matchesHotkey,
  mouseEventToCode,
  type HotkeyBinding,
} from '../systems/hotkeys';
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

// Lighter tints of the score/mult chips so small text stays readable on dark panels
const SCORE_TEXT = '#8abfff';
const MULT_TEXT = '#ff8a95';

interface StepDelta {
  text: string;
  color: string;
  filled?: boolean;
}

function stepDeltas(step: ScoringBreakdown['steps'][number]): StepDelta[] {
  const deltas: StepDelta[] = [];
  const sign = (n: number) => (n > 0 ? '+' : '');
  if (step.scoreDelta) {
    deltas.push({
      text: `${sign(step.scoreDelta)}${step.scoreDelta}`,
      color: SCORE_TEXT,
    });
  }
  if (step.multDelta) {
    deltas.push({
      text: `${sign(step.multDelta)}${step.multDelta} Mult`,
      color: MULT_TEXT,
    });
  }
  if (step.multFactor && step.multFactor !== 1) {
    deltas.push({
      text: `×${Number(step.multFactor.toFixed(2))}`,
      color: MULT_TEXT,
      filled: step.multFactor > 1,
    });
  }
  if (step.moneyDelta) {
    deltas.push({
      text: `${step.moneyDelta > 0 ? '+' : '-'}$${Math.abs(step.moneyDelta)}`,
      color: step.moneyDelta > 0 ? 'var(--gold)' : MULT_TEXT,
    });
  }
  if (step.pearlDelta) {
    deltas.push({
      text: `${sign(step.pearlDelta)}${step.pearlDelta} ${Math.abs(step.pearlDelta) === 1 ? 'Pearl' : 'Pearls'}`,
      color: 'var(--pearl)',
    });
  }
  return deltas;
}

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
  const stepListRef = useRef<HTMLDivElement | null>(null);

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

  // Keep the newest scoring step in view once the list overflows
  useEffect(() => {
    const list = stepListRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [visibleCount]);

  // Clear lure highlight on unmount
  useEffect(() => {
    return () => {
      callbacksRef.current.onActiveLureHighlight(null);
    };
  }, []);

  // Space / Enter / custom Cast key or mouse shortcut (ignore key repeat and when paused)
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
    const hasNonLeftMouse =
      advanceBinding &&
      ((isMouseCode(advanceBinding.primary) &&
        advanceBinding.primary !== 'MouseLeft') ||
        (Boolean(advanceBinding.alt) &&
          isMouseCode(advanceBinding.alt) &&
          advanceBinding.alt !== 'MouseLeft'));
    const onPointerDown = (e: PointerEvent) => {
      if (paused || !hasNonLeftMouse || !advanceBinding || e.button === 0) return;
      if (matchesHotkey(mouseEventToCode(e.button), advanceBinding)) {
        e.preventDefault();
        handleAdvance();
      }
    };
    const onContextMenu = (e: MouseEvent) => {
      if (paused || !advanceBinding) return;
      if (matchesHotkey('MouseRight', advanceBinding)) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown, { passive: false });
    window.addEventListener('contextmenu', onContextMenu);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('contextmenu', onContextMenu);
    };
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
  const showTopPct = caught.percentile >= 80;
  const showNewRecord =
    !caught.isNewSpecies && (caught.isNewWeightRecord || caught.isNewScoreRecord);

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
        padding: 12,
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

      <div
        data-tour="catch-banner"
        className={`pixel-panel anim-banner-in rarity-${caught.rarity}`}
        style={{
          position: 'relative',
          width: 'min(38rem, 100%)',
          maxHeight: '100%',
          padding: '1rem 1.25rem',
          boxShadow: `inset 0 0 0 2px ${rarityColor}, 0 5px 0 rgba(0,0,0,0.45)`,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        {/* Scrolls only when the stage is too short; the footer stays pinned */}
        <div
          className="pixel-scroll"
          style={{
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          {/* Fish identity */}
          <div
            style={{
              flexShrink: 0,
              display: 'flex',
              gap: '1rem',
              alignItems: 'center',
            }}
          >
            <div style={{ flexShrink: 0, lineHeight: 0 }}>
              <PixelSprite
                id={caught.speciesId}
                size={120}
                animate
                edition={caught.edition}
              />
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem',
                minWidth: 0,
              }}
            >
              <div
                className="font-display"
                style={{
                  fontSize: '1.5rem',
                  color: 'var(--text-main)',
                  lineHeight: 1.15,
                  overflowWrap: 'anywhere',
                }}
              >
                {caught.name}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.35rem 0.75rem',
                  fontSize: '1.25rem',
                }}
              >
                <span style={{ color: rarityColor, textTransform: 'capitalize' }}>
                  {caught.rarity}
                </span>
                {caught.edition !== 'standard' && (
                  <span className={`edition-tag edition-${caught.edition}`}>
                    {caught.edition}
                  </span>
                )}
                <span
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
                  role="img"
                  aria-label={`${caught.starRank} stars`}
                >
                  {Array.from({ length: caught.starRank }, (_, i) => (
                    <PixelSprite key={i} id="ui_star" size={16} />
                  ))}
                </span>
                {caught.isNewSpecies && (
                  <span
                    className="rarity-badge"
                    style={{ background: 'var(--gold)', color: '#1f1300' }}
                  >
                    New Species
                  </span>
                )}
                {showNewRecord && (
                  <span
                    className="rarity-badge"
                    style={{ background: 'var(--emerald)', color: '#052112' }}
                  >
                    New Record
                  </span>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.35rem 1rem',
                  fontSize: '1.25rem',
                  color: 'var(--text-main)',
                }}
              >
                <span>{caught.weightKg.toFixed(2)} kg</span>
                {showTopPct && (
                  <span style={{ color: 'var(--text-muted)' }}>Top {topPct}%</span>
                )}
                {breakdown.moneyEarned !== 0 && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      color:
                        breakdown.moneyEarned < 0 ? MULT_TEXT : 'var(--gold)',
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
                      gap: '0.3rem',
                      color: 'var(--pearl)',
                    }}
                  >
                    <PixelSprite id="ui_pearl" size={18} alt="Pearls" />
                    +{breakdown.pearlsEarned}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Score × Mult = Total */}
          <div
            className="font-display"
            style={{
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.6rem',
              flexWrap: 'wrap',
              fontSize: '1.375rem',
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--text-muted)',
            }}
          >
            <div
              className="score-chip"
              style={{
                padding: '0.4rem 0.75rem',
                minWidth: '6.5rem',
                textAlign: 'center',
              }}
            >
              {Math.round(displayScore).toLocaleString()}
            </div>
            <span>×</span>
            <div
              className="mult-chip"
              style={{
                padding: '0.4rem 0.75rem',
                minWidth: '5.5rem',
                textAlign: 'center',
              }}
            >
              {Number.isInteger(displayMult)
                ? displayMult
                : displayMult.toFixed(1)}
            </div>
            <span>=</span>
            <div
              style={{
                fontSize: '1.75rem',
                color: isComplete ? 'var(--gold)' : 'var(--text-main)',
                minWidth: '7.5rem',
                textAlign: 'center',
              }}
            >
              {displayTotal.toLocaleString()}
            </div>
          </div>

          {/* Cascading scoring steps */}
          {totalSteps > 0 && (
            <div
              ref={stepListRef}
              className="pixel-surface pixel-scroll"
              style={{
                flexShrink: 0,
                minHeight: '4.25rem',
                maxHeight: '8rem',
                padding: '0.5rem 0.75rem',
                display: 'flex',
                flexWrap: 'wrap',
                alignContent: 'flex-start',
                gap: '0.35rem 1.1rem',
              }}
            >
              {shownSteps.map((step, idx) => (
                <div
                  key={`${step.sourceId}-${idx}`}
                  className="anim-step-pop"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'baseline',
                    flexWrap: 'wrap',
                    gap: '0.4rem',
                    fontSize: '1.125rem',
                    lineHeight: 1.2,
                    color: 'var(--text-muted)',
                  }}
                >
                  <span>{step.label}</span>
                  {stepDeltas(step).map((d) => (
                    <span
                      key={d.text}
                      className="font-display"
                      style={{
                        fontSize: '0.8125rem',
                        color: d.filled ? '#ffffff' : d.color,
                        background: d.filled ? 'var(--mult-red)' : undefined,
                        padding: d.filled ? '0 0.3rem' : undefined,
                      }}
                    >
                      {d.text}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '0.75rem',
          }}
        >
          {skipHint && (
            <span style={{ color: 'var(--text-muted)', fontSize: '1.125rem' }}>
              Space or click
            </span>
          )}
          <button
            type="button"
            className={`pixel-btn${isComplete ? ' pixel-btn-primary' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              handleAdvance();
            }}
            style={{ minWidth: '10rem', fontSize: '0.875rem' }}
          >
            {isComplete ? 'Collect' : 'Fast-Forward'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default CatchBanner;
