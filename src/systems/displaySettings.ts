// Persistent UI display settings (global font scaling, CRT filter and motion).

export const DISPLAY_STORAGE_KEY = 'baitro_display_v1';

export type FontScaleValue = 0.85 | 1 | 1.15 | 1.3;

export const FONT_SCALE_OPTIONS: readonly {
  value: FontScaleValue;
  label: string;
}[] = [
  { value: 0.85, label: '85%' },
  { value: 1, label: '100%' },
  { value: 1.15, label: '115%' },
  { value: 1.3, label: '130%' },
];

/** Whether things move. 'auto' does what the device asks for. */
export type Motion = 'auto' | 'on' | 'off';

export const MOTION_OPTIONS: readonly { value: Motion; label: string }[] = [
  { value: 'auto', label: 'Match my device' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

export interface DisplaySettings {
  fontScale: FontScaleValue;
  crtEnabled: boolean;
  motion: Motion;
}

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  fontScale: 1,
  crtEnabled: false,
  motion: 'auto',
};

const VALID_SCALES = new Set<number>(FONT_SCALE_OPTIONS.map((o) => o.value));

function isValidScale(value: unknown): value is FontScaleValue {
  return typeof value === 'number' && VALID_SCALES.has(value);
}

export function resetDisplaySettings(): DisplaySettings {
  return { ...DEFAULT_DISPLAY_SETTINGS };
}

export function loadDisplaySettings(): DisplaySettings {
  const fallback = resetDisplaySettings();
  try {
    const raw = window.localStorage.getItem(DISPLAY_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DisplaySettings>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      fontScale: isValidScale(parsed.fontScale)
        ? parsed.fontScale
        : fallback.fontScale,
      crtEnabled:
        typeof parsed.crtEnabled === 'boolean'
          ? parsed.crtEnabled
          : fallback.crtEnabled,
      motion: MOTION_OPTIONS.find(({ value }) => value === parsed.motion)?.value ?? fallback.motion,
    };
  } catch {
    return fallback;
  }
}

export function saveDisplaySettings(settings: DisplaySettings): void {
  try {
    window.localStorage.setItem(DISPLAY_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

let motion: Motion = DEFAULT_DISPLAY_SETTINGS.motion;

/** Has the device been told to keep animation down? */
export const deviceIsCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Should everything keep still? The stylesheets ask the same through `data-motion`. */
export const isCalm = () => (motion === 'auto' ? deviceIsCalm() : motion === 'off');

export function applyDisplaySettings(settings: DisplaySettings): void {
  motion = settings.motion;
  try {
    document.documentElement.dataset.motion = motion;
    const scale = isValidScale(settings.fontScale)
      ? settings.fontScale
      : DEFAULT_DISPLAY_SETTINGS.fontScale;
    document.documentElement.style.setProperty('--font-scale', String(scale));
  } catch {
    // Ignore non-DOM environments
  }
}
