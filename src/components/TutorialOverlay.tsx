import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TutorialStepDef } from '../data/tutorialSteps';

export interface TutorialOverlayProps {
  step: TutorialStepDef;
  stepIndex: number;
  totalSteps: number;
  canGoBack: boolean;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
}

interface RectBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

const MASK_COLOR = 'rgba(5, 11, 18, 0.72)';
const SPOTLIGHT_PAD = 6;
const VIEWPORT_MARGIN = 16;
const CARD_GAP = 14;
const DEFAULT_CARD_WIDTH = 420;
const DEFAULT_CARD_HEIGHT = 240;

function clamp(val: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, val));
}

function measureTarget(targetName: string, vw: number, vh: number): RectBox | null {
  const el = document.querySelector(`[data-tour="${targetName}"]`);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const left = clamp(rect.left - SPOTLIGHT_PAD, 0, vw);
  const top = clamp(rect.top - SPOTLIGHT_PAD, 0, vh);
  const right = clamp(rect.right + SPOTLIGHT_PAD, 0, vw);
  const bottom = clamp(rect.bottom + SPOTLIGHT_PAD, 0, vh);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);

  if (width <= 0 || height <= 0) return null;
  return { left, top, right, bottom, width, height };
}

function computeCardPosition(
  spotlight: RectBox | null,
  preferredSide: TutorialStepDef['preferredSide'],
  cardW: number,
  cardH: number,
  vw: number,
  vh: number,
): { left: number; top: number } {
  const maxLeft = vw - cardW - VIEWPORT_MARGIN;
  const maxTop = vh - cardH - VIEWPORT_MARGIN;

  if (!spotlight || preferredSide === 'center') {
    return {
      left: clamp(Math.round((vw - cardW) / 2), VIEWPORT_MARGIN, maxLeft),
      top: clamp(Math.round((vh - cardH) / 2), VIEWPORT_MARGIN, maxTop),
    };
  }

  const spaces = {
    top: spotlight.top - VIEWPORT_MARGIN - CARD_GAP,
    bottom: vh - spotlight.bottom - VIEWPORT_MARGIN - CARD_GAP,
    left: spotlight.left - VIEWPORT_MARGIN - CARD_GAP,
    right: vw - spotlight.right - VIEWPORT_MARGIN - CARD_GAP,
  };

  type Side = 'top' | 'bottom' | 'left' | 'right';
  const fits = (side: Side) =>
    side === 'top' || side === 'bottom'
      ? spaces[side] >= cardH
      : spaces[side] >= cardW;

  const order: Side[] = preferredSide
    ? [
        preferredSide,
        ...(['bottom', 'top', 'right', 'left'] as Side[]).filter(
          (s) => s !== preferredSide,
        ),
      ]
    : ['bottom', 'top', 'right', 'left'];

  let chosen: Side | null = order.find((s) => fits(s)) ?? null;

  if (!chosen) {
    // Pick the side with the best available ratio relative to needed dimension
    const ratios: { side: Side; ratio: number }[] = [
      { side: 'top', ratio: spaces.top / Math.max(1, cardH) },
      { side: 'bottom', ratio: spaces.bottom / Math.max(1, cardH) },
      { side: 'left', ratio: spaces.left / Math.max(1, cardW) },
      { side: 'right', ratio: spaces.right / Math.max(1, cardW) },
    ];
    ratios.sort((a, b) => b.ratio - a.ratio);
    chosen = ratios[0].side;
  }

  const spotCenterX = spotlight.left + spotlight.width / 2;
  const spotCenterY = spotlight.top + spotlight.height / 2;

  let left = Math.round(spotCenterX - cardW / 2);
  let top = Math.round(spotCenterY - cardH / 2);

  if (chosen === 'top') {
    top = Math.round(spotlight.top - CARD_GAP - cardH);
  } else if (chosen === 'bottom') {
    top = Math.round(spotlight.bottom + CARD_GAP);
  } else if (chosen === 'left') {
    left = Math.round(spotlight.left - CARD_GAP - cardW);
  } else if (chosen === 'right') {
    left = Math.round(spotlight.right + CARD_GAP);
  }

  return {
    left: clamp(left, VIEWPORT_MARGIN, maxLeft),
    top: clamp(top, VIEWPORT_MARGIN, maxTop),
  };
}

