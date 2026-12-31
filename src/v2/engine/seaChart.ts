import { getAvailableBossesForTide, MINI_BOSS_LIST } from '../bosses/bosses';
import { getV2TideTargets, V2_LOCATION_LIST } from '../content/registry';
import { actForTide } from '../narrative/campaign';
import type { ChartNode, SeaChart } from '../types/state';
import type { MiniBossId, TideTagId } from '../types/ids';

export function pick<T>(xs: readonly T[], random: () => number): T {
  return xs[Math.floor(random() * xs.length)];
}
function shuffle<T>(xs: readonly T[], random: () => number) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// Each elite inherits one rival rule alongside its own moves, armor and weak point.
const eliteRules: Record<MiniBossId, NonNullable<ChartNode['bossId']>> = {
  mb_gull_gang: 'snag',
  mb_tollbooth_crab: 'kraken_tax',
  mb_ledger_clerk: 'ledger_audit',
  mb_puddlemoss_eel: 'rust_hook',
  mb_ghost_trawler: 'murk',
  mb_bottle_imp: 'famine',
  mb_diver_dan: 'heavy_swell',
  mb_siren_trio: 'last_light',
  mb_iron_lamprey: 'leviathan',
  mb_mirror_carp: 'undertow',
};
const tags: TideTagId[] = [
  'mythic_capsule',
  'free_rerolls',
  'poly_next',
  'cash_stash',
  'chart_surge',
  'pearl_rain',
];
const refuge = (n: ChartNode) => n.kind === 'harbor_outpost' || n.kind === 'drydock';
const canLink = (a: ChartNode, b: ChartNode) =>
  b.col === a.col + 1 && !(a.col === 1 && (!a.targetScore || a.skipTagId) && !b.targetScore);
