import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TIDE_TAG_BY_ID } from '../../data/catalog';
import { MINI_BOSS_BY_ID, V2_BOSS_BY_ID } from '../bosses/bosses';
import { V2_LOCATION_BY_ID, V2_WATER_TYPE_LABELS } from '../content/registry';
import { NPCS } from '../narrative/npcs';
import type { V2BossRuleId, V2LocationId } from '../types/ids';
import type { ChartNode, ChartNodeKind, ChartNodeState, V2RunState } from '../types/state';
import { toNauticalCopy } from './nauticalCopy';
import { formatCompact } from './SidebarHud';
import { V2Sprite } from './V2Sprite';

export interface SeaChartViewProps {
  run: V2RunState;
  modalOpen: boolean;
  onSelectLocation: (locationId: V2LocationId) => void;
  onEnterNode: (nodeId: string) => void;
  onSkipNode: (nodeId: string) => void;
  onAdvanceBeat: () => void;
  onSkipBeat: () => void;
}

const CAMPAIGN_PIPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

const NODE_KIND_FALLBACK_COPY: Record<ChartNodeKind, { heading: string; desc: string }> = {
  water_choice: { heading: 'Starting Waters', desc: 'Chart your opening waters for this tide.' },
  fishing_standard: {
    heading: 'Standard Encounter',
    desc: 'Meet the haul goal to advance along the chart.',
  },
  fishing_choppy: {
    heading: 'Choppy Waters',
    desc: 'Higher haul goal and stronger currents for better pay.',
  },
  fishing_elite: {
    heading: 'Elite Encounter',
    desc: 'Face a harbor mini-boss with armor plates and weak points.',
  },
  fishing_trophy: {
    heading: 'Trophy Shoals',
    desc: 'High-stakes waters with heavy payout and Pearl bonus.',
  },
  harbor_outpost: {
    heading: 'Harbor Services',
    desc: 'Buy lures, socket tackle mods, sell your Ice Hold, or hire crew.',
  },
  drydock: {
    heading: 'Vessel Refit',
    desc: 'Respool line, take shore leave, expand hold, or cleanse Salt Marks.',
  },
  event_shrine: {
    heading: 'Harbor Encounter',
    desc: 'Make a pact, gather missing ledger pages, or bargain with locals.',
  },
  tide_boss: {
    heading: 'Tide Boss',
    desc: 'Defeat the tide boss to face the Syndicate audit and advance.',
  },
};

function cleanSeparators(text: string): string {
  return text.replace(/\s*[·—]\s*/g, ': ');
}

function formatPearls(count: number): string {
  return `${count} ${count === 1 ? 'Pearl' : 'Pearls'}`;
}

function nodeCenter(node: ChartNode): { x: number; y: number } {
  return {
    x: 10 + node.col * 20,
    y: 17 + node.row * 33,
  };
}

const NODE_STATUS_GLYPH: Partial<Record<ChartNodeState, string>> = {
  reachable: '▸',
  cleared: '✓',
  skipped: '⊘',
};

