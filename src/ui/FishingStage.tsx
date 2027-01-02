import {
  useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent,
} from 'react';
import type { ReelView } from '../art/pondRenderer';
import { soundEngine } from '../audio/soundEngine';
import { FISH, type FishId } from '../fishing/fish';
import type { GameState, Stage } from '../fishing/game';
import {
  depthAlignment, HOLD_PUMP_COOLDOWN, isCounterPulling, type Pull, type ReelConfig, type ReelState,
} from '../fishing/reelPhysics';
import { BITE_HABITS, keenestFish, PERFECT_HOOK_MS, type TemptState } from '../fishing/tempt';
import type { RunCommand } from '../run/run';
import { formatKeyCode, matchesHotkey, type HotkeyMap } from '../systems/hotkeys';
import { formatKg, formatMoney } from './format';
import { PondCanvas, type CastControl } from './PondCanvas';
import { ReelBar } from './ReelBar';
import { Sprite } from './Sprite';

/** The catch hangs in front of you for this long before its card comes up. */
const SHOW_CATCH_MS = 1500;
/** Presses this soon after landing one are left over from reeling. */
const REEL_PRESS_MS = 450;

export interface FishingStageProps {
  game: GameState;
  hotkeys: HotkeyMap;
  holdToPump: boolean;
  /** The journal has no page on this fish yet. */
  isNew: (fishId: FishId) => boolean;
  /** A menu is open, so time stands still. */
  paused: boolean;
  onToggleHoldToPump: () => void;
  send: (command: RunCommand) => void;
}

/**
 * Everything held down while tempting or fighting a fish. Keys are kept in sets, so that letting go of one of two
 * keys bound to the same action does not end it.
 */
function createHeld() {
  return {
    left: new Set<string>(),
    right: new Set<string>(),
    up: new Set<string>(),
    down: new Set<string>(),
    brake: new Set<string>(),
    pump: new Set<string>(),
    pointerPull: 0 as Pull,
    /** The side of the scene the mouse is on. Pull keys clear it until it moves again. */
    lean: 0 as Pull,
    /** Where the mouse wants the bait. Keys clear it until it moves again. */
    baitAim: null as { x: number; y: number } | null,
    pointerPump: false,
    pointerBrake: false,
    pointerDepth: null as number | null,
    pumpQueued: false,
    pumpHeldSec: 0,
  };
}
type Held = ReturnType<typeof createHeld>;

const axis = (less: Set<string>, more: Set<string>) => (Number(more.size > 0) - Number(less.size > 0)) as Pull;
const pullOf = (held: Held): Pull => held.pointerPull || axis(held.left, held.right) || held.lean;
const isBraking = (held: Held) => held.pointerBrake || held.brake.size > 0;

function viewReel(reel: ReelState, config: ReelConfig, held: Held): ReelView {
  const pull = pullOf(held);
  return {
    pull,
    fishDir: reel.fishDir,
    fishX: reel.fishX,
    fishY: reel.fishY,
    lineY: reel.lineY,
    progress: reel.progress,
    counterPulling: isCounterPulling(reel, pull),
    turning: reel.telegraphRemaining > 0,
    pumpSeq: reel.pumpSeq,
    depth: config.depth,
    heat: config.heat,
    alignment: depthAlignment(reel, config),
    snagBands: reel.snagBands,
    inSnagZone: reel.inSnagZone,
    lineHeat: reel.lineHeat,
    overheated: reel.overheatRemaining > 0,
    braking: isBraking(held),
  };
}

/** Acts as the mouse goes down, since timing matters, and still works from the keyboard. */
const onPress = (act: () => void) => ({
  onPointerDown: (e: ReactPointerEvent) => {
    if (e.button === 0) act();
  },
  onClick: (e: ReactMouseEvent) => {
    if (e.detail === 0) act();
  },
});

/** What the fish are making of the bait, and what they want from it. */
function temptHint(tempt: TemptState): string {
  const fish = keenestFish(tempt);
  if (!fish) return 'Steer the bait near a fish with the mouse, or the pull keys and [W] and [S].';
  return BITE_HABITS[FISH[fish.fishId].family].tip;
}

