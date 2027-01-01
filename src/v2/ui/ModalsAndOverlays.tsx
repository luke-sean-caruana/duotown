import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  CHARM_BY_ID,
  CHARM_LIST,
  EPIC_PITY_LIMIT,
  GACHA_PULL_COST_1,
  GACHA_PULL_COST_3,
  GOLD_PITY_LIMIT,
} from '../../game/gacha';
import { ACHIEVEMENT_LIST } from '../../systems/achievements';
import {
  FONT_SCALE_OPTIONS,
  type DisplaySettings,
  type FontScaleValue,
} from '../../systems/displaySettings';
import {
  formatBindingPair,
  HOTKEY_DEFS,
  type HotkeyActionId,
  type HotkeyMap,
} from '../../systems/hotkeys';
import type { AchievementState } from '../../systems/types';
import type { GachaPullResult } from '../../types/game';
import type { SoundBus } from '../audio/soundEngine';
import {
  V2_AMENDMENT_BY_ID,
  V2_AMENDMENT_LIST,
  V2_FAMILY_LABELS,
  V2_FISH_BY_ID,
  V2_FISH_LIST,
} from '../content/registry';
import { computeV2MetaCharmBonuses, computeV2ShipboardAuras } from '../engine/index';
import {
  MECHANIC_REVEAL_CAPTIONS,
  MECHANIC_UNLOCK_ORDER,
} from '../fishing/unlocks';
import { ENDINGS, ENDING_PRIORITY } from '../narrative/campaign';
import { buildEntryZeroFromProfile, displayLogEntry } from '../narrative/journal';
import { FACTION_NAMES, getNpcBark, NPCS } from '../narrative/npcs';
import type { AmendmentId, CharmId, EndingId, V2FishId } from '../types/ids';
import type {
  V2ActiveEventState,
  V2EncounterClearSummary,
  V2MetaProfile,
  V2RunState,
} from '../types/state';
import type { LibraryTab } from '../types/ui';
import { toNauticalCopy } from './nauticalCopy';
import { formatCompact } from './SidebarHud';
import { V2Sprite } from './V2Sprite';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) =>
      !el.hasAttribute('disabled') &&
      el.getAttribute('aria-hidden') !== 'true' &&
      el.tabIndex >= 0 &&
      window.getComputedStyle(el).display !== 'none' &&
      window.getComputedStyle(el).visibility !== 'hidden',
  );
}

function useModalFocusTrap(dialogRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const prevFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusables = getFocusableElements(dialog);
    const preferred =
      focusables.find((el) => el.dataset.autofocus === 'true') ??
      focusables.find(
        (el) =>
          !el.classList.contains('v2-btn-danger') &&
          !el.classList.contains('v2-btn-ghost-danger'),
      ) ??
      focusables[0] ??
      dialog;
    preferred.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = getFocusableElements(dialog);
      if (items.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !dialog.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialog.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    dialog.addEventListener('keydown', onKeyDown);
    return () => {
      dialog.removeEventListener('keydown', onKeyDown);
      if (
        prevFocus &&
        prevFocus.isConnected &&
        typeof prevFocus.focus === 'function' &&
        !document.querySelector('[role="dialog"][aria-modal="true"]')
      ) {
        prevFocus.focus();
      }
    };
  }, [dialogRef]);
}

