import { useEffect, useState } from 'react';
import { FAMILY_COLORS, FAMILY_LABELS } from '../data/fish';
import type { FishFamily, UiSpriteId } from '../types/game';
import { PixelSprite } from './PixelSprite';

export interface HandbookModalProps {
  familyLevels: Record<FishFamily, number>;
  onClose: () => void;
}

type HandbookTab = 'families' | 'combos' | 'editions';

interface FamilyChartSpec {
  family: FishFamily;
  spriteId: UiSpriteId;
  scorePerLevel: number;
  multPerLevel: number;
}

const FAMILY_SPECS: FamilyChartSpec[] = [
  { family: 'shoreline', spriteId: 'ui_chart_shoreline', scorePerLevel: 12, multPerLevel: 1 },
  { family: 'reef', spriteId: 'ui_chart_reef', scorePerLevel: 15, multPerLevel: 1 },
  { family: 'crustacean', spriteId: 'ui_chart_crustacean', scorePerLevel: 15, multPerLevel: 1 },
  { family: 'deepwater', spriteId: 'ui_chart_deepwater', scorePerLevel: 20, multPerLevel: 2 },
  { family: 'bog', spriteId: 'ui_chart_bog', scorePerLevel: 8, multPerLevel: 2 },
  { family: 'leviathan', spriteId: 'ui_chart_leviathan', scorePerLevel: 60, multPerLevel: 4 },
];

interface ComboSpec {
  id: string;
  name: string;
  rule: string;
  scoreBonus?: number;
  multBonus?: number;
  multFactor?: number;
}

const COMBO_SPECS: ComboSpec[] = [
  {
    id: 'pair',
    name: 'Twins',
    rule: 'Same species as another catch in these waters',
    scoreBonus: 15,
    multBonus: 1,
  },
  {
    id: 'school',
    name: 'School',
    rule: '3 or more catches from the same family',
    scoreBonus: 25,
    multBonus: 2,
  },
  {
    id: 'full_cooler',
    name: 'Brimming Livewell',
    rule: '4 or more fish in the Livewell',
    scoreBonus: 20,
    multBonus: 2,
  },
  {
    id: 'heavy_chain',
    name: 'Heavyweight Chain',
    rule: '3 catches in a row, each heavier than the last',
    scoreBonus: 30,
    multBonus: 1,
  },
  {
    id: 'rarity_climb',
    name: 'Rarity Escalation',
    rule: 'Rarer than your previous catch',
    scoreBonus: 10,
    multBonus: 1,
  },
  {
    id: 'rainbow_haul',
    name: 'Rainbow Haul',
    rule: '4 or more different families in the Livewell',
    multFactor: 1.5,
  },
];

interface EditionSpec {
  id: 'foil' | 'holo' | 'polychrome';
  name: string;
  tagClass: string;
  bonusText: string;
  chipClass: 'score-chip' | 'mult-chip';
  note: string;
}

const EDITION_SPECS: EditionSpec[] = [
  {
    id: 'foil',
    name: 'Foil',
    tagClass: 'edition-tag edition-foil',
    bonusText: '+50 Score',
    chipClass: 'score-chip',
    note: 'Added before multipliers apply',
  },
  {
    id: 'holo',
    name: 'Holo',
    tagClass: 'edition-tag edition-holo',
    bonusText: '+10 Mult',
    chipClass: 'mult-chip',
    note: 'Added to the catch or lure',
  },
  {
    id: 'polychrome',
    name: 'Polychrome',
    tagClass: 'edition-tag edition-polychrome',
    bonusText: '×1.5 Mult',
    chipClass: 'mult-chip',
    note: 'Applied after added Mult',
  },
];

const TABS: { id: HandbookTab; label: string }[] = [
  { id: 'families', label: 'Families' },
  { id: 'combos', label: 'Combos' },
  { id: 'editions', label: 'Editions' },
];

const CHIP_STYLE = {
  fontSize: '0.75rem',
  padding: '3px 8px',
  border: 'none',
  whiteSpace: 'nowrap',
} as const;