/** Words over the water that change what you should do right now. */
function ScenePrompt({ stage }: { stage: Stage }) {
  const fish = stage.kind === 'waiting' ? keenestFish(stage.tempt) : null;
  const text =
    stage.kind === 'bite' ? 'Strike!'
      : fish?.mode === 'nibble' ? 'Just a nibble. Wait'
        : fish?.mode === 'windup' || fish?.mode === 'lunge' ? 'Here it comes' : null;
  return text && <div className={`prompt ${stage.kind === 'bite' ? 'urgent' : ''}`} role="status">{text}</div>;
}

export function FishingStage({ game, hotkeys, holdToPump, isNew, paused, onToggleHoldToPump, send }: FishingStageProps) {
  const { stage, pond, waterId, baits } = game;
  const heldRef = useRef<Held>(null);
  heldRef.current ??= createHeld();
  const held = heldRef.current;

  const castControl = useRef<CastControl>(null);

  /** Casts at the fish nearest the middle of the water. */
  const quickCast = () => {
    const target = pond
      .filter((fish) => fish.x > 0.1 && fish.x < 0.9)
      .sort((a, b) => Math.abs(a.x - 0.5) - Math.abs(b.x - 0.5))[0];
    // A little ahead of it, since it swims on while the bait is in the air.
    castControl.current?.throwAt(target ? target.x + target.dir * 0.04 : 0.5, target?.y ?? 0.55);
  };

  // The catch is shown off before its card covers the view.
  const caught = stage.kind === 'caught';
  const caughtAt = useRef(0);
  const [cardUp, setCardUp] = useState(false);
  useEffect(() => {
    setCardUp(false);
    if (!caught) return;
    caughtAt.current = performance.now();
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setCardUp(true), calm ? 0 : SHOW_CATCH_MS);
    return () => window.clearTimeout(timer);
  }, [caught]);
  const sell = () => {
    if (cardUp) send({ type: 'sell' });
    else if (performance.now() - caughtAt.current > REEL_PRESS_MS) setCardUp(true);
  };

  // Key listeners and the frame loop read the latest values here, so they never need to be set up again.
  const now = { stage, hotkeys, holdToPump, paused, send, sell };
  const nowRef = useRef(now);
  nowRef.current = now;

  const releaseAll = useCallback(() => {
    Object.assign(heldRef.current!, createHeld());
  }, []);

  useEffect(() => {
    // The mouse is already leaning on the rod as the hook goes in.
    if (stage.kind === 'reeling' && !paused) return;
    releaseAll();
    soundEngine.setTension(0);
  }, [stage.kind, paused, releaseAll]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const { stage, hotkeys, paused, send, sell } = nowRef.current;
      const held = heldRef.current!;
      if (paused || e.ctrlKey || e.metaKey || e.altKey) return;
      if (stage.kind !== 'reeling') {
        if (matchesHotkey(e.code, hotkeys.castHook) || (stage.kind === 'caught' && e.code === 'Enter')) {
          e.preventDefault();
          if (e.repeat) return;
          if (stage.kind === 'idle') castControl.current?.press();
          else if (stage.kind === 'caught') sell();
          else send({ type: 'strike' });
          return;
        }
        const left = matchesHotkey(e.code, hotkeys.pullLeft);
        if (stage.kind === 'idle') {
          if (!left && !matchesHotkey(e.code, hotkeys.pullRight)) return;
          e.preventDefault();
          if (castControl.current) castControl.current.steer = left ? -1 : 1;
        } else if (stage.kind === 'waiting') {
          const keys =
            left ? held.left
              : matchesHotkey(e.code, hotkeys.pullRight) ? held.right
                : e.code === 'KeyW' || e.code === 'ArrowUp' ? held.up
                  : e.code === 'KeyS' || e.code === 'ArrowDown' ? held.down : null;
          if (keys) {
            e.preventDefault();
            held.baitAim = null;
            keys.add(e.code);
          } else if (e.code === 'KeyR') {
            send({ type: 'reel_in' });
          }
        }
        return;
      }
      // The player's own bindings win over the fixed depth and brake keys.
      if (matchesHotkey(e.code, hotkeys.pullLeft)) {
        held.left.add(e.code);
        held.lean = 0;
      } else if (matchesHotkey(e.code, hotkeys.pullRight)) {
        held.right.add(e.code);
        held.lean = 0;
      } else if (matchesHotkey(e.code, hotkeys.reelPump)) {
        // A key still down from setting the hook does not count as a pump.
        if (!e.repeat) {
          held.pumpQueued = true;
          held.pump.add(e.code);
        }
      } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        held.up.add(e.code);
        held.pointerDepth = null;
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        held.down.add(e.code);
        held.pointerDepth = null;
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        held.brake.add(e.code);
      } else {
        return;
      }
      e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const held = heldRef.current!;
      const { hotkeys, paused } = nowRef.current;
      // Space would otherwise press whichever button was clicked last.
      if (!paused && (matchesHotkey(e.code, hotkeys.castHook) || matchesHotkey(e.code, hotkeys.reelPump))) e.preventDefault();
      if (castControl.current) {
        if (matchesHotkey(e.code, hotkeys.castHook)) castControl.current.release();
        if (matchesHotkey(e.code, hotkeys.pullLeft) || matchesHotkey(e.code, hotkeys.pullRight)) castControl.current.steer = 0;
      }
      for (const keys of [held.left, held.right, held.up, held.down, held.brake, held.pump]) keys.delete(e.code);
    };
    const onVisibility = () => document.hidden && releaseAll();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [releaseAll]);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const step = (time: number) => {
      frame = requestAnimationFrame(step);
      const dtMs = Math.min(50, Math.max(1, time - last));
      last = time;
      const { stage, paused, holdToPump, send } = nowRef.current;
      if (paused) return;
      const held = heldRef.current!;
      if (stage.kind === 'waiting' || stage.kind === 'bite') {
        const bait = { aim: held.baitAim, steerX: axis(held.left, held.right), steerY: axis(held.up, held.down) };
        send({ type: 'wait', dtMs, bait });
        return;
      }
      const dtSec = dtMs / 1000;
      send({ type: 'swim', dtSec });
      if (stage.kind !== 'reeling') return;
      const pull = pullOf(held);
      const depthInput = axis(held.up, held.down);
      let pumpPressed = held.pumpQueued;
      held.pumpQueued = false;
      if (!held.pointerPump && held.pump.size === 0) {
        held.pumpHeldSec = 0;
      } else if (holdToPump && isCounterPulling(stage.reel, pull) && stage.reel.overheatRemaining <= 0) {
        held.pumpHeldSec += dtSec;
        if (held.pumpHeldSec >= HOLD_PUMP_COOLDOWN) {
          held.pumpHeldSec -= HOLD_PUMP_COOLDOWN;
          pumpPressed = true;
        }
      }
      send({
        type: 'reel',
        dtSec,
        input: {
          pull,
          depthInput,
          pointerDepthY: depthInput === 0 ? held.pointerDepth : null,
          brakeHeld: isBraking(held),
          pumpPressed,
          holdToPump,
        },
      });
      soundEngine.setTension(Math.max(stage.reel.lineHeat, 1 - stage.reel.progress / 100));
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [stage.kind]);

  const reel = useMemo(() => (stage.kind === 'reeling' ? viewReel(stage.reel, stage.config, held) : null), [stage, held]);
  const pumpDown = () => {
    held.pumpQueued = true;
    held.pointerPump = true;
  };
  const pumpUp = () => {
    held.pointerPump = false;
  };
  const castKey = formatKeyCode(hotkeys.castHook.primary);
  const interested = stage.kind === 'waiting' ? keenestFish(stage.tempt) : null;

  return (
    <div className="fishing">
      <PondCanvas
        waterId={waterId!}
        pond={pond}
        stage={stage}
        reel={reel}
        canCast={!paused && baits > 0}
        castControl={castControl}
        onQuickCast={quickCast}
        onLand={(x, y, quick) => send({ type: 'cast', x, y, quick })}
        onBaitAim={(at) => {
          held.baitAim = at;
        }}
        onStrike={() => send({ type: 'strike' })}
        onReelIn={() => send({ type: 'reel_in' })}
        onLean={(dir) => {
          held.lean = dir;
        }}
        onDepth={(y) => {
          held.pointerDepth = y;
        }}
        onPumpDown={pumpDown}
        onPumpUp={pumpUp}
      >
        <ScenePrompt stage={stage} />
      </PondCanvas>

      {stage.kind === 'reeling' && reel ? (
        <ReelBar
          reel={reel}
          wrongPumps={stage.reel.wrongPumps}
          hotkeys={hotkeys}
          holdToPump={holdToPump}
          onToggleHoldToPump={onToggleHoldToPump}
          onPull={(dir) => {
            held.pointerPull = dir;
          }}
          onPumpDown={pumpDown}
          onPumpUp={pumpUp}
          onBrake={(on) => {
            held.pointerBrake = on;
          }}
          onCutLine={() => send({ type: 'cut_line' })}
        />
      ) : (
        <div className="panel controls">
          {stage.kind === 'waiting' ? (
            <>
              <p className="hint">{temptHint(stage.tempt)}</p>
              <div className="row">
                <div className="interest">
                  <span>{interested ? 'A shadow is interested' : 'Nothing interested yet'}</span>
                  <div className="track">
                    <div className="fill fill-gold" style={{ width: `${(interested?.want ?? 0) * 100}%` }} />
                  </div>
                </div>
                <div className="group">
                  <button type="button" className="btn" onClick={() => send({ type: 'reel_in' })} data-testid="btn-reel-in">
                    Reel in [R]
                  </button>
                  <button type="button" className="btn btn-gold" {...onPress(() => send({ type: 'strike' }))} data-testid="btn-strike">
                    Strike [{castKey}]
                  </button>
                </div>
              </div>
            </>
          ) : stage.kind === 'bite' ? (
            <>
              <p className="hint hint-bite">It took the bait! Strike before the ring closes.</p>
              <div className="row">
                <div className="track">
                  <div
                    className={`fill ${stage.windowMs - stage.remainingMs <= PERFECT_HOOK_MS ? '' : 'fill-danger'}`}
                    style={{ width: `${(stage.remainingMs / stage.windowMs) * 100}%` }}
                  />
                </div>
                <button type="button" className="btn btn-primary" {...onPress(() => send({ type: 'strike' }))} data-testid="btn-strike">
                  Strike [{castKey}]
                </button>
              </div>
            </>
          ) : (
            <div className="row">
              <p className="hint">
                {caught
                  ? 'Landed it!'
                  : baits === 0 ? 'That was the last of your bait. Head in and settle up with Vane.'
                  : `Hold the left mouse button or [${castKey}] to pull back, and let go to cast. Longer goes farther. Land it beside a shadow and that fish will come.`}
              </p>
              {baits === 0 && !caught ? (
                <button type="button" className="btn btn-primary" onClick={() => send({ type: 'head_in' })} data-testid="btn-head-in">
                  Head in
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={stage.kind !== 'idle'}
                  onClick={quickCast}
                  data-testid="btn-cast"
                >
                  Quick cast
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {stage.kind === 'caught' && cardUp && (
        <div className="catch-overlay">
          <div className="panel catch-card" role="status" data-testid="catch-card">
            <Sprite id={stage.catch.fishId} size={144} />
            <h2>{FISH[stage.catch.fishId].name}</h2>
            <dl>
              <div>
                <dt>Weight</dt>
                <dd data-testid="catch-weight">{formatKg(stage.catch.weightKg)}</dd>
              </div>
              <div>
                <dt>Sells for</dt>
                <dd data-testid="catch-value">{formatMoney(stage.catch.value)}</dd>
              </div>
            </dl>
            {isNew(stage.catch.fishId) && (
              <p className="new-fish">New fish! You will write it up in your journal when this run ends.</p>
            )}
            <button type="button" className="btn btn-primary" onClick={() => send({ type: 'sell' })} data-testid="btn-sell">
              Sell [{castKey}]
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