function ModalDialog({
  testId,
  cardClassName = '',
  labelledBy,
  onBackdropClick,
  children,
}: {
  testId: string;
  cardClassName?: string;
  labelledBy: string;
  onBackdropClick?: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useModalFocusTrap(dialogRef);

  return (
    <div className="v2-modal-backdrop" data-testid={testId} onClick={onBackdropClick}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`v2-panel v2-modal-card ${cardClassName}`.trim()}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

function formatPearls(count: number): string {
  return `${count} ${count === 1 ? 'Pearl' : 'Pearls'}`;
}

function formatGuideCaption(raw: string): string {
  return toNauticalCopy(
    raw
      .replace(/\s*—\s*/g, ': ')
      .replace(/\[1\]/g, '[Q]')
      .replace(/\[2\]/g, '[E]')
      .replace(/\[3\]/g, '[R]'),
  );
}

/* ========================================================================= */
/* 1. ENCOUNTER CLEAR MODAL                                                  */
/* ========================================================================= */
export interface EncounterClearModalProps {
  run: V2RunState;
  summary: V2EncounterClearSummary;
  onPackFish: (uid: string) => void;
  onGutFish: (uid: string) => void;
  onReleaseFish: (uid: string) => void;
  onContinue: () => void;
}

export function EncounterClearModal({
  run,
  summary,
  onPackFish,
  onGutFish,
  onReleaseFish,
  onContinue,
}: EncounterClearModalProps) {
  const titleId = useId();
  const holdFull = run.iceHold.length >= run.iceHoldSlots;

  return (
    <ModalDialog testId="modal-encounter-clear" labelledBy={titleId}>
        <div className="v2-modal-header">
          <div>
            <h2 id={titleId} className="v2-modal-title">{summary.nodeTitle} Cleared</h2>
            <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
              Score {formatCompact(summary.achievedScore)} /{' '}
              {formatCompact(summary.targetScore)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <span className="v2-gold">
              +${summary.baseReward + summary.unusedCastBonus}
            </span>
            {summary.pearlsEarned > 0 && (
              <span className="v2-pearl">+{formatPearls(summary.pearlsEarned)}</span>
            )}
            {summary.dreadDelta !== 0 && (
              <span className={summary.dreadDelta > 0 ? 'v2-crimson' : 'v2-teal'}>
                {summary.dreadDelta > 0 ? `+${summary.dreadDelta}` : summary.dreadDelta} Dread
              </span>
            )}
          </div>
        </div>

        <div className="v2-modal-body v2-scroll">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="v2-display v2-muted" style={{ fontSize: 'var(--fh-s)' }}>
              Livewell Haul
            </div>
            {summary.fieldActionUsed && (
              <span className="v2-dim" style={{ fontSize: 'var(--fs-s)' }}>
                Field action used
              </span>
            )}
          </div>
          {run.livewell.length === 0 ? (
            <div className="v2-well" style={{ padding: '0.6rem', color: 'var(--v2-ink-dim)' }}>
              All catches have been processed.
            </div>
          ) : (
            run.livewell.map((fish) => (
              <div key={fish.uid} className="v2-list-row">
                <div className="v2-list-main">
                  <V2Sprite id={fish.speciesId} size={48} edition={fish.edition} alt={fish.name} />
                  <div>
                    <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                      {fish.name}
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
                    disabled={summary.fieldActionUsed || holdFull}
                    onClick={() => onPackFish(fish.uid)}
                    title="Pack into Ice Hold to sell at the Fish Market"
                  >
                    Pack
                  </button>
                  <button
                    type="button"
                    className="v2-btn v2-btn-sm"
                    disabled={summary.fieldActionUsed}
                    onClick={() => onGutFish(fish.uid)}
                    title="Gut for bonus Chum in the next waters"
                  >
                    Gut
                  </button>
                  <button
                    type="button"
                    className="v2-btn v2-btn-sm"
                    disabled={summary.fieldActionUsed}
                    onClick={() => onReleaseFish(fish.uid)}
                    title="Release (-5 Dread; +1 Pearl for Mythics)"
                  >
                    Release
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="v2-modal-footer">
          <button
            type="button"
            className="v2-btn v2-btn-primary"
            onClick={onContinue}
            data-autofocus="true"
            data-testid="btn-clear-continue"
          >
            Continue
          </button>
        </div>
    </ModalDialog>
  );
}

/* ========================================================================= */
/* 2. TANK DRAFT MODAL                                                       */
/* ========================================================================= */
export interface TankDraftModalProps {
  options: V2FishId[];
  onPick: (speciesId: V2FishId | null) => void;
}

export function TankDraftModal({ options, onPick }: TankDraftModalProps) {
  const titleId = useId();
  return (
    <ModalDialog testId="modal-tank-draft" labelledBy={titleId}>
        <div className="v2-modal-header">
          <div>
            <h2 id={titleId} className="v2-modal-title">Shipboard Tank Draft</h2>
            <div className="v2-muted">
              Choose one specimen to live in your hull tank and grant its aura for this voyage.
            </div>
          </div>
        </div>

        <div className="v2-modal-body v2-grid-3">
          {options.map((speciesId) => {
            const fish = V2_FISH_BY_ID[speciesId];
            return (
              <button
                key={speciesId}
                type="button"
                className="v2-choice-btn"
                style={{ flexDirection: 'column', alignItems: 'flex-start' }}
                onClick={() => onPick(speciesId)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <V2Sprite id={speciesId} size={48} alt={fish.name} />
                  <div>
                    <div
                      className="v2-display"
                      style={{ fontSize: 'var(--fh-s)', color: `var(--rarity-${fish.rarity})` }}
                    >
                      {fish.name}
                    </div>
                    <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                      {V2_FAMILY_LABELS[fish.family]}
                    </div>
                  </div>
                </div>
                <div className="v2-teal" style={{ fontSize: 'var(--fs-s)' }}>
                  {toNauticalCopy(fish.aquariumBuff.label)}
                </div>
                <div className="v2-dim" style={{ fontSize: 'var(--fs-s)' }}>
                  {fish.flavor}
                </div>
              </button>
            );
          })}
        </div>

        <div className="v2-modal-footer">
          <button type="button" className="v2-btn v2-btn-ghost" onClick={() => onPick(null)}>
            Skip Draft
          </button>
        </div>
    </ModalDialog>
  );
}

/* ========================================================================= */
/* 3. EVENT MODAL V2                                                         */
/* ========================================================================= */
export interface EventModalV2Props {
  event: V2ActiveEventState;
  onChoose: (choiceId: string) => void;
  onContinue: () => void;
}

const BADGE_LABELS: Record<'ORIGIN' | 'DREAD' | 'DEBT' | 'TRUTH', string> = {
  ORIGIN: 'Origin',
  DREAD: 'Dread',
  DEBT: 'Debt',
  TRUTH: 'Truth',
};

export function EventModalV2({ event, onChoose, onContinue }: EventModalV2Props) {
  const titleId = useId();
  const spriteId = event.spriteId || NPCS[event.speakerNpc].spriteId;

  return (
    <ModalDialog testId="modal-event-v2" labelledBy={titleId}>
        <div className="v2-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <V2Sprite id={spriteId} size={72} alt={event.speakerName} />
            <div>
              <h2 id={titleId} className="v2-modal-title">{event.title}</h2>
              <div className="v2-muted">{event.speakerName}</div>
            </div>
          </div>
        </div>

        <div className="v2-modal-body v2-scroll">
          <div className="v2-well" style={{ padding: '0.65rem 0.75rem', fontSize: 'var(--fs-m)' }}>
            {event.prompt}
          </div>

          {event.outcomeSummary ? (
            <div
              className="v2-well-raised"
              style={{ padding: '0.65rem 0.75rem', color: 'var(--v2-gold)' }}
            >
              {event.outcomeSummary}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {event.choices.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  className="v2-choice-btn"
                  disabled={!choice.canAfford}
                  onClick={() => onChoose(choice.id)}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.16rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                        {choice.label}
                      </span>
                      {choice.badge && (
                        <span
                          className={`v2-tag ${
                            choice.badge === 'DREAD' || choice.badge === 'DEBT'
                              ? 'v2-tag-cursed'
                              : 'v2-tag-evolved'
                          }`}
                        >
                          {BADGE_LABELS[choice.badge]}
                        </span>
                      )}
                    </div>
                    <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                      {choice.rewardText}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0, fontSize: 'var(--fs-m)' }}>
                    {choice.costText && <div className="v2-gold">{choice.costText}</div>}
                    {choice.riskText && <div className="v2-crimson">{choice.riskText}</div>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {event.outcomeSummary && (
          <div className="v2-modal-footer">
            <button
              type="button"
              className="v2-btn v2-btn-primary"
              onClick={onContinue}
              data-autofocus="true"
              data-testid="btn-event-continue"
            >
              Continue
            </button>
          </div>
        )}
    </ModalDialog>
  );
}

/* ========================================================================= */
/* 4. DEBT AUDIT MODAL                                                       */
/* ========================================================================= */
export interface DebtAuditModalProps {
  run: V2RunState;
  profile: V2MetaProfile;
  dueAmount: number;
  offersAmendment: boolean;
  onPayDebt: () => void;
  onSignAmendment: (amendmentId: AmendmentId) => void;
  onForfeit: () => void;
}

export function DebtAuditModal({
  run,
  profile,
  dueAmount,
  offersAmendment,
  onPayDebt,
  onSignAmendment,
  onForfeit,
}: DebtAuditModalProps) {
  const titleId = useId();
  const canPay = run.money >= dueAmount;
  const availableAmendments = V2_AMENDMENT_LIST.filter(
    (am) => !run.narrative.amendments.includes(am.id),
  );

  const vaneBark = useMemo(
    () =>
      getNpcBark(
        'vane',
        {
          originId: run.rodId,
          hatId: run.equippedHatId,
          dread: run.narrative.dread,
          debtOwed: run.debt.principal,
          debtDue: dueAmount,
          money: run.money,
          lastRun: profile.lastRunSummary,
        },
        'debt',
      ),
    [
      dueAmount,
      profile.lastRunSummary,
      run.debt.principal,
      run.equippedHatId,
      run.money,
      run.narrative.dread,
      run.rodId,
    ],
  );

  return (
    <ModalDialog testId="modal-debt-audit" labelledBy={titleId}>
        <div className="v2-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <V2Sprite id={NPCS.vane.spriteId} size={72} alt={NPCS.vane.name} />
            <div>
              <h2 id={titleId} className="v2-modal-title">Syndicate Debt Audit</h2>
              <div className="v2-muted">
                Payment due: <strong className="v2-gold">${dueAmount}</strong>
              </div>
            </div>
          </div>
        </div>

        <div className="v2-modal-body v2-scroll">
          {vaneBark && (
            <div
              className="v2-well"
              style={{ padding: '0.55rem 0.7rem', color: 'var(--v2-ink-muted)' }}
            >
              “{vaneBark.text}”
            </div>
          )}

          {offersAmendment && availableAmendments.length > 0 && (
            <>
              <div className="v2-display v2-crimson" style={{ fontSize: 'var(--fh-s)' }}>
                Ledger Amendments (Alternative Terms)
              </div>
              {availableAmendments.map((am) => (
                <button
                  key={am.id}
                  type="button"
                  className="v2-choice-btn"
                  onClick={() => onSignAmendment(am.id)}
                >
                  <div>
                    <div className="v2-display v2-crimson" style={{ fontSize: 'var(--fh-s)' }}>
                      {am.name}
                    </div>
                    <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                      {toNauticalCopy(am.shortDesc)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0, fontSize: 'var(--fs-s)' }}>
                    <div className="v2-gold">
                      -${am.debtRelief} Debt, +${am.cashGain}
                    </div>
                    <div className="v2-crimson">+{am.dreadCost} Dread</div>
                  </div>
                </button>
              ))}
            </>
          )}
        </div>

        <div className="v2-modal-footer">
          <button
            type="button"
            className="v2-btn v2-btn-ghost-danger"
            disabled={dueAmount <= 0}
            onClick={onForfeit}
            title={
              dueAmount <= 0
                ? 'No payment is due on this audit'
                : 'Default on this audit and take Syndicate penalties'
            }
          >
            Forfeit Boat
          </button>
          <button
            type="button"
            className="v2-btn v2-btn-primary"
            disabled={!canPay}
            onClick={onPayDebt}
            data-autofocus="true"
            data-testid="btn-pay-debt"
          >
            Pay ${dueAmount}
          </button>
        </div>
    </ModalDialog>
  );
}

/* ========================================================================= */
/* 5. DRYDOCK MODAL                                                          */
/* ========================================================================= */
export interface DrydockModalProps {
  run: V2RunState;
  repaired: boolean;
  rested: boolean;
  expandedHold: boolean;
  onRespool: (paidUpgrade: boolean) => void;
  onShoreLeave: () => void;
  onExpandHold: () => void;
  onCleanseSaltMark?: () => void;
  onLeave: () => void;
}

export function DrydockModal({
  run,
  repaired,
  rested,
  expandedHold,
  onRespool,
  onShoreLeave,
  onExpandHold,
  onCleanseSaltMark,
  onLeave,
}: DrydockModalProps) {
  const titleId = useId();
  const holdAtMax = run.iceHoldSlots >= 6;
  const noSaltMarks = run.narrative.saltMarks <= 0;

  return (
    <ModalDialog testId="modal-drydock" cardClassName="v2-modal-card-sm" labelledBy={titleId}>
        <div className="v2-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <V2Sprite id={NPCS.marrow.spriteId} size={72} alt={NPCS.marrow.name} />
            <div>
              <h2 id={titleId} className="v2-modal-title">Harbor Drydock</h2>
              <div className="v2-muted">{NPCS.marrow.name}</div>
            </div>
          </div>
        </div>

        <div className="v2-modal-body">
          <button
            type="button"
            className="v2-choice-btn"
            disabled={repaired}
            onClick={() => onRespool(false)}
          >
            <div>
              <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                Respool Line
              </div>
              <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                Restore line durability to full at no charge.
              </div>
            </div>
            <span className="v2-emerald">{repaired ? 'Done' : 'Free'}</span>
          </button>

          <button
            type="button"
            className="v2-choice-btn"
            disabled={repaired || run.money < 6}
            onClick={() => onRespool(true)}
          >
            <div>
              <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                Tempered Spool
              </div>
              <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                Full respool plus a tempered durability buffer for rough water.
              </div>
            </div>
            <span className="v2-gold">{repaired ? 'Done' : '$6'}</span>
          </button>

          <button
            type="button"
            className="v2-choice-btn"
            disabled={rested || run.money < 3}
            onClick={onShoreLeave}
          >
            <div>
              <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                Shore Leave
              </div>
              <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                Rest at the Gutted Gull to shed -18 Dread.
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              {rested ? (
                <span className="v2-teal">Done</span>
              ) : (
                <>
                  <div className="v2-gold">$3</div>
                  <div className="v2-teal" style={{ fontSize: 'var(--fs-s)' }}>
                    -18 Dread
                  </div>
                </>
              )}
            </div>
          </button>

          <button
            type="button"
            className="v2-choice-btn"
            disabled={expandedHold || holdAtMax || run.money < 8}
            onClick={onExpandHold}
          >
            <div>
              <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                Expand Ice Hold
              </div>
              <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                Add +1 Ice Hold capacity for packed catches ({run.iceHoldSlots}/6).
              </div>
            </div>
            <span className="v2-gold">
              {expandedHold ? 'Done' : holdAtMax ? 'Max' : '$8'}
            </span>
          </button>

          <button
            type="button"
            className="v2-choice-btn"
            disabled={noSaltMarks || run.money < 6}
            onClick={onCleanseSaltMark}
            data-testid="btn-drydock-cleanse-salt"
          >
            <div>
              <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                Cleanse Salt Mark
              </div>
              <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                Scrub 1 Salt Mark from your hull ({run.narrative.saltMarks}/3 active).
              </div>
            </div>
            <span className={noSaltMarks ? 'v2-dim' : 'v2-gold'}>
              {noSaltMarks ? 'None' : '$6'}
            </span>
          </button>
        </div>

        <div className="v2-modal-footer">
          <button
            type="button"
            className="v2-btn v2-btn-primary"
            onClick={onLeave}
            data-testid="btn-drydock-leave"
          >
            Depart Drydock
          </button>
        </div>
    </ModalDialog>
  );
}

/* ========================================================================= */
/* 6. LIMP HOME MODAL                                                        */
/* ========================================================================= */
export interface LimpHomeModalProps {
  bossName: string;
  durabilityCost: number;
  dreadCost: number;
  debtCost: number;
  onAccept: () => void;
  onDecline: () => void;
}

export function LimpHomeModal({
  bossName,
  durabilityCost,
  dreadCost,
  debtCost,
  onAccept,
  onDecline,
}: LimpHomeModalProps) {
  const titleId = useId();
  return (
    <ModalDialog testId="modal-limp-home" cardClassName="v2-modal-card-sm" labelledBy={titleId}>
        <div className="v2-modal-header">
          <h2 id={titleId} className="v2-modal-title">Limp Home from {bossName}?</h2>
        </div>

        <div className="v2-modal-body">
          <div className="v2-well" style={{ padding: '0.65rem' }}>
            You fell short against {bossName}. You may limp back to port to save your voyage at a
            steep cost, or accept defeat here.
          </div>
          <div className="v2-grid-3">
            <div className="v2-res-cell">
              <span className="v2-res-label">Line Lost</span>
              <span className="v2-res-val v2-crimson">-{durabilityCost}</span>
            </div>
            <div className="v2-res-cell">
              <span className="v2-res-label">Dread Gain</span>
              <span className="v2-res-val v2-crimson">+{dreadCost}</span>
            </div>
            <div className="v2-res-cell">
              <span className="v2-res-label">Debt Penalty</span>
              <span className="v2-res-val v2-gold">+${debtCost}</span>
            </div>
          </div>
        </div>

        <div className="v2-modal-footer">
          <button type="button" className="v2-btn v2-btn-ghost-danger" onClick={onDecline}>
            Accept Defeat
          </button>
          <button
            type="button"
            className="v2-btn v2-btn-primary"
            onClick={onAccept}
            data-autofocus="true"
          >
            Limp Home
          </button>
        </div>
    </ModalDialog>
  );
}

/* ========================================================================= */
/* 7. LIBRARY MODAL (Aquarium, Locker, Badges, Guide, Captain's Log)         */
/* ========================================================================= */
export interface LibraryModalProps {
  profile: V2MetaProfile;
  run: V2RunState | null;
  achievements: AchievementState;
  initialTab: LibraryTab;
  onSetAquariumSlot: (slotIdx: number, speciesId: V2FishId | null) => void;
  onEquipCharm?: (charmId: CharmId, slotIdx: number) => void;
  onMarkLogRead?: () => void;
  onClose: () => void;
}

const LIBRARY_TABS: readonly { id: LibraryTab; label: string }[] = [
  { id: 'aquarium', label: 'Aquarium' },
  { id: 'locker', label: 'Locker' },
  { id: 'badges', label: 'Badges' },
  { id: 'guide', label: 'Guide' },
  { id: 'journal', label: "Captain's Log" },
];

export function LibraryModal({
  profile,
  run,
  achievements,
  initialTab,
  onSetAquariumSlot,
  onEquipCharm,
  onMarkLogRead,
  onClose,
}: LibraryModalProps) {
  const titleId = useId();
  const [tab, setTab] = useState<LibraryTab>(initialTab);
  const [activeSlot, setActiveSlot] = useState(0);
  const [activeCharmSlot, setActiveCharmSlot] = useState(0);
  const tabRefs = useRef<Map<LibraryTab, HTMLButtonElement | null>>(new Map());

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const handleLibraryTabKeyDown = (
    e: ReactKeyboardEvent<HTMLButtonElement>,
    currentIdx: number,
  ) => {
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % LIBRARY_TABS.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (currentIdx - 1 + LIBRARY_TABS.length) % LIBRARY_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = LIBRARY_TABS.length - 1;
    if (nextIdx < 0) return;
    e.preventDefault();
    const nextTab = LIBRARY_TABS[nextIdx].id;
    setTab(nextTab);
    tabRefs.current.get(nextTab)?.focus();
  };

  // Mark unread Captain's Log entries read as soon as the journal tab is viewed
  const unreadLogCount = run?.narrative.unreadLogCount ?? 0;
  useEffect(() => {
    if (tab === 'journal' && unreadLogCount > 0) {
      onMarkLogRead?.();
    }
  }, [tab, unreadLogCount, onMarkLogRead]);

  const auras = useMemo(
    () => (run ? computeV2ShipboardAuras(run, profile) : null),
    [run, profile],
  );
  const charmBonuses = useMemo(() => computeV2MetaCharmBonuses(profile), [profile]);

  const caughtSpecies = useMemo(
    () => V2_FISH_LIST.filter((f) => Boolean(profile.v2Collection[f.id])),
    [profile.v2Collection],
  );

  const journalEntries = useMemo(() => {
    if (run && run.narrative.log.length > 0) return run.narrative.log;
    return [buildEntryZeroFromProfile(profile, run?.rodId ?? 'bamboo')];
  }, [profile, run]);

  const currentDread = run?.narrative.dread ?? 0;

  return (
    <ModalDialog
      testId="modal-library"
      cardClassName="v2-modal-card-wide"
      labelledBy={titleId}
      onBackdropClick={onClose}
    >
        <div className="v2-modal-header">
          <h2 id={titleId} className="v2-modal-title">Harbor Library</h2>
          <button type="button" className="v2-btn v2-btn-sm v2-btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <div
          className="v2-tabs"
          style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}
          role="tablist"
          aria-label="Harbor Library sections"
        >
          {LIBRARY_TABS.map((t, idx) => (
            <button
              key={t.id}
              ref={(el) => {
                if (el) tabRefs.current.set(t.id, el);
                else tabRefs.current.delete(t.id);
              }}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              tabIndex={tab === t.id ? 0 : -1}
              className={`v2-tab-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => handleLibraryTabKeyDown(e, idx)}
              data-testid={`library-tab-${t.id}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* AQUARIUM TAB */}
        {tab === 'aquarium' && (
          <div className="v2-modal-body v2-scroll">
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                gap: '0.35rem',
              }}
            >
              {profile.v2AquariumSlots.map((speciesId, idx) => {
                const fish = speciesId ? V2_FISH_BY_ID[speciesId] : null;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`v2-choice-btn ${activeSlot === idx ? 'v2-btn-active' : ''}`}
                    style={{ flexDirection: 'column', alignItems: 'center', padding: '0.45rem' }}
                    onClick={() => setActiveSlot(idx)}
                  >
                    {fish ? (
                      <>
                        <V2Sprite id={fish.id} size={48} alt={fish.name} />
                        <span className="v2-slot-name" style={{ color: 'var(--v2-ink-main)' }}>
                          {fish.name}
                        </span>
                      </>
                    ) : (
                      <span className="v2-dim" style={{ fontSize: 'var(--fs-s)', padding: '0.6rem 0' }}>
                        Slot {idx + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {profile.v2AquariumSlots[activeSlot] && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="v2-teal">
                  Slot {activeSlot + 1}:{' '}
                  {toNauticalCopy(V2_FISH_BY_ID[profile.v2AquariumSlots[activeSlot]!].aquariumBuff.label)}
                </span>
                <button
                  type="button"
                  className="v2-btn v2-btn-sm v2-btn-ghost"
                  onClick={() => onSetAquariumSlot(activeSlot, null)}
                >
                  Clear Slot
                </button>
              </div>
            )}

            {auras && auras.activeLabels.length > 0 && (
              <div className="v2-well" style={{ padding: '0.45rem 0.6rem', fontSize: 'var(--fs-s)' }}>
                Active Auras: {auras.activeLabels.map((a) => toNauticalCopy(a.label)).join(', ')}
              </div>
            )}

            <div className="v2-display v2-muted" style={{ fontSize: 'var(--fh-s)' }}>
              Caught Specimens ({caughtSpecies.length}/{V2_FISH_LIST.length})
            </div>

            {caughtSpecies.length === 0 ? (
              <div className="v2-well" style={{ padding: '0.7rem', color: 'var(--v2-ink-muted)' }}>
                Catch fish on a voyage to unlock specimens for your persistent Aquarium aura slots.
              </div>
            ) : (
              <div className="v2-grid-3">
                {caughtSpecies.map((fish) => {
                  const entry = profile.v2Collection[fish.id];
                  return (
                    <button
                      key={fish.id}
                      type="button"
                      className="v2-choice-btn"
                      onClick={() => onSetAquariumSlot(activeSlot, fish.id)}
                    >
                      <div className="v2-list-main">
                        <V2Sprite id={fish.id} size={48} alt={fish.name} />
                        <div>
                          <div
                            className="v2-display"
                            style={{ fontSize: 'var(--fh-s)', color: `var(--rarity-${fish.rarity})` }}
                          >
                            {fish.name}
                          </div>
                          <div className="v2-teal" style={{ fontSize: 'var(--fs-s)' }}>
                            {toNauticalCopy(fish.aquariumBuff.label)}
                          </div>
                          {entry && (
                            <div className="v2-dim" style={{ fontSize: 'var(--fs-s)' }}>
                              Best {entry.bestWeightKg.toFixed(1)} kg, Rank {entry.starRank}/5
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* LOCKER TAB */}
        {tab === 'locker' && (
          <div className="v2-modal-body v2-scroll">
            <div className="v2-well" style={{ padding: '0.5rem 0.65rem', fontSize: 'var(--fs-s)' }}>
              Equipped Charm Bonuses: +${charmBonuses.startingMoney} start, +
              {Math.round(charmBonuses.rarityLuck * 100)}% luck, ×{charmBonuses.multX.toFixed(2)}{' '}
              Surge
            </div>

            <div className="v2-grid-3">
              {[0, 1, 2].map((slotIdx) => {
                const eqId = profile.equippedCharms[slotIdx];
                const eqDef = eqId ? CHARM_BY_ID[eqId] : null;
                const eqRank = eqId ? (profile.charms[eqId] ?? 0) : 0;
                return (
                  <button
                    key={slotIdx}
                    type="button"
                    className={`v2-choice-btn ${activeCharmSlot === slotIdx ? 'v2-btn-active' : ''}`}
                    style={{ padding: '0.45rem 0.55rem' }}
                    onClick={() => setActiveCharmSlot(slotIdx)}
                  >
                    {eqDef ? (
                      <div className="v2-list-main">
                        <V2Sprite id={eqDef.spriteId} size={48} alt={eqDef.name} />
                        <div style={{ minWidth: 0 }}>
                          <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                            {eqDef.name}
                          </div>
                          <div className="v2-dim" style={{ fontSize: 'var(--fs-s)' }}>
                            Slot {slotIdx + 1} (Rank {eqRank})
                          </div>
                        </div>
                      </div>
                    ) : (
                      <span className="v2-dim" style={{ fontSize: 'var(--fs-s)' }}>
                        Charm Slot {slotIdx + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="v2-grid-2">
              {CHARM_LIST.map((charm) => {
                const rank = profile.charms[charm.id] ?? 0;
                const equippedSlot = profile.equippedCharms.indexOf(charm.id);
                const isEquipped = equippedSlot >= 0;
                return (
                  <div key={charm.id} className="v2-list-row">
                    <div className="v2-list-main">
                      <V2Sprite id={charm.spriteId} size={48} alt={charm.name} />
                      <div>
                        <div
                          className="v2-display"
                          style={{ fontSize: 'var(--fh-s)', color: `var(--rarity-${charm.rarity})` }}
                        >
                          {charm.name} ({rank}/{charm.maxRank})
                        </div>
                        <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                          {toNauticalCopy(rank > 0 ? charm.activeDesc(rank) : charm.shortDesc)}
                        </div>
                      </div>
                    </div>
                    {rank > 0 && onEquipCharm && (
                      <button
                        type="button"
                        className={`v2-btn v2-btn-sm ${isEquipped ? 'v2-btn-ghost' : ''}`}
                        disabled={isEquipped && equippedSlot === activeCharmSlot}
                        onClick={() => onEquipCharm(charm.id, activeCharmSlot)}
                      >
                        {isEquipped ? `Slot ${equippedSlot + 1}` : `Equip #${activeCharmSlot + 1}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="v2-display v2-muted" style={{ fontSize: 'var(--fh-s)', marginTop: '0.25rem' }}>
              Voyage Milestones
            </div>
            <div className="v2-grid-3">
              <div className="v2-res-cell">
                <span className="v2-res-label">Highest Heat Cleared</span>
                <span className="v2-res-val v2-gold">{profile.highestHeatCleared}</span>
              </div>
              <div className="v2-res-cell">
                <span className="v2-res-label">Endings Unlocked</span>
                <span className="v2-res-val v2-teal">{profile.unlockedEndings.length} / 4</span>
              </div>
              <div className="v2-res-cell">
                <span className="v2-res-label">Total Catches</span>
                <span className="v2-res-val">{profile.totalCatches}</span>
              </div>
            </div>
          </div>
        )}

        {/* BADGES TAB */}
        {tab === 'badges' && (
          <div className="v2-modal-body v2-scroll v2-grid-2">
            {ACHIEVEMENT_LIST.map((ach) => {
              const unlocked = achievements.unlockedIds.includes(ach.id);
              return (
                <div
                  key={ach.id}
                  className="v2-list-row"
                  style={{ opacity: unlocked ? 1 : 0.55 }}
                >
                  <div className="v2-list-main">
                    <V2Sprite id={ach.spriteId} size={48} alt={ach.name} />
                    <div>
                      <div
                        className="v2-display"
                        style={{
                          fontSize: 'var(--fh-s)',
                          color: unlocked ? 'var(--v2-gold)' : 'var(--v2-ink-main)',
                        }}
                      >
                        {ach.name}
                      </div>
                      <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                        {ach.desc}
                      </div>
                    </div>
                  </div>
                  <span
                    className={unlocked ? 'v2-emerald' : 'v2-pearl'}
                    style={{ fontSize: 'var(--fs-s)' }}
                  >
                    {unlocked ? 'Earned' : `+${ach.rewardPearls}P`}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* GUIDE TAB */}
        {tab === 'guide' && (
          <div className="v2-modal-body v2-scroll">
            <div className="v2-display v2-gold" style={{ fontSize: 'var(--fh-s)' }}>
              Haul Scoring (Base × Surge)
            </div>
            <div className="v2-well" style={{ padding: '0.45rem 0.6rem', fontSize: 'var(--fs-s)' }}>
              Every landed fish scores <strong>Base × Surge</strong> toward the Haul Goal in these
              waters. Lures, Baits, Mods, and Crew build +N Surge and ×N Surge stacks before you
              clear each stop.
            </div>

            <div className="v2-display v2-teal" style={{ fontSize: 'var(--fh-s)', marginTop: '0.2rem' }}>
              Progressive Fishing Mechanics (Tides 1 to 9)
            </div>
            {MECHANIC_UNLOCK_ORDER.map((key) => (
              <div
                key={key}
                className="v2-well"
                style={{ padding: '0.45rem 0.6rem', fontSize: 'var(--fs-s)' }}
              >
                {formatGuideCaption(MECHANIC_REVEAL_CAPTIONS[key])}
              </div>
            ))}

            <div className="v2-display v2-gold" style={{ fontSize: 'var(--fh-s)', marginTop: '0.35rem' }}>
              Endings Ledger
            </div>
            {ENDING_PRIORITY.map((endId) => {
              const def = ENDINGS[endId];
              const seen = profile.unlockedEndings.includes(endId);
              return (
                <div key={endId} className="v2-list-row">
                  <div>
                    <div
                      className="v2-display"
                      style={{
                        fontSize: 'var(--fh-s)',
                        color: def.secret ? 'var(--v2-crimson)' : 'var(--v2-gold)',
                      }}
                    >
                      {seen || !def.secret ? def.title : 'Secret Ending'}
                    </div>
                    <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                      {seen ? def.epitaph : def.hint}
                    </div>
                  </div>
                  <span className={seen ? 'v2-emerald' : 'v2-dim'} style={{ fontSize: 'var(--fs-s)' }}>
                    {seen ? 'Unlocked' : 'Locked'}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* CAPTAIN'S LOG JOURNAL TAB */}
        {tab === 'journal' && (
          <div className="v2-modal-body v2-scroll" data-testid="v2-captains-log">
            {run && (() => {
              const pagesFound = (['page_1', 'page_2', 'page_3'] as const).filter((f) =>
                run.narrative.flags.includes(f),
              ).length;
              const amendmentsTooltip =
                run.narrative.amendments.length > 0
                  ? run.narrative.amendments.map((id) => V2_AMENDMENT_BY_ID[id].name).join(', ')
                  : 'No Ledger Amendments signed';
              const fmtStanding = (n: number) => (n > 0 ? `+${n}` : `${n}`);
              return (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    gap: '0.35rem',
                  }}
                  data-testid="v2-ledger-status"
                >
                  <div className="v2-res-cell" title="Missing Ledger pages recovered this voyage">
                    <span className="v2-res-label">Pages</span>
                    <span className="v2-res-val v2-gold">{pagesFound} / 3</span>
                  </div>
                  <div
                    className="v2-res-cell"
                    title={`${FACTION_NAMES.syndicate} ${fmtStanding(run.narrative.factionStanding.syndicate)}, ${FACTION_NAMES.smugglers} ${fmtStanding(run.narrative.factionStanding.smugglers)}, ${FACTION_NAMES.choir} ${fmtStanding(run.narrative.factionStanding.choir)}`}
                  >
                    <span className="v2-res-label">Factions</span>
                    <span className="v2-res-val" style={{ fontSize: 'var(--fh-s)' }}>
                      Syn {fmtStanding(run.narrative.factionStanding.syndicate)}{' '}
                      Smg {fmtStanding(run.narrative.factionStanding.smugglers)}{' '}
                      Chr {fmtStanding(run.narrative.factionStanding.choir)}
                    </span>
                  </div>
                  <div className="v2-res-cell" title="Salt Marks raise shop prices by 15% each">
                    <span className="v2-res-label">Salt Marks</span>
                    <span
                      className={`v2-res-val ${run.narrative.saltMarks > 0 ? 'v2-crimson' : ''}`}
                    >
                      {run.narrative.saltMarks} / 3
                    </span>
                  </div>
                  <div className="v2-res-cell" title={amendmentsTooltip}>
                    <span className="v2-res-label">Amendments</span>
                    <span
                      className={`v2-res-val ${run.narrative.amendments.length > 0 ? 'v2-crimson' : ''}`}
                    >
                      {run.narrative.amendments.length}
                    </span>
                  </div>
                </div>
              );
            })()}

            {journalEntries.map((entry) => {
              const rendered = displayLogEntry(entry, currentDread);
              return (
                <article key={entry.id} className="v2-journal-entry">
                  <div
                    className={rendered.altered ? 'v2-ink-main' : 'v2-muted'}
                    style={{ fontSize: 'var(--fs-m)' }}
                  >
                    {rendered.text}
                  </div>
                  {rendered.marginalia && (
                    <div className="v2-journal-margin">{rendered.marginalia}</div>
                  )}
                </article>
              );
            })}
          </div>
        )}
    </ModalDialog>
  );
}

/* ========================================================================= */
/* 8. MENU / SETTINGS MODAL                                                  */
/* ========================================================================= */
export interface MenuModalProps {
  inRun: boolean;
  hotkeys: HotkeyMap;
  holdToPump: boolean;
  displaySettings: DisplaySettings;
  muted: Record<SoundBus | 'master', boolean>;
  onRebindHotkey: (actionId: HotkeyActionId, code: string) => void;
  onResetHotkeys: () => void;
  onToggleHoldToPump: () => void;
  onChangeFontScale: (scale: FontScaleValue) => void;
  onToggleCrt: () => void;
  onToggleMute: (bus: SoundBus | 'master') => void;
  onReturnToTitle: () => void;
  onAbandonRun: () => void;
  onClose: () => void;
}

export function MenuModal({
  inRun,
  hotkeys,
  holdToPump,
  displaySettings,
  muted,
  onRebindHotkey,
  onResetHotkeys,
  onToggleHoldToPump,
  onChangeFontScale,
  onToggleCrt,
  onToggleMute,
  onReturnToTitle,
  onAbandonRun,
  onClose,
}: MenuModalProps) {
  const titleId = useId();
  const [capturingAction, setCapturingAction] = useState<HotkeyActionId | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  useEffect(() => {
    if (!capturingAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') {
        onRebindHotkey(capturingAction, e.code);
      }
      setCapturingAction(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [capturingAction, onRebindHotkey]);

  return (
    <ModalDialog testId="modal-menu" labelledBy={titleId} onBackdropClick={onClose}>
        <div className="v2-modal-header">
          <h2 id={titleId} className="v2-modal-title">Settings & Controls</h2>
          <button type="button" className="v2-btn v2-btn-sm v2-btn-ghost" onClick={onClose}>
            Resume
          </button>
        </div>

        <div className="v2-modal-body v2-scroll">
          {/* Audio Buses */}
          <div className="v2-display v2-teal" style={{ fontSize: 'var(--fh-s)' }}>
            Audio Buses
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: '0.35rem',
            }}
          >
            {(
              [
                ['master', 'Master'],
                ['music', 'Music'],
                ['ambience', 'Sea Ambience'],
                ['sfx', 'Sound FX'],
              ] as const
            ).map(([bus, label]) => (
              <button
                key={bus}
                type="button"
                className={`v2-btn v2-btn-sm ${muted[bus] ? 'v2-btn-ghost' : 'v2-btn-active'}`}
                onClick={() => onToggleMute(bus)}
                aria-pressed={!muted[bus]}
              >
                {label}: {muted[bus] ? 'Off' : 'On'}
              </button>
            ))}
          </div>

          {/* Accessibility & Display */}
          <div className="v2-display v2-teal" style={{ fontSize: 'var(--fh-s)' }}>
            Accessibility & Display
          </div>
          <div className="v2-list-row">
            <div>
              <div className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
                Hold-to-Pump Reeling
              </div>
              <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                Hold Space or left click instead of rapid tapping during reeling.
              </div>
            </div>
            <button
              type="button"
              className={`v2-btn v2-btn-sm ${holdToPump ? 'v2-btn-active' : 'v2-btn-ghost'}`}
              onClick={onToggleHoldToPump}
              aria-pressed={holdToPump}
            >
              {holdToPump ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          <div className="v2-list-row">
            <span className="v2-display" style={{ fontSize: 'var(--fh-s)' }}>
              Text Scale & CRT
            </span>
            <div style={{ display: 'flex', gap: '0.28rem', alignItems: 'center' }}>
              {FONT_SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`v2-btn v2-btn-sm ${
                    displaySettings.fontScale === opt.value ? 'v2-btn-active' : 'v2-btn-ghost'
                  }`}
                  onClick={() => onChangeFontScale(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                className={`v2-btn v2-btn-sm ${displaySettings.crtEnabled ? 'v2-btn-active' : 'v2-btn-ghost'}`}
                onClick={onToggleCrt}
              >
                CRT: {displaySettings.crtEnabled ? 'On' : 'Off'}
              </button>
            </div>
          </div>

          {/* Hotkeys */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="v2-display v2-teal" style={{ fontSize: 'var(--fh-s)' }}>
              Hotkeys (Skills: W/S Depth, Shift Brake, Q Anchor, E Sonar, R Harpoon, F Parry)
            </span>
            <button
              type="button"
              className="v2-btn v2-btn-sm v2-btn-ghost"
              onClick={onResetHotkeys}
            >
              Reset Defaults
            </button>
          </div>

          <div className="v2-grid-2">
            {HOTKEY_DEFS.map((def) => {
              const isCapturing = capturingAction === def.id;
              return (
                <div key={def.id} className="v2-list-row">
                  <span style={{ fontSize: 'var(--fs-s)' }}>{def.label}</span>
                  <button
                    type="button"
                    className={`v2-btn v2-btn-sm ${isCapturing ? 'v2-btn-gold' : 'v2-btn-ghost'}`}
                    onClick={() => setCapturingAction(isCapturing ? null : def.id)}
                  >
                    {isCapturing ? 'Press Key...' : formatBindingPair(hotkeys[def.id])}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="v2-modal-footer" style={{ justifyContent: 'space-between' }}>
          {inRun ? (
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button type="button" className="v2-btn v2-btn-ghost" onClick={onReturnToTitle}>
                Title Screen
              </button>
              {confirmAbandon ? (
                <button
                  type="button"
                  className="v2-btn v2-btn-ghost-danger"
                  onClick={() => {
                    setConfirmAbandon(false);
                    onAbandonRun();
                  }}
                >
                  Confirm Abandon
                </button>
              ) : (
                <button
                  type="button"
                  className="v2-btn v2-btn-ghost-danger"
                  onClick={() => setConfirmAbandon(true)}
                >
                  Abandon Voyage
                </button>
              )}
            </div>
          ) : (
            <span />
          )}

          <button type="button" className="v2-btn v2-btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
    </ModalDialog>
  );
}

/* ========================================================================= */
/* 9. GACHA MODAL V2                                                         */
/* ========================================================================= */
export interface GachaModalV2Props {
  profile: V2MetaProfile;
  lastResults: GachaPullResult[];
  onPull: (count: 1 | 3) => void;
  onEquipCharm?: (charmId: CharmId, slotIdx: number) => void;
  onClose: () => void;
}

export function GachaModalV2({
  profile,
  lastResults,
  onPull,
  onEquipCharm,
  onClose,
}: GachaModalV2Props) {
  const titleId = useId();
  const canPull1 = profile.pearls >= GACHA_PULL_COST_1 || profile.goldenTickets > 0;
  const canPull3 = profile.pearls >= GACHA_PULL_COST_3;

  return (
    <ModalDialog testId="modal-gacha-v2" labelledBy={titleId} onBackdropClick={onClose}>
        <div className="v2-modal-header">
          <div>
            <h2 id={titleId} className="v2-modal-title">Pearl Capsule Gacha</h2>
            <div className="v2-muted">
              {formatPearls(profile.pearls)}, Golden Tickets {profile.goldenTickets}, Epic Pity{' '}
              {profile.epicPity}/{EPIC_PITY_LIMIT}, Gold Pity {profile.goldPity}/{GOLD_PITY_LIMIT}
            </div>
          </div>
          <button type="button" className="v2-btn v2-btn-sm v2-btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="v2-modal-body v2-scroll">
          {lastResults.length === 0 ? (
            <div className="v2-well" style={{ padding: '0.9rem', color: 'var(--v2-ink-muted)' }}>
              Spend Pearls earned from voyages to pull rare Aquarium specimens and permanent Meta
              Charms. Duplicate specimens upgrade Star Rank.
            </div>
          ) : (
            <div className="v2-grid-3">
              {lastResults.map((res, idx) => {
                const charmId = res.kind === 'charm' ? (res.itemId as CharmId) : null;
                const isEquipped = charmId ? profile.equippedCharms.includes(charmId) : false;
                const nextSlot =
                  profile.equippedCharms.length < 3 ? profile.equippedCharms.length : 0;
                return (
                  <div
                    key={`${res.itemId}-${idx}`}
                    className="v2-well"
                    style={{
                      padding: '0.6rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem',
                      alignItems: 'center',
                      textAlign: 'center',
                    }}
                  >
                    <V2Sprite id={res.spriteId} size={72} alt={res.title} />
                    <div
                      className="v2-display"
                      style={{ fontSize: 'var(--fh-s)', color: `var(--rarity-${res.rarity})` }}
                    >
                      {res.title}
                    </div>
                    <div className="v2-muted" style={{ fontSize: 'var(--fs-s)' }}>
                      {toNauticalCopy(res.subtitle)}
                    </div>
                    {charmId && onEquipCharm && (
                      <button
                        type="button"
                        className={`v2-btn v2-btn-sm ${isEquipped ? 'v2-btn-ghost' : ''}`}
                        disabled={isEquipped}
                        onClick={() => onEquipCharm(charmId, nextSlot)}
                      >
                        {isEquipped ? 'Equipped' : `Equip Slot ${nextSlot + 1}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="v2-modal-footer">
          <button
            type="button"
            className="v2-btn"
            disabled={!canPull1}
            onClick={() => onPull(1)}
            data-testid="btn-gacha-pull-1"
          >
            Pull ×1 (
            {profile.goldenTickets > 0 ? '1 Ticket' : formatPearls(GACHA_PULL_COST_1)})
          </button>
          <button
            type="button"
            className="v2-btn v2-btn-primary"
            disabled={!canPull3}
            onClick={() => onPull(3)}
            data-testid="btn-gacha-pull-3"
          >
            Pull ×3 ({formatPearls(GACHA_PULL_COST_3)})
          </button>
        </div>
    </ModalDialog>
  );
}

/* ========================================================================= */
/* 10. RUN END V2 (4 Endings + Secret Ending & Game Over)                    */
/* ========================================================================= */
export interface RunEndV2Props {
  run: V2RunState;
  mode:
    | { kind: 'victory'; endingId: EndingId; secretUnlocked: boolean }
    | {
        kind: 'gameover';
        reason: 'quota_shortfall' | 'line_rupture' | 'debt_impoundment' | 'abyssal_collapse';
      };
  onEnterEndless: () => void;
  onReturnTitle: () => void;
}

const GAMEOVER_REASONS: Record<
  'quota_shortfall' | 'line_rupture' | 'debt_impoundment' | 'abyssal_collapse',
  { title: string; copy: string }
> = {
  quota_shortfall: {
    title: 'Haul Shortfall',
    copy: 'Your casts ran dry before the haul goal was met.',
  },
  line_rupture: {
    title: 'Line Rupture',
    copy: 'Your line wore down to zero durability and parted in deep water.',
  },
  debt_impoundment: {
    title: 'Boat Impounded',
    copy: 'Harbormaster Vane sealed your ledger and seized the vessel.',
  },
  abyssal_collapse: {
    title: 'Abyssal Collapse',
    copy: 'Dread overwhelmed your crew before you could return to port.',
  },
};

export function RunEndV2({ run, mode, onEnterEndless, onReturnTitle }: RunEndV2Props) {
  const titleId = useId();
  const ending = mode.kind === 'victory' ? ENDINGS[mode.endingId] : null;
  const defeat = mode.kind === 'gameover' ? GAMEOVER_REASONS[mode.reason] : null;
  const isEndlessConcluded =
    mode.kind === 'gameover' &&
    (run.narrative.chosenEndingId !== null || run.tide > 10 || run.endless);
  const tide10Ending =
    isEndlessConcluded && run.narrative.chosenEndingId
      ? ENDINGS[run.narrative.chosenEndingId]
      : null;

  const headerTitle = ending
    ? ending.title
    : isEndlessConcluded
      ? `Endless Voyage Concluded · Tide ${run.tide}`
      : defeat?.title;
  const headerSubtitle = ending
    ? ending.epitaph
    : isEndlessConcluded && defeat
      ? `${defeat.title}: ${defeat.copy}`
      : defeat?.copy;
  const headerColor =
    mode.kind === 'victory' || isEndlessConcluded ? 'var(--v2-gold)' : 'var(--v2-crimson)';

  return (
    <ModalDialog testId="modal-run-end" labelledBy={titleId}>
        <div className="v2-modal-header">
          <div>
            <h2 id={titleId} className="v2-modal-title" style={{ color: headerColor }}>
              {headerTitle}
            </h2>
            <div className="v2-muted">{headerSubtitle}</div>
          </div>
          {mode.kind === 'victory' && (mode.secretUnlocked || ending?.secret) && (
            <span className="v2-tag v2-tag-evolved">Secret Ending</span>
          )}
          {isEndlessConcluded && (
            <span className="v2-tag v2-tag-evolved" data-testid="endless-victory-badge">
              {tide10Ending ? `Tide 10 Victory: ${tide10Ending.title}` : 'Tide 10 Cleared'}
            </span>
          )}
        </div>

        <div className="v2-modal-body v2-scroll">
          {ending && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {ending.lines.map((line, idx) => (
                <div key={idx} className="v2-well" style={{ padding: '0.45rem 0.65rem' }}>
                  <span
                    className={`v2-display ${line.isInk ? 'v2-crimson' : 'v2-gold'}`}
                    style={{ fontSize: 'var(--fh-s)', marginRight: '0.45rem' }}
                  >
                    {line.speakerName}
                  </span>
                  <span className={line.isInk ? 'v2-crimson' : ''}>{line.text}</span>
                </div>
              ))}
            </div>
          )}

          <div className="v2-grid-3">
            <div className="v2-res-cell">
              <span className="v2-res-label">Tide Reached</span>
              <span className="v2-res-val v2-gold">{run.tide}</span>
            </div>
            <div className="v2-res-cell">
              <span className="v2-res-label">Fish Caught</span>
              <span className="v2-res-val">{run.totalFishCaught}</span>
            </div>
            <div className="v2-res-cell">
              <span className="v2-res-label">Best Catch</span>
              <span className="v2-res-val v2-emerald">
                {run.bestCatchScore >= 1_000_000_000
                  ? formatCompact(run.bestCatchScore)
                  : run.bestCatchScore.toLocaleString()}
              </span>
            </div>
            <div className="v2-res-cell">
              <span className="v2-res-label">Cash Earned</span>
              <span className="v2-res-val v2-gold">${run.totalMoneyEarned}</span>
            </div>
            <div className="v2-res-cell">
              <span className="v2-res-label">Heat Level</span>
              <span className="v2-res-val">{run.heat}</span>
            </div>
            <div className="v2-res-cell">
              <span className="v2-res-label">Final Dread</span>
              <span className="v2-res-val v2-crimson">{run.narrative.dread}</span>
            </div>
          </div>
        </div>

        <div className="v2-modal-footer">
          {mode.kind === 'victory' ? (
            <>
              <button
                type="button"
                className="v2-btn v2-btn-ghost"
                onClick={onReturnTitle}
                data-testid="btn-return-title"
              >
                Return to Title
              </button>
              <button
                type="button"
                className="v2-btn v2-btn-primary"
                onClick={onEnterEndless}
                data-autofocus="true"
                data-testid="btn-enter-endless"
              >
                Enter Endless Mode
              </button>
            </>
          ) : (
            <button
              type="button"
              className="v2-btn v2-btn-primary"
              onClick={onReturnTitle}
              data-autofocus="true"
              data-testid="btn-return-title"
            >
              Return to Title
            </button>
          )}
        </div>
    </ModalDialog>
  );
}
