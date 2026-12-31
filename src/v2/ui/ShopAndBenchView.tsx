import { useMemo, useState } from 'react';
import {
  findMergeRecipe,
  V2_AMENDMENT_BY_ID,
  V2_CREW_BY_ID,
  V2_CURSE_BY_ID,
  V2_FAMILY_LABELS,
  V2_FAMILY_ORDER,
  V2_LOCATION_BY_ID,
  V2_LURE_BY_ID,
  V2_RELIC_BY_ID,
  V2_TACKLE_MOD_BY_ID,
} from '../content/registry';
import { FACTION_NAMES, getNpcBark, NPCS } from '../narrative/npcs';
import type { CrewId, CurseId, TackleModId } from '../types/ids';
import type { V2MetaProfile, V2RunState, V2ShopState } from '../types/state';
import type { ShopRightTab } from '../types/ui';
import { V2Sprite } from './V2Sprite';

export interface ShopAndBenchViewProps {
  run: V2RunState;
  profile: V2MetaProfile;
  shop: V2ShopState;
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

export function ShopAndBenchView({
  run,
  profile,
  shop,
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
  const [selectedLureId, setSelectedLureId] = useState<string | null>(
    run.lures[0]?.instanceId ?? null,
  );

  const selectedLure =
    run.lures.find((l) => l.instanceId === selectedLureId) ?? run.lures[0] ?? null;

  const loc = V2_LOCATION_BY_ID[run.chart.selectedLocationId];
  const recruitedIds = useMemo(() => new Set(run.crew.map((c) => c.id)), [run.crew]);

  // Deterministic NPC bark from Old Marrow
  const marrowBark = useMemo(() => {
    const ctx = {
      originId: run.rodId,
      hatId: run.equippedHatId,
      dread: run.narrative.dread,
      debtOwed: run.debt.principal,
      debtDue: run.debt.currentTideDue,
      money: run.money,
      lastRun: profile.lastRunSummary,
      flags: run.narrative.flags,
    };
    return (
      (run.narrative.dreadTier >= 2 ? getNpcBark('marrow', ctx, 'dread') : null) ??
      getNpcBark('marrow', ctx, 'debt') ??
      getNpcBark('marrow', ctx, 'origin')
    );
  }, [
    profile.lastRunSummary,
    run.debt.currentTideDue,
    run.debt.principal,
    run.equippedHatId,
    run.money,
    run.narrative.dread,
    run.narrative.dreadTier,
    run.narrative.flags,
    run.rodId,
  ]);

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
  const prepayAmount = Math.min(10, run.debt.principal, run.money);
  const totalHoldValue = run.iceHold.reduce((s, f) => s + f.baseSellPrice, 0);

  return (
    <div className="v2-shop-view" data-testid="v2-shop-view">
      {/* Left Column: Tackle Shop */}
      <section className="v2-panel v2-shop-col" aria-label="Tackle shop">
        <div className="v2-shop-header">
          <div>
            <div className="v2-display v2-gold" style={{ fontSize: '0.86rem' }}>
              {shop.isDrydock ? 'Harbor Outpost' : "Marrow's Tackle"}
            </div>
            <div className="v2-muted" style={{ fontSize: '0.86rem' }}>
              Cash ${run.money}  Pearls {run.pearls}
            </div>
          </div>

          <button
            type="button"
            className="v2-btn v2-btn-sm"
            disabled={!canReroll}
            onClick={onReroll}
            data-testid="btn-shop-reroll"
          >
            {shop.freeRerolls > 0 ? `Reroll (Free ${shop.freeRerolls})` : `Reroll $${shop.rerollCost}`}
          </button>
        </div>

        {marrowBark && (
          <div className="v2-npc-bark">
            <V2Sprite id={NPCS.marrow.spriteId} size={28} alt={NPCS.marrow.name} />
            <span>“{marrowBark.text}”</span>
          </div>
        )}

        <div className="v2-scroll v2-offer-grid">
          {shop.offers.map((offer) => {
            const affordable = run.money >= offer.price;
            return (
              <div
                key={offer.offerId}
                className={`v2-offer-card ${offer.sold ? 'sold' : ''}`}
                data-testid={`shop-offer-${offer.offerId}`}
              >
                <div className="v2-offer-top">
                  <V2Sprite
                    id={offer.refId}
                    size={30}
                    edition={offer.edition}
                    alt={offer.name}
                  />
                  <div style={{ minWidth: 0, flex: '1 1 0' }}>
                    <div
                      className="v2-display"
                      style={{
                        fontSize: '0.66rem',
                        color: `var(--rarity-${offer.rarity})`,
                      }}
                    >
                      {offer.name}
                    </div>
                    {offer.isCursed && <span className="v2-tag v2-tag-cursed">Cursed</span>}
                  </div>
                </div>

                <div className="v2-offer-desc">{offer.shortDesc}</div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className={`v2-btn v2-btn-sm ${!offer.sold && affordable ? 'v2-btn-gold' : ''}`}
                    disabled={offer.sold || !affordable}
                    onClick={() => onBuyOffer(offer.offerId)}
                  >
                    {offer.sold ? 'Sold' : `Buy $${offer.price}`}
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
                disabled={run.money < 3}
                onClick={() => onRepairLine(25)}
                title="Repair +25% line durability for $3"
              >
                Repair Line ($3)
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
                className="v2-btn v2-btn-sm v2-btn-danger"
                onClick={onTakeLoan}
                title="Borrow $12 cash now; adds $18 to Syndicate principal and +5 Dread"
              >
                Loan Shark (+$12)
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
        <div className="v2-tabs" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={rightTab === tab.id}
              className={`v2-tab-btn ${rightTab === tab.id ? 'active' : ''}`}
              onClick={() => setRightTab(tab.id)}
              data-testid={`shop-tab-${tab.id}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* MARKET TAB */}
        {rightTab === 'market' && (
          <div className="v2-scroll v2-tab-body">
            <div className="v2-list-row">
              <div>
                <div className="v2-display" style={{ fontSize: '0.68rem' }}>
                  {loc.name} Fish Market
                </div>
                <div className="v2-muted" style={{ fontSize: '0.86rem' }}>
                  High demand: {V2_FAMILY_LABELS[loc.marketDemandFamily]} (×{loc.marketPriceMult.toFixed(2)})
                </div>
              </div>
              {run.iceHold.length > 0 && (
                <button
                  type="button"
                  className="v2-btn v2-btn-sm v2-btn-gold"
                  onClick={onSellAllHold}
                >
                  Sell All (${totalHoldValue})
                </button>
              )}
            </div>

            {run.iceHold.length === 0 ? (
              <div className="v2-well" style={{ padding: '0.8rem', color: 'var(--v2-ink-muted)' }}>
                Ice Hold is empty ({run.iceHold.length}/{run.iceHoldSlots}). Pack fish after clearing a blind to sell them here for extra cash or release them for Pearls.
              </div>
            ) : (
              run.iceHold.map((fish) => (
                <div key={fish.uid} className="v2-list-row">
                  <div className="v2-list-main">
                    <V2Sprite id={fish.speciesId} size={28} edition={fish.edition} alt={fish.name} />
                    <div style={{ minWidth: 0 }}>
                      <div className="v2-display" style={{ fontSize: '0.66rem' }}>
                        {fish.name}
                      </div>
                      <div className="v2-muted" style={{ fontSize: '0.84rem' }}>
                        {fish.weightKg.toFixed(1)} kg  {V2_FAMILY_LABELS[fish.family]}
                      </div>
                    </div>
                  </div>
                  <div className="v2-list-actions">
                    <button
                      type="button"
                      className="v2-btn v2-btn-sm v2-btn-gold"
                      onClick={() => onSellHoldFish(fish.uid)}
                    >
                      Sell ${fish.baseSellPrice}
                    </button>
                    <button
                      type="button"
                      className="v2-btn v2-btn-sm v2-btn-pearl"
                      onClick={() => onReleaseHoldFish(fish.uid)}
                    >
                      +{fish.pearlValue} Pearl
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TACKLE BENCH TAB */}
        {rightTab === 'tackle' && (
          <div className="v2-scroll v2-tab-body">
            {/* 1. Socket / Unsocket Mods */}
            <div className="v2-display" style={{ fontSize: '0.68rem', color: 'var(--v2-teal)' }}>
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
                        <V2Sprite id={lure.id} size={18} />
                        {def.name} ({lure.sockets.length}/{lure.maxSockets})
                      </button>
                    );
                  })}
                </div>

                {selectedLure && (
                  <div className="v2-list-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                    <div className="v2-muted" style={{ fontSize: '0.86rem' }}>
                      Installed on {V2_LURE_BY_ID[selectedLure.id].name}:
                    </div>
                    <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                      {selectedLure.sockets.length === 0 ? (
                        <span className="v2-dim" style={{ fontSize: '0.84rem' }}>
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
                              title={`${mod.shortDesc} — Click to unsocket`}
                            >
                              <V2Sprite id={modId} size={16} />
                              {mod.name} (Remove)
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {run.looseMods.length > 0 && selectedLure && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                    {run.looseMods.map((modId, idx) => {
                      const mod = V2_TACKLE_MOD_BY_ID[modId];
                      const hasRoom = selectedLure.sockets.length < selectedLure.maxSockets;
                      return (
                        <div key={`${modId}-${idx}`} className="v2-list-row">
                          <div className="v2-list-main">
                            <V2Sprite id={modId} size={22} alt={mod.name} />
                            <div>
                              <div className="v2-display" style={{ fontSize: '0.64rem' }}>
                                {mod.name}
                              </div>
                              <div className="v2-muted" style={{ fontSize: '0.82rem' }}>
                                {mod.shortDesc}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="v2-btn v2-btn-sm v2-btn-blue"
                            disabled={!hasRoom}
                            onClick={() => onSocketMod(selectedLure.instanceId, modId)}
                          >
                            Socket
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* 2. Merge Evolved Lures */}
            <div className="v2-display" style={{ fontSize: '0.68rem', color: 'var(--v2-gold)', marginTop: '0.25rem' }}>
              Merge Evolved Lures
            </div>
            {mergeCandidates.length === 0 ? (
              <div className="v2-well" style={{ padding: '0.45rem', color: 'var(--v2-ink-dim)', fontSize: '0.86rem' }}>
                Hold a matching pair of Lures to fuse them into a Mythic Evolved Lure using Pearls.
              </div>
            ) : (
              mergeCandidates.map((pair) => {
                const pearlCost = pair.result.mergePearlCost ?? 3;
                return (
                  <div key={pair.key} className="v2-list-row">
                    <div className="v2-list-main">
                      <V2Sprite id={pair.result.id} size={28} alt={pair.result.name} />
                      <div>
                        <div className="v2-display v2-gold" style={{ fontSize: '0.66rem' }}>
                          {pair.result.name}
                        </div>
                        <div className="v2-muted" style={{ fontSize: '0.82rem' }}>
                          {pair.leftName} + {pair.rightName}: {pair.result.shortDesc}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="v2-btn v2-btn-sm v2-btn-pearl"
                      disabled={run.pearls < pearlCost}
                      onClick={() => onMergeLures(pair.leftId, pair.rightId)}
                    >
                      Merge ({pearlCost} Pearls)
                    </button>
                  </div>
                );
              })
            )}

            {/* 3. Cleanse Curses */}
            <div className="v2-display" style={{ fontSize: '0.68rem', color: 'var(--v2-crimson)', marginTop: '0.25rem' }}>
              Cleanse Curses
            </div>
            {run.curses.length === 0 ? (
              <div className="v2-well" style={{ padding: '0.45rem', color: 'var(--v2-ink-dim)', fontSize: '0.86rem' }}>
                No active curses on your vessel.
              </div>
            ) : (
              run.curses.map((curseId) => {
                const curse = V2_CURSE_BY_ID[curseId];
                return (
                  <div key={curseId} className="v2-list-row">
                    <div className="v2-list-main">
                      <V2Sprite id={curseId} size={24} alt={curse.name} />
                      <div>
                        <div className="v2-display v2-crimson" style={{ fontSize: '0.64rem' }}>
                          {curse.name}
                        </div>
                        <div className="v2-muted" style={{ fontSize: '0.82rem' }}>
                          {curse.shortDesc}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="v2-btn v2-btn-sm v2-btn-danger"
                      onClick={() => onCleanseCurse(curseId)}
                    >
                      Cleanse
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
            {shop.crewOffers.length === 0 ? (
              <div className="v2-well" style={{ padding: '0.7rem', color: 'var(--v2-ink-muted)' }}>
                No deckhands looking for berths at this port.
              </div>
            ) : (
              shop.crewOffers.map((crewId) => {
                const crew = V2_CREW_BY_ID[crewId];
                const alreadyHired = recruitedIds.has(crewId);
                const pairOnBoard = recruitedIds.has(crew.pairWithId);
                const fullCrew = run.crew.length >= run.crewSlots;
                const canHire = !alreadyHired && !fullCrew && run.money >= crew.cost;

                return (
                  <div key={crewId} className="v2-list-row" style={{ alignItems: 'flex-start' }}>
                    <div className="v2-list-main" style={{ alignItems: 'flex-start' }}>
                      <V2Sprite id={crewId} size={32} alt={crew.name} />
                      <div>
                        <div className="v2-display" style={{ fontSize: '0.68rem' }}>
                          {crew.name}{' '}
                          <span className="v2-dim" style={{ fontSize: '0.6rem' }}>
                            ({crew.station})
                          </span>
                        </div>
                        <div className="v2-muted" style={{ fontSize: '0.84rem' }}>
                          {crew.shortDesc}
                        </div>
                        <div className="v2-teal" style={{ fontSize: '0.82rem' }}>
                          Active — {crew.activeName}: {crew.activeDesc}
                        </div>
                        <div
                          className={pairOnBoard ? 'v2-gold' : 'v2-dim'}
                          style={{ fontSize: '0.8rem' }}
                        >
                          {crew.pairBonusDesc}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`v2-btn v2-btn-sm ${canHire ? 'v2-btn-gold' : ''}`}
                      disabled={!canHire}
                      onClick={() => onRecruitCrew(crewId)}
                    >
                      {alreadyHired ? 'Hired' : fullCrew ? 'Full' : `Hire $${crew.cost}`}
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
            <div className="v2-list-row">
              <div>
                <div className="v2-display v2-gold" style={{ fontSize: '0.68rem' }}>
                  Syndicate Account
                </div>
                <div className="v2-muted" style={{ fontSize: '0.86rem' }}>
                  Principal ${run.debt.principal}  Next Audit Due ${run.debt.currentTideDue}
                </div>
              </div>
              {run.debt.bloodLienActive && <span className="v2-tag v2-tag-cursed">Blood Lien</span>}
            </div>

            <div className="v2-display" style={{ fontSize: '0.66rem', color: 'var(--v2-ink-muted)' }}>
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
                <div className="v2-display" style={{ fontSize: '0.66rem', color: 'var(--v2-crimson)' }}>
                  Signed Amendments
                </div>
                {run.narrative.amendments.map((amId) => {
                  const am = V2_AMENDMENT_BY_ID[amId];
                  return (
                    <div key={amId} className="v2-list-row">
                      <div>
                        <div className="v2-display v2-crimson" style={{ fontSize: '0.64rem' }}>
                          {am.name}
                        </div>
                        <div className="v2-muted" style={{ fontSize: '0.82rem' }}>
                          {am.shortDesc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            {run.relics.length > 0 && (
              <>
                <div className="v2-display" style={{ fontSize: '0.66rem', color: 'var(--v2-teal)' }}>
                  Active Relics
                </div>
                {run.relics.map((relId) => {
                  const rel = V2_RELIC_BY_ID[relId];
                  return (
                    <div key={relId} className="v2-list-row">
                      <div className="v2-list-main">
                        <V2Sprite id={relId} size={22} alt={rel.name} />
                        <div>
                          <div className="v2-display" style={{ fontSize: '0.64rem' }}>
                            {rel.name}
                          </div>
                          <div className="v2-muted" style={{ fontSize: '0.82rem' }}>
                            {rel.shortDesc}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            <div className="v2-display" style={{ fontSize: '0.66rem', color: 'var(--v2-ink-muted)' }}>
              Tide Chart Levels
            </div>
            <div className="v2-grid-2">
              {V2_FAMILY_ORDER.map((fam) => (
                <div key={fam} className="v2-res-cell" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <span className="v2-muted">{V2_FAMILY_LABELS[fam]}</span>
                  <span className="v2-display" style={{ fontSize: '0.66rem' }}>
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
