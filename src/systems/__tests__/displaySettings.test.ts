import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubLocalStorage } from '../../test/helpers';
import {
  DEFAULT_DISPLAY_SETTINGS,
  DISPLAY_STORAGE_KEY,
  applyDisplaySettings,
  loadDisplaySettings,
  resetDisplaySettings,
  saveDisplaySettings,
} from '../displaySettings';

describe('displaySettings', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('saves, loads, and falls back on invalid scale or corrupt JSON', () => {
    const store = stubLocalStorage();

    saveDisplaySettings({ fontScale: 1.3, crtEnabled: true });
    expect(loadDisplaySettings()).toEqual({ fontScale: 1.3, crtEnabled: true });

    store.set(DISPLAY_STORAGE_KEY, JSON.stringify({ fontScale: 99, crtEnabled: true }));
    expect(loadDisplaySettings()).toEqual({ fontScale: 1, crtEnabled: true });

    store.set(DISPLAY_STORAGE_KEY, '{broken');
    expect(loadDisplaySettings()).toEqual(DEFAULT_DISPLAY_SETTINGS);
  });

  it('applies --font-scale CSS variable and resets to defaults', () => {
    const props = new Map<string, string>();
    vi.stubGlobal('document', {
      documentElement: {
        style: { setProperty: (key: string, value: string) => props.set(key, value) },
      },
    });

    applyDisplaySettings({ fontScale: 1.15, crtEnabled: false });
    expect(props.get('--font-scale')).toBe('1.15');

    const defaults = resetDisplaySettings();
    expect(defaults).toEqual(DEFAULT_DISPLAY_SETTINGS);
    applyDisplaySettings(defaults);
    expect(props.get('--font-scale')).toBe('1');
  });
});
