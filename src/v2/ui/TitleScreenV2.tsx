import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ROD_BY_ID } from '../../data/catalog';
import { formatBindingPair, type HotkeyMap } from '../../systems/hotkeys';
import { formatSeedCode, getDailyChallenge, getTodayDateKey } from '../../systems/seededRng';
import type { DailyChallengeConfig } from '../../systems/types';
import { drawTitleScene } from '../art/titleScene';
import { getHeatModifiers } from '../bosses/bosses';
import { getLure, getOrigin, V2_ORIGIN_LIST } from '../content/registry';
import type { HeatLevel, RodId } from '../types/ids';
import type { V2MetaProfile } from '../types/state';
import { toNauticalCopy } from './nauticalCopy';
import { V2Sprite } from './V2Sprite';

const HEAT_LEVELS: readonly HeatLevel[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

type View = 'title' | 'voyage' | 'daily' | 'help';

/** One line each, so a first-time player can choose without knowing the game's terms. */
const ANGLER_PITCH: Record<RodId, string> = {
  bamboo: 'The easiest start. Smallest debt.',
  gacha_angler: 'Finds rare fish more often.',
  deep_carbon: 'Fish are easier to reel in.',
  high_roller: 'More money and gear, fewer casts.',
};

export interface TitleScreenV2Props {
  profile: V2MetaProfile;
  hotkeys: HotkeyMap;
  selectedRodId: RodId;
  selectedHeat: HeatLevel;
  hasSavedRun: boolean;
  savedRunSummary?: { tide: number; rodId: RodId; heat: HeatLevel } | null;
  onSelectRod: (rodId: RodId) => void;
  onSelectHeat: (heat: HeatLevel) => void;
  onStartRun: () => void;
  onContinueRun: () => void;
  onStartDaily: (daily: DailyChallengeConfig) => void;
  onOpenGacha: () => void;
  onOpenLibrary: () => void;
  onOpenSettings: () => void;
}

function TitleArt({ dive }: { dive: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const diveRef = useRef(dive);
  diveRef.current = dive;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const began = performance.now();
    let pointer: { x: number; y: number } | null = null;
    const onPointer = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer = { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
    };
    window.addEventListener('pointermove', onPointer);
    let depth = diveRef.current;
    let last = 0;
    let frame = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 32) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const scale = Math.max(2, Math.round(canvas.clientHeight / 200));
      if (canvas.clientWidth < 80 || canvas.clientHeight < 80) return;
      const w = Math.max(1, Math.ceil(canvas.clientWidth / scale));
      const h = Math.max(1, Math.ceil(canvas.clientHeight / scale));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const seconds = (now - began) / 1000;
      depth = still.matches ? diveRef.current : depth + (diveRef.current - depth) * (1 - Math.exp(-dt * 6));
      drawTitleScene(ctx, w, h, still.matches ? 2 : seconds, depth, still.matches ? 1 : Math.min(1, seconds / 1.3),
        pointer && { x: pointer.x * w, y: pointer.y * h });
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointer);
    };
  }, []);

  return <canvas ref={canvasRef} className="bt-art" aria-hidden="true" />;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bt-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** What an angler brings aboard, in plain words and straight from the game data. */
function AnglerFacts({ rodId, heat }: { rodId: RodId; heat: HeatLevel }) {
  const rod = ROD_BY_ID[rodId];
  const origin = getOrigin(rodId);
  const cash = Math.max(0, rod.startingMoney + getHeatModifiers(heat).startingMoneyDelta);
  const perks = [
    rod.rarityLuckBonus > 0 && `+${Math.round(rod.rarityLuckBonus * 100)}% luck finding rare fish`,
    rod.sweetZoneBonus > 0 && `Sweet zone ${Math.round(rod.sweetZoneBonus * 100)}% wider when reeling`,
    rodId === 'high_roller' && 'Power casts are free, Trophy casts are half price',
  ].filter(Boolean);
  return (
    <dl className="bt-facts">
      <Fact label="Debt to pay off">${origin.startingDebt}</Fact>
      <Fact label="Cash">${cash}</Fact>
      <Fact label="Casts per stop">{rod.startingCasts}</Fact>
      <Fact label="Lure slots">{rod.lureSlots}</Fact>
      <Fact label="Dread">{origin.startingDread}</Fact>
      {rod.startingLureIds.map((id) => {
        const lure = getLure(id);
        return (
          <div className="bt-fact bt-fact-wide" key={id}>
            <dt>First lure</dt>
            <dd>
              {lure.name} <span>{toNauticalCopy(lure.shortDesc)}</span>
            </dd>
          </div>
        );
      })}
      {perks.length > 0 && (
        <div className="bt-fact bt-fact-wide">
          <dt>Bonus</dt>
          <dd>
            <span>{perks.join('. ')}</span>
          </dd>
        </div>
      )}
    </dl>
  );
}

