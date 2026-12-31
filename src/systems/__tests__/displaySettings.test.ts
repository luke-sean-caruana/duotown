import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_DISPLAY_SETTINGS,
  DISPLAY_STORAGE_KEY,
  applyDisplaySettings,
  loadDisplaySettings,
  resetDisplaySettings,
  saveDisplaySettings,
} from '../displaySettings';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('displaySettings system', () => {
  it('saves and loads valid display settings', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });

    saveDisplaySettings({ fontScale: 1.3, crtEnabled: true });
    expect(loadDisplaySettings()).toEqual({ fontScale: 1.3, crtEnabled: true });
  });

  it('falls back cleanly on invalid scale or corrupt JSON', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });

    store.set(
      DISPLAY_STORAGE_KEY,
      JSON.stringify({ fontScale: 99, crtEnabled: true }),
    );
    expect(loadDisplaySettings()).toEqual({ fontScale: 1, crtEnabled: true });

    store.set(DISPLAY_STORAGE_KEY, '{broken');
    expect(loadDisplaySettings()).toEqual(DEFAULT_DISPLAY_SETTINGS);
  });

  it('applies --font-scale CSS variable and resets to defaults', () => {
    const props = new Map<string, string>();
    vi.stubGlobal('document', {
      documentElement: {
        style: {
          setProperty: (k: string, v: string) => props.set(k, v),
        },
      },
    });

    applyDisplaySettings({ fontScale: 1.15, crtEnabled: false });
    expect(props.get('--font-scale')).toBe('1.15');

    const reset = resetDisplaySettings();
    expect(reset).toEqual(DEFAULT_DISPLAY_SETTINGS);
    applyDisplaySettings(reset);
    expect(props.get('--font-scale')).toBe('1');
  });
});
