import type { PointerEvent as ReactPointerEvent } from 'react';
import { formatKeyCode, type HotkeyMap } from '../../systems/hotkeys';
import { HOT_DRAG_MAX, HOT_DRAG_MIN, INK_WIPE_FLIP_GAIN } from '../fishing/reelPhysics';
import type { TackleSkillId } from '../types/ids';
import type { V2ReelLiveState } from '../types/ui';

export interface ReelBarV2Props {
  live: V2ReelLiveState;
  anchorFloorProgress: number;
  inkOpacity?: number;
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

function tryCapture(e: ReactPointerEvent<HTMLButtonElement>) {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // Ignore pointer capture errors on synthetic events
  }
}

export function ReelBarV2({
  live,
  anchorFloorProgress,
  inkOpacity = 0,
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
  const isShockActive =
    unlocks.shockMove &&
    ((move.activeKind === 'shock' && move.phase !== 'idle') || move.shockStunRemaining > 0);
  const heatPct = Math.round(live.lineHeat * 100);
  const inHotDrag =
    unlocks.heatAndSlack &&
    !live.overheated &&
    live.lineHeat >= HOT_DRAG_MIN &&
    live.lineHeat <= HOT_DRAG_MAX;
  const depthPct = Math.round(live.depthAlignment * 100);
  const depthDelta = live.fishY - live.lineY;
  const depthLabel = live.inSnagZone
    ? 'Snag Zone'
    : depthDelta < -0.06
      ? 'Depth Up ↑'
      : depthDelta > 0.06
        ? 'Depth Down ↓'
        : `Depth ${depthPct}%`;
  const depthToneClass = live.inSnagZone
    ? 'v2-crimson'
    : Math.abs(depthDelta) > 0.06
      ? 'v2-gold'
      : 'v2-teal';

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

  const markerBg = live.snagged
    ? 'var(--v2-heat)'
    : live.telegraphing
      ? live.feintExposed
        ? 'var(--v2-pearl)'
        : 'var(--v2-crimson)'
      : live.counterPulling
        ? 'var(--v2-emerald)'
        : 'var(--v2-gold)';

  const showInkOverlay = unlocks.inkAndHarpoon && move.inkRemaining > 0;
  const wipeCount = Math.min(3, Math.round((live.inkWipeBoost ?? 0) / INK_WIPE_FLIP_GAIN));
  const isParryStunned = unlocks.lungeParryAndSonar && lunge.phase === 'stunned';
  const isParryReady = live.parryWindowOpen || Boolean(live.steamParryReady);
  const markerDir = live.fishDir === 1 ? '>' : '<';
  const markerSymbol = isShockActive
    ? '⚡'
    : live.telegraphing
      ? live.feintExposed
        ? '?~'
        : '!⇄'
      : isParryReady || isParryStunned
        ? `◆${markerDir}`
        : markerDir;
  const laneStatusBadge = live.telegraphing
    ? live.feintExposed
      ? { text: '?~ Exposed Feint', tone: 'v2-tag-parry' }
      : { text: '!⇄ Turn', tone: 'v2-tag-cursed' }
    : isParryStunned
      ? { text: '◆ Stunned', tone: 'v2-tag-parry' }
      : isParryReady
        ? { text: '◆ Parry', tone: 'v2-tag-evolved' }
        : null;
  const effectiveInkOpacity = showInkOverlay
    ? Math.max(
        0.28,
        Math.min(0.94, inkOpacity > 0 ? inkOpacity : 0.28 + (move.inkRemaining / 3) * 0.66),
      )
    : 0;
  const hasMechanicsStrip =
    unlocks.depthAndSnags ||
    unlocks.heatAndSlack ||
    unlocks.currentsAndAnchor ||
    unlocks.lungeParryAndSonar ||
    isShockActive ||
    unlocks.inkAndHarpoon;

  return (
    <div className="v2-panel v2-reelbar-frame" data-testid="v2-reel-bar">
      {/* Row 1: Fish Lane (with Tide 7+ Ink Smear) + Progress + Hold-to-Pump / Cut Slack */}
      <div className="v2-reel-top">
        <div className="v2-reel-lane" aria-label="Fish position lane">
          {unlocks.mimicMove && live.mimicDecoyX !== null && (
            <div
              className="v2-reel-marker"
              style={{
                left: `${Math.round(live.mimicDecoyX * 100)}%`,
                background: markerBg,
              }}
              aria-hidden="true"
            >
              {live.fishDir === 1 ? '<' : '>'}
            </div>
          )}
          <div
            className="v2-reel-marker"
            style={{
              left: `${Math.round(live.fishX * 100)}%`,
              background: markerBg,
            }}
            aria-label={
              live.telegraphing
                ? live.feintExposed
                  ? 'Exposed feint'
                  : 'Turn warning'
                : isParryStunned
                  ? 'Fish stunned'
                  : isParryReady
                    ? 'Parry window open'
                    : isShockActive
                      ? 'Shock active'
                      : live.fishDir === 1
                        ? 'Fish swimming right'
                        : 'Fish swimming left'
            }
          >
            {markerSymbol}
          </div>
          {!showInkOverlay && laneStatusBadge && (
            <span className={`v2-tag v2-reel-lane-pill ${laneStatusBadge.tone}`}>
              {laneStatusBadge.text}
            </span>
          )}
          {showInkOverlay && (
            <div
              className="v2-reel-ink-overlay"
              style={{ opacity: effectiveInkOpacity }}
              data-testid="v2-reel-ink-overlay"
            >
              ● Ink {wipeCount}/3 · Sonar [E] or wiggle A/D
            </div>
          )}
        </div>

        <div className="v2-reel-progress-wrap">
          <div className="v2-progress-meta">
            <span className="v2-display" style={{ fontSize: '0.94rem' }}>
              {live.totalStages > 1
                ? `Stage ${live.stageIndex + 1}/${live.totalStages}`
                : 'Reel'}
            </span>
            <span className="v2-display" style={{ fontSize: '0.94rem' }}>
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
            className="v2-btn v2-btn-sm v2-btn-ghost-danger"
            onClick={onBail}
            title="Cut slack to end the fight safely with minor line wear"
          >
            Cut Slack
          </button>
        </div>
      </div>

      {/* Row 2: Dedicated Wrapping Progressive Mechanics Strip (Never Overlaps Pull/Pump) */}
      {hasMechanicsStrip && (
        <div className="v2-reel-mechanics" data-testid="v2-reel-mechanics">
          {/* Tide 2+: 2D Depth & Snag Zones */}
          {unlocks.depthAndSnags && (
            <div
              className="v2-mech-slot"
              title="Match fish depth with W/S or pointer to avoid drain and dodge Snag zones"
            >
              <span className={depthToneClass}>{depthLabel}</span>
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
            <div
              className="v2-mech-slot"
              title="Hold Shift to Brake. Keep Heat in 60-90% for ★ Hot Drag bonus."
            >
              <span className={live.overheated ? 'v2-crimson' : inHotDrag ? 'v2-gold' : 'v2-muted'}>
                {live.overheated ? 'Overheat' : inHotDrag ? '★ Hot Drag' : `Heat ${heatPct}%`}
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
                className={`v2-btn v2-btn-sm v2-mech-btn ${live.brakeActive ? 'v2-btn-active' : 'v2-btn-ghost'}`}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  tryCapture(e);
                  onPointerBrake(true);
                }}
                onPointerUp={(e) => {
                  if (e.button === 0) onPointerBrake(false);
                }}
                onPointerCancel={() => onPointerBrake(false)}
                onLostPointerCapture={() => onPointerBrake(false)}
              >
                Brake [Shift]
              </button>
            </div>
          )}

          {/* Tide 4+: Weather Currents & Anchor [Q] */}
          {unlocks.currentsAndAnchor && (
            <div className="v2-mech-slot">
              <span className={live.riptideTelegraphing ? 'v2-crimson' : 'v2-teal'}>
                {live.riptideTelegraphing ? '!⇄ Riptide' : currentArrow}
              </span>
              <button
                type="button"
                className={`v2-btn v2-btn-sm v2-mech-btn ${
                  skills.anchor.activeRemaining > 0 ? 'v2-btn-blue' : ''
                }`}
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
                className={`v2-btn v2-btn-sm v2-mech-btn ${
                  isParryReady ? 'v2-btn-gold' : isParryStunned ? 'v2-btn-blue' : ''
                }`}
                disabled={lunge.parryWhiffRemaining > 0}
                onClick={onTriggerParry}
                title="Parry [F / Right-Click]: Stun Lunges, deflect Shocks, or vent Steam at Tide 9+"
              >
                {isParryStunned
                  ? '◆ Stunned'
                  : live.steamParryReady
                    ? '◆ Steam [F]'
                    : live.parryWindowOpen
                      ? '◆ Parry [F]'
                      : 'Parry [F]'}
              </button>
              <button
                type="button"
                className={`v2-btn v2-btn-sm v2-mech-btn ${
                  skills.sonar.activeRemaining > 0 ? 'v2-btn-blue' : ''
                }`}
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
          {isShockActive && (
            <span className="v2-tag v2-tag-cursed" data-testid="v2-shock-tag">
              {move.shockStunRemaining > 0 ? '⚡ Shocked' : '⚡ Shock: Release!'}
            </span>
          )}

          {/* Tide 7+: Ink Status & Harpoon [R] */}
          {unlocks.inkAndHarpoon && (
            <div className="v2-mech-slot">
              {showInkOverlay && (
                <span className="v2-tag v2-tag-cursed" data-testid="v2-ink-tag">
                  ● Ink {wipeCount}/3
                </span>
              )}
              <button
                type="button"
                className={`v2-btn v2-btn-sm v2-mech-btn ${
                  skills.harpoon.activeRemaining > 0 ? 'v2-btn-blue' : ''
                }`}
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
        </div>
      )}

      {/* Row 3: Dedicated Core Pull & Pump Controls */}
      <div className="v2-reel-bottom">
        <div className="v2-reel-controls">
          <button
            type="button"
            className={`v2-btn v2-btn-sm ${
              live.playerPull === -1
                ? 'v2-btn-active'
                : !isShockActive && counterPullDir === -1
                  ? 'v2-btn-gold'
                  : ''
            }`}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              tryCapture(e);
              onPointerPull(-1);
            }}
            onPointerUp={(e) => {
              if (e.button === 0) onPointerPull(0);
            }}
            onPointerCancel={() => onPointerPull(0)}
            onLostPointerCapture={() => onPointerPull(0)}
          >
            Pull Left [{pullLeftKey}]
          </button>

          <button
            type="button"
            className={`v2-btn v2-btn-sm ${!isShockActive && live.counterPulling ? 'v2-btn-primary' : ''}`}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              tryCapture(e);
              onPointerPumpDown();
            }}
            onPointerUp={(e) => {
              if (e.button === 0) onPointerPumpUp();
            }}
            onPointerCancel={onPointerPumpUp}
            onLostPointerCapture={onPointerPumpUp}
            disabled={live.snagged || live.overheated || move.shockStunRemaining > 0}
          >
            Pump [{pumpKey}]
          </button>

          <button
            type="button"
            className={`v2-btn v2-btn-sm ${
              live.playerPull === 1
                ? 'v2-btn-active'
                : !isShockActive && counterPullDir === 1
                  ? 'v2-btn-gold'
                  : ''
            }`}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              tryCapture(e);
              onPointerPull(1);
            }}
            onPointerUp={(e) => {
              if (e.button === 0) onPointerPull(0);
            }}
            onPointerCancel={() => onPointerPull(0)}
            onLostPointerCapture={() => onPointerPull(0)}
          >
            Pull Right [{pullRightKey}]
          </button>
        </div>
      </div>
    </div>
  );
}
