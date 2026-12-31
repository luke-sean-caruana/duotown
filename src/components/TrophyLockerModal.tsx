import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type {
  ExpansionMetaState,
  HatDef,
  HatId,
  RelicRodDef,
  RivalBossDef,
} from '../expansion/types';
import {
  HAT_LIST,
  RELIC_ROD_LIST,
  RIVAL_BOSS_BY_RULE,
} from '../expansion/bossUnlocks';
import { BOSS_RULE_BY_ID } from '../data/catalog';
import { RARITY_COLORS } from '../data/fish';
import { ExpansionSprite } from './ExpansionSprite';

export interface TrophyLockerModalProps {
  inRun?: boolean;
  expMeta: ExpansionMetaState;
  onSelectStartHat: (hatId: HatId | null) => void;
  onClose: () => void;
}

type LockerTab = 'hats' | 'rods' | 'bosses';

const CARD_STYLE: CSSProperties = {
  padding: '10px 12px',
  display: 'flex',
  gap: 12,
  alignItems: 'flex-start',
};

const CARD_BODY_STYLE: CSSProperties = {
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 4,
  fontSize: '1.0625rem',
  color: 'var(--text-main)',
};

const CARD_HEADING_STYLE: CSSProperties = {
  width: '100%',
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: '2px 8px',
};

function GearCard({
  gear,
  unlocked,
  lockedName,
  selected = false,
  children,
}: {
  gear: HatDef | RelicRodDef;
  unlocked: boolean;
  lockedName: string;
  selected?: boolean;
  /** Shown only once the gear is unlocked. */
  children?: ReactNode;
}) {
  const bossRule = BOSS_RULE_BY_ID[gear.bossRuleId];
  const rival = RIVAL_BOSS_BY_RULE[gear.bossRuleId];

  return (
    <div
      className="pixel-surface"
      style={{ ...CARD_STYLE, borderColor: selected ? 'var(--gold)' : undefined }}
    >
      <div
        style={{
          flexShrink: 0,
          filter: unlocked ? undefined : 'brightness(0) invert(0.55)',
        }}
      >
        <ExpansionSprite id={gear.id} size={52} alt={unlocked ? gear.name : lockedName} />
      </div>
      <div style={CARD_BODY_STYLE}>
        <div style={CARD_HEADING_STYLE}>
          <span className="font-display" style={{ fontSize: '0.8125rem' }}>
            {unlocked ? gear.name : lockedName}
          </span>
          {unlocked && (
            <span style={{ color: RARITY_COLORS[gear.rarity], textTransform: 'capitalize' }}>
              {gear.rarity}
            </span>
          )}
        </div>
        {unlocked ? (
          <>
            <div style={{ color: 'var(--emerald)' }}>{gear.upside}</div>
            <div style={{ color: '#ff9aa4' }}>{gear.tradeoff}</div>
            {children}
          </>
        ) : (
          <div style={{ color: 'var(--text-muted)' }}>
            Defeat {rival?.name ?? bossRule?.name ?? gear.bossRuleId} to unlock
          </div>
        )}
      </div>
    </div>
  );
}

