import { useCallback, useEffect, useRef, useState } from 'react';
import { WATER_BY_ID, WATERS, type WaterId } from '../fishing/waters';
import { dayName } from '../run/story';
import { ChartParchment, type Unroll } from './ChartParchment';
import { Sprite } from './Sprite';

/** The ribbon only comes off the first time. After that the chart springs open. */
let untied = false;

export function SeaChart({ day, startAt, paused, onPick }: {
  day: number;
  /** The water selected at first. */
  startAt: WaterId;
  paused: boolean;
  onPick: (waterId: WaterId) => void;
}) {
  const [unroll, setUnroll] = useState<Unroll>(() => (untied ? 'loose' : 'tied'));
  const [selectedId, setSelectedId] = useState(startAt);
  const stopsRef = useRef<HTMLDivElement>(null);
  const rolledUp = unroll !== 'flat';
  const selected = WATER_BY_ID[selectedId];
  const open = day >= selected.fromDay;
  const pick = useCallback((waterId: WaterId) => {
    if (day >= WATER_BY_ID[waterId].fromDay) onPick(waterId);
  }, [day, onPick]);
  const layFlat = useCallback(() => {
    untied = true;
    setUnroll('flat');
  }, []);

  useEffect(() => {
    if (paused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const confirm = e.code === 'Enter' || e.code === 'Space';
      if (rolledUp) {
        // The key that opened this screen should unroll the chart, not sail off it.
        if (!confirm) return;
        e.preventDefault();
        if (!e.repeat) layFlat();
        return;
      }
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code];
      if (step) {
        e.preventDefault();
        const at = WATERS.findIndex((water) => water.id === selectedId);
        const next = WATERS[(at + step + WATERS.length) % WATERS.length];
        setSelectedId(next.id);
        stopsRef.current?.querySelector<HTMLElement>(`[data-water="${next.id}"]`)?.focus();
      } else if (confirm) {
        const button = e.target instanceof Element ? e.target.closest('button') : null;
        if (button && !button.dataset.water) return;
        e.preventDefault();
        if (!e.repeat) pick(selectedId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [layFlat, pick, paused, rolledUp, selectedId]);

  return (
    <section className="chart" aria-label="Sea chart" data-testid="sea-chart">
      <div className="chart-table" onPointerDown={rolledUp ? layFlat : undefined}>
        <ChartParchment unroll={unroll} contentRef={stopsRef} onOpened={layFlat} />
        <div className="chart-stops" role="group" aria-label="Waters" ref={stopsRef}>
          {WATERS.map((water) => (
            <button
              key={water.id}
              type="button"
              className={`chart-stop ${day < water.fromDay ? 'locked' : ''}`}
              style={{ left: `${water.spot.x * 100}%`, top: `${water.spot.y * 100}%` }}
              data-water={water.id}
              data-testid={`water-${water.id}`}
              aria-pressed={water.id === selectedId}
              tabIndex={water.id === selectedId ? 0 : -1}
              onClick={() => setSelectedId(water.id)}
              onDoubleClick={() => pick(water.id)}
            >
              <span className="chart-picture">
                <Sprite id={water.icon} size={48} />
              </span>
              <span className="chart-name">{water.name}</span>
              {day < water.fromDay && <span className="chart-opens">{dayName(water.fromDay)}</span>}
            </button>
          ))}
        </div>
      </div>

      <footer className={`panel chart-footer ${rolledUp ? 'waiting' : ''}`}>
        <div>
          <h2>{selected.name}</h2>
          <p>
            {selected.desc}
            {selected.price > 1 && ` Fish sell for ${selected.price} times as much.`}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!open}
          onClick={() => pick(selectedId)}
          data-testid="btn-fish-here"
        >
          {open ? 'Fish here today' : `Opens on ${dayName(selected.fromDay)}`}
        </button>
      </footer>
    </section>
  );
}
