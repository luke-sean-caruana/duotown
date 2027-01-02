import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { SoundBus } from '../audio/soundEngine';
import { deviceIsCalm, FONT_SCALE_OPTIONS, MOTION_OPTIONS, type DisplaySettings } from '../systems/displaySettings';
import { formatBindingPair, HOTKEY_DEFS, type HotkeyActionId, type HotkeyMap } from '../systems/hotkeys';

export type MuteMap = Record<SoundBus | 'master', boolean>;

const BUSES = [['master', 'All sound'], ['music', 'Music'], ['ambience', 'Sea'], ['sfx', 'Effects']] as const;

export interface MenuModalProps {
  hotkeys: HotkeyMap;
  /** Why the last key was refused. */
  hotkeyError: string | null;
  holdToPump: boolean;
  display: DisplaySettings;
  muted: MuteMap;
  onRebind: (actionId: HotkeyActionId, code: string) => void;
  onResetHotkeys: () => void;
  onToggleHoldToPump: () => void;
  onDisplay: (display: DisplaySettings) => void;
  onToggleMute: (bus: SoundBus | 'master') => void;
  /** Left out on the title screen itself. */
  onQuitToTitle?: () => void;
  onClose: () => void;
}

export function MenuModal({
  hotkeys, hotkeyError, holdToPump, display, muted,
  onRebind, onResetHotkeys, onToggleHoldToPump, onDisplay, onToggleMute, onQuitToTitle, onClose,
}: MenuModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [capturing, setCapturing] = useState<HotkeyActionId | null>(null);

  useEffect(() => {
    const before = document.activeElement;
    dialogRef.current?.focus();
    return () => {
      // The screen behind stops being inert in the same update, so wait for it.
      requestAnimationFrame(() => before instanceof HTMLElement && before.isConnected && before.focus());
    };
  }, []);

  // While waiting for a key, take it before anything else can act on it.
  useEffect(() => {
    if (!capturing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') onRebind(capturing, e.code);
      setCapturing(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [capturing, onRebind]);

  const trapFocus = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return;
    const stops = e.currentTarget.querySelectorAll<HTMLElement>('button');
    const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
    if (document.activeElement !== edge && document.activeElement !== e.currentTarget) return;
    e.preventDefault();
    (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-title"
        tabIndex={-1}
        className="panel modal"
        data-testid="menu"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={trapFocus}
      >
        <h2 id="menu-title">Settings</h2>

        <div className="modal-body">
          <h3>Sound</h3>
          <div className="group">
            {BUSES.map(([bus, label]) => (
              <button
                key={bus}
                type="button"
                className={`btn btn-sm ${muted[bus] ? '' : 'btn-active'}`}
                aria-pressed={!muted[bus]}
                onClick={() => onToggleMute(bus)}
              >
                {label}: {muted[bus] ? 'off' : 'on'}
              </button>
            ))}
          </div>

          <h3>Reeling</h3>
          <div className="setting">
            <span>Hold to reel, instead of tapping</span>
            <button
              type="button"
              className={`btn btn-sm ${holdToPump ? 'btn-active' : ''}`}
              aria-pressed={holdToPump}
              onClick={onToggleHoldToPump}
            >
              {holdToPump ? 'On' : 'Off'}
            </button>
          </div>

          <h3>Display</h3>
          <div className="setting">
            <span>Text size</span>
            <div className="group">
              {FONT_SCALE_OPTIONS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={`btn btn-sm ${display.fontScale === value ? 'btn-active' : ''}`}
                  aria-pressed={display.fontScale === value}
                  onClick={() => onDisplay({ ...display, fontScale: value })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="setting">
            <span>Motion</span>
            <div className="group">
              {MOTION_OPTIONS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={`btn btn-sm ${display.motion === value ? 'btn-active' : ''}`}
                  aria-pressed={display.motion === value}
                  onClick={() => onDisplay({ ...display, motion: value })}
                  data-testid={`motion-${value}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {display.motion === 'auto' && deviceIsCalm() && (
            <p className="hint">Your device has animations turned off, so the game is keeping still. Choose On to see it move.</p>
          )}
          <div className="setting">
            <span>Old TV lines</span>
            <button
              type="button"
              className={`btn btn-sm ${display.crtEnabled ? 'btn-active' : ''}`}
              aria-pressed={display.crtEnabled}
              onClick={() => onDisplay({ ...display, crtEnabled: !display.crtEnabled })}
            >
              {display.crtEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <h3>Keys</h3>
          {HOTKEY_DEFS.map((def) => (
            <div key={def.id} className="setting">
              <span>{def.label}</span>
              <button
                type="button"
                className={`btn btn-sm ${capturing === def.id ? 'btn-gold' : ''}`}
                onClick={() => setCapturing(def.id)}
              >
                {capturing === def.id ? 'Press a key' : formatBindingPair(hotkeys[def.id])}
              </button>
            </div>
          ))}
          <p className="setting">
            <span>Depth is always W and S. The brake is always Shift.</span>
            <button type="button" className="btn btn-sm" onClick={onResetHotkeys}>
              Reset keys
            </button>
          </p>
          {hotkeyError && <p className="error" role="alert">{hotkeyError}</p>}
        </div>

        <div className="row">
          {onQuitToTitle ? (
            <button type="button" className="btn" onClick={onQuitToTitle} data-testid="btn-quit">
              Title screen
            </button>
          ) : <span />}
          <button type="button" className="btn btn-primary" onClick={onClose} data-testid="btn-close-menu">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