export function generateSeaChart(tide: number, rng: () => number): SeaChart {
  const act = actForTide(tide),
    targets = getV2TideTargets(tide);
  const isEndless = tide >= 11;
  const endlessCashBonus = isEndless ? tide - 10 : 0;
  const bossPearls = isEndless ? 4 + Math.floor((tide - 10) / 2) : 4;
  let waters: typeof V2_LOCATION_LIST;
  if (isEndless) {
    const deepPick = pick(
      V2_LOCATION_LIST.filter((x) => ['abyssal', 'astral'].includes(x.waterType)),
      rng,
    );
    const others = shuffle(
      V2_LOCATION_LIST.filter((x) => x.id !== deepPick.id),
      rng,
    ).slice(0, 2);
    waters = shuffle([deepPick, ...others], rng);
  } else {
    waters = shuffle(
      V2_LOCATION_LIST.filter((x) => (tide === 1 ? x.difficultyMod <= 1 : x.difficultyMod < 1.15)),
      rng,
    ).slice(0, 2);
    if (tide >= 7) {
      waters.splice(
        1,
        1,
        ...shuffle(
          V2_LOCATION_LIST.filter((x) => x.difficultyMod >= 1.15),
          rng,
        ).slice(0, 2),
      );
    } else if (tide >= 3)
      waters.push(
        pick(
          V2_LOCATION_LIST.filter((x) => ['abyssal', 'astral'].includes(x.waterType)),
          rng,
        ),
      );
    else if (rng() < 0.5)
      waters.push(
        pick(
          V2_LOCATION_LIST.filter((x) => !waters.includes(x) && x.difficultyMod <= (tide === 1 ? 1 : 1.08)),
          rng,
        ),
      );
  }
  const boss = pick(getAvailableBossesForTide(tide), rng);
  const mini = pick(
    isEndless ? MINI_BOSS_LIST : MINI_BOSS_LIST.filter((x) => x.actRange[0] <= act && act <= x.actRange[1]),
    rng,
  );
  const nodes: ChartNode[] = [];
  function column(col: ChartNode['col'], entries: (Pick<ChartNode, 'kind' | 'title'> & Partial<ChartNode>)[]) {
    shuffle(entries, rng).forEach((x, i) =>
      nodes.push({
        id: tide + '-' + col + '-' + i,
        col,
        row: (col === 4 ? 1 : i) as ChartNode['row'],
        subtitle: '',
        state: col ? 'locked' : 'reachable',
        nextIds: [],
        ...x,
      }),
    );
  }
  column(
    0,
    waters.map((x) => ({
      kind: 'fishing_standard',
      title: x.name,
      subtitle: x.shortDesc,
      locationId: x.id,
      targetScore: targets.standard,
      moneyReward: 5 + endlessCashBonus,
      pearlReward: 1,
      dreadDelta: x.dreadPerNode,
      skipTagId: pick(tags, rng),
    })),
  );
  const choppy = {
    kind: 'fishing_choppy',
    title: 'Choppy Waters',
    targetScore: targets.choppy,
    moneyReward: 7 + endlessCashBonus,
    pearlReward: 2,
  } as const;
  const harbor = { kind: 'harbor_outpost', title: 'Harbor Outpost' } as const;
  column(1, [
    { ...choppy, skipTagId: pick(tags, rng) },
    {
      kind: 'fishing_standard',
      title: 'Open Water',
      targetScore: targets.standard,
      moneyReward: 5 + endlessCashBonus,
      pearlReward: 1,
    },
    { kind: 'event_shrine', title: 'Uncharted Shrine' },
  ]);
  column(2, [
    {
      kind: 'fishing_elite',
      title: 'Maelstrom · ' + mini.name,
      subtitle: mini.shortDesc,
      miniBossId: mini.id,
      bossId: eliteRules[mini.id],
      // Normalize mini-boss multiplier (1.25x..1.45x) around 1.25x so Col 2 Elite stays ~0.75x..0.87x of Tide Boss.
      targetScore: Math.round((targets.elite / 1.25) * mini.targetScoreMult),
      dreadDelta: 8,
      moneyReward: 9 + mini.moneyRewardBonus + endlessCashBonus,
      pearlReward: 3 + mini.pearlRewardBonus,
    },
    choppy,
    { kind: 'event_shrine', title: 'Uncharted Wreck' },
  ]);
  column(3, [
    harbor,
    { kind: 'drydock', title: 'Drydock' },
    {
      kind: 'fishing_trophy',
      title: 'Trophy Shoals',
      targetScore: targets.boss,
      moneyReward: 12 + endlessCashBonus,
      pearlReward: 5,
    },
  ]);
  column(4, [
    {
      kind: 'tide_boss',
      title: boss.name,
      subtitle: boss.title,
      bossId: boss.id,
      targetScore: targets.boss,
      moneyReward: 10 + tide,
      pearlReward: bossPearls,
    },
  ]);
  for (const a of nodes) {
    const candidates = nodes.filter((b) => canLink(a, b));
    a.nextIds = candidates.filter((b) => Math.abs(a.row - b.row) <= 1 || rng() < 0.35).map((b) => b.id);
    if (a.col === 2) {
      const shop = candidates.find((b) => b.kind === 'harbor_outpost')!;
      if (!a.nextIds.includes(shop.id)) a.nextIds.push(shop.id);
    }
  }
  for (const b of nodes)
    if (b.col && !nodes.some((a) => a.nextIds.includes(b.id)))
      pick(
        nodes.filter((a) => canLink(a, b)),
        rng,
      ).nextIds.push(b.id);
  return { tide, act, selectedLocationId: nodes[0].locationId!, nodes, currentNodeId: null };
}
export function validateSeaChart({ nodes, tide }: SeaChart): string[] {
  const issues: string[] = [],
    starts = nodes.filter((n) => !n.col),
    byId = new Map(nodes.map((n) => [n.id, n]));
  if (byId.size !== nodes.length || new Set(nodes.map((n) => n.col + '-' + n.row)).size !== nodes.length)
    issues.push('duplicate node');
  if (
    starts.length < 2 ||
    starts.length > 3 ||
    new Set(starts.map((n) => n.locationId)).size !== starts.length ||
    starts.some((n) => !n.locationId)
  )
    issues.push('water choices');
  const waters = V2_LOCATION_LIST.filter((w) => starts.some((n) => n.locationId === w.id));
  if (
    waters.length !== starts.length ||
    (tide === 1 && waters.some((w) => w.difficultyMod > 1)) ||
    (tide >= 3 && !waters.some((w) => ['astral', 'abyssal'].includes(w.waterType)))
  )
    issues.push('water safety');
  if (nodes.filter((n) => n.col === 4).length !== 1 || !nodes.some((n) => n.col === 4 && n.kind === 'tide_boss'))
    issues.push('boss convergence');
  for (const n of nodes) {
    const next = n.nextIds.map((id) => byId.get(id));
    if (
      n.row < 0 ||
      n.row > 2 ||
      n.col < 0 ||
      n.col > 4 ||
      next.some((b) => !b || !canLink(n, b)) ||
      (!next.length && n.col !== 4) ||
      (n.col > 0 && !nodes.some((a) => a.nextIds.includes(n.id)))
    )
      issues.push('invalid path ' + n.id);
    if (n.col === 2 && !next.some((b) => b && refuge(b))) issues.push('no refuge ' + n.id);
  }
  return issues;
}
