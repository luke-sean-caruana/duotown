import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { formatKeyCode, type HotkeyMap } from '../../systems/hotkeys';
import { HOT_DRAG_MAX, HOT_DRAG_MIN, INK_WIPE_FLIP_GAIN } from '../fishing/reelPhysics';
import type { TackleSkillId } from '../types/ids';
import type { V2ReelLiveState } from '../types/ui';

export interface ReelBarV2Props {
  live: V2ReelLiveState;
  anchorFloorProgress: number;
  inkOpacity?: number;
  wrongPumps?: number;
  overheatRemaining?: number;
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
  wrongPumps = 0,
  overheatRemaining = 0,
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

  const isOverheated = live.overheated || overheatRemaining > 0;

  // Reactive bar, lane shake, and parry burst triggers
  const prevFxRef = useRef({
    pumpSeq: live.pumpSeq,
    wrongPumps,
    inSnagZone: live.inSnagZone,
    overheated: isOverheated,
    parrySeq: live.parrySeq,
    parryWindowOpen: live.parryWindowOpen,
  });
  const [fxState, setFxState] = useState({
    pumpSeq: 0,
    pumpActive: false,
    shakeSeq: 0,
    shakeActive: false,
    parrySeq: 0,
    parryActive: false,
  });
  const timersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    return () => {
      for (const id of Object.values(timersRef.current)) {
        window.clearTimeout(id);
      }
    };
  }, []);

  useEffect(() => {
    const prev = prevFxRef.current;
    const pumpHit = live.pumpSeq > prev.pumpSeq;
    const dangerHit =
      wrongPumps > prev.wrongPumps ||
      (live.inSnagZone && !prev.inSnagZone) ||
      (isOverheated && !prev.overheated);
    const parryHit =
      live.parrySeq > prev.parrySeq || (live.parryWindowOpen && !prev.parryWindowOpen);

    prevFxRef.current = {
      pumpSeq: live.pumpSeq,
      wrongPumps,
      inSnagZone: live.inSnagZone,
      overheated: isOverheated,
      parrySeq: live.parrySeq,
      parryWindowOpen: live.parryWindowOpen,
    };

    if (!pumpHit && !dangerHit && !parryHit) return;

    setFxState((cur) => ({
      pumpSeq: pumpHit ? cur.pumpSeq + 1 : cur.pumpSeq,
      pumpActive: pumpHit ? true : cur.pumpActive,
      shakeSeq: dangerHit ? cur.shakeSeq + 1 : cur.shakeSeq,
      shakeActive: dangerHit ? true : cur.shakeActive,
      parrySeq: parryHit ? cur.parrySeq + 1 : cur.parrySeq,
      parryActive: parryHit ? true : cur.parryActive,
    }));

    const scheduleClear = (key: string, ms: number, clear: () => void) => {
      if (timersRef.current[key]) window.clearTimeout(timersRef.current[key]);
      timersRef.current[key] = window.setTimeout(() => {
        delete timersRef.current[key];
        clear();
      }, ms);
    };

    if (pumpHit) {
      scheduleClear('pump', 260, () => setFxState((c) => ({ ...c, pumpActive: false })));
    }
    if (dangerHit) {
      scheduleClear('shake', 300, () => setFxState((c) => ({ ...c, shakeActive: false })));
    }
    if (parryHit) {
      scheduleClear('parry', 360, () => setFxState((c) => ({ ...c, parryActive: false })));
    }
  }, [live.pumpSeq, wrongPumps, live.inSnagZone, isOverheated, live.parrySeq, live.parryWindowOpen]);

  const pumpBarAnim = fxState.pumpActive
    ? fxState.pumpSeq % 2 === 0
      ? 'v2-bar-flash-a'
      : 'v2-bar-flash-b'
    : '';
  const pumpPctAnim = fxState.pumpActive
    ? fxState.pumpSeq % 2 === 0
      ? 'v2-chip-pop-a'
      : 'v2-chip-pop-b'
    : '';
  const laneShakeAnim = fxState.shakeActive
    ? fxState.shakeSeq % 2 === 0
      ? 'v2-hit-shake-a'
      : 'v2-hit-shake-b'
    : '';
  const laneParryAnim = fxState.parryActive
    ? fxState.parrySeq % 2 === 0
      ? 'v2-parry-flash-a'
      : 'v2-parry-flash-b'
    : '';

  const counterPullDir: -1 | 1 = live.fishDir === 1 ? -1 : 1;
  const isShockActive =
    unlocks.shockMove &&
    ((move.activeKind === 'shock' && move.phase !== 'idle') || move.shockStunRemaining > 0);
  const heatPct = Math.round(live.lineHeat * 100);
  const inHotDrag =
    unlocks.heatAndSlack &&
    !isOverheated &&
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

  const laneDangerActive = live.inSnagZone || isOverheated;
  const uxGuideParts = [
    `Counter-pull with [${pullLeftKey} / ${pullRightKey}] or Pull button`,
    `Click pond or [${pumpKey}] to Pump`,
  ];
  if (unlocks.depthAndSnags) uxGuideParts.push('Move mouse vertically or [W / S] = Depth');
  if (unlocks.heatAndSlack) uxGuideParts.push('[Shift] = Brake');
  if (unlocks.lungeParryAndSonar) uxGuideParts.push('Right-Click or [F] = Parry');
  const uxGuideText = uxGuideParts.join(' · ');

  return (
    <div className="v2-panel v2-reelbar-frame" data-testid="v2-reel-bar">
      {/* Compact Context-Aware Mouse + Keyboard UX Guidance */}
      <div className="v2-ux-guide" data-testid="v2-ux-guide" title={uxGuideText}>
        {uxGuideText}
      </div>

      {/* Row 1: Fish Lane (with Tide 7+ Ink Smear) + Progress + Hold-to-Pump / Cut Slack */}
      <div className="v2-reel-top">
        <div
          className={`v2-reel-lane ${laneDangerActive ? 'v2-lane-danger' : ''} ${laneShakeAnim} ${laneParryAnim}`.trim()}
          aria-label="Fish position lane"
        >
          {!isShockActive && !showInkOverlay && (
            <span
              className={`v2-lane-pull-hint ${
                counterPullDir === -1 ? 'v2-lane-pull-left' : 'v2-lane-pull-right'
              }`}
              aria-hidden="true"
            >
              {counterPullDir === -1 ? '◀◀' : '▶▶'}
            </span>
          )}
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
            {!isShockActive && counterPullDir === -1 && (
              <span className="v2-marker-chevron v2-marker-chevron-left" aria-hidden="true">
                ◀◀
              </span>
            )}
            <span>{markerSymbol}</span>
            {!isShockActive && counterPullDir === 1 && (
              <span className="v2-marker-chevron v2-marker-chevron-right" aria-hidden="true">
                ▶▶
              </span>
            )}
          </div>
          {fxState.parryActive && (
            <span className="v2-parry-starburst" aria-hidden="true">
              ✦ PARRY ✦
            </span>
          )}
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
            <span className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
              {live.totalStages > 1
                ? `Stage ${live.stageIndex + 1}/${live.totalStages}`
                : 'Reel'}
            </span>
            <span
              className={`v2-display ${pumpPctAnim}`}
              style={{ fontSize: 'var(--fh-s)' }}
            >
              {Math.round(live.progress)}%
            </span>
          </div>
          <div className="v2-reel-progress-track">
            <div
              className={`v2-reel-progress-fill v2-land-fill ${pumpBarAnim}`}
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
              className={`v2-mech-slot ${inHotDrag ? 'v2-hot-glow' : ''}`.trim()}
              title="Hold Shift to Brake. Keep Heat in 60-90% for ★ Hot Drag bonus."
            >
              <span className={isOverheated ? 'v2-crimson' : inHotDrag ? 'v2-gold' : 'v2-muted'}>
                {isOverheated ? 'Overheat' : inHotDrag ? '★ Hot Drag' : `Heat ${heatPct}%`}
              </span>
              <span className={`v2-mini-bar ${inHotDrag ? 'v2-hot-bar-glow' : ''}`.trim()}>
                <span className="v2-mini-bar-hot" />
                <span
                  className="v2-mini-bar-fill"
                  style={{
                    width: `${heatPct}%`,
                    background: isOverheated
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
                } ${fxState.parryActive ? 'v2-chip-pop-a' : ''}`.trim()}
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
            {!isShockActive && counterPullDir === -1 && (
              <span className="v2-pull-chevrons v2-pull-left" aria-hidden="true">
                ◀◀
              </span>
            )}
            <span>Pull Left [{pullLeftKey}]</span>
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
            disabled={live.snagged || isOverheated || move.shockStunRemaining > 0}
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
            <span>Pull Right [{pullRightKey}]</span>
            {!isShockActive && counterPullDir === 1 && (
              <span className="v2-pull-chevrons v2-pull-right" aria-hidden="true">
                ▶▶
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