const NODE_STATUS_LABEL: Record<ChartNodeState, string> = {
  reachable: 'Reachable',
  cleared: 'Cleared',
  skipped: 'Skipped',
  locked: 'Locked',
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function findNeighborNode(
  nodes: readonly ChartNode[],
  from: ChartNode,
  key: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight',
): ChartNode | null {
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const sameCol = nodes
      .filter((n) => n.col === from.col)
      .sort((a, b) => a.row - b.row);
    if (sameCol.length <= 1) return null;
    if (key === 'ArrowUp') {
      const above = sameCol.filter((n) => n.row < from.row);
      return above.length > 0 ? above[above.length - 1] : sameCol[sameCol.length - 1];
    }
    const below = sameCol.filter((n) => n.row > from.row);
    return below.length > 0 ? below[0] : sameCol[0];
  }

  const targetCols = [...new Set(nodes.map((n) => n.col))]
    .filter((c) => (key === 'ArrowRight' ? c > from.col : c < from.col))
    .sort((a, b) => (key === 'ArrowRight' ? a - b : b - a));
  if (targetCols.length === 0) return null;

  const targetCol = targetCols[0];
  const candidates = nodes.filter((n) => n.col === targetCol);
  const linked = candidates.filter((n) =>
    key === 'ArrowRight' ? from.nextIds.includes(n.id) : n.nextIds.includes(from.id),
  );
  const pool = linked.length > 0 ? linked : candidates;
  return [...pool].sort((a, b) => {
    const rowDiff = Math.abs(a.row - from.row) - Math.abs(b.row - from.row);
    if (rowDiff !== 0) return rowDiff;
    if (a.state === 'reachable' && b.state !== 'reachable') return -1;
    if (b.state === 'reachable' && a.state !== 'reachable') return 1;
    return a.row - b.row;
  })[0] ?? null;
}

function getNodeSpriteId(node: ChartNode, effectiveBossId?: V2BossRuleId): string {
  if (node.kind === 'tide_boss' && effectiveBossId) {
    return V2_BOSS_BY_ID[effectiveBossId].portraitId;
  }
  if (node.miniBossId) {
    const mini = MINI_BOSS_BY_ID[node.miniBossId];
    return (mini as { portraitId?: string }).portraitId ?? mini.id;
  }
  return node.kind;
}

