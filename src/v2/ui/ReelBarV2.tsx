import { formatKeyCode, type HotkeyMap } from '../../systems/hotkeys';
import { HOT_DRAG_MAX, HOT_DRAG_MIN } from '../fishing/reelPhysics';
import type { TackleSkillId } from '../types/ids';
import type { V2ReelLiveState } from '../types/ui';

export interface ReelBarV2Props {
  live: V2ReelLiveState;
  anchorFloorProgress: number;
  hotkeys: HotkeyMap;
  holdToPump: boolean;
  onToggleHoldToPump: () => void;
  onPointerPull: (dir: -1 | 0 | 1) => void;
  onPointerPumpDown: () => void;
  onPointerPumpUp: () => void;
  onPointerBrake: (held: boolean) => void;
  onTriggerParry: () => void;
  onTriggerSkill: (skill: TackleSkillId) => void;
  onBail: () => void;
}

function formatCd(sec: number): string {
  return `${Math.ceil(sec)}s`;
}

export function ReelBarV2({
  live,
  anchorFloorProgress,
  hotkeys,
  holdToPump,
  onToggleHoldToPump,
  onPointerPull,
  onPointerPumpDown,
  onPointerPumpUp,
  onPointerBrake,
  onTriggerParry,
  onTriggerSkill,
  onBail,
}: ReelBarV2Props) {
  const { unlocks, skills, move, lunge } = live;
  const pullLeftKey = formatKeyCode(hotkeys.pullLeft.primary);
  const pullRightKey = formatKeyCode(hotkeys.pullRight.primary);
  const pumpKey = formatKeyCode(hotkeys.reelPump.primary);

  const counterPullDir: -1 | 1 = live.fishDir === 1 ? -1 : 1;
  const heatPct = Math.round(live.lineHeat * 100);
  const inHotDrag =
    unlocks.heatAndSlack &&
    !live.overheated &&
    live.lineHeat >= HOT_DRAG_MIN &&
    live.lineHeat <= HOT_DRAG_MAX;
  const depthPct = Math.round(live.depthAlignment * 100);

  const currentArrow =
    Math.abs(live.currentVx) < 0.01 && Math.abs(live.currentVy) < 0.01
      ? 'Calm'
      : live.currentVx < -0.01
        ? 'West'
        : live.currentVx > 0.01
          ? 'East'
          : live.currentVy > 0
            ? 'Down'
            : 'Up';

  return (
    <div className="v2-panel v2-reelbar-frame" data-testid="v2-reel-bar">
      {/* Top Core Row: Fish Lane + Progress + Bail/Hold-to-Pump */}
      <div className="v2-reel-top">
        <div className="v2-reel-lane" aria-label="Fish position lane">
          {unlocks.mimicMove && live.mimicDecoyX !== null && (
            <div
              className="v2-reel-marker decoy"
              style={{ left: `${Math.round(live.mimicDecoyX * 100)}%` }}
              title="Mimic decoy"
            >
              ?
            </div>
          )}
          <div
            className="v2-reel-marker"
            style={{
              left: `${Math.round(live.fishX * 100)}%`,
              background: live.snagged
                ? 'var(--v2-heat)'
                : live.telegraphing
                  ? live.telegraphKind === 'feint'
                    ? 'var(--v2-pearl)'
                    : 'var(--v2-crimson)'
                  : live.counterPulling
                    ? 'var(--v2-emerald)'
                    : 'var(--v2-gold)',
            }}
          >
            {live.fishDir === 1 ? '>' : '<'}
          </div>
        </div>

        <div className="v2-reel-progress-wrap">
          <div className="v2-progress-meta">
            <span className="v2-display" style={{ fontSize: '0.66rem' }}>
              {live.totalStages > 1
                ? `Stage ${live.stageIndex + 1}/${live.totalStages}`
                : 'Reel'}
            </span>
            <span className="v2-display" style={{ fontSize: '0.66rem' }}>
              {Math.round(live.progress)}%
            </span>
          </div>
          <div className="v2-reel-progress-track">
            <div
              className="v2-reel-progress-fill"
              style={{ width: `${Math.max(0, Math.min(100, live.progress))}%` }}
            />
            {skills.anchor.activeRemaining > 0 && (
              <div
                className="v2-anchor-floor"
                style={{ left: `${Math.max(0, Math.min(100, anchorFloorProgress))}%` }}
                title="Anchor progress floor"
              />
            )}
          </div>
        </div>

        <div className="v2-reel-controls">
          <button
            type="button"
            className={`v2-btn v2-btn-sm ${holdToPump ? 'v2-btn-active' : 'v2-btn-ghost'}`}
            onClick={onToggleHoldToPump}
            aria-pressed={holdToPump}
            title="Hold Space or Pump button instead of rapid tapping"
          >
            Hold Pump
          </button>
          <button
            type="button"
            className="v2-btn v2-btn-sm v2-btn-danger"
            onClick={onBail}
            title="Cut slack to end the fight safely with minor line wear"
          >
            Cut Slack
          </button>
        </div>
      </div>

      {/* Bottom Row: Core Pull/Pump Controls + Progressive Tide 2..9+ Mechanics */}
      <div className="v2-reel-bottom">
        <div className="v2-reel-controls">
          <button
            type="button"
            className={`v2-btn v2-btn-sm ${
              live.playerPull === -1
                ? 'v2-btn-active'
                : counterPullDir === -1
                  ? 'v2-btn-gold'
                  : ''
            }`}
            onPointerDown={() => onPointerPull(-1)}
            onPointerUp={() => onPointerPull(0)}
            onPointerLeave={() => onPointerPull(0)}
          >
            Pull Left [{pullLeftKey}]
          </button>

          <button
            type="button"
            className={`v2-btn v2-btn-sm ${live.counterPulling ? 'v2-btn-primary' : ''}`}
            onPointerDown={onPointerPumpDown}
            onPointerUp={onPointerPumpUp}
            onPointerLeave={onPointerPumpUp}
            disabled={live.snagged || live.overheated || move.shockStunRemaining > 0}
          >
            Pump [{pumpKey}]
          </button>

          <button
            type="button"
            className={`v2-btn v2-btn-sm ${
              live.playerPull === 1
                ? 'v2-btn-active'
                : counterPullDir === 1
                  ? 'v2-btn-gold'
                  : ''
            }`}
            onPointerDown={() => onPointerPull(1)}
            onPointerUp={() => onPointerPull(0)}
            onPointerLeave={() => onPointerPull(0)}
          >
            Pull Right [{pullRightKey}]
          </button>
        </div>

        <div className="v2-reel-mechanics">
          {/* Tide 2+: 2D Depth & Snag Zones */}
          {unlocks.depthAndSnags && (
            <div
              className="v2-mech-slot"
              title="Match fish depth with W/S or pointer to avoid drain and dodge Snag zones"
            >
              <span className={live.inSnagZone ? 'v2-crimson' : 'v2-muted'}>
                {live.inSnagZone ? 'Snag Zone' : `Depth ${depthPct}%`}
              </span>
              <span className="v2-mini-bar">
                <span
                  className="v2-mini-bar-fill"
                  style={{
                    width: `${depthPct}%`,
                    background: live.inSnagZone ? 'var(--v2-crimson)' : 'var(--v2-teal)',
                    display: 'block',
                  }}
                />
              </span>
            </div>
          )}

          {/* Tide 3+: Line Heat & Drag Brake */}
          {unlocks.heatAndSlack && (
            <div className="v2-mech-slot" title="Hold Shift to Brake. Keep Heat in 65-90% for Hot Drag bonus.">
              <span className={live.overheated ? 'v2-crimson' : inHotDrag ? 'v2-gold' : 'v2-muted'}>
                {live.overheated ? 'Overheat' : `Heat ${heatPct}%`}
              </span>
              <span className="v2-mini-bar">
                <span className="v2-mini-bar-hot" />
                <span
                  className="v2-mini-bar-fill"
                  style={{
                    width: `${heatPct}%`,
                    background: live.overheated
                      ? 'var(--v2-crimson)'
                      : inHotDrag
                        ? 'var(--v2-gold)'
                        : 'var(--v2-heat)',
                    display: 'block',
                  }}
                />
              </span>
              <button
                type="button"
                className={`v2-btn v2-btn-sm ${live.brakeActive ? 'v2-btn-active' : 'v2-btn-ghost'}`}
                style={{ padding: '0.16rem 0.35rem', fontSize: '0.56rem' }}
                onPointerDown={() => onPointerBrake(true)}
                onPointerUp={() => onPointerBrake(false)}
                onPointerLeave={() => onPointerBrake(false)}
              >
                Brake [Shift]
              </button>
            </div>
          )}

          {/* Tide 4+: Weather Currents & Anchor [Q] */}
          {unlocks.currentsAndAnchor && (
            <div className="v2-mech-slot">
              <span className={live.riptideTelegraphing ? 'v2-crimson' : 'v2-teal'}>
                {live.riptideTelegraphing ? 'Riptide' : currentArrow}
              </span>
              <button
                type="button"
                className={`v2-btn v2-btn-sm ${
                  skills.anchor.activeRemaining > 0 ? 'v2-btn-blue' : ''
                }`}
                style={{ padding: '0.16rem 0.38rem', fontSize: '0.58rem' }}
                disabled={skills.anchor.cooldownRemaining > 0}
                onClick={() => onTriggerSkill('anchor')}
                title="Anchor [Q]: Lock progress floor and cancel current drift"
              >
                Anchor [Q]
                {skills.anchor.activeRemaining > 0
                  ? ` ${formatCd(skills.anchor.activeRemaining)}`
                  : skills.anchor.cooldownRemaining > 0
                    ? ` ${formatCd(skills.anchor.cooldownRemaining)}`
                    : ''}
              </button>
            </div>
          )}

          {/* Tide 5+: Lunge Parry [F] & Sonar [E] */}
          {unlocks.lungeParryAndSonar && (
            <div className="v2-mech-slot">
              <button
                type="button"
                className={`v2-btn v2-btn-sm ${live.parryWindowOpen ? 'v2-btn-gold' : ''}`}
                style={{ padding: '0.16rem 0.38rem', fontSize: '0.58rem' }}
                disabled={lunge.parryWhiffRemaining > 0}
                onClick={onTriggerParry}
                title="Parry [F / Right-Click]: Stun Lunges, deflect Shocks, or vent Steam at Tide 9+"
              >
                {live.parryWindowOpen ? 'Parry Now [F]' : 'Parry [F]'}
              </button>
              <button
                type="button"
                className={`v2-btn v2-btn-sm ${
                  skills.sonar.activeRemaining > 0 ? 'v2-btn-blue' : ''
                }`}
                style={{ padding: '0.16rem 0.38rem', fontSize: '0.58rem' }}
                disabled={skills.sonar.cooldownRemaining > 0}
                onClick={() => onTriggerSkill('sonar')}
                title="Sonar [E]: Clear Ink, reveal Mimic decoys, widen Parry window"
              >
                Sonar [E]
                {skills.sonar.activeRemaining > 0
                  ? ` ${formatCd(skills.sonar.activeRemaining)}`
                  : skills.sonar.cooldownRemaining > 0
                    ? ` ${formatCd(skills.sonar.cooldownRemaining)}`
                    : ''}
              </button>
            </div>
          )}

          {/* Tide 6+: Shock Status */}
          {unlocks.shockMove &&
            (move.activeKind === 'shock' || move.shockStunRemaining > 0) && (
              <span className="v2-tag v2-tag-cursed">
                {move.shockStunRemaining > 0 ? 'Shocked' : 'Shock: Neutral'}
              </span>
            )}

          {/* Tide 7+: Ink Status & Harpoon [R] */}
          {unlocks.inkAndHarpoon && (
            <div className="v2-mech-slot">
              {move.inkRemaining > 0 && <span className="v2-tag v2-tag-cursed">Inked</span>}
              <button
                type="button"
                className={`v2-btn v2-btn-sm ${
                  skills.harpoon.activeRemaining > 0 ? 'v2-btn-blue' : ''
                }`}
                style={{ padding: '0.16rem 0.38rem', fontSize: '0.58rem' }}
                disabled={skills.harpoon.cooldownRemaining > 0}
                onClick={() => onTriggerSkill('harpoon')}
                title="Harpoon [R]: Pin fish in place and burst progress"
              >
                Harpoon [R]
                {skills.harpoon.activeRemaining > 0
                  ? ` ${formatCd(skills.harpoon.activeRemaining)}`
                  : skills.harpoon.cooldownRemaining > 0
                    ? ` ${formatCd(skills.harpoon.cooldownRemaining)}`
                    : ''}
              </button>
            </div>
          )}

          {/* Tide 8+: Mimic Status */}
          {unlocks.mimicMove && live.mimicDecoyX !== null && (
            <span className="v2-tag v2-tag-warn">Mimic</span>
          )}
        </div>
      </div>
    </div>
  );
}
