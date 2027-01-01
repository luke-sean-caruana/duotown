// Which way a hooked fish is facing from moment to moment, read off the fight itself.
import type { V2ReelLiveState } from '../types/ui';
import type { FishPose } from './fishPoses';

export interface FishAct {
  pose: FishPose;
  /** When this pose began and when it may next change, in seconds. */
  since: number;
  until: number;
  beat: number;
  dir: -1 | 1;
  pumpSeq: number;
}

export type FightSigns = Pick<
  V2ReelLiveState, 'fishDir' | 'pumpSeq' | 'counterPulling' | 'progress' | 'fatigue' | 'telegraphing' | 'snagged'
> & { lunge: Pick<V2ReelLiveState['lunge'], 'phase'>; move: Pick<V2ReelLiveState['move'], 'shockStunRemaining'> };

/** Side-on comes round often, since it shows best which way the fish is running. */
const RUNNING: readonly FishPose[] = ['side', 'back', 'side', 'dive'];
const FIGHTING: readonly FishPose[] = ['side', 'bend', 'rise', 'side', 'belly', 'bend'];
const TIRED: readonly FishPose[] = ['belly', 'side', 'rise', 'belly', 'bend'];
const HAULED: readonly FishPose[] = ['rise', 'belly', 'bend'];
const TIRED_AT = 72;

/** What the fight demands right now, whatever the fish was doing. */
function forcedPose(live: FightSigns): FishPose | null {
  if (live.lunge.phase === 'windup') return 'dive';
  if (live.lunge.phase === 'stunned') return 'belly';
  if (live.telegraphing) return 'front';
  if (live.move.shockStunRemaining > 0 || live.snagged) return 'bend';
  return null;
}

export function stepFishAct(last: FishAct | undefined, live: FightSigns, t: number, calm = false): FishAct {
  const seen = { dir: live.fishDir, pumpSeq: live.pumpSeq };
  const strike = (pose: FishPose, hold: number, beat = last?.beat ?? 0): FishAct =>
    ({ ...seen, pose, beat, until: t + hold, since: last?.pose === pose ? last.since : t });
  // It breaks the surface as the hook goes in.
  if (!last) return strike(calm ? 'side' : 'rise', 0.45);

  const forced = forcedPose(live);
  if (forced) return strike(forced, 0.16);
  // Reduced motion keeps the poses that mean something and drops the thrashing.
  if (calm) return t < last.until ? { ...last, ...seen } : strike('side', 0.3);
  if (live.fishDir !== last.dir) return strike('front', 0.2);
  if (live.pumpSeq > last.pumpSeq && t - last.since > 0.18) return { ...strike(HAULED[live.pumpSeq % HAULED.length], 0.34), since: t };
  if (t < last.until) return { ...last, ...seen };

  const tired = live.progress > TIRED_AT || live.fatigue > 0.7;
  const routine = tired ? TIRED : live.counterPulling ? FIGHTING : RUNNING;
  const beat = last.beat + 1;
  const pose = routine[beat % routine.length];
  return { ...strike(pose, pose === 'side' ? 0.5 : 0.4, beat), since: t };
}