export function SeaChartView({
  run,
  modalOpen,
  onSelectLocation,
  onEnterNode,
  onSkipNode,
  onAdvanceBeat,
  onSkipBeat,
}: SeaChartViewProps) {
  const { chart } = run;
  const pendingBeat = run.narrative.pendingBeat;

  const firstReachableId = useMemo(
    () => chart.nodes.find((n) => n.state === 'reachable')?.id ?? chart.nodes[0]?.id ?? null,
    [chart.nodes],
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(firstReachableId);
  const nodeButtonRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());

  // Reset selection ONLY when advancing to a new tide or when the reachable frontier changes,
  // so clicking locked, cleared, or skipped nodes to inspect them never snaps back.
  useEffect(() => {
    setSelectedNodeId(firstReachableId);
  }, [chart.tide, firstReachableId]);

  // Keyboard Space/Enter advance and Esc skip for active Story Beats (guarded against key repeat)
  useEffect(() => {
    if (!pendingBeat || modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        onAdvanceBeat();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onSkipBeat();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pendingBeat, modalOpen, onAdvanceBeat, onSkipBeat]);

  const nodeById = useMemo(
    () => new Map(chart.nodes.map((node) => [node.id, node])),
    [chart.nodes],
  );

  const selectedNode =
    (selectedNodeId ? nodeById.get(selectedNodeId) : null) ??
    (firstReachableId ? nodeById.get(firstReachableId) : null) ??
    null;

  const edges = useMemo(() => {
    const result: { key: string; from: ChartNode; to: ChartNode }[] = [];
    for (const node of chart.nodes) {
      for (const nextId of node.nextIds) {
        const target = nodeById.get(nextId);
        if (target) {
          result.push({ key: `${node.id}->${target.id}`, from: node, to: target });
        }
      }
    }
    return result;
  }, [chart.nodes, nodeById]);

  const secretBossUnlocked =
    run.tide === 10 &&
    run.narrative.flags.includes('page_1') &&
    run.narrative.flags.includes('page_2') &&
    run.narrative.flags.includes('page_3') &&
    run.narrative.flags.includes('tagged_fish_burned');

  const resolveBossId = (node: ChartNode): V2BossRuleId | undefined =>
    node.kind === 'tide_boss' && secretBossUnlocked ? 'abyssal_angler' : node.bossId;

  const currentBeatLine = pendingBeat?.lines[0] ?? null;
  const beatSpeakerSprite =
    currentBeatLine && currentBeatLine.speaker !== 'narrator' && currentBeatLine.speaker !== 'boss'
      ? NPCS[currentBeatLine.speaker].spriteId
      : 'ui_chart_shoreline';

  const selectedBossId = selectedNode ? resolveBossId(selectedNode) : undefined;
  const selectedLoc = selectedNode?.locationId
    ? V2_LOCATION_BY_ID[selectedNode.locationId]
    : null;
  const selectedBoss = selectedBossId ? V2_BOSS_BY_ID[selectedBossId] : null;
  const selectedMini = selectedNode?.miniBossId ? MINI_BOSS_BY_ID[selectedNode.miniBossId] : null;
  const selectedSkipTag = selectedNode?.skipTagId ? TIDE_TAG_BY_ID[selectedNode.skipTagId] : null;

  const handleEnterSelected = useCallback(
    (node: ChartNode) => {
      if (node.state !== 'reachable' || pendingBeat) return;
      if (
        (node.col === 0 || node.kind === 'water_choice') &&
        node.locationId &&
        node.locationId !== chart.selectedLocationId
      ) {
        onSelectLocation(node.locationId);
      }
      onEnterNode(node.id);
    },
    [chart.selectedLocationId, onEnterNode, onSelectLocation, pendingBeat],
  );

  // Full 2D Arrow-Key roving focus + selection, Enter to sail, and S for Skip Tag
  useEffect(() => {
    if (modalOpen || pendingBeat) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        const origin = selectedNode ?? chart.nodes[0] ?? null;
        if (!origin) return;
        e.preventDefault();
        const next = findNeighborNode(chart.nodes, origin, e.key);
        const target = next ?? origin;
        setSelectedNodeId(target.id);
        nodeButtonRefs.current.get(target.id)?.focus();
        return;
      }

      if (!e.repeat && e.key === 'Enter' && selectedNode) {
        const targetEl = e.target as HTMLElement | null;
        const onChartNode = Boolean(targetEl?.closest('.v2-chart-node'));
        const onOtherInteractive = Boolean(targetEl?.closest('button, a, [role="tab"]')) && !onChartNode;
        if (!onOtherInteractive && selectedNode.state === 'reachable') {
          e.preventDefault();
          handleEnterSelected(selectedNode);
        }
        return;
      }

      if (
        !e.repeat &&
        e.code === 'KeyS' &&
        selectedNode &&
        selectedNode.state === 'reachable' &&
        selectedNode.skipTagId
      ) {
        e.preventDefault();
        onSkipNode(selectedNode.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chart.nodes, handleEnterSelected, modalOpen, onSkipNode, pendingBeat, selectedNode]);

  return (
    <section className="v2-panel v2-chart-view" aria-label="Sea chart" data-testid="v2-sea-chart">
      {/* Top Strip: 10-Pip Campaign Progress + Active Tags */}
      <div className="v2-chart-top">
        <div className="v2-campaign-strip" aria-label="Campaign tide progress">
          {CAMPAIGN_PIPS.map((tideNum) => {
            const stateClass =
              tideNum < run.tide ? 'done' : tideNum === run.tide ? 'current' : '';
            return (
              <span
                key={tideNum}
                className={`v2-tide-pip ${stateClass}`}
                title={`Tide ${tideNum}`}
              >
                {tideNum}
              </span>
            );
          })}
          {run.endless && <span className="v2-tag v2-tag-evolved">Endless {run.tide}</span>}
        </div>

        {run.pendingTags.length > 0 && (
          <div className="v2-active-tags" aria-label="Active tide tags">
            {run.pendingTags.map((tagId, idx) => {
              const tag = TIDE_TAG_BY_ID[tagId];
              return (
                <span
                  key={`${tagId}-${idx}`}
                  className="v2-tag-chip"
                  title={toNauticalCopy(tag.shortDesc)}
                >
                  <V2Sprite id={tag.spriteId} size={16} />
                  {tag.name}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* 5-Col x 3-Row SVG + Grid Sea Chart DAG */}
      <div className="v2-chart-canvas-wrap">
        <svg
          className="v2-chart-svg"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {edges.map(({ key, from, to }) => {
            const p1 = nodeCenter(from);
            const p2 = nodeCenter(to);
            const isActivePath = from.state === 'cleared' && to.state === 'reachable';
            const isClearedPath = from.state === 'cleared' && to.state === 'cleared';
            const stroke = isActivePath
              ? '#3dc7b5'
              : isClearedPath
                ? '#2ec96e'
                : '#4a6b8c';
            const strokeOpacity = isActivePath ? 1 : isClearedPath ? 0.8 : 0.6;
            const isLockedEdge = !isActivePath && !isClearedPath;
            return (
              <line
                key={key}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={stroke}
                strokeWidth={isActivePath ? 3 : 2}
                strokeOpacity={strokeOpacity}
                strokeDasharray={isLockedEdge ? '4 4' : undefined}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>

        <div className="v2-chart-grid" role="group" aria-label="Sea chart nodes">
          {chart.nodes.map((node) => {
            const isSelected = node.id === selectedNode?.id;
            const effectiveBossId = resolveBossId(node);
            const spriteId = getNodeSpriteId(node, effectiveBossId);
            const isSecretAnglerNode =
              node.kind === 'tide_boss' && effectiveBossId === 'abyssal_angler';
            const displayTitle = isSecretAnglerNode
              ? 'Abyssal Angler'
              : cleanSeparators(node.title);
            const statusGlyph = NODE_STATUS_GLYPH[node.state];
            const subLabel = node.targetScore
              ? `Goal ${formatCompact(node.targetScore)}`
              : cleanSeparators(node.subtitle);
            const ariaLabel = `${displayTitle}, ${NODE_STATUS_LABEL[node.state]}${subLabel ? `, ${subLabel}` : ''}, Column ${node.col + 1} Row ${node.row + 1}`;
            return (
              <button
                key={node.id}
                ref={(el) => {
                  if (el) nodeButtonRefs.current.set(node.id, el);
                  else nodeButtonRefs.current.delete(node.id);
                }}
                type="button"
                className={`v2-chart-node ${node.state} ${isSelected ? 'selected' : ''}`}
                style={{ gridColumn: node.col + 1, gridRow: node.row + 1 }}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setSelectedNodeId(node.id)}
                onFocus={() => setSelectedNodeId(node.id)}
                onDoubleClick={() => handleEnterSelected(node)}
                aria-pressed={isSelected}
                aria-label={ariaLabel}
                data-testid={`chart-node-${node.id}`}
              >
                <V2Sprite id={spriteId} size={32} alt="" />
                <div className="v2-chart-node-body">
                  <span className="v2-chart-node-title">
                    {statusGlyph && (
                      <span
                        className={`v2-chart-node-glyph v2-glyph-${node.state}`}
                        aria-hidden="true"
                      >
                        {statusGlyph}
                      </span>
                    )}
                    <span>{displayTitle}</span>
                  </span>
                  <span className="v2-chart-node-sub">{subLabel}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fixed 5.5rem Footer: Story Beat Dialogue OR Selected Node Detail */}
      <footer className="v2-chart-footer" data-testid="v2-chart-footer">
        {pendingBeat && currentBeatLine ? (
          <>
            <div className="v2-footer-left">
              <V2Sprite id={beatSpeakerSprite} size={48} alt={currentBeatLine.speakerName} />
              <div className="v2-footer-copy">
                <div className="v2-footer-title">
                  <span className={currentBeatLine.isInk ? 'v2-crimson' : 'v2-gold'}>
                    {currentBeatLine.speakerName}
                  </span>
                  <span className="v2-dim" style={{ fontSize: 'var(--fs-s)', fontWeight: 400 }}>
                    {pendingBeat.title}
                  </span>
                </div>
                <div className={`v2-footer-text ${currentBeatLine.isInk ? 'v2-crimson' : ''}`}>
                  {currentBeatLine.text}
                </div>
              </div>
            </div>

            <div className="v2-footer-actions">
              <button type="button" className="v2-btn v2-btn-ghost" onClick={onSkipBeat}>
                Skip (Esc)
              </button>
              <button
                type="button"
                className="v2-btn v2-btn-primary"
                onClick={onAdvanceBeat}
                data-testid="btn-advance-beat"
              >
                {pendingBeat.lines.length > 1 ? `Next (${pendingBeat.lines.length})` : 'Continue'}
              </button>
            </div>
          </>
        ) : selectedNode ? (
          <>
            <div className="v2-footer-left">
              <V2Sprite
                id={getNodeSpriteId(selectedNode, selectedBossId)}
                size={48}
                alt={
                  selectedBossId === 'abyssal_angler'
                    ? 'Abyssal Angler'
                    : cleanSeparators(selectedNode.title)
                }
              />
              <div className="v2-footer-copy">
                <div className="v2-footer-title">
                  <span className={selectedBossId === 'abyssal_angler' ? 'v2-crimson' : ''}>
                    {selectedLoc
                      ? V2_WATER_TYPE_LABELS[selectedLoc.waterType]
                      : selectedMini
                        ? cleanSeparators(selectedMini.title)
                        : selectedBoss
                          ? cleanSeparators(selectedBoss.title)
                          : NODE_KIND_FALLBACK_COPY[selectedNode.kind].heading}
                  </span>
                  {selectedNode.moneyReward ? (
                    <span className="v2-gold" style={{ fontSize: 'var(--fs-s)' }}>
                      +${selectedNode.moneyReward}
                    </span>
                  ) : null}
                  {selectedNode.pearlReward ? (
                    <span className="v2-pearl" style={{ fontSize: 'var(--fs-s)' }}>
                      +{formatPearls(selectedNode.pearlReward)}
                    </span>
                  ) : null}
                  {selectedNode.dreadDelta && selectedNode.dreadDelta > 0 ? (
                    <span className="v2-crimson" style={{ fontSize: 'var(--fs-s)' }}>
                      +{selectedNode.dreadDelta} Dread
                    </span>
                  ) : null}
                </div>

                <div className="v2-footer-text">
                  {toNauticalCopy(
                    selectedLoc
                      ? selectedLoc.shortDesc
                      : selectedMini
                        ? selectedMini.shortDesc
                        : selectedBoss
                          ? selectedBoss.shortDesc
                          : cleanSeparators(selectedNode.subtitle) ||
                            NODE_KIND_FALLBACK_COPY[selectedNode.kind].desc,
                  )}
                </div>
              </div>
            </div>

            <div className="v2-footer-actions">
              {selectedNode.state === 'reachable' && selectedSkipTag && (
                <button
                  type="button"
                  className="v2-btn v2-btn-ghost"
                  onClick={() => onSkipNode(selectedNode.id)}
                  title={toNauticalCopy(`${selectedSkipTag.shortDesc} [S]`)}
                  data-testid="btn-skip-node"
                >
                  Skip for {selectedSkipTag.name} [S]
                </button>
              )}

              <button
                type="button"
                className="v2-btn v2-btn-primary"
                disabled={selectedNode.state !== 'reachable'}
                onClick={() => handleEnterSelected(selectedNode)}
                data-testid="btn-enter-node"
              >
                {selectedNode.state === 'cleared'
                  ? 'Cleared'
                  : selectedNode.state === 'skipped'
                    ? 'Skipped'
                    : selectedNode.state === 'locked'
                      ? 'Locked'
                      : selectedNode.col === 0 || selectedNode.kind === 'water_choice'
                        ? 'Chart Water'
                        : 'Sail Here'}
              </button>
            </div>
          </>
        ) : (
          <div className="v2-muted">Select a reachable node on the sea chart.</div>
        )}
      </footer>
    </section>
  );
}
