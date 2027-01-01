import { useCallback, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { evaluateHatAndRodEffects } from '../../expansion/bossUnlocks';
import type { FishFamily } from '../../types/game';
import {
  findMergeRecipe,
  V2_AMENDMENT_BY_ID,
  V2_BAIT_BY_ID,
  V2_CREW_BY_ID,
  V2_CURSE_BY_ID,
  V2_FAMILY_LABELS,
  V2_FAMILY_ORDER,
  V2_LOCATION_BY_ID,
  V2_LURE_BY_ID,
  V2_RELIC_BY_ID,
  V2_TACKLE_MOD_BY_ID,
  V2_TIDE_CHART_BY_ID,
} from '../content/registry';
import {
  canSocket,
  cleanseCursePrice,
  crewPrice,
  repairLinePrice,
} from '../engine/economy';
import { lureLimit, passive } from '../engine/rules';
import {
  collectBarks,
  FACTION_NAMES,
  NPCS,
  type NpcBark,
  type NpcBarkContext,
} from '../narrative/npcs';
import type {
  CrewId,
  CurseId,
  NpcId,
  RelicId,
  TackleModId,
  TackleModKind,
  V2BaitId,
} from '../types/ids';
import type { IceHoldFish, V2MetaProfile, V2RunState, V2ShopState } from '../types/state';
import type { ShopRightTab } from '../types/ui';
import { toNauticalCopy } from './nauticalCopy';
import { V2Sprite } from './V2Sprite';

const LURE_TARGET_BAITS = new Set<V2BaitId>(['polishing_cloth', 'forge_spark', 'corrupt_ichor']);

const MOD_KIND_LABELS: Record<TackleModKind, string> = {
  hook: 'Hook',
  sinker: 'Sinker',
  coating: 'Coating',
};

export interface ShopAndBenchViewProps {
  run: V2RunState;
  profile: V2MetaProfile;
  shop: V2ShopState;
  selectedLureId?: string | null;
  onSelectLure?: (instanceId: string | null) => void;
  onUseBait?: (slotIdx: number, targetInstanceId?: string) => void;
  onBuyOffer: (offerId: string) => void;
  onRecruitCrew: (crewId: CrewId) => void;
  onReroll: () => void;
  onSocketMod: (lureInstanceId: string, modId: TackleModId) => void;
  onUnsocketMod: (lureInstanceId: string, modIndex: number) => void;
  onMergeLures: (leftInstanceId: string, rightInstanceId: string) => void;
  onCleanseCurse: (curseId: CurseId) => void;
  onSellHoldFish: (uid: string) => void;
  onSellAllHold: () => void;
  onReleaseHoldFish: (uid: string) => void;
  onRepairLine: (amountPct: number) => void;
  onPrepayDebt: (amount: number) => void;
  onTakeLoan: () => void;
  onLeaveShop: () => void;
}

const TABS: readonly { id: ShopRightTab; label: string }[] = [
  { id: 'market', label: 'Market' },
  { id: 'tackle', label: 'Tackle Bench' },
  { id: 'tavern', label: 'Tavern Crew' },
  { id: 'ledger', label: 'Ledger' },
];

function formatPearls(count: number): string {
  return `${count} ${count === 1 ? 'Pearl' : 'Pearls'}`;
}

function selectRotatingNpcBark(
  npcId: NpcId,
  ctx: NpcBarkContext,
  seed: number,
): NpcBark | null {
  const pool = collectBarks(npcId, ctx);
  if (pool.length === 0) return null;
  const maxWeight = Math.max(...pool.map((p) => p.weight));
  const prioritized = maxWeight >= 3 ? pool.filter((p) => p.weight >= maxWeight) : pool;
  const idx = ((seed % prioritized.length) + prioritized.length) % prioritized.length;
  return prioritized[idx]?.bark ?? pool[0].bark;
}

export function ShopAndBenchView({
  run,
  profile,
  shop,
  selectedLureId: controlledSelectedLureId,
  onSelectLure,
  onUseBait,
  onBuyOffer,
  onRecruitCrew,
  onReroll,
  onSocketMod,
  onUnsocketMod,
  onMergeLures,
  onCleanseCurse,
  onSellHoldFish,
  onSellAllHold,
  onReleaseHoldFish,
  onRepairLine,
  onPrepayDebt,
  onTakeLoan,
  onLeaveShop,
}: ShopAndBenchViewProps) {
  const [rightTab, setRightTab] = useState<ShopRightTab>('market');
  const tabButtonRefs = useRef<Map<ShopRightTab, HTMLButtonElement | null>>(new Map());
  const [internalSelectedLureId, setInternalSelectedLureId] = useState<string | null>(
    run.lures[0]?.instanceId ?? null,
  );

  const handleTabKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TABS.length - 1;
    if (nextIdx < 0) return;
    e.preventDefault();
    const nextTab = TABS[nextIdx].id;
    setRightTab(nextTab);
    tabButtonRefs.current.get(nextTab)?.focus();
  };

  const activeSelectedLureId =
    controlledSelectedLureId !== undefined ? controlledSelectedLureId : internalSelectedLureId;
  const setSelectedLureId = (id: string | null) => {
    if (onSelectLure) onSelectLure(id);
    else setInternalSelectedLureId(id);
  };

  const usableLureSlots = lureLimit(run);
  const selectedLure =
    run.lures.slice(0, usableLureSlots).find((l) => l.instanceId === activeSelectedLureId) ??
    run.lures[0] ??
    null;

  const loc = V2_LOCATION_BY_ID[run.chart.selectedLocationId];
  const recruitedIds = useMemo(() => new Set(run.crew.map((c) => c.id)), [run.crew]);

  const barkCtx = useMemo<NpcBarkContext>(
    () => ({
      originId: run.rodId,
      hatId: run.equippedHatId,
      dread: run.narrative.dread,
      debtOwed: run.debt.principal,
      debtDue: run.debt.currentTideDue,
      money: run.money,
      lastRun: profile.lastRunSummary,
      flags: run.narrative.flags,
    }),
    [
      profile.lastRunSummary,
      run.debt.currentTideDue,
      run.debt.principal,
      run.equippedHatId,
      run.money,
      run.narrative.dread,
      run.narrative.flags,
      run.rodId,
    ],
  );

  const barkSeed = run.tide + shop.rerollsUsed;
  const marrowBark = useMemo(
    () => selectRotatingNpcBark('marrow', barkCtx, barkSeed),
    [barkCtx, barkSeed],
  );
  const finchBark = useMemo(
    () => selectRotatingNpcBark('finch', barkCtx, barkSeed + 1),
    [barkCtx, barkSeed],
  );
  const magsBark = useMemo(
    () => selectRotatingNpcBark('mags', barkCtx, barkSeed + 2),
    [barkCtx, barkSeed],
  );
  const oonaBark = useMemo(
    () => selectRotatingNpcBark('oona', barkCtx, barkSeed + 3),
    [barkCtx, barkSeed],
  );

  const benchTargetBaits = useMemo(
    () =>
      run.baits
        .map((baitId, slotIdx) => ({ baitId, slotIdx }))
        .filter((item) => LURE_TARGET_BAITS.has(item.baitId)),
    [run.baits],
  );

  // Detect valid Mythic merge pairs currently owned in run.lures
  const mergeCandidates = useMemo(() => {
    const pairs: {
      key: string;
      leftId: string;
      rightId: string;
      leftName: string;
      rightName: string;
      result: NonNullable<ReturnType<typeof findMergeRecipe>>;
    }[] = [];
    const seenResult = new Set<string>();
    for (let i = 0; i < run.lures.length; i++) {
      for (let j = i + 1; j < run.lures.length; j++) {
        const a = run.lures[i];
        const b = run.lures[j];
        const recipe = findMergeRecipe(a.id, b.id);
        if (recipe && !seenResult.has(recipe.id)) {
          seenResult.add(recipe.id);
          pairs.push({
            key: `${a.instanceId}-${b.instanceId}`,
            leftId: a.instanceId,
            rightId: b.instanceId,
            leftName: V2_LURE_BY_ID[a.id].name,
            rightName: V2_LURE_BY_ID[b.id].name,
            result: recipe,
          });
        }
      }
    }
    return pairs;
  }, [run.lures]);

  const canReroll = shop.freeRerolls > 0 || run.money >= shop.rerollCost;
  const lineMissing = run.line.maxDurability - run.line.durability;
  const repairCost = lineMissing > 0 ? repairLinePrice(run, Math.min(25, lineMissing)) : 0;
  const cleanseCost = cleanseCursePrice(run);
  const prepayAmount = Math.min(10, run.debt.principal, run.money);
  const marketMultPassive = passive(run, 'marketPriceMult', 1);
  const demandBonusPct = Math.round((loc.marketPriceMult - 1) * 100);

  const getHoldFishPayout = useCallback(
    (fish: IceHoldFish): number => {
      const gear = evaluateHatAndRodEffects({
        hatId: run.equippedHatId,
        relicRodId: run.activeRelicRodId,
        family: fish.family as FishFamily,
        rarity: fish.rarity,
        edition: fish.edition,
        weightKg: fish.weightKg,
        money: run.money,
        sweetStreak: 0,
        castIndexInBlind: 0,
        totalCastsThisBlind: run.maxCasts,
      });
      return Math.round(
        fish.baseSellPrice *
          gear.sellValueMult *
          marketMultPassive *
          (loc.marketDemandFamily === fish.family ? loc.marketPriceMult : 1) *
          (fish.icePacked ? 1.25 : 1),
      );
    },
    [
      loc.marketDemandFamily,
      loc.marketPriceMult,
      marketMultPassive,
      run.activeRelicRodId,
      run.equippedHatId,
      run.maxCasts,
      run.money,
    ],
  );

  const totalHoldValue = run.iceHold.reduce((s, f) => s + getHoldFishPayout(f), 0);

  return (
    <div className="v2-shop-view" data-testid="v2-shop-view">
      {/* Left Column: Tackle Shop */}
      <section className="v2-panel v2-shop-col" aria-label="Tackle shop">
        <div className="v2-shop-header">
          <div className="v2-display v2-gold" style={{ fontSize: 'var(--fh-m)' }}>
            {shop.isDrydock ? 'Harbor Outpost' : "Marrow's Tackle"}
          </div>

          <button
            type="button"
            className="v2-btn v2-btn-sm"
            disabled={!canReroll}
            onClick={onReroll}
            data-testid="btn-shop-reroll"
          >
            {shop.freeRerolls > 0
              ? `Reroll (Free ${shop.freeRerolls})`
              : `Reroll $${shop.rerollCost}`}
          </button>
        </div>

        {marrowBark && (
          <div className="v2-npc-bark">
            <V2Sprite id={NPCS.marrow.spriteId} size={48} alt={NPCS.marrow.name} />
            <span>“{marrowBark.text}”</span>
          </div>
        )}

        <div className="v2-scroll v2-offer-grid">
          {shop.offers.map((offer) => {
            const affordable = run.money >= offer.price;
            const modDef =
              offer.kind === 'mod' ? V2_TACKLE_MOD_BY_ID[offer.refId as TackleModId] : null;
            const slotFullLabel =
              offer.kind === 'lure' && run.lures.length >= usableLureSlots
                ? 'Lures Full'
                : offer.kind === 'bait' && run.baits.length >= run.baitSlots
                  ? 'Baits Full'
                  : offer.kind === 'relic' &&
                      (run.relics.length >= 6 || run.relics.includes(offer.refId as RelicId))
                    ? 'Relics Full'
                    : offer.kind === 'chart' &&
                        (run.familyLevels[V2_TIDE_CHART_BY_ID[offer.refId]?.family] ?? 1) >= 6
                      ? 'Max Lv'
                      : null;
            return (
              <div
                key={offer.offerId}
                className={`v2-offer-card ${offer.sold ? 'sold' : ''}`}
                data-testid={`shop-offer-${offer.offerId}`}
              >
                <div className="v2-offer-top">
                  <V2Sprite
                    id={offer.refId}
                    size={48}
                    edition={offer.edition}
                    alt={offer.name}
                  />
                  <div style={{ minWidth: 0, flex: '1 1 0' }}>
                    <div
                      className="v2-display"
                      style={{
                        fontSize: 'var(--fh-s)',
                        color: `var(--rarity-${offer.rarity})`,
                      }}
                    >
                      {offer.name}
                    </div>
                    <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', marginTop: '0.1rem' }}>
                      {modDef && <span className="v2-tag">{MOD_KIND_LABELS[modDef.kind]}</span>}
                      {offer.isCursed && <span className="v2-tag v2-tag-cursed">Cursed</span>}
                    </div>
                  </div>
                </div>

                <div className="v2-offer-desc">{toNauticalCopy(offer.shortDesc)}</div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="v2-btn v2-btn-sm"
                    disabled={offer.sold || !affordable || Boolean(slotFullLabel)}
                    onClick={() => onBuyOffer(offer.offerId)}
                    title={slotFullLabel ? `${slotFullLabel}: free a slot first` : undefined}
                  >
                    {offer.sold ? 'Sold' : slotFullLabel ?? `Buy $${offer.price}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="v2-shop-actions">
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {lineMissing > 0 && (
              <button
                type="button"
                className="v2-btn v2-btn-sm"
                disabled={run.money < repairCost}
                onClick={() => onRepairLine(25)}
                title={`Repair +25% line durability for $${repairCost}`}
              >
                Repair Line (${repairCost})
              </button>
            )}

            {run.debt.principal > 0 && !shop.prepaidDebtThisVisit && (
              <button
                type="button"
                className="v2-btn v2-btn-sm"
                disabled={prepayAmount <= 0}
                onClick={() => onPrepayDebt(prepayAmount)}
                title="Prepay Syndicate principal now to ease upcoming Debt Audits"
              >
                Prepay Debt (${prepayAmount})
              </button>
            )}

            {!run.debt.loanTakenThisTide && (
              <button
                type="button"
                className="v2-btn v2-btn-sm v2-btn-ghost-danger"
                onClick={onTakeLoan}
                title="Borrow +$15 cash now; adds +$25 principal and +8 Dread"
              >
                Loan Shark (+$15)
              </button>
            )}
          </div>

          <button
            type="button"
            className="v2-btn v2-btn-primary"
            onClick={onLeaveShop}
            data-testid="btn-next-tide"
          >
            Next Tide
          </button>
        </div>
      </section>

      {/* Right Column: Market / Tackle Bench / Tavern Crew / Ledger */}
      <section className="v2-panel v2-shop-col" aria-label="Harbor services">
        <div className="v2-tabs" role="tablist" aria-label="Harbor service tabs">
          {TABS.map((tab, idx) => (
            <button
              key={tab.id}
              ref={(el) => {
                if (el) tabButtonRefs.current.set(tab.id, el);
                else tabButtonRefs.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              aria-selected={rightTab === tab.id}
              tabIndex={rightTab === tab.id ? 0 : -1}
              className={`v2-tab-btn ${rightTab === tab.id ? 'active' : ''}`}
              onClick={() => setRightTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              data-testid={`shop-tab-${tab.id}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* MARKET TAB */}
        {rightTab === 'market' && (
          <div className="v2-scroll v2-tab-body">
            {finchBark && (
              <div className="v2-npc-bark">
                <V2Sprite id={NPCS.finch.spriteId} size={48} alt={NPCS.finch.name} />
                <span>
                  <strong className="v2-teal">{NPCS.finch.name}: </strong>“{finchBark.text}”
                </span>
              </div>
            )}

            <div className="v2-list-row">
              <div>
                <div className="v2-display" style={{ fontSize: 'var(--fh-s)', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span>{loc.name} Demand</span>
                  {demandBonusPct > 0 && (
                    <span className="v2-tag v2-tag-evolved">
                      High Demand (+{demandBonusPct}%)
                    </span>
                  )}
                </div>
                <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                  {V2_FAMILY_LABELS[loc.marketDemandFamily]} (×{loc.marketPriceMult.toFixed(2)})
                </div>
              </div>
              {run.iceHold.length > 0 && (
                <button
                  type="button"
                  className="v2-btn v2-btn-sm"
                  onClick={onSellAllHold}
                >
                  Sell All (${totalHoldValue})
                </button>
              )}
            </div>

            {run.iceHold.length === 0 ? (
              <div className="v2-well" style={{ padding: '0.8rem', color: 'var(--v2-ink-muted)' }}>
                Pack fish after clearing waters to sell them here for extra cash or release them
                for -5 Dread (+1 Pearl for Mythics).
              </div>
            ) : (
              run.iceHold.map((fish) => {
                const realPayout = getHoldFishPayout(fish);
                const isHighDemand = fish.family === loc.marketDemandFamily && demandBonusPct > 0;
                return (
                  <div key={fish.uid} className="v2-list-row">
                    <div className="v2-list-main">
                      <V2Sprite id={fish.speciesId} size={48} edition={fish.edition} alt={fish.name} />
                      <div style={{ minWidth: 0 }}>
                        <div
                          className="v2-display"
                          style={{
                            fontSize: 'var(--fh-s)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span>{fish.name}</span>
                          {isHighDemand && (
                            <span className="v2-tag v2-tag-evolved">
                              High Demand (+{demandBonusPct}%)
                            </span>
                          )}
                          {fish.icePacked && <span className="v2-tag v2-tag-parry">Ice +25%</span>}
                        </div>
                        <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                          {fish.weightKg.toFixed(1)} kg, {V2_FAMILY_LABELS[fish.family]}
                        </div>
                      </div>
                    </div>
                    <div className="v2-list-actions">
                      <button
                        type="button"
                        className="v2-btn v2-btn-sm"
                        onClick={() => onSellHoldFish(fish.uid)}
                      >
                        Sell ${realPayout}
                      </button>
                      <button
                        type="button"
                        className="v2-btn v2-btn-sm v2-btn-ghost"
                        onClick={() => onReleaseHoldFish(fish.uid)}
                        title="Release (-5 Dread; +1 Pearl for Mythics)"
                      >
                        {fish.rarity === 'mythic' ? 'Release (+1 Pearl)' : 'Release (-5 Dread)'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TACKLE BENCH TAB */}
        {rightTab === 'tackle' && (
          <div className="v2-scroll v2-tab-body">
            {oonaBark && (
              <div className="v2-npc-bark">
                <V2Sprite id={NPCS.oona.spriteId} size={48} alt={NPCS.oona.name} />
                <span>
                  <strong className="v2-pearl">{NPCS.oona.name}: </strong>“{oonaBark.text}”
                </span>
              </div>
            )}

            {/* 1. Socket / Unsocket Mods */}
            <div className="v2-display v2-teal" style={{ fontSize: 'var(--fh-s)' }}>
              Socket Tackle Mods
            </div>
            {run.lures.length === 0 ? (
              <div className="v2-well" style={{ padding: '0.5rem', color: 'var(--v2-ink-dim)' }}>
                Own a Lure to socket Hooks, Sinkers, and Coatings.
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                  {run.lures.map((lure) => {
                    const def = V2_LURE_BY_ID[lure.id];
                    const active = selectedLure?.instanceId === lure.instanceId;
                    return (
                      <button
                        key={lure.instanceId}
                        type="button"
                        className={`v2-btn v2-btn-sm ${active ? 'v2-btn-active' : 'v2-btn-ghost'}`}
                        onClick={() => setSelectedLureId(lure.instanceId)}
                      >
                        <V2Sprite id={lure.id} size={32} />
                        {def.name} ({lure.sockets.length}/{lure.maxSockets})
                      </button>
                    );
                  })}
                </div>

                {selectedLure && (
                  <div
                    className="v2-list-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.32rem' }}
                  >
                    <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                      Installed on {V2_LURE_BY_ID[selectedLure.id].name} (1 Hook, 1 Sinker, 1 Coating max):
                    </div>
                    <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                      {selectedLure.sockets.length === 0 ? (
                        <span className="v2-dim" style={{ fontSize: 'var(--fs-s)' }}>
                          No mods installed
                        </span>
                      ) : (
                        selectedLure.sockets.map((modId, idx) => {
                          const mod = V2_TACKLE_MOD_BY_ID[modId];
                          return (
                            <button
                              key={`${modId}-${idx}`}
                              type="button"
                              className="v2-btn v2-btn-sm v2-btn-ghost"
                              onClick={() => onUnsocketMod(selectedLure.instanceId, idx)}
                              title={toNauticalCopy(
                                `${MOD_KIND_LABELS[mod.kind]}: ${mod.shortDesc}. Click to unsocket`,
                              )}
                            >
                              <V2Sprite id={modId} size={16} />
                              <span className="v2-teal">{MOD_KIND_LABELS[mod.kind]}:</span>{' '}
                              {mod.name} (Remove)
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {selectedLure && benchTargetBaits.length > 0 && onUseBait && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                    {benchTargetBaits.map(({ baitId, slotIdx }) => {
                      const bait = V2_BAIT_BY_ID[baitId];
                      return (
                        <div key={`${baitId}-${slotIdx}`} className="v2-list-row">
                          <div className="v2-list-main">
                            <V2Sprite id={baitId} size={48} alt={bait.name} />
                            <div>
                              <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                                {bait.name}
                              </div>
                              <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                                {toNauticalCopy(bait.shortDesc)}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="v2-btn v2-btn-sm"
                            disabled={selectedLure.rusted}
                            onClick={() => onUseBait(slotIdx, selectedLure.instanceId)}
                            title={`Apply ${bait.name} to ${V2_LURE_BY_ID[selectedLure.id].name}`}
                          >
                            Apply
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {run.looseMods.length > 0 && selectedLure && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                    {run.looseMods.map((modId, idx) => {
                      const mod = V2_TACKLE_MOD_BY_ID[modId];
                      const hasRoom = selectedLure.sockets.length < selectedLure.maxSockets;
                      const socketAllowed = canSocket(selectedLure, modId);
                      const kindLabel = MOD_KIND_LABELS[mod.kind];
                      const blockLabel = !hasRoom
                        ? 'Full'
                        : !socketAllowed
                          ? `Has ${kindLabel}`
                          : null;
                      return (
                        <div key={`${modId}-${idx}`} className="v2-list-row">
                          <div className="v2-list-main">
                            <V2Sprite id={modId} size={48} alt={mod.name} />
                            <div>
                              <div
                                className="v2-display"
                                style={{
                                  fontSize: 'var(--fh-s)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                }}
                              >
                                <span>{mod.name}</span>
                                <span className="v2-tag">{kindLabel}</span>
                              </div>
                              <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                                {toNauticalCopy(mod.shortDesc)}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="v2-btn v2-btn-sm"
                            disabled={!socketAllowed}
                            onClick={() => onSocketMod(selectedLure.instanceId, modId)}
                            title={
                              !hasRoom
                                ? 'All mod sockets on this lure are full'
                                : !socketAllowed
                                  ? `This lure already has a ${kindLabel} mod installed`
                                  : `Socket ${kindLabel} mod onto ${V2_LURE_BY_ID[selectedLure.id].name}`
                            }
                          >
                            {blockLabel ?? 'Socket'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* 2. Merge Evolved Lures */}
            <div className="v2-display v2-gold" style={{ fontSize: 'var(--fh-s)', marginTop: '0.2rem' }}>
              Merge Evolved Lures
            </div>
            {mergeCandidates.length === 0 ? (
              <div
                className="v2-well"
                style={{ padding: '0.45rem', color: 'var(--v2-ink-dim)', fontSize: 'var(--fs-s)' }}
              >
                Hold a matching pair of Lures to fuse them into a Mythic Evolved Lure using Pearls.
              </div>
            ) : (
              mergeCandidates.map((pair) => {
                const pearlCost = pair.result.mergePearlCost ?? 3;
                return (
                  <div key={pair.key} className="v2-list-row">
                    <div className="v2-list-main">
                      <V2Sprite id={pair.result.id} size={48} alt={pair.result.name} />
                      <div>
                        <div className="v2-display v2-gold" style={{ fontSize: 'var(--fh-s)' }}>
                          {pair.result.name}
                        </div>
                        <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                          {pair.leftName} + {pair.rightName}: {toNauticalCopy(pair.result.shortDesc)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="v2-btn v2-btn-sm"
                      disabled={run.pearls < pearlCost}
                      onClick={() => onMergeLures(pair.leftId, pair.rightId)}
                    >
                      Merge ({formatPearls(pearlCost)})
                    </button>
                  </div>
                );
              })
            )}

            {/* 3. Cleanse Curses */}
            <div
              className="v2-display v2-crimson"
              style={{ fontSize: 'var(--fh-s)', marginTop: '0.2rem' }}
            >
              Cleanse Curses
            </div>
            {run.curses.length === 0 ? (
              <div
                className="v2-well"
                style={{ padding: '0.45rem', color: 'var(--v2-ink-dim)', fontSize: 'var(--fs-s)' }}
              >
                No active curses on your vessel.
              </div>
            ) : (
              run.curses.map((curseId) => {
                const curse = V2_CURSE_BY_ID[curseId];
                return (
                  <div key={curseId} className="v2-list-row">
                    <div className="v2-list-main">
                      <V2Sprite id={curseId} size={48} alt={curse.name} />
                      <div>
                        <div className="v2-display v2-crimson" style={{ fontSize: 'var(--fh-s)' }}>
                          {curse.name}
                        </div>
                        <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                          {toNauticalCopy(curse.shortDesc)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="v2-btn v2-btn-sm v2-btn-ghost-danger"
                      disabled={run.money < cleanseCost}
                      onClick={() => onCleanseCurse(curseId)}
                      title={`Cleanse ${curse.name} for $${cleanseCost}`}
                    >
                      Cleanse (${cleanseCost})
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAVERN CREW TAB */}
        {rightTab === 'tavern' && (
          <div className="v2-scroll v2-tab-body">
            {magsBark && (
              <div className="v2-npc-bark">
                <V2Sprite id={NPCS.mags.spriteId} size={48} alt={NPCS.mags.name} />
                <span>
                  <strong className="v2-gold">{NPCS.mags.name}: </strong>“{magsBark.text}”
                </span>
              </div>
            )}

            {shop.crewOffers.length === 0 ? (
              <div className="v2-well" style={{ padding: '0.7rem', color: 'var(--v2-ink-muted)' }}>
                No crew available at this port.
              </div>
            ) : (
              shop.crewOffers.map((crewId) => {
                const crew = V2_CREW_BY_ID[crewId];
                const hireCost = crewPrice(run, crewId);
                const alreadyHired = recruitedIds.has(crewId);
                const pairOnBoard = recruitedIds.has(crew.pairWithId);
                const fullCrew = run.crew.length >= run.crewSlots;
                const canHire = !alreadyHired && !fullCrew && run.money >= hireCost;

                return (
                  <div key={crewId} className="v2-list-row" style={{ alignItems: 'flex-start' }}>
                    <div className="v2-list-main" style={{ alignItems: 'flex-start' }}>
                      <V2Sprite id={crewId} size={48} alt={crew.name} />
                      <div>
                        <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                          {crew.name}{' '}
                          <span className="v2-dim" style={{ fontSize: 'var(--fs-s)', fontWeight: 400 }}>
                            ({crew.station})
                          </span>
                        </div>
                        <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                          {toNauticalCopy(crew.shortDesc)}
                        </div>
                        <div className="v2-teal" style={{ fontSize: 'var(--fs-s)' }}>
                          Active ({crew.activeName}): {toNauticalCopy(crew.activeDesc)}
                        </div>
                        <div
                          className={pairOnBoard ? 'v2-gold' : 'v2-dim'}
                          style={{ fontSize: 'var(--fs-s)' }}
                        >
                          {toNauticalCopy(crew.pairBonusDesc)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="v2-btn v2-btn-sm"
                      disabled={!canHire}
                      onClick={() => onRecruitCrew(crewId)}
                    >
                      {alreadyHired ? 'Hired' : fullCrew ? 'Full' : `Hire $${hireCost}`}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* LEDGER TAB */}
        {rightTab === 'ledger' && (
          <div className="v2-scroll v2-tab-body">
            {run.debt.bloodLienActive && (
              <div className="v2-list-row">
                <div className="v2-display v2-crimson" style={{ fontSize: 'var(--fh-s)' }}>
                  Syndicate Blood Lien Active
                </div>
                <span className="v2-tag v2-tag-cursed">Blood Lien</span>
              </div>
            )}

            <div className="v2-display v2-muted" style={{ fontSize: 'var(--fh-s)' }}>
              Faction Standing
            </div>
            <div className="v2-grid-3">
              {(['syndicate', 'smugglers', 'choir'] as const).map((fac) => (
                <div key={fac} className="v2-res-cell">
                  <span className="v2-res-label">{FACTION_NAMES[fac]}</span>
                  <span className="v2-res-val">
                    {run.narrative.factionStanding[fac] > 0
                      ? `+${run.narrative.factionStanding[fac]}`
                      : run.narrative.factionStanding[fac]}
                  </span>
                </div>
              ))}
            </div>

            {run.narrative.amendments.length > 0 && (
              <>
                <div className="v2-display v2-crimson" style={{ fontSize: 'var(--fh-s)' }}>
                  Signed Amendments
                </div>
                {run.narrative.amendments.map((amId) => {
                  const am = V2_AMENDMENT_BY_ID[amId];
                  return (
                    <div key={amId} className="v2-list-row">
                      <div>
                        <div className="v2-display v2-crimson" style={{ fontSize: 'var(--fh-s)' }}>
                          {am.name}
                        </div>
                        <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                          {toNauticalCopy(am.shortDesc)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            {run.relics.length > 0 && (
              <>
                <div className="v2-display v2-teal" style={{ fontSize: 'var(--fh-s)' }}>
                  Active Relics
                </div>
                {run.relics.map((relId) => {
                  const rel = V2_RELIC_BY_ID[relId];
                  return (
                    <div key={relId} className="v2-list-row">
                      <div className="v2-list-main">
                        <V2Sprite id={relId} size={48} alt={rel.name} />
                        <div>
                          <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                            {rel.name}
                          </div>
                          <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                            {toNauticalCopy(rel.shortDesc)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            <div className="v2-display v2-muted" style={{ fontSize: 'var(--fh-s)' }}>
              Tide Chart Levels
            </div>
            <div className="v2-grid-2">
              {V2_FAMILY_ORDER.map((fam) => (
                <div
                  key={fam}
                  className="v2-res-cell"
                  style={{ flexDirection: 'row', justifyContent: 'space-between' }}
                >
                  <span className="v2-muted">{V2_FAMILY_LABELS[fam]}</span>
                  <span className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                    Lv {run.familyLevels[fam] ?? 1}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
