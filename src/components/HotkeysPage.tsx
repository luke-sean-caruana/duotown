import { useEffect, useRef, useState } from 'react';
import {
  FONT_SCALE_OPTIONS,
  type FontScaleValue,
} from '../systems/displaySettings';
import {
  HOTKEY_DEFS,
  HOTKEY_DEF_BY_ID,
  areHotkeysDefault,
  clearAltHotkey,
  formatKeyCode,
  mouseEventToCode,
  rebindHotkey,
  type HotkeyActionDef,
  type HotkeyActionId,
  type HotkeyMap,
} from '../systems/hotkeys';

export interface HotkeysPageProps {
  hotkeys: HotkeyMap;
  inRun?: boolean;
  onChangeHotkeys: (next: HotkeyMap) => void;
  onResetDefaults: () => void;
  onBack: () => void;
  fontScale?: FontScaleValue;
  onChangeFontScale?: (scale: FontScaleValue) => void;
  crtEnabled?: boolean;
  onToggleCrt?: () => void;
}

interface ListeningTarget {
  actionId: HotkeyActionId;
  slot: 'primary' | 'alt';
}

interface StatusMessage {
  text: string;
  tone: 'muted' | 'gold' | 'red';
}

const headingShadow =
  '0 2px 0 #070e16, 0 -1px 0 #070e16, 2px 0 0 #070e16, -2px 0 0 #070e16';

const activeSegmentStyle = {
  background: 'var(--bg-panel-elevated)',
  color: 'var(--gold)',
  boxShadow:
    'inset 0 0 0 2px var(--gold), inset 0 -3px 0 0 rgba(0, 0, 0, 0.45), 0 3px 0 0 rgba(0, 0, 0, 0.5)',
};

