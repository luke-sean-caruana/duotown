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

export const ACT_THEMES = {
  1: { horizon: 'harbor', sky: '#41678a', horizonGlow: '#ffc582', silhouette: '#3d3446', water: '#28788a', deep: '#102b49', foam: '#a2e8df', light: '#ffe4a0' },
  2: { horizon: 'reef', sky: '#218daf', horizonGlow: '#facda6', silhouette: '#754759', water: '#239e94', deep: '#11425c', foam: '#adfff0', light: '#fff3bd' },
  3: { horizon: 'broadside', sky: '#424050', horizonGlow: '#e68b62', silhouette: '#301f33', water: '#465674', deep: '#1b253a', foam: '#cbd4ee', light: '#ffc069' },
  4: { horizon: 'lighthouse', sky: '#241d47', horizonGlow: '#8d6a9e', silhouette: '#191a34', water: '#34506d', deep: '#11172e', foam: '#91e9f7', light: '#fff3bb' },
  5: { horizon: 'abyss', sky: '#161026', horizonGlow: '#673353', silhouette: '#211026', water: '#462c5c', deep: '#100a21', foam: '#d7a8f0', light: '#ffa9d8' },
} as const satisfies Record<ActId, ActTheme>;

export const LOCATION_THEMES = {
  tradewind_blue: { horizon: 'open_sea', sky: '#366ab2', horizonGlow: '#b3dbed', silhouette: '#414d7b', water: '#246eaa', deep: '#152d64', foam: '#a4f3ff', light: '#fff8ce' },
  drowned_wharf: { horizon: 'drowned_wharf', sky: '#202b3e', horizonGlow: '#767b75', silhouette: '#242834', water: '#3b5b5b', deep: '#14252e', foam: '#a7cfb5', light: '#d8f3a2' },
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
