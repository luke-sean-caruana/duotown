import { useEffect, useState } from 'react';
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
import { PixelSprite } from './PixelSprite';
import { ExpansionSprite } from './ExpansionSprite';

export interface TrophyLockerModalProps {
  inRun?: boolean;
  expMeta: ExpansionMetaState;
  onSelectStartHat: (hatId: HatId | null) => void;
  onClose: () => void;
}

type LockerTab = 'hats' | 'rods' | 'bosses';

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
          width: 'min(980px, 95vw)',
          maxHeight: '88vh',
          padding: '14px 18px',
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
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <PixelSprite id="ui_trophy" size={24} />
            <h2
              className="font-display"
              style={{ fontSize: 18, color: 'var(--gold)' }}
            >
              Trophy Locker
            </h2>
          </div>

          <button
            type="button"
            className="pixel-btn pixel-btn-red"
            onClick={onClose}
            aria-label="Close trophy locker"
            style={{ padding: '6px 12px', fontSize: 12 }}
          >
            X
          </button>
        </div>

        {/* Tab Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`pixel-btn ${activeTab === 'hats' ? 'pixel-btn-gold' : ''}`}
            onClick={() => setActiveTab('hats')}
            style={{ padding: '8px 14px', fontSize: 12 }}
          >
            Boss Hats ({expMeta.unlockedHats.length}/{HAT_LIST.length})
          </button>

          <button
            type="button"
            className={`pixel-btn ${activeTab === 'rods' ? 'pixel-btn-gold' : ''}`}
            onClick={() => setActiveTab('rods')}
            style={{ padding: '8px 14px', fontSize: 12 }}
          >
            Relic Rods ({expMeta.unlockedRelicRods.length}/{RELIC_ROD_LIST.length})
          </button>

          <button
            type="button"
            className={`pixel-btn ${activeTab === 'bosses' ? 'pixel-btn-gold' : ''}`}
            onClick={() => setActiveTab('bosses')}
            style={{ padding: '8px 14px', fontSize: 12 }}
          >
            Rival Bosses ({expMeta.defeatedBosses.length}/{rivalBosses.length})
          </button>
        </div>

        {inRun && activeTab === 'hats' && (
          <div style={{ color: 'var(--gold)', fontSize: 18 }}>
            Starting hat applies to your next run
          </div>
        )}

        {/* Tab Content */}
        <div
          className="pixel-scroll"
          style={{
            minHeight: 0,
            paddingRight: 4,
          }}
        >
          {activeTab === 'hats' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 10,
              }}
            >
              {HAT_LIST.map((hat: HatDef) => {
                const isUnlocked = unlockedHatSet.has(hat.id);
                const isEquipped = expMeta.equippedStartHat === hat.id;
                const bossRule = BOSS_RULE_BY_ID[hat.bossRuleId];
                const rival = RIVAL_BOSS_BY_RULE[hat.bossRuleId];

                return (
                  <div
                    key={hat.id}
                    className="pixel-panel"
                    style={{
                      padding: '10px 12px',
                      display: 'flex',
                      gap: 12,
                      alignItems: 'flex-start',
                    }}
                  >
                    <div
                      className="pixel-panel-deep"
                      style={{
                        padding: 6,
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <div
                        style={
                          isUnlocked
                            ? undefined
                            : { filter: 'brightness(0.35)', opacity: 0.85 }
                        }
                      >
                        <ExpansionSprite
                          id={hat.id}
                          size={52}
                          alt={isUnlocked ? hat.name : 'Locked boss hat'}
                        />
                      </div>
                    </div>

                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span
                          className="font-display"
                          style={{
                            fontSize: 13,
                            color: isUnlocked ? 'var(--text-main)' : 'var(--text-muted)',
                          }}
                        >
                          {isUnlocked ? hat.name : 'Locked Hat'}
                        </span>

                        {isUnlocked ? (
                          <span className={`rarity-badge rarity-${hat.rarity}`}>
                            {hat.rarity}
                          </span>
                        ) : (
                          <span
                            className="font-display"
                            style={{ fontSize: 10, color: 'var(--text-dim)' }}
                          >
                            Locked
                          </span>
                        )}
                      </div>

                      {isUnlocked ? (
                        <>
                          <div style={{ fontSize: 17, color: 'var(--emerald)' }}>
                            <strong className="font-display" style={{ fontSize: 10, marginRight: 6 }}>
                              Upside
                            </strong>
                            {hat.upside}
                          </div>
                          <div style={{ fontSize: 17, color: '#ff8a80' }}>
                            <strong className="font-display" style={{ fontSize: 10, marginRight: 6 }}>
                              Trade-Off
                            </strong>
                            {hat.tradeoff}
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              marginTop: 2,
                            }}
                          >
                            {isEquipped ? (
                              <>
                                <span
                                  className="font-display"
                                  style={{ fontSize: 10, color: 'var(--gold)' }}
                                >
                                  Equipped
                                </span>
                                <button
                                  type="button"
                                  className="pixel-btn pixel-btn-red"
                                  onClick={() => onSelectStartHat(null)}
                                  style={{ padding: '5px 10px', fontSize: 10 }}
                                >
                                  Unequip
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="pixel-btn pixel-btn-primary"
                                onClick={() => onSelectStartHat(hat.id)}
                                style={{ padding: '5px 10px', fontSize: 10 }}
                              >
                                Equip For Runs
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <div style={{ fontSize: 17, color: 'var(--text-muted)' }}>
                          Defeat {rival ? rival.name : bossRule?.name ?? hat.bossRuleId}
                          {bossRule ? ` (${bossRule.name})` : ''} to unlock.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'rods' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 12,
              }}
            >
              {RELIC_ROD_LIST.map((rod: RelicRodDef) => {
                const isUnlocked = unlockedRodSet.has(rod.id);
                const bossRule = BOSS_RULE_BY_ID[rod.bossRuleId];
                const rival = RIVAL_BOSS_BY_RULE[rod.bossRuleId];

                return (
                  <div
                    key={rod.id}
                    className="pixel-panel"
                    style={{
                      padding: '12px 14px',
                      display: 'flex',
                      gap: 14,
                      alignItems: 'flex-start',
                    }}
                  >
                    <div
                      className="pixel-panel-deep"
                      style={{
                        padding: 6,
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <div
                        style={
                          isUnlocked
                            ? undefined
                            : { filter: 'brightness(0.35)', opacity: 0.85 }
                        }
                      >
                        <ExpansionSprite
                          id={rod.id}
                          size={58}
                          alt={isUnlocked ? rod.name : 'Locked relic rod'}
                        />
                      </div>
                    </div>

                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 7,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span
                          className="font-display"
                          style={{
                            fontSize: 14,
                            color: isUnlocked ? 'var(--text-main)' : 'var(--text-muted)',
                          }}
                        >
                          {isUnlocked ? rod.name : 'Locked Relic Rod'}
                        </span>

                        {isUnlocked ? (
                          <span className={`rarity-badge rarity-${rod.rarity}`}>
                            {rod.rarity}
                          </span>
                        ) : (
                          <span
                            className="font-display"
                            style={{ fontSize: 10, color: 'var(--text-dim)' }}
                          >
                            Locked
                          </span>
                        )}
                      </div>

                      {isUnlocked ? (
                        <>
                          <div style={{ fontSize: 18, color: 'var(--emerald)' }}>
                            <strong className="font-display" style={{ fontSize: 10, marginRight: 6 }}>
                              Upside
                            </strong>
                            {rod.upside}
                          </div>
                          <div style={{ fontSize: 18, color: '#ff8a80' }}>
                            <strong className="font-display" style={{ fontSize: 10, marginRight: 6 }}>
                              Trade-Off
                            </strong>
                            {rod.tradeoff}
                          </div>
                          <div
                            className="font-display"
                            style={{ fontSize: 10, color: 'var(--gold)', marginTop: 2 }}
                          >
                            Appears in Harbor Shop
                          </div>
                        </>
                      ) : (
                        <div style={{ fontSize: 18, color: 'var(--text-muted)' }}>
                          Defeat {rival ? rival.name : bossRule?.name ?? rod.bossRuleId}
                          {bossRule ? ` (${bossRule.name})` : ''} to unlock.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'bosses' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 10,
              }}
            >
              {rivalBosses.map((boss) => {
                const isDefeated = defeatedBossSet.has(boss.bossRuleId);
                const bossRule = BOSS_RULE_BY_ID[boss.bossRuleId];

                return (
                  <div
                    key={boss.bossRuleId}
                    className="pixel-panel"
                    style={{
                      padding: '10px 12px',
                      display: 'flex',
                      gap: 12,
                      alignItems: 'center',
                    }}
                  >
                    <div
                      className="pixel-panel-deep"
                      style={{
                        padding: 5,
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <div
                        style={
                          isDefeated
                            ? undefined
                            : { filter: 'brightness(0.35)', opacity: 0.85 }
                        }
                      >
                        <ExpansionSprite
                          id={boss.portraitId}
                          size={60}
                          alt={boss.name}
                        />
                      </div>
                    </div>

                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <span
                          className="font-display"
                          style={{ fontSize: 13, color: 'var(--text-main)' }}
                        >
                          {boss.name}
                        </span>

                        <span
                          className="font-display"
                          style={{
                            fontSize: 9,
                            padding: '2px 6px',
                            background: isDefeated ? 'var(--emerald)' : 'var(--bg-panel-deep)',
                            color: isDefeated ? '#062112' : 'var(--text-dim)',
                            border: '2px solid #070e16',
                          }}
                        >
                          {isDefeated ? 'Defeated' : 'Undefeated'}
                        </span>
                      </div>

                      <div style={{ fontSize: 17, color: 'var(--gold)' }}>
                        {boss.title}
                        {bossRule ? ` (${bossRule.name})` : ''}
                      </div>

                      <p
                        style={{
                          fontSize: 16,
                          color: 'var(--text-muted)',
                          lineHeight: 1.15,
                        }}
                      >
                        &ldquo;{boss.taunt}&rdquo;
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default TrophyLockerModal;