export function HotkeysPage({
  hotkeys,
  inRun = false,
  onChangeHotkeys,
  onResetDefaults,
  onBack,
  fontScale = 1,
  onChangeFontScale,
  crtEnabled = false,
  onToggleCrt,
}: HotkeysPageProps) {
  const [listening, setListening] = useState<ListeningTarget | null>(null);
  const suppressNextClickRef = useRef(false);
  const [status, setStatus] = useState<StatusMessage | null>(null);

  // Capture-phase keyboard & mouse listeners while listening so any key or mouse button can bind cleanly
  useEffect(() => {
    if (!listening) return;

    const applyBinding = (code: string) => {
      const result = rebindHotkey(
        hotkeys,
        listening.actionId,
        listening.slot,
        code,
      );
      setListening(null);

      if (result.rejectedReason) {
        setStatus({ text: result.rejectedReason, tone: 'red' });
        return;
      }

      onChangeHotkeys(result.nextMap);
      if (result.swappedFrom) {
        setStatus({
          text: `Swapped key with ${HOTKEY_DEF_BY_ID[result.swappedFrom].label}.`,
          tone: 'gold',
        });
      } else {
        setStatus({
          text: `Bound ${HOTKEY_DEF_BY_ID[listening.actionId].label} to ${formatKeyCode(code)}.`,
          tone: 'muted',
        });
      }
    };

    const onCaptureKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;

      if (e.code === 'Escape') {
        setListening(null);
        setStatus(null);
        return;
      }

      applyBinding(e.code);
    };

    const onCaptureMouseDown = (e: MouseEvent) => {
      if (e.button === 0) {
        const btn = (e.target as HTMLElement | null)?.closest('button');
        const isSameListeningBtn = Boolean(
          btn &&
            btn.dataset.hotkeySlot === listening.slot &&
            btn
              .closest('[data-hotkey-action]')
              ?.getAttribute('data-hotkey-action') === listening.actionId,
        );
        // Allow clicking navigation buttons (Back/Done/Reset/Alt clear) or switching slots
        if (btn && !isSameListeningBtn) return;

        e.preventDefault();
        e.stopPropagation();
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 120);
        applyBinding('MouseLeft');
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      applyBinding(mouseEventToCode(e.button));
    };

    const preventAuxOrMenu = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    window.addEventListener('keydown', onCaptureKeyDown, true);
    window.addEventListener('mousedown', onCaptureMouseDown, true);
    window.addEventListener('contextmenu', preventAuxOrMenu, true);
    window.addEventListener('auxclick', preventAuxOrMenu, true);
    return () => {
      window.removeEventListener('keydown', onCaptureKeyDown, true);
      window.removeEventListener('mousedown', onCaptureMouseDown, true);
      window.removeEventListener('contextmenu', preventAuxOrMenu, true);
      window.removeEventListener('auxclick', preventAuxOrMenu, true);
    };
  }, [listening, hotkeys, onChangeHotkeys]);

  // Escape closes the page when not actively capturing a key
  useEffect(() => {
    if (listening) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listening, onBack]);

  const reelingDefs = HOTKEY_DEFS.filter((d) => d.category === 'reeling');
  const fishingDefs = HOTKEY_DEFS.filter(
    (d) => d.category === 'fishing' || d.category === 'shortcuts',
  );
  const isDefault =
    areHotkeysDefault(hotkeys) && fontScale === 1 && !crtEnabled;

  const startListening = (actionId: HotkeyActionId, slot: 'primary' | 'alt') => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    setListening({ actionId, slot });
    setStatus({
      text: `Listening for ${HOTKEY_DEF_BY_ID[actionId].label}: press any key or mouse button (Esc to cancel)`,
      tone: 'gold',
    });
  };

  const renderRow = (def: HotkeyActionDef) => {
    const binding = hotkeys[def.id];
    const listeningPrimary =
      listening?.actionId === def.id && listening.slot === 'primary';
    const listeningAlt =
      listening?.actionId === def.id && listening.slot === 'alt';

    return (
      <div
        key={def.id}
        data-hotkey-action={def.id}
        className="pixel-surface"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          padding: '0.45rem 0.65rem',
        }}
      >
        <span
          style={{
            fontSize: '1.15rem',
            color: 'var(--text-main)',
            whiteSpace: 'nowrap',
          }}
        >
          {def.label}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <button
            type="button"
            className={`pixel-btn ${listeningPrimary ? 'pixel-btn-gold' : ''}`}
            data-hotkey-slot="primary"
            onClick={() => startListening(def.id, 'primary')}
            style={{
              minWidth: '5.5rem',
              padding: '0.4rem 0.6rem',
              fontSize: '0.7rem',
            }}
          >
            {listeningPrimary ? 'Press key...' : formatKeyCode(binding.primary)}
          </button>

          {def.supportsAlt && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <button
                type="button"
                className={`pixel-btn ${listeningAlt ? 'pixel-btn-gold' : ''}`}
                data-hotkey-slot="alt"
                title="Optional secondary key"
                onClick={() => startListening(def.id, 'alt')}
                style={{
                  minWidth: '4.6rem',
                  padding: '0.4rem 0.6rem',
                  fontSize: '0.7rem',
                  color: listeningAlt
                    ? undefined
                    : binding.alt
                      ? 'var(--text-main)'
                      : 'var(--text-dim)',
                }}
              >
                {listeningAlt
                  ? 'Press...'
                  : binding.alt
                    ? formatKeyCode(binding.alt)
                    : 'Alt'}
              </button>
              {binding.alt && !listeningAlt && (
                <button
                  type="button"
                  className="pixel-btn"
                  aria-label={`Clear secondary key for ${def.label}`}
                  title="Clear secondary key"
                  onClick={() => {
                    onChangeHotkeys(clearAltHotkey(hotkeys, def.id));
                    setStatus({
                      text: `Cleared secondary key for ${def.label}.`,
                      tone: 'muted',
                    });
                  }}
                  style={{
                    padding: '0.4rem 0.5rem',
                    fontSize: '0.7rem',
                    color: 'var(--text-muted)',
                  }}
                >
                  ×
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const content = (
    <div
      data-hotkeys-page="true"
      style={{
        width: 'min(68rem, 94%)',
        margin: 'auto 0',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <div style={{ justifySelf: 'start' }}>
          <button
            type="button"
            className="pixel-btn"
            onClick={onBack}
            style={{ padding: '0.55rem 1.05rem', fontSize: '0.75rem' }}
          >
            {inRun ? 'Back to Game' : 'Back'}
          </button>
        </div>

        <h2
          className="font-display"
          style={{
            fontSize: '1.35rem',
            letterSpacing: '0.06em',
            color: 'var(--gold)',
            textShadow: headingShadow,
            textAlign: 'center',
          }}
        >
          Settings & Hotkeys
        </h2>

        <div style={{ justifySelf: 'end' }}>
          <button
            type="button"
            className="pixel-btn"
            disabled={isDefault}
            onClick={() => {
              setListening(null);
              onResetDefaults();
              setStatus({
                text: 'Restored default settings.',
                tone: 'muted',
              });
            }}
            style={{ padding: '0.55rem 0.95rem', fontSize: '0.75rem' }}
          >
            Reset Defaults
          </button>
        </div>
      </div>

      {/* Reserved Fixed-Height Status Strip (quiet when idle, zero layout shift) */}
      <div
        role="status"
        aria-live="polite"
        className={status ? 'pixel-surface' : undefined}
        style={{
          minHeight: '2.1rem',
          padding: '0.3rem 0.85rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          fontSize: '1.05rem',
          color:
            status?.tone === 'gold'
              ? 'var(--gold)'
              : status?.tone === 'red'
                ? '#ff8e98'
                : 'var(--text-muted)',
        }}
      >
        {status?.text ?? ''}
      </div>

      {/* Balanced 2-Column Layout */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '0.9rem',
          alignItems: 'stretch',
        }}
      >
        {/* Left Column: Display + Reeling Controls */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
          }}
        >
          {/* Display Card */}
          <section
            className="pixel-panel"
            aria-label="Display"
            style={{
              padding: '0.85rem 1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem',
            }}
          >
            <div
              className="font-display"
              style={{
                fontSize: '0.8rem',
                color: 'var(--gold)',
                letterSpacing: '0.04em',
              }}
            >
              Display
            </div>

            {/* Font Size Row */}
            <div
              className="pixel-surface"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
                padding: '0.55rem 0.65rem',
              }}
            >
              <span
                style={{
                  fontSize: '1.1rem',
                  color: 'var(--text-main)',
                }}
              >
                Font Size
              </span>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                  gap: '0.35rem',
                }}
              >
                {FONT_SCALE_OPTIONS.map((opt) => {
                  const isActive = fontScale === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className="pixel-btn"
                      data-font-scale={opt.value}
                      aria-pressed={isActive}
                      onClick={() => onChangeFontScale?.(opt.value)}
                      style={{
                        padding: '0.42rem 0.35rem',
                        fontSize: '0.72rem',
                        ...(isActive ? activeSegmentStyle : {}),
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* CRT Scanlines Row */}
            {onToggleCrt && (
              <div
                className="pixel-surface"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  padding: '0.45rem 0.65rem',
                }}
              >
                <span
                  style={{
                    fontSize: '1.1rem',
                    color: 'var(--text-main)',
                  }}
                >
                  CRT Scanlines
                </span>
                <button
                  type="button"
                  className="pixel-btn"
                  aria-pressed={crtEnabled}
                  onClick={onToggleCrt}
                  style={{
                    minWidth: '4.5rem',
                    padding: '0.4rem 0.75rem',
                    fontSize: '0.72rem',
                    ...(crtEnabled ? activeSegmentStyle : {}),
                  }}
                >
                  {crtEnabled ? 'On' : 'Off'}
                </button>
              </div>
            )}
          </section>

          {/* Reeling Controls Card */}
          <section
            className="pixel-panel"
            aria-label="Reeling controls"
            style={{
              flex: 1,
              padding: '0.85rem 1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
            }}
          >
            <div
              className="font-display"
              style={{
                fontSize: '0.8rem',
                color: 'var(--gold)',
                letterSpacing: '0.04em',
              }}
            >
              Reeling Controls
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {reelingDefs.map(renderRow)}
            </div>
          </section>
        </div>

        {/* Right Column: Fishing & Shortcuts */}
        <section
          className="pixel-panel"
          aria-label="Fishing and shortcuts"
          style={{
            height: '100%',
            padding: '0.85rem 1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
          }}
        >
          <div
            className="font-display"
            style={{
              fontSize: '0.8rem',
              color: 'var(--gold)',
              letterSpacing: '0.04em',
            }}
          >
            Fishing & Shortcuts
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {fishingDefs.map(renderRow)}
          </div>
        </section>
      </div>

      {/* Single Filled Primary Footer Action */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: '0.15rem',
        }}
      >
        <button
          type="button"
          className="pixel-btn pixel-btn-primary"
          onClick={onBack}
          style={{ padding: '0.68rem 2rem', fontSize: '0.85rem' }}
        >
          Done
        </button>
      </div>
    </div>
  );

  if (inRun) {
    return (
      <div
        role="dialog"
        aria-label="Settings and Hotkeys"
        className="pixel-scroll"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 550,
          background: 'rgba(5, 11, 18, 0.88)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '1.25rem',
          overflowY: 'auto',
        }}
      >
        {content}
      </div>
    );
  }

  return (
    <div
      className="pixel-scroll"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '1.25rem',
        overflowY: 'auto',
      }}
    >
      {content}
    </div>
  );
}

export default HotkeysPage;
