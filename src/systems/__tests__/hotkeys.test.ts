import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_HOTKEYS,
  HOTKEYS_STORAGE_KEY,
  areHotkeysDefault,
  clearAltHotkey,
  formatBindingPair,
  formatKeyCode,
  isMouseCode,
  loadHotkeys,
  matchesHotkey,
  mouseEventToCode,
  rebindHotkey,
  resetHotkeys,
  saveHotkeys,
} from '../hotkeys';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('hotkeys system', () => {
  it('formats common KeyboardEvent and mouse codes clearly', () => {
    expect(formatKeyCode('Space')).toBe('Space');
    expect(formatKeyCode('KeyA')).toBe('A');
    expect(formatKeyCode('Digit3')).toBe('3');
    expect(formatKeyCode('Numpad7')).toBe('Num 7');
    expect(formatKeyCode('ArrowLeft')).toBe('←');
    expect(formatKeyCode('ArrowRight')).toBe('→');
    expect(formatKeyCode('ShiftLeft')).toBe('Shift');
    expect(formatKeyCode('MouseLeft')).toBe('LMB');
    expect(formatKeyCode('MouseMiddle')).toBe('MMB');
    expect(formatKeyCode('MouseRight')).toBe('RMB');
    expect(formatKeyCode('Mouse4')).toBe('MB4');
    expect(formatKeyCode('Mouse5')).toBe('MB5');
    expect(formatKeyCode('Mouse6')).toBe('MB6');
    expect(mouseEventToCode(0)).toBe('MouseLeft');
    expect(mouseEventToCode(1)).toBe('MouseMiddle');
    expect(mouseEventToCode(2)).toBe('MouseRight');
    expect(mouseEventToCode(3)).toBe('Mouse4');
    expect(mouseEventToCode(4)).toBe('Mouse5');
    expect(mouseEventToCode(5)).toBe('Mouse6');
    expect(isMouseCode('MouseLeft')).toBe(true);
    expect(isMouseCode('KeyA')).toBe(false);
    expect(formatKeyCode(null)).toBe('None');
    expect(formatBindingPair(DEFAULT_HOTKEYS.pullLeft)).toBe('A / ←');
    expect(formatBindingPair(DEFAULT_HOTKEYS.reelPump)).toBe('Space / LMB');
  });

  it('matches primary and alt bindings accurately', () => {
    expect(matchesHotkey('KeyA', DEFAULT_HOTKEYS.pullLeft)).toBe(true);
    expect(matchesHotkey('ArrowLeft', DEFAULT_HOTKEYS.pullLeft)).toBe(true);
    expect(matchesHotkey('KeyD', DEFAULT_HOTKEYS.pullLeft)).toBe(false);
    expect(matchesHotkey('Space', DEFAULT_HOTKEYS.reelPump)).toBe(true);
    expect(matchesHotkey('MouseLeft', DEFAULT_HOTKEYS.reelPump)).toBe(true);
  });

  it('allows sharing keys across non-overlapping idle and reeling phases', () => {
    const start = resetHotkeys();
    expect(start.castHook.primary).toBe('Space');
    expect(start.reelPump.primary).toBe('Space');
    expect(start.pullLeft.primary).toBe('KeyA');
    expect(start.openAquarium.primary).toBe('KeyA');

    // Rebinding castHook to KeyJ does not touch reeling keys
    const r = rebindHotkey(start, 'castHook', 'primary', 'KeyJ');
    expect(r.rejectedReason).toBeUndefined();
    expect(r.swappedFrom).toBeUndefined();
    expect(r.nextMap.castHook.primary).toBe('KeyJ');
    expect(r.nextMap.reelPump.primary).toBe('Space');
  });

  it('swaps conflicting primary keys inside the same group', () => {
    const start = resetHotkeys();
    const r = rebindHotkey(start, 'pullLeft', 'primary', 'KeyD');
    expect(r.rejectedReason).toBeUndefined();
    expect(r.swappedFrom).toBe('pullRight');
    expect(r.nextMap.pullLeft.primary).toBe('KeyD');
    expect(r.nextMap.pullRight.primary).toBe('KeyA');
  });

  it('allows binding any mouse button to any action with conflict swapping', () => {
    const start = resetHotkeys();
    const chumRight = rebindHotkey(start, 'useChum', 'primary', 'MouseRight');
    expect(chumRight.rejectedReason).toBeUndefined();
    expect(chumRight.nextMap.useChum.primary).toBe('MouseRight');

    const pullMb4 = rebindHotkey(chumRight.nextMap, 'pullLeft', 'primary', 'Mouse4');
    expect(pullMb4.rejectedReason).toBeUndefined();
    expect(pullMb4.nextMap.pullLeft.primary).toBe('Mouse4');

    // Moving reelPump alt MouseLeft to primary clears alt instead of duplicating
    const pumpLmb = rebindHotkey(pullMb4.nextMap, 'reelPump', 'primary', 'MouseLeft');
    expect(pumpLmb.rejectedReason).toBeUndefined();
    expect(pumpLmb.nextMap.reelPump.primary).toBe('MouseLeft');
    expect(pumpLmb.nextMap.reelPump.alt).toBeNull();

    // Binding global toggleMute to MouseRight swaps cleanly with useChum
    const muteRmb = rebindHotkey(pumpLmb.nextMap, 'toggleMute', 'primary', 'MouseRight');
    expect(muteRmb.swappedFrom).toBe('useChum');
    expect(muteRmb.nextMap.toggleMute.primary).toBe('MouseRight');
    expect(muteRmb.nextMap.useChum.primary).toBe('KeyM');
  });

  it('detects conflicts against global toggleMute and swaps cleanly', () => {
    const start = resetHotkeys();
    const r = rebindHotkey(start, 'useChum', 'primary', 'KeyM');
    expect(r.rejectedReason).toBeUndefined();
    expect(r.swappedFrom).toBe('toggleMute');
    expect(r.nextMap.useChum.primary).toBe('KeyM');
    expect(r.nextMap.toggleMute.primary).toBe('KeyC');
  });

  it('rejects Escape and system keys', () => {
    const start = resetHotkeys();
    expect(rebindHotkey(start, 'reelPump', 'primary', 'Escape').rejectedReason).toBe(
      'Escape is reserved for menus.',
    );
    expect(rebindHotkey(start, 'reelPump', 'primary', 'MetaLeft').rejectedReason).toBe(
      'System key cannot be bound.',
    );
  });

  it('supports setting and clearing optional alt keys on reeling controls', () => {
    const start = resetHotkeys();
    const withAlt = rebindHotkey(start, 'reelPump', 'alt', 'KeyW');
    expect(withAlt.rejectedReason).toBeUndefined();
    expect(withAlt.nextMap.reelPump.alt).toBe('KeyW');
    expect(areHotkeysDefault(withAlt.nextMap)).toBe(false);

    const cleared = clearAltHotkey(withAlt.nextMap, 'reelPump');
    expect(cleared.reelPump.alt).toBeNull();
    expect(areHotkeysDefault(cleared)).toBe(false);
  });

  it('persists, migrates legacy v1 untouched reelPump, and falls back on corrupt data', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });

    store.set(
      'baitro_hotkeys_v1',
      JSON.stringify({
        reelPump: { primary: 'Space', alt: null },
        useChum: { primary: 'KeyG', alt: null },
      }),
    );
    const migrated = loadHotkeys();
    expect(migrated.reelPump).toEqual({ primary: 'Space', alt: 'MouseLeft' });
    expect(migrated.useChum.primary).toBe('KeyG');

    const updated = rebindHotkey(resetHotkeys(), 'reelPump', 'primary', 'KeyW').nextMap;
    saveHotkeys(updated);
    expect(loadHotkeys().reelPump.primary).toBe('KeyW');

    store.set(HOTKEYS_STORAGE_KEY, '{not valid json');
    expect(areHotkeysDefault(loadHotkeys())).toBe(true);
  });
});