/** Everything a Heat level changes, added up, so nobody has to sum ten separate rules. */
function heatEffects(heat: HeatLevel): string {
  const m = getHeatModifiers(heat);
  const pct = (n: number) => `${Math.round(Math.abs(n - 1) * 100)}%`;
  const effects = [
    m.maxLineDurability < 100 && `line strength ${m.maxLineDurability} instead of 100`,
    m.physicsPatch.speedMult > 1 && `fish ${pct(m.physicsPatch.speedMult)} faster and quicker to turn`,
    m.physicsPatch.drainMult > 1 && 'more snags and a harder pull',
    m.shopPriceMult > 1 && `shop prices +${pct(m.shopPriceMult)}`,
    m.debtMult > 1 && `debt payments +${pct(m.debtMult)}`,
    m.startingMoneyDelta < 0 && `$${-m.startingMoneyDelta} less cash`,
    m.dreadGainMult > 1 && `Dread rises ${pct(m.dreadGainMult)} faster`,
    m.bonusBossArmorPlates > 0 && 'tougher mini-bosses and faster boss duels',
    m.extraBreakbar && 'bosses take longer to wear down',
    m.championChanceBonus > 0 && 'more champion fish',
    m.startingCurses > 0 && 'you start with a curse',
  ].filter(Boolean);
  return effects.length ? ` Also: ${effects.join(', ')}.` : '';
}

