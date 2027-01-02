import type { WaterId } from '../fishing/waters';

export type Horizon = 'harbor' | 'reef' | 'open_sea' | 'drowned_wharf' | 'abyss';

export interface WaterTheme {
  horizon: Horizon;
  sky: string;
  horizonGlow: string;
  silhouette: string;
  water: string;
  deep: string;
  foam: string;
  light: string;
}

/** Each water keeps its own hour and weather, within the title screen's blues. */
export const WATER_THEMES: Record<WaterId, WaterTheme> = {
  freshwater_creek: { horizon: 'harbor', sky: '#294f78', horizonGlow: '#e8b98a', silhouette: '#1c2f4e', water: '#25739a', deep: '#0c2a46', foam: '#a5dfd2', light: '#ffe9b8' },
  coral_atoll: { horizon: 'reef', sky: '#2c7fab', horizonGlow: '#f2d2a8', silhouette: '#37496e', water: '#2a90aa', deep: '#0e4062', foam: '#b4f4ec', light: '#fff3cf' },
  tradewind_blue: { horizon: 'open_sea', sky: '#2f6cae', horizonGlow: '#b3dbed', silhouette: '#2f4570', water: '#2170ae', deep: '#0f2f5e', foam: '#a4f3ff', light: '#fff8ce' },
  misty_bayou: { horizon: 'drowned_wharf', sky: '#1f3350', horizonGlow: '#6f8f98', silhouette: '#18283c', water: '#2d6076', deep: '#0d2a3c', foam: '#a7d6c8', light: '#d8f3a2' },
  midnight_trench: { horizon: 'abyss', sky: '#141032', horizonGlow: '#5d3a70', silhouette: '#150f2a', water: '#2f3070', deep: '#0a0d26', foam: '#b8acf4', light: '#ffa9d8' },
};
