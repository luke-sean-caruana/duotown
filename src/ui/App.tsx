import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine, type SoundBus } from '../audio/soundEngine';
import { WATER_BY_ID, WATERS, type WaterId } from '../fishing/waters';
import { FISH_LIST, type FishId } from '../fishing/fish';
import { isWritten, loadJournal, newPages, saveJournal } from '../run/journal';
import { createRun, dueTomorrow, dueTonight, playRun, type RunCommand, type RunState } from '../run/run';
import { dayName } from '../run/story';
import { loadRun, saveRun } from '../run/save';
import { applyDisplaySettings, loadDisplaySettings, saveDisplaySettings, type DisplaySettings } from '../systems/displaySettings';
import {
  loadHotkeys, matchesHotkey, rebindHotkey, resetHotkeys, saveHotkeys, type HotkeyActionId, type HotkeyMap,
} from '../systems/hotkeys';
import { DayCard } from './DayCard';
import { FishingStage } from './FishingStage';
import { formatMoney } from './format';
import { DuskScreen, EventScreen, RunOverScreen, ShopScreen } from './HarborScreen';
import { JournalBook } from './JournalBook';
import { MenuModal, type MuteMap } from './MenuModal';
import { SeaChart } from './SeaChart';
import { ShackScreen } from './ShackScreen';
import { StoryScreen } from './StoryStage';
import { TitleScreen } from './TitleScreen';

const HOLD_PUMP_KEY = 'baitro_hold_to_pump_v2';

function loadHoldToPump(): boolean {
  try {
    return window.localStorage.getItem(HOLD_PUMP_KEY) === '1';
  } catch {
    return false;
  }
}

function saveHoldToPump(on: boolean): void {
  try {
    window.localStorage.setItem(HOLD_PUMP_KEY, on ? '1' : '0');
  } catch {
    // Storage may be full or turned off.
  }
}

declare global {
  interface Window {
    /** For scripts/e2e-trial.mjs. Only there in development or with ?test in the address. */
    __BAITRO_TEST__?: { getRun: () => RunState; setRun: (run: RunState) => void; send: (command: RunCommand) => void; fish: FishId[] };
  }
}

const newRun = () => createRun(Math.floor(Math.random() * 2 ** 32));

