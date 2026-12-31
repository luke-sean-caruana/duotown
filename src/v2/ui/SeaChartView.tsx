import { useEffect, useMemo, useState } from 'react';
import { TIDE_TAG_BY_ID } from '../../data/catalog';
import { MINI_BOSS_BY_ID, V2_BOSS_BY_ID } from '../bosses/bosses';
import { V2_LOCATION_BY_ID, V2_WATER_TYPE_LABELS } from '../content/registry';
import { NPCS } from '../narrative/npcs';
import type { V2LocationId } from '../types/ids';
import type { ChartNode, V2RunState } from '../types/state';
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

function getNodeSpriteId(node: ChartNode): string {
  if (node.kind === 'tide_boss' && node.bossId) {
    return V2_BOSS_BY_ID[node.bossId].portraitId;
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

  useEffect(() => {
    const stillExists = chart.nodes.some((n) => n.id === selectedNodeId);
    if (!stillExists) {
      setSelectedNodeId(firstReachableId);
    } else {
      const current = chart.nodes.find((n) => n.id === selectedNodeId);
      if (current && current.state !== 'reachable' && firstReachableId) {
        setSelectedNodeId(firstReachableId);
      }
    }
  }, [chart.nodes, firstReachableId, selectedNodeId]);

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

  const selectedNode = (selectedNodeId ? nodeById.get(selectedNodeId) : null) ?? null;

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

  const currentBeatLine = pendingBeat?.lines[0] ?? null;
  const beatSpeakerSprite =
    currentBeatLine && currentBeatLine.speaker !== 'narrator' && currentBeatLine.speaker !== 'boss'
      ? NPCS[currentBeatLine.speaker].spriteId
      : 'ui_chart_shoreline';

  const selectedLoc = selectedNode?.locationId
    ? V2_LOCATION_BY_ID[selectedNode.locationId]
    : null;
  const selectedBoss = selectedNode?.bossId ? V2_BOSS_BY_ID[selectedNode.bossId] : null;
  const selectedMini = selectedNode?.miniBossId ? MINI_BOSS_BY_ID[selectedNode.miniBossId] : null;
  const selectedSkipTag = selectedNode?.skipTagId ? TIDE_TAG_BY_ID[selectedNode.skipTagId] : null;

  const handleEnterSelected = (node: ChartNode) => {
    if (node.state !== 'reachable' || pendingBeat) return;
    if (
      node.kind === 'water_choice' &&
      node.locationId &&
      node.locationId !== chart.selectedLocationId
    ) {
      onSelectLocation(node.locationId);
    }
    onEnterNode(node.id);
  };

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
                <span key={`${tagId}-${idx}`} className="v2-tag-chip" title={tag.shortDesc}>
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
            const stroke =
              from.state === 'cleared' && to.state === 'reachable'
                ? '#3dc7b5'
                : from.state === 'cleared' && to.state === 'cleared'
                  ? '#2ec96e'
                  : '#294057';
            const strokeWidth = from.state === 'cleared' && to.state === 'reachable' ? 0.65 : 0.4;
            return (
              <line
                key={key}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={stroke}
                strokeWidth={strokeWidth}
              />
            );
          })}
        </svg>

        <div className="v2-chart-grid">
          {chart.nodes.map((node) => {
            const isSelected = node.id === selectedNode?.id;
            const spriteId = getNodeSpriteId(node);
            const displayTitle = cleanSeparators(node.title);
            return (
              <button
                key={node.id}
                type="button"
                className={`v2-chart-node ${node.state} ${isSelected ? 'selected' : ''}`}
                style={{ gridColumn: node.col + 1, gridRow: node.row + 1 }}
                onClick={() => setSelectedNodeId(node.id)}
                onDoubleClick={() => handleEnterSelected(node)}
                aria-pressed={isSelected}
                data-testid={`chart-node-${node.id}`}
              >
                <V2Sprite id={spriteId} size={26} alt={displayTitle} />
                <div className="v2-chart-node-body">
                  <span className="v2-chart-node-title">{displayTitle}</span>
                  <span className="v2-chart-node-sub">
                    {node.targetScore
                      ? `Goal ${node.targetScore.toLocaleString()}`
                      : cleanSeparators(node.subtitle)}
                  </span>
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
              <V2Sprite id={beatSpeakerSprite} size={42} alt={currentBeatLine.speakerName} />
              <div className="v2-footer-copy">
                <div className="v2-footer-title">
                  <span className={currentBeatLine.isInk ? 'v2-crimson' : 'v2-gold'}>
                    {currentBeatLine.speakerName}
                  </span>
                  <span className="v2-dim" style={{ fontSize: '0.88rem', fontWeight: 400 }}>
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
                id={getNodeSpriteId(selectedNode)}
                size={40}
                alt={cleanSeparators(selectedNode.title)}
              />
              <div className="v2-footer-copy">
                <div className="v2-footer-title">
                  <span>{cleanSeparators(selectedNode.title)}</span>
                  {selectedNode.targetScore ? (
                    <span className="v2-emerald" style={{ fontSize: '0.92rem' }}>
                      Goal {selectedNode.targetScore.toLocaleString()}
                    </span>
                  ) : null}
                  {selectedNode.moneyReward ? (
                    <span className="v2-gold" style={{ fontSize: '0.92rem' }}>
                      +${selectedNode.moneyReward}
                    </span>
                  ) : null}
                  {selectedNode.pearlReward ? (
                    <span className="v2-pearl" style={{ fontSize: '0.92rem' }}>
                      +{formatPearls(selectedNode.pearlReward)}
                    </span>
                  ) : null}
                  {selectedNode.dreadDelta && selectedNode.dreadDelta > 0 ? (
                    <span className="v2-crimson" style={{ fontSize: '0.92rem' }}>
                      +{selectedNode.dreadDelta} Dread
                    </span>
                  ) : null}
                </div>

                <div className="v2-footer-text">
                  {selectedLoc
                    ? `${V2_WATER_TYPE_LABELS[selectedLoc.waterType]}: ${selectedLoc.shortDesc}`
                    : selectedBoss
                      ? `${cleanSeparators(selectedBoss.title)}. ${selectedBoss.shortDesc}`
                      : selectedMini
                        ? `${cleanSeparators(selectedMini.title)}. ${selectedMini.shortDesc}`
                        : cleanSeparators(selectedNode.subtitle)}
                </div>
              </div>
            </div>

            <div className="v2-footer-actions">
              {selectedNode.state === 'reachable' && selectedSkipTag && (
                <button
                  type="button"
                  className="v2-btn v2-btn-ghost"
                  onClick={() => onSkipNode(selectedNode.id)}
                  title={selectedSkipTag.shortDesc}
                  data-testid="btn-skip-node"
                >
                  Skip for {selectedSkipTag.name}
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
                      : selectedNode.kind === 'water_choice'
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
