import { useEffect, useMemo, useState } from 'react';
import { ROD_BY_ID } from '../../data/catalog';
import { formatSeedCode, getDailyChallenge, getTodayDateKey } from '../../systems/seededRng';
import type { DailyChallengeConfig } from '../../systems/types';
import { getHeatModifiers, HEAT_STEPS } from '../bosses/bosses';
import { V2_ORIGIN_LIST } from '../content/registry';
import type { HeatLevel, RodId } from '../types/ids';
import type { V2MetaProfile } from '../types/state';
import { toNauticalCopy } from './nauticalCopy';
import { V2Sprite } from './V2Sprite';

const HEAT_LEVELS: readonly HeatLevel[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export interface TitleScreenV2Props {
  profile: V2MetaProfile;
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

export function TitleScreenV2({
  profile,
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

  const daily = useMemo(() => getDailyChallenge(todayKey), [todayKey]);
  const heatMods = useMemo(() => getHeatModifiers(selectedHeat), [selectedHeat]);
  const activeHeatStep = selectedHeat > 0 ? HEAT_STEPS[selectedHeat - 1] : null;
  const selectedOrigin =
    V2_ORIGIN_LIST.find((o) => o.rodId === selectedRodId) ?? V2_ORIGIN_LIST[0];

  const handleClickDaily = () => {
    const freshKey = getTodayDateKey();
    if (freshKey !== todayKey) setTodayKey(freshKey);
    onStartDaily(getDailyChallenge(freshKey));
  };

  return (
    <div className="v2-title-screen" data-testid="v2-title-screen">
      <header className="v2-panel v2-title-header">
        <div className="v2-title-brand">
          <V2Sprite id="ui_rod_gold" size={44} alt="Drowned Ledger crest" />
          <div>
            <h1 className="v2-title-heading">Baitroo II: The Drowned Ledger</h1>
            <div className="v2-title-sub">
              Choose an angler, set Heat, and settle your account across ten tides.
            </div>
          </div>
        </div>

        <nav className="v2-title-nav" aria-label="Harbor menus">
          <button type="button" className="v2-btn" onClick={onOpenGacha}>
            <V2Sprite id="ui_pearl" size={16} />
            Gacha ({profile.pearls})
          </button>
          <button type="button" className="v2-btn" onClick={onOpenLibrary}>
            Library
          </button>
          <button type="button" className="v2-btn" onClick={onOpenSettings}>
            Settings
          </button>
        </nav>
      </header>

      <section className="v2-origin-grid" aria-label="Angler origins">
        {V2_ORIGIN_LIST.map((origin) => {
          const rod = ROD_BY_ID[origin.rodId];
          const isSelected = origin.rodId === selectedRodId;
          return (
            <button
              key={origin.rodId}
              type="button"
              className={`v2-origin-card ${isSelected ? 'selected' : ''}`}
              onClick={() => onSelectRod(origin.rodId)}
              aria-pressed={isSelected}
              data-testid={`origin-card-${origin.rodId}`}
            >
              <div className="v2-origin-top">
                <V2Sprite id={rod.spriteId} size={36} alt={rod.name} />
                <div>
                  <div className="v2-origin-name">{origin.anglerName}</div>
                  <div className="v2-origin-role">{origin.title}</div>
                </div>
              </div>

              <div className="v2-origin-stats">
                <div>
                  <div className="v2-origin-stat-label">Starting Debt</div>
                  <div className="v2-origin-stat-val v2-gold">${origin.startingDebt}</div>
                </div>
                <div>
                  <div className="v2-origin-stat-label">Starting Dread</div>
                  <div
                    className={`v2-origin-stat-val ${origin.startingDread > 0 ? 'v2-crimson' : ''}`}
                  >
                    {origin.startingDread}
                  </div>
                </div>
              </div>

              <div className="v2-origin-perk">{toNauticalCopy(origin.perkDesc)}</div>
              <div className="v2-origin-story">{origin.backstory}</div>
            </button>
          );
        })}
      </section>

      <footer className="v2-panel v2-title-controls">
        <div className="v2-heat-panel">
          <div className="v2-heat-row">
            <span className="v2-display" style={{ fontSize: '1.04rem' }}>
              Heat {selectedHeat}
            </span>
            <div className="v2-heat-pips" role="group" aria-label="Heat level">
              {HEAT_LEVELS.map((lvl) => {
                const isCleared = lvl > 0 && lvl <= profile.highestHeatCleared;
                return (
                  <button
                    key={lvl}
                    type="button"
                    className={`v2-heat-pip ${lvl === selectedHeat ? 'active' : ''} ${isCleared ? 'cleared' : ''}`}
                    onClick={() => onSelectHeat(lvl)}
                    aria-pressed={lvl === selectedHeat}
                    title={
                      lvl === 0
                        ? 'Standard voyage (no Heat modifiers)'
                        : toNauticalCopy(
                            `Heat ${lvl} (${HEAT_STEPS[lvl - 1].name}): ${HEAT_STEPS[lvl - 1].desc}`,
                          )
                    }
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
          </div>
          <div
            className="v2-heat-desc"
            title={toNauticalCopy(
              activeHeatStep?.desc ?? 'Standard targets and 100 line durability.',
            )}
          >
            {selectedHeat === 0
              ? 'Standard voyage: 100% targets, 100 Line, baseline debt.'
              : toNauticalCopy(
                  `${activeHeatStep?.name}: ${activeHeatStep?.desc} (Targets ×${heatMods.targetScoreMult.toFixed(2)}, Max Line ${heatMods.maxLineDurability})`,
                )}
          </div>
        </div>

        <div className="v2-title-actions">
          <button
            type="button"
            className="v2-btn"
            onClick={handleClickDaily}
            data-testid="btn-daily-challenge"
            title={toNauticalCopy(
              `${daily.title}: ${daily.ruleDesc} (${formatSeedCode(daily.seed)})`,
            )}
          >
            Daily: {daily.title} ({formatSeedCode(daily.seed)})
          </button>

          {hasSavedRun && (
            <button
              type="button"
              className="v2-btn"
              onClick={onContinueRun}
              data-testid="btn-continue-run"
            >
              Continue{savedRunSummary ? ` (Tide ${savedRunSummary.tide})` : ''}
            </button>
          )}

          <button
            type="button"
            className="v2-btn v2-btn-primary"
            onClick={onStartRun}
            data-testid="btn-start-run"
          >
            Sail as {selectedOrigin.anglerName}
          </button>
        </div>
      </footer>
    </div>
  );
}