export function App() {
  const [saved, setSaved] = useState(loadRun);
  const [run, setRun] = useState(() => saved ?? newRun());
  const [onTitle, setOnTitle] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [journal, setJournal] = useState(loadJournal);
  /** The pages the last run to end added. */
  const [fresh, setFresh] = useState<FishId[]>([]);
  /** Whether the journal is open, and at which fish. */
  const [book, setBook] = useState<{ at: FishId | null } | null>(null);
  const covered = menuOpen || book !== null;
  const [lastWater, setLastWater] = useState<WaterId>('freshwater_creek');
  const [hotkeys, setHotkeys] = useState<HotkeyMap>(loadHotkeys);
  const [hotkeyError, setHotkeyError] = useState<string | null>(null);
  const [holdToPump, setHoldToPump] = useState(loadHoldToPump);
  const [display, setDisplay] = useState<DisplaySettings>(loadDisplaySettings);
  const [muted, setMuted] = useState<MuteMap>(() => ({
    master: soundEngine.isMuted('master'),
    music: soundEngine.isMuted('music'),
    ambience: soundEngine.isMuted('ambience'),
    sfx: soundEngine.isMuted('sfx'),
  }));

  // Frames can arrive faster than React renders, so the newest state lives here.
  const runRef = useRef(run);
  const journalRef = useRef(journal);
  /** A run is over, one way or another, so what it caught goes in the journal. */
  const writeUp = useCallback(({ caught }: RunState) => {
    const pages = newPages(journalRef.current, caught);
    setFresh(pages);
    if (!pages.length) return;
    journalRef.current = [...journalRef.current, ...pages];
    setJournal(journalRef.current);
    saveJournal(journalRef.current);
  }, []);
  const keep = useCallback((next: RunState) => {
    if (next.phase.kind === 'over') writeUp(next);
    runRef.current = next;
    setRun(next);
    setSaved(next.phase.kind === 'over' ? null : next);
    saveRun(next);
  }, [writeUp]);
  const send = useCallback((command: RunCommand) => {
    const before = runRef.current;
    const result = playRun(before, command);
    if (!result) return;
    const { state, cue } = result;
    if (cue) soundEngine.play(cue);
    if (command.type === 'visit') setLastWater(command.waterId);
    if (state.phase !== before.phase || state.game.cash !== before.game.cash || state.game.baits !== before.game.baits) {
      keep(state);
    } else {
      // Most commands only move fish, many times a second.
      runRef.current = state;
      setRun(state);
    }
  }, [keep]);

  const startRun = () => {
    // Giving up on a run ends it too.
    if (saved) writeUp(saved);
    keep(newRun());
    setLastWater('freshwater_creek');
    setOnTitle(false);
    soundEngine.play('bell');
  };
  const wake = useCallback(() => send({ type: 'wake' }), [send]);
  const setSail = useCallback(() => send({ type: 'set_sail' }), [send]);
  const sleep = useCallback(() => send({ type: 'sleep' }), [send]);
  const nextLine = useCallback(() => send({ type: 'next_line' }), [send]);
  const skipStory = useCallback(() => send({ type: 'skip_story' }), [send]);

  const pickWater = useCallback((waterId: WaterId) => send({ type: 'visit', waterId }), [send]);

  const toggleMute = useCallback((bus: SoundBus | 'master') => {
    const next = !soundEngine.isMuted(bus);
    soundEngine.setMuted(next, bus);
    setMuted((prev) => ({ ...prev, [bus]: next }));
  }, []);

  const openMenu = () => {
    setHotkeyError(null);
    setMenuOpen(true);
  };

  // Browsers only allow sound after a click or key press. Starting twice is harmless.
  useEffect(() => {
    const start = () => void soundEngine.start();
    window.addEventListener('pointerdown', start);
    window.addEventListener('keydown', start);
    return () => {
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
      void soundEngine.dispose();
    };
  }, []);

  const { game, phase, day } = run;
  /** Ashore, the view is over the newest water to open. */
  const view = WATERS.filter((water) => day >= water.fromDay).at(-1)!.id;
  useEffect(() => soundEngine.setScene(game.waterId ?? view), [game.waterId, view]);
  useEffect(() => applyDisplaySettings(display), [display]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape') {
        if (menuOpen) setMenuOpen(false);
        else if (book) setBook(null);
        else if (!onTitle) openMenu();
      } else if (!menuOpen && matchesHotkey(e.code, hotkeys.journal)) {
        setBook(book ? null : { at: null });
      } else if (matchesHotkey(e.code, hotkeys.toggleMute)) {
        toggleMute('sfx');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [book, hotkeys.journal, hotkeys.toggleMute, menuOpen, onTitle, toggleMute]);

  useEffect(() => {
    if (!import.meta.env.DEV && !window.location.search.includes('test')) return;
    window.__BAITRO_TEST__ = { getRun: () => runRef.current, setRun: keep, send, fish: FISH_LIST.map(({ id }) => id) };
    return () => {
      delete window.__BAITRO_TEST__;
    };
  }, [keep, send]);

  const rebind = useCallback((actionId: HotkeyActionId, code: string) => {
    const { nextMap, rejectedReason } = rebindHotkey(hotkeys, actionId, 'primary', code);
    setHotkeyError(rejectedReason ?? null);
    if (rejectedReason) return;
    saveHotkeys(nextMap);
    setHotkeys(nextMap);
  }, [hotkeys]);

  const toggleHoldToPump = () => {
    saveHoldToPump(!holdToPump);
    setHoldToPump(!holdToPump);
  };

  const { waterId } = game;
  const night = phase.kind === 'shack' && phase.night;
  const status = (
    <dl className="status">
      <div><dt>Day</dt><dd>{dayName(day)}</dd></div>
      {!night && <div><dt>Bait</dt><dd className={game.baits ? '' : 'out'} data-testid="baits">{game.baits}</dd></div>}
      <div>
        <dt>{night ? 'Due tomorrow' : 'Due tonight'}</dt>
        <dd data-testid="due">{formatMoney(night ? dueTomorrow(run) : dueTonight(run))}</dd>
      </div>
      <div className="cash"><dt>You have</dt><dd data-testid="cash">{formatMoney(game.cash)}</dd></div>
    </dl>
  );
  const menus = (
    <>
      <button type="button" className="btn btn-sm" onClick={() => setBook({ at: null })} data-testid="btn-journal">
        Journal
      </button>
      <button type="button" className="btn btn-sm" onClick={openMenu} data-testid="btn-menu">
        Menu
      </button>
    </>
  );
  return (
    <div className="app">
      <div className="screen" inert={covered}>
        {onTitle ? (
          <TitleScreen
            saved={saved}
            hotkeys={hotkeys}
            onPlay={saved ? () => setOnTitle(false) : startRun}
            onNewRun={startRun}
            onOpenJournal={() => setBook({ at: null })}
            onOpenSettings={openMenu}
          />
        ) : phase.kind === 'dawn' ? (
          <DayCard day={day} paused={covered} onDone={wake} />
        ) : phase.kind === 'shack' ? (
          <ShackScreen
            key={`${day}-${night}`} night={night} paused={covered} status={<>{status}{menus}</>} onSail={setSail} onSleep={sleep}
          />
        ) : phase.kind === 'story' ? (
          <StoryScreen
            day={day} beat={phase.beat} at={phase.line} waterId={view} paused={covered} onAdvance={nextLine} onSkip={skipStory}
          />
        ) : phase.kind === 'dusk' ? (
          <DuskScreen run={run} phase={phase} waterId={view} send={send} />
        ) : phase.kind === 'event' ? (
          <EventScreen run={run} phase={phase} waterId={view} send={send} />
        ) : phase.kind === 'shop' ? (
          <ShopScreen run={run} phase={phase} waterId={view} send={send} />
        ) : phase.kind === 'over' ? (
          <RunOverScreen
            run={run} phase={phase} waterId={view} newPages={fresh}
            onNewRun={startRun} onTitle={() => setOnTitle(true)} onJournal={() => setBook({ at: fresh[0] ?? null })}
          />
        ) : (
          <div className="shell">
            <header className="panel topbar">
              <h1>{waterId ? WATER_BY_ID[waterId].name : 'Where to fish today?'}</h1>
              {status}
              {waterId && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={game.stage.kind !== 'idle'}
                  onClick={() => send({ type: 'head_in' })}
                  data-testid="btn-end-day"
                >
                  End day
                </button>
              )}
              {menus}
            </header>
            <main>
              {waterId ? (
                <FishingStage
                  game={game}
                  hotkeys={hotkeys}
                  holdToPump={holdToPump}
                  isNew={(id) => !isWritten(journal, id)}
                  paused={covered}
                  onToggleHoldToPump={toggleHoldToPump}
                  send={send}
                />
              ) : (
                <SeaChart day={day} startAt={lastWater} paused={covered} onPick={pickWater} />
              )}
            </main>
          </div>
        )}
      </div>

      {book && <JournalBook journal={journal} openAt={book.at} onClose={() => setBook(null)} />}
      {menuOpen && (
        <MenuModal
          hotkeys={hotkeys}
          hotkeyError={hotkeyError}
          holdToPump={holdToPump}
          display={display}
          muted={muted}
          onRebind={rebind}
          onResetHotkeys={() => {
            const next = resetHotkeys();
            saveHotkeys(next);
            setHotkeys(next);
            setHotkeyError(null);
          }}
          onToggleHoldToPump={toggleHoldToPump}
          onDisplay={(next) => {
            saveDisplaySettings(next);
            setDisplay(next);
          }}
          onToggleMute={toggleMute}
          onQuitToTitle={onTitle ? undefined : () => {
            setMenuOpen(false);
            setOnTitle(true);
          }}
          onClose={() => setMenuOpen(false)}
        />
      )}
      {display.crtEnabled && <div className="crt-overlay" aria-hidden="true" />}
    </div>
  );
}
