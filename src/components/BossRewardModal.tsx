import type { ComponentProps } from 'react';
import type { HatId, PendingBossReward, RelicRodId } from '../expansion/types';
import type { Rarity } from '../types/game';
import {
  HAT_BY_ID,
  RELIC_ROD_BY_ID,
  RIVAL_BOSS_BY_RULE,
} from '../expansion/bossUnlocks';
import { RARITY_COLORS } from '../data/fish';
import { ExpansionSprite } from './ExpansionSprite';

export interface BossRewardModalProps {
  reward: PendingBossReward;
  currentHatId: HatId | null;
  currentRelicRodId: RelicRodId | null;
  onEquipHat: () => void;
  onEquipRelicRod?: () => void;
  onBankReward: () => void;
}

interface GearCardProps {
  spriteId: ComponentProps<typeof ExpansionSprite>['id'];
  name: string;
  kind: string;
  rarity: Rarity;
  upside: string;
  tradeoff: string;
  isNewUnlock: boolean;
  replacesName: string | null;
  primary?: boolean;
  onEquip?: () => void;
}

function GearCard({
  spriteId,
  name,
  kind,
  rarity,
  upside,
  tradeoff,
  isNewUnlock,
  replacesName,
  primary = false,
  onEquip,
}: GearCardProps) {
  return (
    <div
      className="pixel-surface"
      style={{
        padding: '0.875rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
        fontSize: '1.1875rem',
        lineHeight: 1.2,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div style={{ flexShrink: 0, lineHeight: 0 }}>
          <ExpansionSprite id={spriteId} size={56} />
        </div>
        <div style={{ minWidth: 0 }}>
          <h3
            className="font-display"
            style={{ fontSize: '1rem', color: 'var(--text-main)' }}
          >
            {name}
          </h3>
          <div style={{ color: RARITY_COLORS[rarity] }}>
            <span style={{ textTransform: 'capitalize' }}>{rarity}</span> {kind}
          </div>
        </div>
      </div>

      <div>
        <p style={{ color: 'var(--emerald)' }}>{upside}</p>
        <p style={{ color: '#ff9aa4' }}>{tradeoff}</p>
      </div>

      {(isNewUnlock || replacesName) && (
        <div style={{ color: 'var(--text-muted)' }}>
          {isNewUnlock && <p>Unlocked for future runs</p>}
          {replacesName && <p>Replaces {replacesName}</p>}
        </div>
      )}

      <button
        type="button"
        className={`pixel-btn${primary ? ' pixel-btn-primary' : ''}`}
        onClick={onEquip}
        disabled={!onEquip}
        style={{ width: '100%', marginTop: 'auto', fontSize: '0.8125rem' }}
      >
        Equip {kind}
      </button>
    </div>
  );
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
  const hat = HAT_BY_ID[reward.hatId];
  const relicRod = reward.relicRodId ? RELIC_ROD_BY_ID[reward.relicRodId] : null;
  const replacedHat =
    currentHatId && currentHatId !== hat.id ? HAT_BY_ID[currentHatId] : null;
  const replacedRod =
    relicRod && currentRelicRodId && currentRelicRodId !== relicRod.id
      ? RELIC_ROD_BY_ID[currentRelicRodId]
      : null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${boss.name} defeated`}
    >
      <div
        className="pixel-panel pixel-scroll anim-banner-in"
        style={{
          width: relicRod ? 'min(42rem, 94vw)' : 'min(26rem, 94vw)',
          maxHeight: '90vh',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <div style={{ flexShrink: 0, lineHeight: 0 }}>
            <ExpansionSprite id={boss.portraitId} size={72} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h2
              className="font-display"
              style={{
                fontSize: '1.25rem',
                color: 'var(--text-main)',
                lineHeight: 1.2,
              }}
            >
              {boss.name} defeated
            </h2>
            <p
              style={{
                marginTop: '0.3rem',
                fontSize: '1.25rem',
                color: 'var(--text-muted)',
              }}
            >
              Choose one reward
            </p>
          </div>
        </div>

        <div
          style={{
            flexShrink: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))',
            gap: '0.75rem',
          }}
        >
          <GearCard
            spriteId={hat.id}
            name={hat.name}
            kind="Hat"
            rarity={hat.rarity}
            upside={hat.upside}
            tradeoff={hat.tradeoff}
            isNewUnlock={reward.isNewHatUnlock}
            replacesName={replacedHat?.name ?? null}
            primary
            onEquip={onEquipHat}
          />
          {relicRod && (
            <GearCard
              spriteId={relicRod.id}
              name={relicRod.name}
              kind="Relic Rod"
              rarity={relicRod.rarity}
              upside={relicRod.upside}
              tradeoff={relicRod.tradeoff}
              isNewUnlock={Boolean(reward.isNewRodUnlock)}
              replacesName={replacedRod?.name ?? null}
              onEquip={onEquipRelicRod}
            />
          )}
        </div>

        <button
          type="button"
          className="pixel-btn"
          onClick={onBankReward}
          style={{ flexShrink: 0, width: '100%', fontSize: '0.8125rem' }}
        >
          Take $8 and 2 Pearls
        </button>
      </div>
    </div>
  );
}

export default BossRewardModal;
