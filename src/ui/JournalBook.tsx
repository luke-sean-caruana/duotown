import { useEffect, useRef, useState } from 'react';
import { FISH_LIST, type Fish, type FishId } from '../fishing/fish';
import { WATERS } from '../fishing/waters';
import { isWritten, NOTES } from '../run/journal';
import { Sprite } from './Sprite';

const SPREADS = Math.ceil(FISH_LIST.length / 2);

function Page({ fish, number, written }: { fish: Fish; number: number; written: boolean }) {
  const { where, habits } = NOTES[fish.id];
  return (
    <article className="journal-page" data-testid={`page-${fish.id}`} aria-label={written ? fish.name : `Page ${number}, blank`}>
      {written && (
        <>
          <Sprite id={fish.id} size={168} />
          <h3>{fish.name}</h3>
          <h4>{WATERS.find((water) => water.families.includes(fish.family))!.name}</h4>
          <p>{where}</p>
          <h4>Habits</h4>
          <p>{habits}</p>
        </>
      )}
      <footer>{number}</footer>
    </article>
  );
}

/** The fisherman's journal, lying open over whatever else is going on. */
export function JournalBook({ journal, openAt, onClose }: {
  journal: readonly FishId[];
  /** The fish to open the book at. */
  openAt: FishId | null;
  onClose: () => void;
}) {
  const bookRef = useRef<HTMLDivElement>(null);
  const [{ spread, turned }, setPlace] = useState(() => ({
    spread: Math.max(0, Math.floor(FISH_LIST.findIndex(({ id }) => id === openAt) / 2)),
    turned: '',
  }));
  const turn = (by: 1 | -1) => setPlace((at) => {
    const next = at.spread + by;
    return next < 0 || next >= SPREADS ? at : { spread: next, turned: by > 0 ? 'turned-on' : 'turned-back' };
  });

  useEffect(() => {
    const before = document.activeElement;
    bookRef.current?.focus();
    return () => {
      // The screen behind stops being inert in the same update, so wait for it.
      requestAnimationFrame(() => before instanceof HTMLElement && before.isConnected && before.focus());
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') turn(1);
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') turn(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const first = spread * 2;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={bookRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="journal-title"
        tabIndex={-1}
        className="journal"
        data-testid="journal"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h2 id="journal-title">Fisherman's Journal</h2>
          <p>{FISH_LIST.filter(({ id }) => isWritten(journal, id)).length} of {FISH_LIST.length} pages written</p>
        </header>
        <div className={`journal-spread ${turned}`} key={spread}>
          {FISH_LIST.slice(first, first + 2).map((fish, i) => (
            <Page key={fish.id} fish={fish} number={first + i + 1} written={isWritten(journal, fish.id)} />
          ))}
        </div>
        <div className="row">
          <div className="group">
            <button type="button" className="btn" disabled={spread === 0} onClick={() => turn(-1)} data-testid="btn-page-back">
              Turn back
            </button>
            <button
              type="button" className="btn" disabled={spread === SPREADS - 1} onClick={() => turn(1)} data-testid="btn-page-on"
            >
              Turn page
            </button>
          </div>
          <button type="button" className="btn btn-primary" onClick={onClose} data-testid="btn-close-journal">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
