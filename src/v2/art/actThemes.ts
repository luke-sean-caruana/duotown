import type { ActId, DreadTier, V2LocationId } from '../types/ids';

export type Horizon = 'harbor' | 'reef' | 'broadside' | 'lighthouse' | 'abyss' | 'open_sea' | 'drowned_wharf';

export interface ActTheme {
  horizon: Horizon;
  sky: string;
  horizonGlow: string;
  silhouette: string;
  water: string;
  deep: string;
  foam: string;
  light: string;
}

/** Each act keeps its own hour and weather, within the title screen's blues. */
export const ACT_THEMES = {
  1: { horizon: 'harbor', sky: '#294f78', horizonGlow: '#e8b98a', silhouette: '#1c2f4e', water: '#25739a', deep: '#0c2a46', foam: '#a5dfd2', light: '#ffe9b8' },
  2: { horizon: 'reef', sky: '#2c7fab', horizonGlow: '#f2d2a8', silhouette: '#37496e', water: '#2a90aa', deep: '#0e4062', foam: '#b4f4ec', light: '#fff3cf' },
  3: { horizon: 'broadside', sky: '#33415f', horizonGlow: '#dd8f6c', silhouette: '#1b2138', water: '#3b5f88', deep: '#122441', foam: '#cbdcf2', light: '#ffc98a' },
  4: { horizon: 'lighthouse', sky: '#14284a', horizonGlow: '#5f8ca8', silhouette: '#0e1a33', water: '#22517a', deep: '#091f37', foam: '#9be6f2', light: '#fff3bb' },
  5: { horizon: 'abyss', sky: '#141032', horizonGlow: '#5d3a70', silhouette: '#150f2a', water: '#2f3070', deep: '#0a0d26', foam: '#b8acf4', light: '#ffa9d8' },
} as const satisfies Record<ActId, ActTheme>;

export const LOCATION_THEMES = {
  tradewind_blue: { horizon: 'open_sea', sky: '#2f6cae', horizonGlow: '#b3dbed', silhouette: '#2f4570', water: '#2170ae', deep: '#0f2f5e', foam: '#a4f3ff', light: '#fff8ce' },
  drowned_wharf: { horizon: 'drowned_wharf', sky: '#1f3350', horizonGlow: '#6f8f98', silhouette: '#18283c', water: '#2d6076', deep: '#0d2a3c', foam: '#a7d6c8', light: '#d8f3a2' },
} as const satisfies Partial<Record<V2LocationId, ActTheme>>;

function mix(hex: string, target: string, weight: number): string {
  const rgb = [1, 3, 5].map((channel) => {
    const from = parseInt(hex.slice(channel, channel + 2), 16);
    const to = parseInt(target.slice(channel, channel + 2), 16);
    return Math.round(from + (to - from) * weight).toString(16).padStart(2, '0');
  });
  return '#' + rgb.join('');
}

const tintedThemes = new Map<string, ActTheme>();

export function getActTheme(act: ActId, location?: V2LocationId, dread: DreadTier = 0): ActTheme {
  const theme = location === 'tradewind_blue' || location === 'drowned_wharf'
    ? LOCATION_THEMES[location]
    : ACT_THEMES[act];
  if (dread === 0) return theme;

  const key = theme.horizon + dread;
  const cached = tintedThemes.get(key);
  if (cached) return cached;
  const weight = [0, 0.17, 0.34, 0.52][dread];
  const tinted = {
    ...theme,
    sky: mix(theme.sky, '#23152b', weight),
    horizonGlow: mix(theme.horizonGlow, '#8a385c', weight),
    silhouette: mix(theme.silhouette, '#170c20', weight),
    water: mix(theme.water, '#3d234f', weight),
    deep: mix(theme.deep, '#140a22', weight),
    foam: mix(theme.foam, '#bf87d3', weight),
    light: mix(theme.light, '#f0a9b5', weight),
  };
  tintedThemes.set(key, tinted);
  return tinted;
}

const abyssThemes = new WeakMap<ActTheme, ActTheme>();

/** Sinks sky and water so the angler's lamp is the only sun. */
export function getAbyssTheme(theme: ActTheme): ActTheme {
  let abyss = abyssThemes.get(theme);
  if (!abyss) {
    abyss = {
      ...theme,
      sky: mix(theme.sky, '#04020a', 0.72),
      horizonGlow: mix(theme.horizonGlow, '#2a0718', 0.68),
      silhouette: mix(theme.silhouette, '#04020a', 0.6),
      water: mix(theme.water, '#07030f', 0.66),
      deep: mix(theme.deep, '#020105', 0.7),
      foam: mix(theme.foam, '#3b2450', 0.45),
    };
    abyssThemes.set(theme, abyss);
  }
  return abyss;
}