export function TutorialOverlay({
  step,
  stepIndex,
  totalSteps,
  canGoBack,
  onBack,
  onNext,
  onSkip,
}: TutorialOverlayProps) {
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const [spotlight, setSpotlight] = useState<RectBox | null>(null);
  const [cardSize, setCardSize] = useState({
    width: DEFAULT_CARD_WIDTH,
    height: DEFAULT_CARD_HEIGHT,
  });

  const cardRef = useRef<HTMLDivElement | null>(null);
  const mountGuardRef = useRef<number>(performance.now());
  const callbacksRef = useRef({ onNext, onSkip });
  callbacksRef.current = { onNext, onSkip };

  // Reset the 220ms keyboard guard whenever the active step changes
  useEffect(() => {
    mountGuardRef.current = performance.now();
  }, [step.id]);

  // Keyboard shortcuts: Escape -> skip, Enter / ArrowRight -> next
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (performance.now() - mountGuardRef.current < 220) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        callbacksRef.current.onSkip();
      } else if (e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        callbacksRef.current.onNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  // Measure target element on step change, resize, scroll, ResizeObserver, and rAF settle
  useLayoutEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let settleTimer: number | undefined;
    let resizeObserver: ResizeObserver | null = null;

    const update = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport((prev) =>
        prev.width === vw && prev.height === vh
          ? prev
          : { width: vw, height: vh },
      );
      const nextSpot = measureTarget(step.target, vw, vh);
      setSpotlight((prev) => {
        if (!prev && !nextSpot) return prev;
        if (
          prev &&
          nextSpot &&
          Math.abs(prev.left - nextSpot.left) < 0.5 &&
          Math.abs(prev.top - nextSpot.top) < 0.5 &&
          Math.abs(prev.width - nextSpot.width) < 0.5 &&
          Math.abs(prev.height - nextSpot.height) < 0.5
        ) {
          return prev;
        }
        return nextSpot;
      });
    };

    update();

    raf1 = requestAnimationFrame(() => {
      update();
      raf2 = requestAnimationFrame(update);
    });
    settleTimer = window.setTimeout(update, 140);

    const targetEl = document.querySelector(`[data-tour="${step.target}"]`);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(update);
      if (targetEl) {
        resizeObserver.observe(targetEl);
      }
      if (document.body) {
        resizeObserver.observe(document.body);
      }
    }

    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (settleTimer !== undefined) window.clearTimeout(settleTimer);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [step.id, step.target]);

  // Measure rendered card size so clamping stays exact
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const updateCardSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCardSize((prev) =>
          Math.abs(prev.width - rect.width) < 1 &&
          Math.abs(prev.height - rect.height) < 1
            ? prev
            : { width: rect.width, height: rect.height },
        );
      }
    };

    updateCardSize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateCardSize);
      ro.observe(el);
    }

    return () => {
      ro?.disconnect();
    };
  }, [step.id]);

  const maxCardWidth = Math.min(430, Math.max(280, viewport.width - VIEWPORT_MARGIN * 2));
  const effectiveCardW = Math.min(cardSize.width, maxCardWidth);
  const effectiveCardH = Math.min(
    cardSize.height,
    Math.max(120, viewport.height - VIEWPORT_MARGIN * 2),
  );

  const cardPos = computeCardPosition(
    spotlight,
    step.preferredSide,
    effectiveCardW,
    effectiveCardH,
    viewport.width,
    viewport.height,
  );

  const stopMaskEvent = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      data-tutorial-step={step.id}
      role="dialog"
      aria-modal="true"
      aria-label={step.title}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 920,
        pointerEvents: 'auto',
      }}
      onClick={stopMaskEvent}
    >
      {/* 4-rect spotlight mask or full backdrop */}
      {spotlight ? (
        <>
          {/* Top */}
          <div
            onClick={stopMaskEvent}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              width: viewport.width,
              height: spotlight.top,
              background: MASK_COLOR,
              pointerEvents: 'auto',
            }}
          />
          {/* Bottom */}
          <div
            onClick={stopMaskEvent}
            style={{
              position: 'fixed',
              top: spotlight.bottom,
              left: 0,
              width: viewport.width,
              height: Math.max(0, viewport.height - spotlight.bottom),
              background: MASK_COLOR,
              pointerEvents: 'auto',
            }}
          />
          {/* Left */}
          <div
            onClick={stopMaskEvent}
            style={{
              position: 'fixed',
              top: spotlight.top,
              left: 0,
              width: spotlight.left,
              height: spotlight.height,
              background: MASK_COLOR,
              pointerEvents: 'auto',
            }}
          />
          {/* Right */}
          <div
            onClick={stopMaskEvent}
            style={{
              position: 'fixed',
              top: spotlight.top,
              left: spotlight.right,
              width: Math.max(0, viewport.width - spotlight.right),
              height: spotlight.height,
              background: MASK_COLOR,
              pointerEvents: 'auto',
            }}
          />
          {/* Sharp stepped gold border frame around the cutout */}
          <div
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: spotlight.left,
              top: spotlight.top,
              width: spotlight.width,
              height: spotlight.height,
              border: '3px solid #ffc312',
              boxShadow: 'inset 0 0 0 2px #070e16, 0 0 0 2px #070e16',
              pointerEvents: 'none',
            }}
          />
        </>
      ) : (
        <div
          onClick={stopMaskEvent}
          style={{
            position: 'fixed',
            inset: 0,
            background: MASK_COLOR,
            pointerEvents: 'auto',
          }}
        />
      )}

      {/* Tutorial Card */}
      <div
        ref={cardRef}
        className="pixel-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          left: cardPos.left,
          top: cardPos.top,
          width: maxCardWidth,
          maxHeight: viewport.height - VIEWPORT_MARGIN * 2,
          padding: '16px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          pointerEvents: 'auto',
          background: 'var(--bg-panel)',
        }}
      >
        {/* Header: Step indicator + Skip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div
            className="font-display"
            style={{
              fontSize: 11,
              color: 'var(--text-muted)',
              letterSpacing: '0.04em',
            }}
          >
            Step {stepIndex + 1} of {totalSteps}
          </div>

          <button
            type="button"
            className="pixel-btn"
            onClick={onSkip}
            style={{
              padding: '5px 10px',
              fontSize: 11,
              color: 'var(--text-muted)',
            }}
          >
            Skip
          </button>
        </div>

        {/* Title */}
        <h3
          className="font-display"
          style={{
            fontSize: 16,
            color: 'var(--gold)',
            lineHeight: 1.25,
          }}
        >
          {step.title}
        </h3>

        {/* Body Copy */}
        <p
          className="font-body"
          style={{
            fontSize: 21,
            color: 'var(--text-main)',
            lineHeight: 1.22,
          }}
        >
          {step.body}
        </p>

        {/* Optional Keycap Chips */}
        {step.keycaps && step.keycaps.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            {step.keycaps.map((cap) => (
              <kbd
                key={cap}
                className="font-display"
                style={{
                  fontSize: 11,
                  color: 'var(--gold)',
                  background: 'var(--bg-panel-deep)',
                  border: '2px solid var(--border-pixel-light)',
                  boxShadow: 'inset 0 -2px 0 #070e16, 0 2px 0 #070e16',
                  padding: '4px 9px',
                  lineHeight: 1.1,
                }}
              >
                {cap}
              </kbd>
            ))}
          </div>
        )}

        {/* Footer Actions */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: canGoBack ? 'space-between' : 'flex-end',
            gap: 10,
            paddingTop: 6,
            borderTop: '2px solid var(--border-pixel-dark)',
          }}
        >
          {canGoBack && (
            <button
              type="button"
              className="pixel-btn"
              onClick={onBack}
              style={{ padding: '10px 16px', fontSize: 12 }}
            >
              Back
            </button>
          )}

          <button
            type="button"
            className="pixel-btn pixel-btn-primary"
            onClick={onNext}
            style={{ padding: '10px 20px', fontSize: 13 }}
          >
            {step.actionLabel ?? 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default TutorialOverlay;
