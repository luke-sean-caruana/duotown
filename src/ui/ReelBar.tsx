import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { ReelView } from '../art/pondRenderer';
import { HOT_DRAG_MAX, HOT_DRAG_MIN, type Pull } from '../fishing/reelPhysics';
import { formatKeyCode, type HotkeyMap } from '../systems/hotkeys';

export interface ReelBarProps {
  reel: ReelView;
  /** Goes up with every mistimed pump. */
  wrongPumps: number;
  hotkeys: HotkeyMap;
  holdToPump: boolean;
  onToggleHoldToPump: () => void;
  onPull: (dir: Pull) => void;
  onPumpDown: () => void;
  onPumpUp: () => void;
  onBrake: (held: boolean) => void;
  onCutLine: () => void;
}

/** A button that works for as long as it is held down. */
function HoldButton({ className, disabled, onHold, onRelease, children }: {
  className: string;
  disabled?: boolean;
  onHold: () => void;
  onRelease: () => void;
  children: ReactNode;
}) {
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    onHold();
  };
  return (
    <button
      type="button"
      className={`btn ${className}`}
      disabled={disabled}
      onPointerDown={down}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      onLostPointerCapture={onRelease}
    >
      {children}
    </button>
  );
}

/** Replays a short CSS animation each time `count` goes up. */
function useReplay<T extends HTMLElement>(count: number, className: string) {
  const ref = useRef<T>(null);
  const last = useRef(count);
  useEffect(() => {
    const el = ref.current;
    if (el && count > last.current) {
      el.classList.remove(className);
      void el.offsetWidth;
      el.classList.add(className);
    }
    last.current = count;
  }, [count, className]);
  return ref;
}

function Gauge({ label, tone, value, band, children }: {
  label: string;
  tone: string;
  value: number;
  band?: [number, number];
  children?: ReactNode;
}) {
  return (
    <div className={`gauge ${tone}`}>
      <span>{label}</span>
      <span className="gauge-track">
        {band && <i className="gauge-band" style={{ left: `${band[0] * 100}%`, width: `${(band[1] - band[0]) * 100}%` }} />}
        <i className="gauge-fill" style={{ width: `${Math.round(value * 100)}%` }} />
      </span>
      {children}
    </div>
  );
}

export function ReelBar({
  reel, wrongPumps, hotkeys, holdToPump, onToggleHoldToPump, onPull, onPumpDown, onPumpUp, onBrake, onCutLine,
}: ReelBarProps) {
  const laneRef = useReplay<HTMLDivElement>(wrongPumps, 'shake');
  const progressRef = useReplay<HTMLDivElement>(reel.pumpSeq, 'flash');
  const pullTo = -reel.fishDir as -1 | 1;
  const key = (id: 'pullLeft' | 'pullRight' | 'reelPump') => formatKeyCode(hotkeys[id].primary);
  const hot = reel.lineHeat >= HOT_DRAG_MIN && reel.lineHeat <= HOT_DRAG_MAX;
  const away = reel.fishY - reel.lineY;
  const pullClass = (dir: -1 | 1) => (reel.pull === dir ? 'btn-active' : pullTo === dir ? 'btn-gold' : '');

  return (
    <div className="panel controls" data-testid="reel-bar">
      <p className="hint">
        Lean where the arrows point: mouse, [{key('pullLeft')}] or [{key('pullRight')}]. Click or [{key('reelPump')}] to reel.
        {reel.depth && ' Match its depth: mouse, [W] or [S].'}
        {reel.heat && ' [Shift] cools the line.'}
      </p>

      <div className="reel-top">
        <div ref={laneRef} className={`lane ${reel.inSnagZone || reel.overheated ? 'danger' : ''}`}>
          <span className={`lane-hint ${pullTo < 0 ? 'left' : 'right'}`} aria-hidden="true">{pullTo < 0 ? '◀◀' : '▶▶'}</span>
          <span
            className={`lane-fish ${reel.turning ? 'turning' : reel.counterPulling ? 'good' : ''}`}
            style={{ left: `${Math.round(reel.fishX * 100)}%` }}
            aria-label={reel.turning ? 'Fish about to turn' : `Fish swimming ${reel.fishDir > 0 ? 'right' : 'left'}`}
          >
            {reel.turning ? '!' : reel.fishDir > 0 ? '>' : '<'}
          </span>
        </div>
        <div className="progress">
          <div className="row"><span>Line in</span><span>{Math.round(reel.progress)}%</span></div>
          <div className="track">
            <div ref={progressRef} className="fill" style={{ width: `${reel.progress}%` }} />
          </div>
        </div>
      </div>

      <div className="row">
        <div className="group">
          <HoldButton className={pullClass(-1)} onHold={() => onPull(-1)} onRelease={() => onPull(0)}>
            Pull left [{key('pullLeft')}]
          </HoldButton>
          <HoldButton
            className={reel.counterPulling ? 'btn-primary' : ''}
            disabled={reel.overheated}
            onHold={onPumpDown}
            onRelease={onPumpUp}
          >
            Reel [{key('reelPump')}]
          </HoldButton>
          <HoldButton className={pullClass(1)} onHold={() => onPull(1)} onRelease={() => onPull(0)}>
            Pull right [{key('pullRight')}]
          </HoldButton>
        </div>

        {reel.depth && (
          <Gauge
            label={reel.inSnagZone ? 'Snagged' : away < -0.06 ? 'Go up ↑' : away > 0.06 ? 'Go down ↓' : 'Level'}
            tone={reel.inSnagZone ? 'bad' : Math.abs(away) > 0.06 ? 'warn' : ''}
            value={reel.alignment}
          />
        )}
        {reel.heat && (
          <Gauge
            label={reel.overheated ? 'Overheated' : hot ? 'Hot: reels faster' : 'Line heat'}
            tone={reel.overheated ? 'bad' : hot ? 'warn' : ''}
            value={reel.lineHeat}
            band={[HOT_DRAG_MIN, HOT_DRAG_MAX]}
          >
            <HoldButton
              className={`btn-sm ${reel.braking ? 'btn-active' : ''}`}
              onHold={() => onBrake(true)}
              onRelease={() => onBrake(false)}
            >
              Brake [Shift]
            </HoldButton>
          </Gauge>
        )}

        <div className="group">
          <button
            type="button"
            className={`btn btn-sm ${holdToPump ? 'btn-active' : ''}`}
            onClick={onToggleHoldToPump}
            aria-pressed={holdToPump}
          >
            Hold to reel
          </button>
          <button type="button" className="btn btn-sm btn-danger" onClick={onCutLine}>
            Cut line
          </button>
        </div>
      </div>
    </div>
  );
}
