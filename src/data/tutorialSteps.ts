export type TutorialStepId =
  | 'locations'
  | 'blinds'
  | 'hud'
  | 'lures'
  | 'pond'
  | 'cast'
  | 'reeling'
  | 'catch'
  | 'shop';

export interface TutorialStepDef {
  id: TutorialStepId;
  target: string; // matches [data-tour="<target>"]
  title: string;
  body: string;
  keycaps?: string[];
  actionLabel?: string;
  preferredSide?: 'top' | 'bottom' | 'left' | 'right' | 'center';
}

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'locations',
    target: 'location-grid',
    title: 'Choose Your Water',
    body: 'Pick 1 of 3 fishing grounds each Tide. Each ground favors specific families, pays a market Demand bonus, and multiplies matching baits by ×1.5.',
    preferredSide: 'bottom',
  },
  {
    id: 'blinds',
    target: 'blind-grid',
    title: 'Calm, Choppy and Boss Waters',
    body: 'Hit the target score before casts run out. Skip Calm or Choppy for a Tide Tag, or fish for cash, Pearls, and catches. Beat Boss rivals to unlock their Hat or Relic Rod permanently.',
    preferredSide: 'bottom',
  },
  {
    id: 'hud',
    target: 'hud-sidebar',
    title: 'Goal and Score × Mult',
    body: 'Every catch multiplies Score (blue) by Mult (red) toward your Tide goal. Track Casts, Chum, Cash (earns interest when cleared), and banked Gacha Pearls here.',
    preferredSide: 'right',
  },
  {
    id: 'lures',
    target: 'lure-tray',
    title: 'Lures and Water-Matched Baits',
    body: 'Lures trigger left to right. Put flat +Score and +Mult lures on the left, and ×Mult lures on the right. Baits badged Match ×1.5 fit the current water for a strong finisher multiplier.',
    preferredSide: 'bottom',
  },
  {
    id: 'pond',
    target: 'pond-stage',
    title: 'Fish Shadows and Head Sweet-Spot',
    body: "Watch the fish shadows and wakes moving underwater. Aim inside the yellow ring right in front of a fish's head to target that species and earn a Head Sweet-Spot bonus (+20 Score, +1 Mult).",
    preferredSide: 'bottom',
  },
  {
    id: 'cast',
    target: 'cast-dock',
    title: 'Cast, Chum and Hook Timing',
    body: "Click a fish's head sweet-spot or hold Cast Line / Space. Higher Cast Tiers add rare luck and Mult. Chum rerolls the pond with at least one Rare+ glint. Click or press Space quickly when ! flashes for a Perfect Hook.",
    keycaps: ['Click', 'Space'],
    actionLabel: 'Start Casting',
    preferredSide: 'top',
  },
  {
    id: 'reeling',
    target: 'reel-controls',
    title: 'Counter-Pull, Space Pump and Fatigue',
    body: 'Watch which way the fish pulls (Left or Right). Hold the opposite direction (D or → vs Left, A or ← vs Right) and tap Space or Left Click rapidly to raise the vertical catch bar. Without counter-pulling, the bar drops and snaps at the bottom. Counter-pulling tires the fish out and slows its movement.',
    keycaps: ['A / ←', 'D / →', 'Space / LMB'],
    actionLabel: 'Reel It In',
    preferredSide: 'top',
  },
  {
    id: 'catch',
    target: 'catch-banner',
    title: 'Scoring Cascade',
    body: 'Each catch stacks fish base stats, Head Sweet-Spot, combos, lures left to right, and Water Match finishers before multiplying Score × Mult.',
    actionLabel: 'Got It',
    preferredSide: 'right',
  },
  {
    id: 'shop',
    target: 'harbor-shop',
    title: 'Market and Tackle Shop',
    body: 'Sell catches for cash (watch In demand), Release Rare+ fish for banked Gacha Pearls, or Gut fish for next-water Chum. Buy Lures, Baits, and Tide Charts here. Spend banked Pearls in Harbor Gacha between runs for permanent unlocks.',
    actionLabel: 'Finish Tutorial',
    preferredSide: 'top',
  },
];