export function HandbookModal({ familyLevels, onClose }: HandbookModalProps) {
  const [tab, setTab] = useState<HandbookTab>('families');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Angler Handbook"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="pixel-panel"
        style={{
          width: 'min(42rem, 94vw)',
          maxHeight: '90vh',
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <h2 className="font-display" style={{ fontSize: '1.125rem', color: 'var(--text-main)' }}>
            Angler Handbook
          </h2>
          <button
            type="button"
            className="pixel-btn"
            onClick={onClose}
            aria-label="Close handbook"
            style={{ padding: '6px 12px', fontSize: '0.75rem' }}
          >
            X
          </button>
        </div>

        {/* Tabs */}
        <div role="tablist" aria-label="Handbook sections" style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
          {TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                className="pixel-btn"
                onClick={() => setTab(item.id)}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  fontSize: '0.8125rem',
                  color: active ? 'var(--gold)' : 'var(--text-main)',
                  borderColor: active ? 'var(--gold)' : undefined,
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Tab content */}
        <div
          className="pixel-scroll"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            minHeight: 0,
            paddingRight: 4,
          }}
        >
          {tab === 'families' &&
            FAMILY_SPECS.map((spec) => {
              const level = familyLevels[spec.family] ?? 1;
              const extra = Math.max(0, level - 1);
              const totalScore = spec.scorePerLevel * extra;
              const totalMult = spec.multPerLevel * extra;

              return (
                <div
                  key={spec.family}
                  className="pixel-surface"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '36px minmax(0, 1fr) auto',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 12px',
                    flexShrink: 0,
                  }}
                >
                  <PixelSprite id={spec.spriteId} size={32} alt={FAMILY_LABELS[spec.family]} />

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    <span
                      className="font-display"
                      style={{ fontSize: '0.8125rem', color: FAMILY_COLORS[spec.family] }}
                    >
                      {FAMILY_LABELS[spec.family]}
                    </span>
                    <span style={{ fontSize: '1.0625rem', color: 'var(--text-muted)' }}>
                      +{spec.scorePerLevel} Score, +{spec.multPerLevel} Mult per chart
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      flexWrap: 'wrap',
                      gap: 6,
                    }}
                  >
                    {extra > 0 && (
                      <>
                        <span className="score-chip" style={CHIP_STYLE}>
                          +{totalScore} Score
                        </span>
                        <span className="mult-chip" style={CHIP_STYLE}>
                          +{totalMult} Mult
                        </span>
                      </>
                    )}
                    <span
                      className="font-display"
                      style={{
                        fontSize: '0.8125rem',
                        color: extra > 0 ? 'var(--gold)' : 'var(--text-main)',
                        minWidth: '3.25rem',
                        textAlign: 'right',
                      }}
                    >
                      Level {level}
                    </span>
                  </div>
                </div>
              );
            })}

          {tab === 'combos' &&
            COMBO_SPECS.map((combo) => (
              <div
                key={combo.id}
                className="pixel-surface"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) auto',
                  alignItems: 'center',
                  gap: 14,
                  padding: '10px 12px',
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <span className="font-display" style={{ fontSize: '0.8125rem', color: 'var(--text-main)' }}>
                    {combo.name}
                  </span>
                  <span style={{ fontSize: '1.0625rem', color: 'var(--text-muted)' }}>
                    {combo.rule}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {combo.scoreBonus !== undefined && (
                    <span className="score-chip" style={CHIP_STYLE}>
                      +{combo.scoreBonus} Score
                    </span>
                  )}
                  {combo.multBonus !== undefined && (
                    <span className="mult-chip" style={CHIP_STYLE}>
                      +{combo.multBonus} Mult
                    </span>
                  )}
                  {combo.multFactor !== undefined && (
                    <span
                      className="mult-chip"
                      style={{
                        ...CHIP_STYLE,
                        background: 'var(--pearl)',
                        color: '#190524',
                        boxShadow: 'inset 0 -3px 0 0 var(--pearl-dark)',
                        textShadow: 'none',
                      }}
                    >
                      ×{combo.multFactor} Mult
                    </span>
                  )}
                </div>
              </div>
            ))}

          {tab === 'editions' &&
            EDITION_SPECS.map((ed) => (
              <div
                key={ed.id}
                className="pixel-surface"
                style={{
                  display: 'grid',
                  gridTemplateColumns: '7.5rem minmax(0, 1fr) auto',
                  alignItems: 'center',
                  gap: 14,
                  padding: '12px 14px',
                  flexShrink: 0,
                }}
              >
                <div>
                  <span className={ed.tagClass} style={CHIP_STYLE}>
                    {ed.name}
                  </span>
                </div>

                <span style={{ fontSize: '1.0625rem', color: 'var(--text-muted)' }}>
                  {ed.note}
                </span>

                <span className={ed.chipClass} style={CHIP_STYLE}>
                  {ed.bonusText}
                </span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

export default HandbookModal;
