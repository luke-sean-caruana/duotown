import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubLocalStorage } from '../../test/helpers';
import {
  DEFAULT_HOTKEYS,
  HOTKEYS_STORAGE_KEY,
  areHotkeysDefault,
  formatBindingPair,
  formatKeyCode,
  loadHotkeys,
  matchesHotkey,
  rebindHotkey,
  resetHotkeys,
  saveHotkeys,
} from '../hotkeys';

describe('hotkeys', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('formats keyboard and mouse codes and matches primary/alt bindings', () => {
    expect(formatKeyCode('Space')).toBe('Space');
    expect(formatKeyCode('KeyA')).toBe('A');
    expect(formatKeyCode('Digit3')).toBe('3');
    expect(formatKeyCode('Numpad7')).toBe('Num 7');
    expect(formatKeyCode('ArrowLeft')).toBe('←');
    expect(formatKeyCode('ShiftLeft')).toBe('Shift');
    expect(formatKeyCode(null)).toBe('None');

    expect(['MouseLeft', 'MouseMiddle', 'MouseRight', 'Mouse4'].map(formatKeyCode)).toEqual([
      'LMB', 'MMB', 'RMB', 'MB4',
    ]);

    expect(formatBindingPair(DEFAULT_HOTKEYS.pullLeft)).toBe('A / ←');
    expect(formatBindingPair(DEFAULT_HOTKEYS.reelPump)).toBe('Space / LMB');
    expect(matchesHotkey('KeyA', DEFAULT_HOTKEYS.pullLeft)).toBe(true);
    expect(matchesHotkey('ArrowLeft', DEFAULT_HOTKEYS.pullLeft)).toBe(true);
    expect(matchesHotkey('KeyD', DEFAULT_HOTKEYS.pullLeft)).toBe(false);
    expect(matchesHotkey('MouseLeft', DEFAULT_HOTKEYS.reelPump)).toBe(true);
  });

  it('allows sharing keys across non-overlapping phases and swaps conflicts in the same or global group', () => {
    const start = resetHotkeys();

    const independent = rebindHotkey(start, 'castHook', 'primary', 'KeyK');
    expect(independent.rejectedReason).toBeUndefined();
    expect(independent.swappedFrom).toBeUndefined();
    expect(independent.nextMap.castHook.primary).toBe('KeyK');
    expect(independent.nextMap.reelPump.primary).toBe('Space');

    const sameGroup = rebindHotkey(start, 'pullLeft', 'primary', 'KeyD');
    expect(sameGroup.swappedFrom).toBe('pullRight');
    expect(sameGroup.nextMap.pullLeft.primary).toBe('KeyD');
    expect(sameGroup.nextMap.pullRight.primary).toBe('KeyA');

    const globalConflict = rebindHotkey(independent.nextMap, 'castHook', 'primary', 'KeyM');
    expect(globalConflict.swappedFrom).toBe('toggleMute');
    expect(globalConflict.nextMap.castHook.primary).toBe('KeyM');
    expect(globalConflict.nextMap.toggleMute.primary).toBe('KeyK');
  });

  it('supports binding mouse buttons, deduplicating primary/alt, and setting alt keys', () => {
    const pullMb4 = rebindHotkey(resetHotkeys(), 'pullLeft', 'primary', 'Mouse4');
    expect(pullMb4.nextMap.pullLeft.primary).toBe('Mouse4');

    // Promoting alt MouseLeft to primary clears alt instead of duplicating it
    const pumpLmb = rebindHotkey(pullMb4.nextMap, 'reelPump', 'primary', 'MouseLeft');
    expect(pumpLmb.nextMap.reelPump).toEqual({ primary: 'MouseLeft', alt: null });

    const withAlt = rebindHotkey(resetHotkeys(), 'reelPump', 'alt', 'KeyX');
    expect(withAlt.nextMap.reelPump.alt).toBe('KeyX');
    expect(areHotkeysDefault(withAlt.nextMap)).toBe(false);
  });

  it('rejects Escape, system keys and the fixed depth and brake keys', () => {
    const start = resetHotkeys();
    expect(rebindHotkey(start, 'reelPump', 'primary', 'Escape').rejectedReason).toBe(
      'Escape is reserved for menus.',
    );
    expect(rebindHotkey(start, 'reelPump', 'primary', 'MetaLeft').rejectedReason).toBe(
      'System key cannot be bound.',
    );
    expect(rebindHotkey(start, 'pullLeft', 'primary', 'KeyW').rejectedReason).toContain('Depth Up');
    // Casting happens before the fight, so it may share them.
    expect(rebindHotkey(start, 'castHook', 'primary', 'KeyW').rejectedReason).toBeUndefined();
  });

  it('persists hotkeys, migrates legacy v1 untouched reelPump, and recovers from corrupt JSON', () => {
    const store = stubLocalStorage();
    store.set(
      'baitro_hotkeys_v1',
      JSON.stringify({
        reelPump: { primary: 'Space', alt: null },
        castHook: { primary: 'KeyG', alt: null },
        useChum: { primary: 'KeyC', alt: null },
      }),
    );

    const migrated = loadHotkeys();
    expect(migrated.reelPump).toEqual({ primary: 'Space', alt: 'MouseLeft' });
    expect(migrated.castHook.primary).toBe('KeyG');
    expect(migrated).not.toHaveProperty('useChum');

    const updated = rebindHotkey(resetHotkeys(), 'reelPump', 'primary', 'KeyX').nextMap;
    saveHotkeys(updated);
    expect(loadHotkeys().reelPump.primary).toBe('KeyX');

    store.set(HOTKEYS_STORAGE_KEY, '{not valid json');
    expect(areHotkeysDefault(loadHotkeys())).toBe(true);
  });
});
