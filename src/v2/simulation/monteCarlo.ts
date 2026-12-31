// Run from the project root with npx vite-node src/v2/simulation/monteCarlo.ts -- [runs per policy] [first seed].
import { policies, type Policy } from './policies';
import { emptyCoverage, runSimulation } from './runner';

type Result = ReturnType<typeof runSimulation>;
const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
export function percentiles(values: number[]) {
  const sorted = values.sort((a, b) => a - b);
  function at(p: number) {
    if (!sorted.length) return null;
    const index = (sorted.length - 1) * p;
    const lower = sorted[Math.floor(index)];
    const upper = sorted[Math.ceil(index)];
    return lower + (upper - lower) * (index % 1);
  }
  return { p10: at(0.1), p50: at(0.5), p90: at(0.9) };
}

export function summarize(rows: Result[]) {
  const groups = (Object.keys(policies) as Policy[]).map((policy) => {
    const runs = rows.filter((x) => x.policy === policy);
    const wins = runs.filter((x) => x.won && !x.invalid);
    const coverage = emptyCoverage();
    const minutes = percentiles(wins.map((x) => x.minutes));
    for (const key of Object.keys(coverage) as (keyof typeof coverage)[])
      coverage[key] = runs.reduce((sum, x) => sum + x.coverage[key], 0);
    return {
      policy,
      count: runs.length,
      coverage,
      meanActivePlaySeconds: mean(runs.map((x) => x.activePlaySeconds)),
      meanTotalSeconds: mean(runs.map((x) => x.totalSeconds)),
      winRate: wins.length / runs.length,
      winningMinutesP10: minutes.p10,
      winningMinutesP50: minutes.p50,
      winningMinutesP90: minutes.p90,
      winMinutes: wins.length ? mean(wins.map((x) => x.minutes)) : null,
      castsPerNode:
        runs.reduce((sum, x) => sum + x.casts, 0) / runs.reduce((sum, x) => sum + x.fishingNodes, 0),
      meanMinutes: mean(runs.map((x) => x.minutes)),
      meanTide: mean(runs.map((x) => x.tide)),
      meanCatches: mean(runs.map((x) => x.catches)),
      invalid: runs.filter((x) => x.invalid).length,
    };
  });
  const [novice, average, skilled, exploiter] = groups;
  const failures = rows
    .filter((x) => x.invalid)
    .map((x) => ({ seed: x.seed, rodId: x.rodId, policy: x.policy, error: x.invalid }));
  const checks = {
    winningMinutesP10: [skilled, exploiter].every(
      (g) => g.winningMinutesP10 !== null && g.winningMinutesP10 >= 30,
    ),
    skilledDuration: skilled.meanMinutes >= 30 && skilled.meanMinutes <= 45,
    skilledCasts: skilled.castsPerNode >= 3 && skilled.castsPerNode <= 4.5,
    skilledWinRate: skilled.winRate >= 0.2 && skilled.winRate <= 0.35,
    zeroInvalidStates: failures.length === 0,
    equalSamples: groups.every((g) => g.count === skilled.count && g.count > 0),
    finiteDuration: rows.every((x) => Number.isFinite(x.minutes) && x.minutes > 0),
    activeTimeBounds: rows.every((x) => x.activePlaySeconds >= 0 && x.activePlaySeconds <= x.totalSeconds),
    boundedCommands: rows.every((x) => x.commands > 0 && x.commands < 40000),
    catchAccounting: rows.every((x) => x.catches + x.snaps <= x.casts),
    campaignBounds: rows.every((x) => x.tide >= 1 && x.tide <= 10),
    victoryProgress: rows.every((x) => !x.won || (x.tide === 10 && x.bosses >= 9)),
    bossProgress: rows.every((x) => x.bosses <= x.tide && x.bosses >= x.tide - 2),
    shopBounds: rows.every((x) => x.shops <= x.tide),
    skillProgression:
      novice.meanTide <= average.meanTide &&
      average.meanTide <= skilled.meanTide &&
      exploiter.meanTide >= average.meanTide,
  };
  return {
    groups,
    checks,
    invalidCount: failures.length,
    failures,
  };
}
export function runMonteCarlo(count = 100, firstSeed = 0) {
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(firstSeed))
    throw Error('Provide a positive sample size and an integer seed');
  const rows: Result[] = [];
  const rods = ['bamboo', 'gacha_angler', 'deep_carbon', 'high_roller'] as const;
  for (const policy of Object.keys(policies) as Policy[])
    for (let i = 0; i < count; i++) rows.push(runSimulation(firstSeed + i, policy, rods[i % rods.length]));
  return summarize(rows);
}
const cli = (globalThis as typeof globalThis & { process?: { argv: string[]; exitCode: number } }).process;
if (cli && cli.argv[1]?.endsWith('vite-node')) {
  const i = 1;
  const report = runMonteCarlo(Number(cli.argv[i + 1] ?? 100), Number(cli.argv[i + 2] ?? 0));
  console.log(JSON.stringify(report, null, 2));
  if (!Object.values(report.checks).every(Boolean)) cli.exitCode = 1;
}
