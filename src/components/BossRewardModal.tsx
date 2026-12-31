import type { HatId, PendingBossReward, RelicRodId } from '../expansion/types';
import {
  HAT_BY_ID,
  RELIC_ROD_BY_ID,
  RIVAL_BOSS_BY_RULE,
} from '../expansion/bossUnlocks';
import { BOSS_RULE_BY_ID } from '../data/catalog';
import { PixelSprite } from './PixelSprite';
import { ExpansionSprite } from './ExpansionSprite';

export interface BossRewardModalProps {
  reward: PendingBossReward;
  currentHatId: HatId | null;
  currentRelicRodId: RelicRodId | null;
  onEquipHat: () => void;
  onEquipRelicRod?: () => void;
  onBankReward: () => void;
}

export function BossRewardModal({
  reward,
  currentHatId,
  currentRelicRodId,
  onEquipHat,
  onEquipRelicRod,
  onBankReward,
}: BossRewardModalProps) {
  const boss = RIVAL_BOSS_BY_RULE[reward.bossRuleId];
  const bossRule = BOSS_RULE_BY_ID[reward.bossRuleId];
  const hat = HAT_BY_ID[reward.hatId];
  const relicRod = reward.relicRodId ? RELIC_ROD_BY_ID[reward.relicRodId] : null;
  const currentHat = currentHatId ? HAT_BY_ID[currentHatId] : null;
  const currentRelicRod = currentRelicRodId
    ? RELIC_ROD_BY_ID[currentRelicRodId]
    : null;
  const hasNewUnlock = reward.isNewHatUnlock || reward.isNewRodUnlock;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Rival Boss Trophy Chest"
    >
      <div
        className="pixel-panel-warm anim-banner-in"
        style={{
          width: 'min(780px, 94vw)',
          maxHeight: '90vh',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          overflow: 'hidden',
        }}
      >
        {/* Boss Victory Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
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
            <ExpansionSprite
              id={boss.portraitId}
              size={84}
              alt={boss.name}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <PixelSprite id="ui_trophy" size={20} />
              <span
                className="font-display"
                style={{ fontSize: 12, color: 'var(--gold)' }}
              >
                Rival Defeated
              </span>
              {hasNewUnlock && (
                <span
                  className="font-display"
                  style={{
                    fontSize: 10,
                    padding: '2px 7px',
                    background: 'var(--emerald)',
                    color: '#062112',
                    border: '2px solid #070e16',
                  }}
                >
                  UNLOCKED FOR FUTURE RUNS
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <h2
                className="font-display"
                style={{ fontSize: 20, color: 'var(--text-main)' }}
              >
                {boss.name}
              </h2>
              <span style={{ fontSize: 19, color: '#e6d3bd' }}>
                {boss.title}
              </span>
            </div>

            <p style={{ fontSize: 18, color: '#d7bfa3' }}>
              {bossRule ? `${bossRule.name} broken.` : 'Rival outfished.'} Claim their trophy gear or bank the chest.
            </p>
          </div>
        </div>

        {/* Drop Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: relicRod ? '1fr 1fr' : '1fr',
            gap: 12,
          }}
        >
          {/* Boss Hat Card */}
          <div
            className="pixel-panel"
            style={{
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                <ExpansionSprite id={hat.id} size={56} alt={hat.name} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span
                  className="font-display"
                  style={{ fontSize: 10, color: 'var(--text-muted)' }}
                >
                  Boss Hat
                </span>
                <h3
                  className="font-display"
                  style={{ fontSize: 15, color: 'var(--text-main)' }}
                >
                  {hat.name}
                </h3>
                <div>
                  <span className={`rarity-badge rarity-${hat.rarity}`}>
                    {hat.rarity}
                  </span>
                </div>
              </div>
            </div>

            <div
              className="pixel-panel-deep"
              style={{
                padding: '9px 11px',
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
                flex: 1,
              }}
            >
              <div>
                <div
                  className="font-display"
                  style={{ fontSize: 10, color: 'var(--emerald)', marginBottom: 2 }}
                >
                  UPSIDE
                </div>
                <div style={{ fontSize: 18, color: '#d7ffe8' }}>{hat.upside}</div>
              </div>

              <div>
                <div
                  className="font-display"
                  style={{ fontSize: 10, color: '#ff7b7b', marginBottom: 2 }}
                >
                  TRADE-OFF
                </div>
                <div style={{ fontSize: 18, color: '#ffd9c7' }}>{hat.tradeoff}</div>
              </div>
            </div>

            {currentHat && currentHat.id !== hat.id && (
              <div style={{ fontSize: 16, color: '#ffae26' }}>
                Replaces {currentHat.name}
              </div>
            )}

            <button
              type="button"
              className="pixel-btn pixel-btn-primary"
              onClick={onEquipHat}
              style={{ width: '100%', padding: '10px 14px', fontSize: 12 }}
            >
              EQUIP HAT
            </button>
          </div>

          {/* Relic Rod Card (Optional) */}
          {relicRod && (
            <div
              className="pixel-panel"
              style={{
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                  <ExpansionSprite
                    id={relicRod.id}
                    size={56}
                    alt={relicRod.name}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span
                    className="font-display"
                    style={{ fontSize: 10, color: 'var(--text-muted)' }}
                  >
                    Relic Rod
                  </span>
                  <h3
                    className="font-display"
                    style={{ fontSize: 15, color: 'var(--text-main)' }}
                  >
                    {relicRod.name}
                  </h3>
                  <div>
                    <span className={`rarity-badge rarity-${relicRod.rarity}`}>
                      {relicRod.rarity}
                    </span>
                  </div>
                </div>
              </div>

              <div
                className="pixel-panel-deep"
                style={{
                  padding: '9px 11px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 7,
                  flex: 1,
                }}
              >
                <div>
                  <div
                    className="font-display"
                    style={{ fontSize: 10, color: 'var(--emerald)', marginBottom: 2 }}
                  >
                    UPSIDE
                  </div>
                  <div style={{ fontSize: 18, color: '#d7ffe8' }}>
                    {relicRod.upside}
                  </div>
                </div>

                <div>
                  <div
                    className="font-display"
                    style={{ fontSize: 10, color: '#ff7b7b', marginBottom: 2 }}
                  >
                    TRADE-OFF
                  </div>
                  <div style={{ fontSize: 18, color: '#ffd9c7' }}>
                    {relicRod.tradeoff}
                  </div>
                </div>
              </div>

              {currentRelicRod && currentRelicRod.id !== relicRod.id && (
                <div style={{ fontSize: 16, color: '#ffae26' }}>
                  Replaces {currentRelicRod.name}
                </div>
              )}

              <button
                type="button"
                className="pixel-btn pixel-btn-blue"
                onClick={onEquipRelicRod}
                disabled={!onEquipRelicRod}
                style={{ width: '100%', padding: '10px 14px', fontSize: 12 }}
              >
                EQUIP RELIC ROD
              </button>
            </div>
          )}
        </div>

        {/* Footer Action */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            paddingTop: 2,
          }}
        >
          <button
            type="button"
            className="pixel-btn pixel-btn-gold"
            onClick={onBankReward}
            style={{ padding: '10px 18px', fontSize: 12 }}
          >
            <PixelSprite id="ui_coin" size={16} />
            <span>BANK (+$8 &amp; +2 PEARLS)</span>
            <PixelSprite id="ui_pearl" size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default BossRewardModal;
