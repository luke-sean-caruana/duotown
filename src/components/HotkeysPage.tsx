import { useEffect, useState } from 'react';
import {
  HOTKEY_DEFS,
  HOTKEY_DEF_BY_ID,
  areHotkeysDefault,
  clearAltHotkey,
  formatKeyCode,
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
}

interface ListeningTarget {
  actionId: HotkeyActionId;
  slot: 'primary' | 'alt';
}

const headingShadow =
  '0 2px 0 #070e16, 0 -1px 0 #070e16, 2px 0 0 #070e16, -2px 0 0 #070e16';

export function HotkeysPage({
  hotkeys,
  inRun = false,
  onChangeHotkeys,
  onResetDefaults,
  onBack,
}: HotkeysPageProps) {
  const [listening, setListening] = useState<ListeningTarget | null>(null);
  const [status, setStatus] = useState<{
    text: string;
    tone: 'muted' | 'gold' | 'red';
  }>({
    text: 'Click any key binding to reassign it. Changes save automatically.',
    tone: 'muted',
  });

  // Capture-phase listener while listening so Space/Enter rebinds cleanly without re-clicking buttons
  useEffect(() => {
    if (!listening) return;

    const onCaptureKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;

      if (e.code === 'Escape') {
        setListening(null);
        setStatus({
          text: 'Rebind cancelled. Changes save automatically.',
          tone: 'muted',
        });
        return;
      }

      const result = rebindHotkey(
        hotkeys,
        listening.actionId,
        listening.slot,
        e.code,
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
          text: `Bound ${HOTKEY_DEF_BY_ID[listening.actionId].label} to ${formatKeyCode(e.code)}.`,
          tone: 'muted',
        });
      }
    };

    window.addEventListener('keydown', onCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', onCaptureKeyDown, true);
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
  const isDefault = areHotkeysDefault(hotkeys);

  const startListening = (actionId: HotkeyActionId, slot: 'primary' | 'alt') => {
    setListening({ actionId, slot });
    setStatus({
      text: `Listening for ${HOTKEY_DEF_BY_ID[actionId].label}: press any key, or Esc to cancel`,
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
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '8px 10px',
          background: 'rgba(11, 22, 34, 0.72)',
          border: '2px solid var(--border-pixel-dark)',
        }}
      >
        <span
          style={{
            fontSize: 20,
            color: 'var(--text-main)',
            whiteSpace: 'nowrap',
          }}
        >
          {def.label}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className={`pixel-btn ${listeningPrimary ? 'pixel-btn-gold' : ''}`}
            data-hotkey-slot="primary"
            onClick={() => startListening(def.id, 'primary')}
            style={{
              minWidth: 92,
              padding: '7px 10px',
              fontSize: 11,
            }}
          >
            {listeningPrimary ? 'Press key...' : formatKeyCode(binding.primary)}
          </button>

          {def.supportsAlt && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className={`pixel-btn ${listeningAlt ? 'pixel-btn-gold' : ''}`}
                data-hotkey-slot="alt"
                title="Optional secondary key"
                onClick={() => startListening(def.id, 'alt')}
                style={{
                  minWidth: 78,
                  padding: '7px 10px',
                  fontSize: 11,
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
                    padding: '7px 8px',
                    fontSize: 11,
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
        width: 'min(1100px, 92%)',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div style={{ justifySelf: 'start' }}>
          <button
            type="button"
            className="pixel-btn"
            onClick={onBack}
            style={{ padding: '10px 18px', fontSize: 12 }}
          >
            {inRun ? 'Back to Game' : 'Back'}
          </button>
        </div>

        <h2
          className="font-display"
          style={{
            fontSize: 22,
            letterSpacing: '0.06em',
            color: 'var(--gold)',
            textShadow: headingShadow,
            textAlign: 'center',
          }}
        >
          Change Hotkeys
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
                text: 'Restored default hotkeys.',
                tone: 'muted',
              });
            }}
            style={{ padding: '10px 16px', fontSize: 12 }}
          >
            Reset Defaults
          </button>
        </div>
      </div>

      {/* Reserved Fixed-Height Status Line (no layout shift) */}
      <div
        className="pixel-panel-deep"
        style={{
          minHeight: 38,
          padding: '6px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          fontSize: 19,
          color:
            status.tone === 'gold'
              ? 'var(--gold)'
              : status.tone === 'red'
                ? '#ff8e98'
                : 'var(--text-muted)',
        }}
      >
        {status.text}
      </div>

      {/* Side-by-Side Keybinding Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 16,
          alignItems: 'stretch',
        }}
      >
        {/* Left: Reeling Controls */}
        <section
          className="pixel-panel"
          aria-label="Reeling controls"
          style={{
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div
            className="font-display"
            style={{
              fontSize: 13,
              color: 'var(--gold)',
              letterSpacing: '0.04em',
            }}
          >
            Reeling Controls
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {reelingDefs.map(renderRow)}
          </div>
          <p
            style={{
              marginTop: 'auto',
              paddingTop: 10,
              borderTop: '1px solid rgba(52, 78, 105, 0.45)',
              fontSize: 16,
              color: 'var(--text-dim)',
              lineHeight: 1.2,
            }}
          >
            Reeling keys can share keys with fishing actions like Cast Line and Open Aquarium.
          </p>
        </section>

        {/* Right: Fishing & Shortcuts */}
        <section
          className="pixel-panel"
          aria-label="Fishing and shortcuts"
          style={{
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div
            className="font-display"
            style={{
              fontSize: 13,
              color: 'var(--gold)',
              letterSpacing: '0.04em',
            }}
          >
            Fishing and Shortcuts
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
          marginTop: 2,
        }}
      >
        <button
          type="button"
          className="pixel-btn pixel-btn-primary"
          onClick={onBack}
          style={{ padding: '12px 34px', fontSize: 14 }}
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
        aria-label="Change Hotkeys"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 550,
          background: 'rgba(5, 11, 18, 0.88)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        {content}
      </div>
    );
  }

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        overflow: 'hidden',
      }}
    >
      {content}
    </div>
  );
}

export default HotkeysPage;