function HeatPicker({
  heat,
  cleared,
  onSelect,
}: {
  heat: HeatLevel;
  cleared: number;
  onSelect: (heat: HeatLevel) => void;
}) {
  const mods = getHeatModifiers(heat);
  return (
    <div className="bt-heat">
      <div className="bt-heat-row">
        <h3 id="bt-heat-label">Difficulty</h3>
        <div className="bt-heat-pips" role="group" aria-labelledby="bt-heat-label">
          {HEAT_LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={lvl > 0 && lvl <= heat ? 'lit' : ''}
              onClick={() => onSelect(lvl)}
              aria-pressed={lvl === heat}
              aria-label={`Heat ${lvl}${lvl > 0 && lvl <= cleared ? ', beaten' : ''}`}
              data-testid={`heat-${lvl}`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>
      <p className="bt-heat-desc">
        {heat === 0 ? (
          'Heat 0 is the normal game. Each level above it adds one more handicap.'
        ) : (
          <>
            <b>
              Heat {heat}: catch goals are {Math.round((mods.targetScoreMult - 1) * 100)}% higher.
            </b>
            {heatEffects(heat)}
          </>
        )}
      </p>
    </div>
  );
}

export function TitleScreenV2({
  profile,
  hotkeys,
  selectedRodId,
  selectedHeat,
  hasSavedRun,
  savedRunSummary,
  onSelectRod,
  onSelectHeat,
  onStartRun,
  onContinueRun,
  onStartDaily,
  onOpenGacha,
  onOpenLibrary,
  onOpenSettings,
}: TitleScreenV2Props) {
  const [view, setView] = useState<View>('title');
  const rootRef = useRef<HTMLDivElement>(null);
  const [todayKey, setTodayKey] = useState<string>(() => getTodayDateKey());

  // Keep the displayed Daily Challenge synced if the screen stays open across UTC midnight
  useEffect(() => {
    const syncDate = () => {
      const next = getTodayDateKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    const timer = window.setInterval(syncDate, 30_000);
    window.addEventListener('focus', syncDate);
    document.addEventListener('visibilitychange', syncDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncDate);
      document.removeEventListener('visibilitychange', syncDate);
    };
  }, []);

  // Each page starts with its main choice focused, so the keyboard works straight away.
  useEffect(() => {
    rootRef.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  }, [view]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root || root.closest('[inert]') || e.defaultPrevented) return;
      if (e.key === 'Escape' && view !== 'title') {
        e.preventDefault();
        setView('title');
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const stops = [...root.querySelectorAll<HTMLElement>('button')];
        const at = stops.indexOf(document.activeElement as HTMLElement);
        const step = e.key === 'ArrowDown' ? 1 : -1;
        e.preventDefault();
        stops[at < 0 ? 0 : (at + step + stops.length) % stops.length]?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view]);

  const daily = useMemo(() => getDailyChallenge(todayKey), [todayKey]);
  const selected = getOrigin(selectedRodId);
  const dailyAngler = getOrigin(daily.rodId);
  const savedName = savedRunSummary ? getOrigin(savedRunSummary.rodId).anglerName : '';

  const handleClickDaily = () => {
    const freshKey = getTodayDateKey();
    if (freshKey !== todayKey) setTodayKey(freshKey);
    onStartDaily(getDailyChallenge(freshKey));
  };

  const overwriteNote = hasSavedRun && (
    <p className="bt-warning">
      This ends your saved voyage{savedRunSummary ? ` (${savedName}, Tide ${savedRunSummary.tide})` : ''}.
    </p>
  );
  const back = (
    <button type="button" className="bt-back" onClick={() => setView('title')} data-testid="btn-title-back">
      Back
    </button>
  );

  return (
    <div className={`bt-title bt-view-${view}`} data-testid="v2-title-screen" ref={rootRef}>
      <TitleArt dive={view === 'title' ? 0 : 1} />

      {view === 'title' && (
        <div className="bt-front">
          <h1>
            <span className="bt-sr">Baitroo </span>II: The Drowned Ledger
          </h1>
          <p className="bt-lede">Fish your way out of debt. Ten tides, and a boss waiting at the end of each.</p>
          <nav className="bt-menu" aria-label="Main menu">
            {hasSavedRun && (
              <button type="button" data-first onClick={onContinueRun} data-testid="btn-continue-run">
                Continue
                {savedRunSummary && (
                  <small>
                    {savedName}, Tide {savedRunSummary.tide}
                  </small>
                )}
              </button>
            )}
            <button
              type="button"
              data-first={hasSavedRun ? undefined : true}
              onClick={() => setView('voyage')}
              data-testid="btn-new-voyage"
            >
              New voyage
            </button>
            <button type="button" onClick={() => setView('daily')} data-testid="btn-daily-challenge">
              Daily challenge<small>{daily.title}</small>
            </button>
          </nav>
          <nav className="bt-extras" aria-label="More">
            <button type="button" onClick={() => setView('help')} data-testid="btn-how-to-play">
              How to play
            </button>
            <button type="button" onClick={onOpenLibrary}>
              Library
            </button>
            <button type="button" onClick={onOpenGacha}>
              Gacha
              <span className="bt-pearls">
                <V2Sprite id="ui_pearl" size={16} alt="Pearls" /> {profile.pearls}
              </span>
            </button>
            <button type="button" onClick={onOpenSettings}>
              Settings
            </button>
          </nav>
        </div>
      )}

      {view === 'voyage' && (
        <div className="bt-page">
          <header>
            {back}
            <h2>Choose your angler</h2>
          </header>
          <div className="bt-voyage">
            <div className="bt-anglers" role="group" aria-label="Choose an angler">
              {V2_ORIGIN_LIST.map((origin) => (
                <button
                  key={origin.rodId}
                  type="button"
                  data-first={origin.rodId === selectedRodId ? true : undefined}
                  onClick={() => onSelectRod(origin.rodId)}
                  aria-pressed={origin.rodId === selectedRodId}
                  data-testid={`origin-card-${origin.rodId}`}
                >
                  <V2Sprite id={`angler_${origin.rodId}`} size={72} />
                  <span>
                    {origin.anglerName}
                    <small>{ANGLER_PITCH[origin.rodId]}</small>
                  </span>
                </button>
              ))}
            </div>
            <section className="bt-sheet" aria-live="polite">
              <div className="bt-sheet-head">
                <V2Sprite
                  key={selectedRodId}
                  className="bt-portrait"
                  id={`angler_${selectedRodId}`}
                  size={192}
                  alt={selected.anglerName}
                />
                <div>
                  <h3>{selected.title}</h3>
                  <p>{selected.backstory}</p>
                  <p className="bt-rod">
                    <V2Sprite id={ROD_BY_ID[selectedRodId].spriteId} size={48} />
                    {ROD_BY_ID[selectedRodId].name}
                  </p>
                </div>
              </div>
              <AnglerFacts rodId={selectedRodId} heat={selectedHeat} />
            </section>
          </div>
          <footer>
            <HeatPicker heat={selectedHeat} cleared={profile.highestHeatCleared} onSelect={onSelectHeat} />
            <div className="bt-go">
              {overwriteNote}
              <button type="button" className="bt-primary" onClick={onStartRun} data-testid="btn-start-run">
                Set sail as {selected.anglerName.split(' ')[0]}
              </button>
            </div>
          </footer>
        </div>
      )}

      {view === 'daily' && (
        <div className="bt-page">
          <header>
            {back}
            <h2>Daily challenge</h2>
          </header>
          <section className="bt-sheet bt-sheet-narrow">
            <div className="bt-sheet-head">
              <V2Sprite className="bt-portrait" id={`angler_${daily.rodId}`} size={192} alt={dailyAngler.anglerName} />
              <div>
                <h3>{daily.title}</h3>
                <p>{toNauticalCopy(daily.ruleDesc)}.</p>
                <p>
                  Everyone gets the same sea today. You play as {dailyAngler.anglerName}. A new challenge arrives at
                  midnight UTC.
                </p>
              </div>
            </div>
            <dl className="bt-facts">
              <Fact label="Date">{daily.dateKey}</Fact>
              <Fact label="Seed">{formatSeedCode(daily.seed)}</Fact>
            </dl>
          </section>
          <footer>
            <HeatPicker heat={selectedHeat} cleared={profile.highestHeatCleared} onSelect={onSelectHeat} />
            <div className="bt-go">
              {overwriteNote}
              <button
                type="button"
                className="bt-primary"
                data-first
                onClick={handleClickDaily}
                data-testid="btn-start-daily"
              >
                Start today’s challenge
              </button>
            </div>
          </footer>
        </div>
      )}

      {view === 'help' && (
        <div className="bt-page">
          <header>
            {back}
            <h2>How to play</h2>
          </header>
          <ol className="bt-steps">
            <li>
              <h3>Pick a stop on the chart</h3>
              <p>Each fishing stop has a haul goal and a few casts. Run out of casts below the goal and the voyage usually ends there.</p>
            </li>
            <li>
              <h3>Reel against the fish</h3>
              <p>
                When it bites, press <kbd>{formatBindingPair(hotkeys.castHook)}</kbd>. Hold the direction opposite the
                fish with <kbd>{formatBindingPair(hotkeys.pullLeft)}</kbd> or{' '}
                <kbd>{formatBindingPair(hotkeys.pullRight)}</kbd>, and tap{' '}
                <kbd>{formatBindingPair(hotkeys.reelPump)}</kbd> to reel it in.
              </p>
            </li>
            <li>
              <h3>Spend your cut</h3>
              <p>Harbors sell lures, bait and crew that make every catch worth more.</p>
            </li>
            <li>
              <h3>Beat the boss, pay the debt</h3>
              <p>Every tide ends with a boss, then a payment. Miss two payments and the harbor takes your boat. Setbacks raise your Dread, and high Dread brings strange fish.</p>
            </li>
          </ol>
          <footer>
            <div className="bt-go">
              <button type="button" className="bt-primary" data-first onClick={() => setView('voyage')}>
                Choose an angler
              </button>
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}