export function TrophyLockerModal({
  inRun,
  expMeta,
  onSelectStartHat,
  onClose,
}: TrophyLockerModalProps) {
  const [activeTab, setActiveTab] = useState<LockerTab>('hats');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const rivalBosses: RivalBossDef[] = Object.values(RIVAL_BOSS_BY_RULE);
  const unlockedHatSet = new Set(expMeta.unlockedHats);
  const unlockedRodSet = new Set(expMeta.unlockedRelicRods);
  const defeatedBossSet = new Set(expMeta.defeatedBosses);

  const tabs: { id: LockerTab; label: string }[] = [
    { id: 'hats', label: `Boss Hats (${expMeta.unlockedHats.length}/${HAT_LIST.length})` },
    { id: 'rods', label: `Relic Rods (${expMeta.unlockedRelicRods.length}/${RELIC_ROD_LIST.length})` },
    { id: 'bosses', label: `Rival Bosses (${expMeta.defeatedBosses.length}/${rivalBosses.length})` },
  ];

  const note =
    activeTab === 'hats' && inRun
      ? 'Your starting hat applies to your next run'
      : activeTab === 'rods' && unlockedRodSet.size > 0
        ? 'Unlocked rods can appear in the shop'
        : null;

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Trophy Locker"
    >
      <div
        className="pixel-panel-warm"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(61rem, 95vw)',
          maxHeight: '90vh',
          padding: '14px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <h2
            className="font-display"
            style={{ fontSize: '1.125rem', color: 'var(--gold)' }}
          >
            Trophy Locker
          </h2>
          <button
            type="button"
            className="pixel-btn"
            onClick={onClose}
            aria-label="Close trophy locker"
            style={{ padding: '6px 12px', fontSize: '0.75rem' }}
          >
            X
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className="pixel-btn"
                aria-pressed={active}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '8px 14px',
                  fontSize: '0.75rem',
                  color: active ? 'var(--gold)' : 'var(--text-main)',
                  borderColor: active ? 'var(--gold)' : undefined,
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {note && (
          <div style={{ color: '#f4e6d4', fontSize: '1.125rem', flexShrink: 0 }}>{note}</div>
        )}

        <div
          className="pixel-scroll"
          style={{
            minHeight: 0,
            padding: 4,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 22rem), 1fr))',
            gap: 10,
          }}
        >
          {activeTab === 'hats' &&
            HAT_LIST.map((hat: HatDef) => {
              const isUnlocked = unlockedHatSet.has(hat.id);
              const isEquipped = expMeta.equippedStartHat === hat.id;
              return (
                <GearCard
                  key={hat.id}
                  gear={hat}
                  unlocked={isUnlocked}
                  lockedName="Locked hat"
                  selected={isEquipped}
                >
                  <button
                    type="button"
                    className="pixel-btn"
                    aria-label={`${isEquipped ? 'Unequip' : 'Equip'} ${hat.name}`}
                    onClick={() => onSelectStartHat(isEquipped ? null : hat.id)}
                    style={{
                      minWidth: '6.5rem',
                      marginTop: 4,
                      padding: '5px 10px',
                      fontSize: '0.75rem',
                    }}
                  >
                    {isEquipped ? 'Unequip' : 'Equip'}
                  </button>
                </GearCard>
              );
            })}

          {activeTab === 'rods' &&
            RELIC_ROD_LIST.map((rod: RelicRodDef) => (
              <GearCard
                key={rod.id}
                gear={rod}
                unlocked={unlockedRodSet.has(rod.id)}
                lockedName="Locked relic rod"
              />
            ))}

          {activeTab === 'bosses' &&
            rivalBosses.map((boss) => {
              const isDefeated = defeatedBossSet.has(boss.bossRuleId);
              const bossRule = BOSS_RULE_BY_ID[boss.bossRuleId];
              return (
                <div key={boss.bossRuleId} className="pixel-surface" style={CARD_STYLE}>
                  <div
                    style={{
                      flexShrink: 0,
                      filter: isDefeated ? undefined : 'grayscale(1) brightness(0.75)',
                    }}
                  >
                    <ExpansionSprite id={boss.portraitId} size={60} alt={boss.name} />
                  </div>
                  <div style={CARD_BODY_STYLE}>
                    <div style={CARD_HEADING_STYLE}>
                      <span className="font-display" style={{ fontSize: '0.8125rem' }}>
                        {boss.name}
                      </span>
                      {isDefeated && (
                        <span style={{ color: 'var(--emerald)' }}>Defeated</span>
                      )}
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>{boss.title}</div>
                    {bossRule && <div>Boss rule: {bossRule.name}</div>}
                    {isDefeated && (
                      <p style={{ color: 'var(--text-muted)' }}>&ldquo;{boss.taunt}&rdquo;</p>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

export default TrophyLockerModal;
